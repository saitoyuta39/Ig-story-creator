"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AccountProfile,
  GenerationConfig,
  LaunchProject,
  StoryPlan,
  StoryPlanChatMessage,
} from "@/types";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Send,
  Sparkles,
} from "lucide-react";
import {
  normalizeStoryPlanEntries,
  parseStoryPlanEntries,
  repairSlidesPerDayByDay,
} from "@/lib/slideBudget";

const primary = "#6366f1";

function configFingerprint(c: GenerationConfig): string {
  return JSON.stringify({
    startDate: c.startDate,
    totalDays: c.totalDays,
    maxSlidesPerDay: c.maxSlidesPerDay,
    targetAvgSlidesPerDay: c.targetAvgSlidesPerDay,
    totalSlidesMax: c.totalSlidesMax,
    productName: c.productName,
    launchDate: c.launchDate,
  });
}

function storageKey(projectId: string): string {
  return `instagram-story-creator-plan-chat-${projectId}`;
}

type PersistShape = {
  fingerprint: string;
  messages: StoryPlanChatMessage[];
  useStoryLaunchAdvice: boolean;
  useSomaStoryPostsReference?: boolean;
};

function loadPersisted(
  projectId: string,
  fingerprint: string
): PersistShape | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(projectId));
    if (!raw) return null;
    const data = JSON.parse(raw) as PersistShape;
    if (data.fingerprint !== fingerprint) return null;
    if (!Array.isArray(data.messages)) return null;
    return data;
  } catch {
    return null;
  }
}

function savePersisted(projectId: string, data: PersistShape): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(projectId), JSON.stringify(data));
  } catch {
    /* ignore quota */
  }
}

function normalizeStoryPlan(
  raw: StoryPlan,
  config: GenerationConfig
): StoryPlan {
  const budgetParams = {
    totalDays: config.totalDays,
    maxSlidesPerDay: config.maxSlidesPerDay,
    totalSlidesMax: config.totalSlidesMax,
    targetAvgSlidesPerDay: config.targetAvgSlidesPerDay,
  };
  const entries = parseStoryPlanEntries(raw.entries);
  const slidesPerDayByDay = repairSlidesPerDayByDay(
    raw.slidesPerDayByDay,
    budgetParams
  );
  return normalizeStoryPlanEntries({ entries }, slidesPerDayByDay);
}

function parseSseChunks(buffer: string): { events: unknown[]; rest: string } {
  const events: unknown[] = [];
  const parts = buffer.split("\n\n");
  const rest = parts.pop() ?? "";
  for (const block of parts) {
    const line = block.trim();
    if (line.startsWith("data: ")) {
      try {
        events.push(JSON.parse(line.slice(6)));
      } catch {
        /* skip */
      }
    }
  }
  return { events, rest };
}

export interface PlanDialogueTabProps {
  project: LaunchProject | null;
  pendingConfig: GenerationConfig | null;
  onClearPending: () => void;
  onComplete: (plan: StoryPlan, config: GenerationConfig) => void | Promise<void>;
  onGoToGenerate: () => void;
}

