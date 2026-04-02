"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
} from "react";
import type { GenerationConfig, LaunchPhase, LaunchProject } from "@/types";
import { PHASE_COLORS, PHASE_LABELS } from "@/types";
import { validateUserSlideBudget } from "@/lib/slideBudget";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  FileText,
  Hash,
  Package,
  Sparkles,
  Users,
  Zap,
} from "lucide-react";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function getPhaseForDay(dayIndex: number, totalDays: number): LaunchPhase {
  const ratio = dayIndex / totalDays;
  if (ratio < 0.1) return "pre_launch";
  if (ratio < 0.25) return "awareness";
  if (ratio < 0.45) return "engagement";
  if (ratio < 0.65) return "anticipation";
  if (ratio < 0.8) return "launch";
  if (ratio < 0.92) return "urgency";
  return "close";
}

type PhaseSegment = { phase: LaunchPhase; startDay: number; endDay: number };

function buildPhaseSegments(totalDays: number): PhaseSegment[] {
  if (totalDays < 1) return [];
  const segments: PhaseSegment[] = [];
  let current = getPhaseForDay(0, totalDays);
  let start = 0;
  for (let d = 1; d < totalDays; d++) {
    const p = getPhaseForDay(d, totalDays);
    if (p !== current) {
      segments.push({ phase: current, startDay: start + 1, endDay: d });
      current = p;
      start = d;
    }
  }
  segments.push({
    phase: current,
    startDay: start + 1,
    endDay: totalDays,
  });
  return segments;
}

const TONE_OPTIONS = [
  "親しみやすい",
  "フェミニン",
  "プロフェッショナル",
  "カジュアル",
  "高級感",
] as const;

const STYLE_OPTIONS = [
  "ナチュラル",
  "モダン",
  "ポップ",
  "エレガント",
  "ミニマル",
] as const;

function defaultConfig(): GenerationConfig {
  const t = todayISO();
  return {
    startDate: t,
    maxSlidesPerDay: 10,
    targetAvgSlidesPerDay: 6,
    totalSlidesMax: 102,
    totalDays: 17,
    tone: TONE_OPTIONS[0],
    style: STYLE_OPTIONS[0],
    targetAudience: "",
    productName: "",
    productDescription: "",
    launchDate: t,
    useGeminiStoryBackgrounds: false,
  };
}

export interface GenerateTabProps {
  project: LaunchProject | null;
  geminiServerConfigured: boolean;
  /** 一括生成で構成の相談タブへ遷移し、設定を渡す */
  onStartPlanning: (config: GenerationConfig) => void | Promise<void>;
}

const surface = "bg-[#1e1e2e]";
const lighter = "bg-[#2a2a3e]";
const primary = "#6366f1";

function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: ComponentType<{ className?: string; style?: React.CSSProperties }>;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`rounded-xl border border-white/10 ${lighter} p-5 shadow-lg`}
    >
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
        <Icon className="h-5 w-5 shrink-0" style={{ color: primary }} />
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-sm font-medium text-zinc-300"
    >
      {children}
    </label>
  );
}

