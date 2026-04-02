import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam } from "@anthropic-ai/sdk/resources/messages";
import { NextResponse } from "next/server";
import type { AccountProfile, GenerationConfig } from "@/types";
import { loadStoryLaunchAdviceBody } from "@/lib/storyLaunchAdvice";
import { loadSomaStoryPostsBody } from "@/lib/somaStoryPostsReference";
import {
  migrateGenerationConfig,
  normalizeStoryPlanEntries,
  parseStoryPlanEntries,
  repairSlidesPerDayByDay,
  validateUserSlideBudget,
  type SlideBudgetParams,
} from "@/lib/slideBudget";

const MAX_SOMA_REFERENCE_CHARS = 120_000;

export const runtime = "nodejs";

const DEFAULT_MODEL = "claude-haiku-4-5";

function getModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
}

function formatAccountProfile(p: AccountProfile): string {
  const lines = [
    `ユーザー名: ${p.username}`,
    `プロフィール・説明: ${p.description}`,
    `雰囲気・トーン: ${p.atmosphere}`,
    `テキスト量の傾向: ${p.textDensity}`,
    `世界観・テーマ: ${p.worldView}`,
    `代表カラー: ${p.colorPalette.join(", ")}`,
  ];
  if (p.samplePosts?.length) {
    lines.push(
      `投稿キャプション例:\n${p.samplePosts.slice(0, 5).map((s, i) => `${i + 1}. ${s}`).join("\n")}`
    );
  }
  return lines.join("\n");
}

function clipSomaBody(body: string): string {
  if (body.length <= MAX_SOMA_REFERENCE_CHARS) return body;
  return `${body.slice(0, MAX_SOMA_REFERENCE_CHARS)}\n\n（…長いためここで省略。前半のみ参照）`;
}

function buildChatSystemPrompt(
  useStoryLaunchAdvice: boolean,
  useSomaStoryPostsReference: boolean
): string {
  const base = `あなたはInstagramストーリーローンチの構成プランナーです。ユーザーと日本語で対話し、商品・ターゲット・スケジュールに沿ったストーリー用メッセージの方針や具体案を一緒に作ってください。

ルール:
- 1回の返答は読みやすい長さにまとめる。
- 最終的なスライド全文の確定は、ユーザーが画面の「構成を確定して生成」を押したあとの別処理で行う。対話中は JSON やコードブロックでプラン全体を出力しない。
- 不足している情報は質問で補う。
- ユーザーが伝えたトーン・制約・ネタは優先する。`;

  const parts: string[] = [base];

  if (useStoryLaunchAdvice) {
    try {
      const advice = loadStoryLaunchAdviceBody();
      parts.push(`## 参照: ストーリーローンチ知見（SnsClub 系マニュアル要約）
以下は社内・講座で使われているローンチストーリーの型・目的の参考です。ユーザーの明示的な希望と矛盾する場合はユーザーを優先してください。

${advice}`);
    } catch {
      parts.push(
        "（参照マニュアル story-launch-advice.md の読み込みに失敗しました。マニュアルなしで続行してください。）"
      );
    }
  }

  if (useSomaStoryPostsReference) {
    try {
      const soma = clipSomaBody(loadSomaStoryPostsBody());
      parts.push(`## 参照: 成約実績のあるアカウントのストーリー投稿例（颯馬）
以下は実際に成約を獲得できたアカウントで投稿されていたストーリーの内容一覧です。問いかけの作り、共感→主張の流れ、ストーリーごとの情報量、CTA の置き方などの参考にしてください。ユーザーの商品・トーン・業種と矛盾する場合はユーザーを優先し、特定の投稿の丸写しは避けてください。

${soma}`);
    } catch {
      parts.push(
        "（参照データ 颯馬ストーリー投稿一覧.md の読み込みに失敗しました。）"
      );
    }
  }

  return parts.join("\n\n");
}