export default function PlanDialogueTab({
  project,
  pendingConfig,
  onClearPending,
  onComplete,
  onGoToGenerate,
}: PlanDialogueTabProps) {
  const [messages, setMessages] = useState<StoryPlanChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [useStoryLaunchAdvice, setUseStoryLaunchAdvice] = useState(true);
  const [useSomaStoryPostsReference, setUseSomaStoryPostsReference] =
    useState(true);
  const [streaming, setStreaming] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 同一 fingerprint で初回ストリームを既に送ったか */
  const initialStreamSentForFingerprint = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const accountProfile: AccountProfile | null =
    project?.accountProfile ?? null;
  const fingerprint = pendingConfig
    ? configFingerprint(pendingConfig)
    : "";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  useEffect(() => {
    if (!project || !pendingConfig) {
      setMessages([]);
      initialStreamSentForFingerprint.current = null;
      return;
    }
    const fp = configFingerprint(pendingConfig);
    const saved = loadPersisted(project.id, fp);
    initialStreamSentForFingerprint.current = null;
    if (saved) {
      setMessages(saved.messages);
      setUseStoryLaunchAdvice(saved.useStoryLaunchAdvice);
      setUseSomaStoryPostsReference(
        typeof saved.useSomaStoryPostsReference === "boolean"
          ? saved.useSomaStoryPostsReference
          : true
      );
      initialStreamSentForFingerprint.current = fp;
    } else {
      setMessages([]);
      setUseStoryLaunchAdvice(true);
      setUseSomaStoryPostsReference(true);
    }
  }, [project?.id, fingerprint]);

  useEffect(() => {
    if (!project || !pendingConfig) return;
    savePersisted(project.id, {
      fingerprint: configFingerprint(pendingConfig),
      messages,
      useStoryLaunchAdvice,
      useSomaStoryPostsReference,
    });
  }, [
    project,
    pendingConfig,
    messages,
    useStoryLaunchAdvice,
    useSomaStoryPostsReference,
  ]);

  const runStream = useCallback(
    async (msgs: StoryPlanChatMessage[]) => {
      if (!pendingConfig) return;
      setError(null);
      setStreaming(true);
      const apiMessages = msgs.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      let res: Response;
      try {
        res = await fetch("/api/story-plan/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "stream",
            messages: apiMessages,
            generationConfig: pendingConfig,
            accountProfile,
            useStoryLaunchAdvice,
            useSomaStoryPostsReference,
          }),
        });
      } catch (e) {
        setStreaming(false);
        setError(e instanceof Error ? e.message : "通信に失敗しました");
        return;
      }

      if (!res.ok) {
        const errText = await res.text();
        setStreaming(false);
        setError(errText || `エラー (${res.status})`);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) {
        setStreaming(false);
        setError("ストリームを読めませんでした");
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let fullAssistant = "";

      setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const { events, rest } = parseSseChunks(buffer);
          buffer = rest;
          for (const ev of events) {
            const o = ev as {
              delta?: string;
              done?: boolean;
              error?: string;
            };
            if (o.error) {
              setError(o.error);
              setMessages((prev) => {
                const next = [...prev];
                if (next.length && next[next.length - 1].role === "assistant") {
                  next.pop();
                }
                return next;
              });
              setStreaming(false);
              return;
            }
            if (o.delta) {
              fullAssistant += o.delta;
              setMessages((prev) => {
                const next = [...prev];
                const last = next[next.length - 1];
                if (last?.role === "assistant") {
                  next[next.length - 1] = {
                    role: "assistant",
                    content: fullAssistant,
                  };
                }
                return next;
              });
            }
          }
        }
      } finally {
        setStreaming(false);
      }
    },
    [
      pendingConfig,
      accountProfile,
      useStoryLaunchAdvice,
      useSomaStoryPostsReference,
    ]
  );

  useEffect(() => {
    if (!project || !pendingConfig) return;
    const fp = fingerprint;
    if (messages.length > 0) return;
    if (initialStreamSentForFingerprint.current === fp) return;
    initialStreamSentForFingerprint.current = fp;
    void runStream([]);
  }, [project, pendingConfig, fingerprint, messages.length, runStream]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || streaming || finalizing || !pendingConfig) return;
    setInput("");
    const nextMsgs: StoryPlanChatMessage[] = [
      ...messages,
      { role: "user", content: text },
    ];
    setMessages(nextMsgs);
    await runStream(nextMsgs);
  };

  const handleFinalize = async () => {
    if (!pendingConfig || streaming || finalizing) return;
    setError(null);
    setFinalizing(true);
    try {
      const res = await fetch("/api/story-plan/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "finalize",
          messages: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          generationConfig: pendingConfig,
          accountProfile,
          useStoryLaunchAdvice,
          useSomaStoryPostsReference,
        }),
      });
      const data = (await res.json()) as {
        plan?: StoryPlan;
        error?: string;
        raw?: string;
      };
      if (!res.ok) {
        setError(data.error || "確定に失敗しました");
        return;
      }
      if (!data.plan) {
        setError("プラン形式が不正です");
        return;
      }
      const plan = normalizeStoryPlan(data.plan, pendingConfig);
      if (
        !plan.slidesPerDayByDay ||
        plan.slidesPerDayByDay.length !== pendingConfig.totalDays
      ) {
        setError("日別枚数（slidesPerDayByDay）が不正です");
        return;
      }
      await onComplete(plan, pendingConfig);
      onClearPending();
      setMessages([]);
      initialStreamSentForFingerprint.current = null;
      if (project) {
        localStorage.removeItem(storageKey(project.id));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "確定に失敗しました");
    } finally {
      setFinalizing(false);
    }
  };

  if (!project) {
    return (
      <div className="min-h-full bg-[#1e1e2e] p-6 text-zinc-300">
        <p>先にダッシュボードでプロジェクトを作成してください。</p>
      </div>
    );
  }

  if (!pendingConfig) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-6">
        <header className="space-y-2">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <MessageCircle className="h-7 w-7" style={{ color: primary }} />
            構成の相談
          </h1>
          <p className="text-sm text-zinc-400">
            ストーリー生成タブで設定を入力し、「ストーリーを一括生成」を押すと、ここで AI
            と構成・文案の方針を一緒に決められます。
          </p>
        </header>
        <button
          type="button"
          onClick={onGoToGenerate}
          className="rounded-xl bg-[#6366f1] px-4 py-3 text-sm font-medium text-white hover:bg-[#5558e8]"
        >
          ストーリー生成タブへ
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col bg-[#1e1e2e] p-4 md:p-6">
      <header className="mb-4 space-y-2 border-b border-white/10 pb-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <MessageCircle className="h-7 w-7" style={{ color: primary }} />
          構成の相談
        </h1>
        <p className="text-sm text-zinc-400">
          {pendingConfig.productName}（{pendingConfig.totalDays} 日 · 1日上限{" "}
          {pendingConfig.maxSlidesPerDay} 枚 · 合計上限{" "}
          {pendingConfig.totalSlidesMax} 枚 · 目標平均{" "}
          {pendingConfig.targetAvgSlidesPerDay} 枚/日）— 各日の枚数は確定時に AI
          が配分します。対話後「構成を確定して生成」でスライドを一括作成します。
        </p>
        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={useStoryLaunchAdvice}
              onChange={(e) => setUseStoryLaunchAdvice(e.target.checked)}
              className="rounded border-white/20 bg-[#2a2a3e]"
            />
            <BookOpen className="h-4 w-4 text-indigo-400" aria-hidden />
            ストーリーローンチ知見（story-launch-advice）を参照する
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={useSomaStoryPostsReference}
              onChange={(e) => setUseSomaStoryPostsReference(e.target.checked)}
              className="rounded border-white/20 bg-[#2a2a3e]"
            />
            <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden />
            成約実績ストーリー例（颯馬ストーリー投稿一覧）を参照する
          </label>
        </div>
        {!accountProfile && (
          <p className="text-xs text-amber-200/90">
            アカウント分析が未登録です。口調・世界観の精度は下がることがあります。
          </p>
        )}
      </header>

      {error && (
        <div className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="min-h-[320px] flex-1 space-y-3 overflow-y-auto rounded-xl border border-white/10 bg-[#252538] p-4">
        {messages.length === 0 && streaming && (
          <p className="flex items-center gap-2 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            考えています…
          </p>
        )}
        {messages.map((m, i) => (
          <div
            key={`${i}-${m.role}`}
            className={
              m.role === "user"
                ? "ml-8 rounded-lg bg-indigo-600/25 px-3 py-2 text-sm text-zinc-100"
                : "mr-8 rounded-lg bg-white/5 px-3 py-2 text-sm text-zinc-200"
            }
          >
            <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              {m.role === "user" ? "あなた" : "アシスタント"}
            </span>
            <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="返信を入力…（Enter で送信、Shift+Enter で改行）"
            rows={3}
            disabled={streaming || finalizing}
            className="min-h-[80px] flex-1 resize-y rounded-xl border border-white/10 bg-[#2a2a3e] px-3 py-2 text-sm text-white placeholder:text-zinc-500 outline-none ring-indigo-500/30 focus:ring-2"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={streaming || finalizing || !input.trim()}
            className="shrink-0 self-end rounded-xl bg-[#6366f1] px-4 py-3 text-white hover:bg-[#5558e8] disabled:opacity-40"
            aria-label="送信"
          >
            {streaming ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleFinalize()}
            disabled={streaming || finalizing || messages.length === 0}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg disabled:cursor-not-allowed disabled:opacity-40 min-[480px]:flex-none"
          >
            {finalizing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Sparkles className="h-5 w-5" />
            )}
            構成を確定して生成
          </button>
          <button
            type="button"
            onClick={() => {
              onClearPending();
              setMessages([]);
              initialStreamSentForFingerprint.current = null;
              if (project) localStorage.removeItem(storageKey(project.id));
            }}
            disabled={streaming || finalizing}
            className="rounded-xl border border-white/15 px-4 py-3 text-sm text-zinc-300 hover:bg-white/5"
          >
            キャンセル
          </button>
        </div>
      </div>
    </div>
  );
}