export default function GenerateTab({
  project,
  geminiServerConfigured: _geminiServerConfigured,
  onStartPlanning,
}: GenerateTabProps) {
  const [config, setConfig] = useState<GenerationConfig>(defaultConfig);
  const [localPending, setLocalPending] = useState(false);
  const [phaseDetailOpen, setPhaseDetailOpen] = useState(true);

  useEffect(() => {
    if (project && project.status !== "generating") {
      setLocalPending(false);
    }
  }, [project?.id, project?.status]);

  useEffect(() => {
    if (!project) return;
    setConfig((c) => ({
      ...c,
      startDate: project.startDate,
      maxSlidesPerDay: project.maxSlidesPerDay,
      targetAvgSlidesPerDay: project.targetAvgSlidesPerDay,
      totalSlidesMax: project.totalSlidesMax,
      totalDays: project.totalDays,
    }));
  }, [project?.id]);

  const phaseSegments = useMemo(
    () => buildPhaseSegments(config.totalDays),
    [config.totalDays]
  );

  const budgetCheck = useMemo(
    () =>
      validateUserSlideBudget({
        totalDays: config.totalDays,
        maxSlidesPerDay: config.maxSlidesPerDay,
        totalSlidesMax: config.totalSlidesMax,
        targetAvgSlidesPerDay: config.targetAvgSlidesPerDay,
      }),
    [
      config.totalDays,
      config.maxSlidesPerDay,
      config.totalSlidesMax,
      config.targetAvgSlidesPerDay,
    ]
  );

  const minTotalSlides = config.totalDays;
  const maxTotalSlides = Math.min(
    config.totalSlidesMax,
    config.totalDays * config.maxSlidesPerDay
  );

  const canSubmit =
    config.productName.trim().length > 0 &&
    config.targetAudience.trim().length > 0 &&
    budgetCheck.ok;

  const isBusy = localPending;

  const update = useCallback(<K extends keyof GenerationConfig>(
    key: K,
    value: GenerationConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }, []);

  const clamp = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(min, n));

  const handleGenerate = async () => {
    if (!canSubmit || isBusy) return;
    setLocalPending(true);
    try {
      await Promise.resolve(onStartPlanning(config));
    } finally {
      setLocalPending(false);
    }
  };

  return (
    <div className={`min-h-full ${surface} p-4 md:p-6`}>
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <Sparkles className="h-7 w-7" style={{ color: primary }} />
            ストーリー生成設定
          </h1>
          <p className="text-sm text-zinc-400">
            スケジュールとトーンを指定し、「ストーリーを一括生成」で{" "}
            <strong className="text-zinc-200">構成の相談</strong>
            タブに移ります。AI と対話してメッセージ方針を固めたうえでスライドを一括作成します。
          </p>
          <p className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs text-zinc-300">
            アカウント分析タブでローンチ対象アカウントを登録しておくと、対話の精度が上がります（任意）。
          </p>
        </header>

        <SectionCard title="基本設定" icon={Calendar}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="startDate">開始日</FieldLabel>
              <input
                id="startDate"
                type="date"
                value={config.startDate}
                onChange={(e) => update("startDate", e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="totalDays">総日数</FieldLabel>
              <input
                id="totalDays"
                type="number"
                min={7}
                max={60}
                value={config.totalDays}
                onChange={(e) =>
                  update("totalDays", clamp(Number(e.target.value) || 7, 7, 60))
                }
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="maxSlidesPerDay">
                1日あたりの枚数上限
              </FieldLabel>
              <input
                id="maxSlidesPerDay"
                type="number"
                min={1}
                max={15}
                value={config.maxSlidesPerDay}
                onChange={(e) =>
                  update(
                    "maxSlidesPerDay",
                    clamp(Number(e.target.value) || 1, 1, 15)
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="targetAvgSlidesPerDay">
                目標の1日平均（ソフト）
              </FieldLabel>
              <input
                id="targetAvgSlidesPerDay"
                type="number"
                min={1}
                max={15}
                step={0.5}
                value={config.targetAvgSlidesPerDay}
                onChange={(e) =>
                  update(
                    "targetAvgSlidesPerDay",
                    clamp(Number(e.target.value) || 1, 1, 15)
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <FieldLabel htmlFor="totalSlidesMax">
                期間の合計枚数上限
              </FieldLabel>
              <input
                id="totalSlidesMax"
                type="number"
                min={1}
                max={900}
                value={config.totalSlidesMax}
                onChange={(e) =>
                  update(
                    "totalSlidesMax",
                    clamp(Number(e.target.value) || 1, 1, 900)
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200">
            <div className="flex items-center gap-2">
              <Hash className="h-4 w-4 shrink-0 text-indigo-400" />
              {budgetCheck.ok ? (
                <span>
                  合計の許容範囲{" "}
                  <strong className="text-white">
                    {minTotalSlides} 〜 {maxTotalSlides}
                  </strong>{" "}
                  枚。各日の枚数は構成確定時に AI がこの範囲で配分します。
                </span>
              ) : (
                <span className="text-amber-200">{budgetCheck.message}</span>
              )}
            </div>
          </div>
        </SectionCard>

        <SectionCard title="商品・サービス情報" icon={Package}>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="productName">商品名</FieldLabel>
            <input
              id="productName"
              type="text"
              value={config.productName}
              onChange={(e) => update("productName", e.target.value)}
              placeholder="例：オンライン講座「〇〇」"
              className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white placeholder:text-zinc-500 outline-none ring-indigo-500/40 focus:ring-2"
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="productDescription">商品説明</FieldLabel>
            <textarea
              id="productDescription"
              rows={4}
              value={config.productDescription}
              onChange={(e) => update("productDescription", e.target.value)}
              placeholder="提供内容・ベネフィット・差別化ポイントなど"
              className="w-full resize-y rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white placeholder:text-zinc-500 outline-none ring-indigo-500/40 focus:ring-2"
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="launchDate">ローンチ日</FieldLabel>
            <input
              id="launchDate"
              type="date"
              value={config.launchDate}
              onChange={(e) => update("launchDate", e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
            />
          </div>
        </SectionCard>

        <SectionCard title="ターゲット・トーン設定" icon={Users}>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="targetAudience">ターゲット層</FieldLabel>
            <input
              id="targetAudience"
              type="text"
              value={config.targetAudience}
              onChange={(e) => update("targetAudience", e.target.value)}
              placeholder="例：20代女性 / 副業に興味がある会社員"
              className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white placeholder:text-zinc-500 outline-none ring-indigo-500/40 focus:ring-2"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="tone">トーン</FieldLabel>
              <select
                id="tone"
                value={config.tone}
                onChange={(e) => update("tone", e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="style">スタイル</FieldLabel>
              <select
                id="style"
                value={config.style}
                onChange={(e) => update("style", e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-white outline-none ring-indigo-500/40 focus:ring-2"
              >
                {STYLE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </SectionCard>

        <section
          className={`rounded-xl border border-white/10 ${lighter} p-5 shadow-lg`}
        >
          <button
            type="button"
            onClick={() => setPhaseDetailOpen((o) => !o)}
            className="mb-4 flex w-full items-center justify-between gap-2 text-left"
          >
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <FileText className="h-5 w-5 shrink-0" style={{ color: primary }} />
              フェーズプレビュー
            </h2>
            {phaseDetailOpen ? (
              <ChevronUp className="h-5 w-5 text-zinc-400" />
            ) : (
              <ChevronDown className="h-5 w-5 text-zinc-400" />
            )}
          </button>

          {phaseDetailOpen && (
            <div className="space-y-4">
              <p className="text-sm text-zinc-400">
                総日数 {config.totalDays}
                日に基づき、各日が属するフェーズをタイムラインで表示します。
              </p>
              <div className="flex h-12 w-full overflow-hidden rounded-lg border border-white/10 bg-[#1e1e2e]">
                {phaseSegments.map((seg) => {
                  const span = seg.endDay - seg.startDay + 1;
                  const pct = (span / config.totalDays) * 100;
                  return (
                    <div
                      key={`${seg.phase}-${seg.startDay}-${seg.endDay}`}
                      className="flex min-w-0 items-center justify-center px-0.5 text-[10px] font-medium text-white/90 sm:text-xs"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: PHASE_COLORS[seg.phase],
                      }}
                      title={`${PHASE_LABELS[seg.phase]} ${seg.startDay}–${seg.endDay}日`}
                    >
                      <span className="truncate px-0.5">
                        {PHASE_LABELS[seg.phase]}
                      </span>
                    </div>
                  );
                })}
              </div>
              <ul className="space-y-2 text-sm">
                {phaseSegments.map((seg) => (
                  <li
                    key={`${seg.phase}-row-${seg.startDay}`}
                    className="flex flex-wrap items-center gap-2 border-b border-white/5 pb-2 last:border-0 last:pb-0"
                  >
                    <span
                      className="inline-block h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: PHASE_COLORS[seg.phase] }}
                    />
                    <span className="font-medium text-white">
                      {PHASE_LABELS[seg.phase]}
                    </span>
                    <span className="text-zinc-400">
                      {seg.startDay === seg.endDay
                        ? `${seg.startDay}日目`
                        : `${seg.startDay}日目 – ${seg.endDay}日目`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <div className="sticky bottom-4 pb-2">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={!canSubmit || isBusy}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-6 py-4 text-lg font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:from-indigo-400 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {isBusy ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                移動中…
              </>
            ) : (
              <>
                <Zap className="h-6 w-6" />
                ストーリーを一括生成
              </>
            )}
          </button>
          {!canSubmit && (
            <p className="mt-2 text-center text-xs text-zinc-500">
              商品名とターゲット層を入力すると構成の相談に進めます。
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