function buildFinalizeSystemPrompt(
  useStoryLaunchAdvice: boolean,
  useSomaStoryPostsReference: boolean
): string {
  const base = `あなたはInstagramストーリーローンチ用のスライド文案を JSON で出力するアシスタントです。
これまでの対話と設定を踏まえ、次の形式の JSON のみを出力してください（前後に説明文やマークダウンを付けない）。

形式:
{"slidesPerDayByDay":[3,5,4,...],"entries":[{"dayIndex":0,"slideIndex":0,"headline":"見出し","bodyText":"本文"},...]}

要件:
- slidesPerDayByDay は長さが totalDays の整数配列。各要素は 1 以上 maxSlidesPerDay 以下。合計は totalSlidesMax 以下（かつ totalDays×maxSlidesPerDay 以下）。内容の濃い日は多め、軽い日は少なめにし、可能な範囲で targetAvgSlidesPerDay に近い平均になるよう配分する。
- dayIndex は 0 から totalDays-1。各日 d について slideIndex は 0 から slidesPerDayByDay[d]-1 の範囲のみ。
- 各日について少なくとも 1 エントリを含める（推奨: その日の slideIndex 0）。重要な日は複数スライドも指定してよい。
- headline は短め、bodyText はストーリー向けに改行を適宜使う。
- 未指定の (dayIndex, slideIndex) はアプリ側のテンプレートが使われる。
- 日本語のみ。`;

  const refs: string[] = [];

  if (useStoryLaunchAdvice) {
    try {
      refs.push(
        `参照（ローンチの型・目的のヒント。対話内容と矛盾する場合は対話を優先）:\n${loadStoryLaunchAdviceBody().slice(0, 120_000)}`
      );
    } catch {
      /* skip */
    }
  }

  if (useSomaStoryPostsReference) {
    try {
      refs.push(
        `参照（成約実績アカウントのストーリー文面例。対話・設定と矛盾する場合は対話を優先。丸写しは避ける）:\n${clipSomaBody(loadSomaStoryPostsBody())}`
      );
    } catch {
      /* skip */
    }
  }

  if (refs.length === 0) return base;
  return `${base}\n\n${refs.join("\n\n")}`;
}

function buildSettingsBlock(
  config: GenerationConfig,
  accountProfile: AccountProfile | null
): string {
  const configJson = JSON.stringify(config, null, 2);
  const profileSection = accountProfile
    ? `## 対象Instagramアカウント（分析結果）\n${formatAccountProfile(accountProfile)}`
    : "## 対象Instagramアカウント\n未登録（アカウント分析タブで後から補えます）。";

  const minSum = config.totalDays;
  const maxSum = Math.min(
    config.totalSlidesMax,
    config.totalDays * config.maxSlidesPerDay
  );

  return `## ストーリー生成設定\n\`\`\`json\n${configJson}\n\`\`\`\n\n${profileSection}\n\nスケジュール制約:
- 総日数: ${config.totalDays} 日（dayIndex は 0 〜 ${config.totalDays - 1}）
- 1日あたりの枚数上限: ${config.maxSlidesPerDay} 枚
- 期間の合計枚数上限: ${config.totalSlidesMax} 枚（実効上限 ${maxSum} 枚）
- 目標の1日平均（ソフト）: ${config.targetAvgSlidesPerDay} 枚／日 → 合計目安 約 ${Math.round(config.targetAvgSlidesPerDay * config.totalDays)} 枚（${minSum} 〜 ${maxSum} の範囲内でよい）
- 確定時は JSON で「各日の枚数」slidesPerDayByDay と「文案」entries を出力する。`;
}

function toBudgetParams(config: GenerationConfig): SlideBudgetParams {
  return {
    totalDays: config.totalDays,
    maxSlidesPerDay: config.maxSlidesPerDay,
    totalSlidesMax: config.totalSlidesMax,
    targetAvgSlidesPerDay: config.targetAvgSlidesPerDay,
  };
}

type ApiMessage = { role: string; content: string };

function toAnthropicMessages(
  messages: ApiMessage[],
  config: GenerationConfig,
  accountProfile: AccountProfile | null
): MessageParam[] {
  const out: MessageParam[] = [];
  if (messages.length === 0) {
    out.push({
      role: "user",
      content: `${buildSettingsBlock(config, accountProfile)}\n\n上記を踏まえ、ストーリー構成を一緒に考えるために、まず確認したいことや提案を出してください。`,
    });
    return out;
  }

  for (const m of messages) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      out.push({ role: "assistant", content: m.content });
    }
  }
  return out;
}

function extractJsonObject(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) {
    try {
      return JSON.parse(fence[1].trim());
    } catch {
      /* continue */
    }
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  return null;
}

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY が設定されていません。" },
      { status: 503 }
    );
  }

  let body: {
    mode?: string;
    messages?: ApiMessage[];
    generationConfig?: GenerationConfig;
    accountProfile?: AccountProfile | null;
    useStoryLaunchAdvice?: boolean;
    /** 省略時は true（成約実績ストーリー一覧を参照） */
    useSomaStoryPostsReference?: boolean;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const mode = body.mode === "finalize" ? "finalize" : "stream";
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!body.generationConfig || typeof body.generationConfig !== "object") {
    return NextResponse.json(
      { error: "generationConfig が不正です。" },
      { status: 400 }
    );
  }
  const generationConfig = migrateGenerationConfig(
    body.generationConfig as unknown as Record<string, unknown>
  );
  const budgetCheck = validateUserSlideBudget(toBudgetParams(generationConfig));
  if (!budgetCheck.ok) {
    return NextResponse.json({ error: budgetCheck.message }, { status: 400 });
  }

  const accountProfile =
    body.accountProfile === undefined ? null : body.accountProfile;
  const useStoryLaunchAdvice = Boolean(body.useStoryLaunchAdvice);
  const useSomaStoryPostsReference =
    body.useSomaStoryPostsReference !== false;

  const client = new Anthropic({ apiKey });
  const model = getModel();

  if (mode === "finalize") {
    const system = buildFinalizeSystemPrompt(
      useStoryLaunchAdvice,
      useSomaStoryPostsReference
    );
    let anthropicMessages: MessageParam[];
    if (messages.length === 0) {
      anthropicMessages = [
        {
          role: "user",
          content: `${buildSettingsBlock(generationConfig, accountProfile)}\n\n対話履歴がありません。設定とアカウント情報のみに基づき、指定の JSON 形式で slidesPerDayByDay と entries を生成してください。`,
        },
      ];
    } else {
      anthropicMessages = toAnthropicMessages(
        messages,
        generationConfig,
        accountProfile
      );
      anthropicMessages.push({
        role: "user",
        content:
          "これまでの対話を踏まえ、指定した JSON 形式（slidesPerDayByDay と entries）で出力してください。",
      });
    }

    try {
      const resp = await client.messages.create({
        model,
        max_tokens: 16_384,
        system,
        messages: anthropicMessages,
      });
      const text =
        resp.content[0]?.type === "text" ? resp.content[0].text.trim() : "";
      const parsed = extractJsonObject(text) as {
        entries?: unknown;
        slidesPerDayByDay?: unknown;
      } | null;
      if (!parsed || typeof parsed !== "object") {
        return NextResponse.json(
          { error: "プラン JSON の解析に失敗しました。", raw: text.slice(0, 2000) },
          { status: 422 }
        );
      }
      const entriesRaw = parseStoryPlanEntries(parsed.entries);
      const budgetParams = toBudgetParams(generationConfig);
      const slidesPerDayByDay = repairSlidesPerDayByDay(
        parsed.slidesPerDayByDay,
        budgetParams
      );
      const plan = normalizeStoryPlanEntries(
        { entries: entriesRaw },
        slidesPerDayByDay
      );
      return NextResponse.json({ plan });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  const system = buildChatSystemPrompt(
    useStoryLaunchAdvice,
    useSomaStoryPostsReference
  );
  const anthropicMessages = toAnthropicMessages(
    messages,
    generationConfig,
    accountProfile
  );

  const encoder = new TextEncoder();

  const stream = client.messages.stream({
    model,
    max_tokens: 4096,
    system,
    messages: anthropicMessages,
  });

  const readable = new ReadableStream({
    async start(controller) {
      const send = (obj: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(obj)}\n\n`)
        );
      };
      try {
        for await (const event of stream) {
          if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta" &&
            event.delta.text
          ) {
            send({ delta: event.delta.text });
          }
        }
        send({ done: true });
      } catch (e) {
        send({ error: e instanceof Error ? e.message : String(e) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
