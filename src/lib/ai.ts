import type {
  GenerationConfig,
  StorySlide,
  ReferenceAnalysis,
  AccountProfile,
  LaunchPhase,
  ReferenceImageGenerationInput,
  StoryPlan,
} from "@/types";
import type { InstagramPublicProfilePayload } from "@/lib/instagram-fetch";
import { repairSlidesPerDayByDay } from "@/lib/slideBudget";
import { v4 as uuidv4 } from "uuid";

function resolveSlidesPerDayByDay(
  config: GenerationConfig,
  storyPlan?: StoryPlan
): number[] {
  const budget = {
    totalDays: config.totalDays,
    maxSlidesPerDay: config.maxSlidesPerDay,
    totalSlidesMax: config.totalSlidesMax,
    targetAvgSlidesPerDay: config.targetAvgSlidesPerDay,
  };
  if (
    storyPlan?.slidesPerDayByDay &&
    storyPlan.slidesPerDayByDay.length === config.totalDays
  ) {
    return repairSlidesPerDayByDay(storyPlan.slidesPerDayByDay, budget);
  }
  return repairSlidesPerDayByDay(undefined, budget);
}

const PHASE_TEMPLATES: Record<
  LaunchPhase,
  { types: StorySlide["type"][]; toneHint: string }
> = {
  pre_launch: {
    types: ["text", "poll", "text"],
    toneHint: "日常的な投稿に紛れるような自然な導入。好奇心を刺激する。",
  },
  awareness: {
    types: ["text", "image", "text", "question"],
    toneHint: "問題提起や共感を生む内容。フォロワーとの距離を縮める。",
  },
  engagement: {
    types: ["text", "poll", "text", "image"],
    toneHint: "双方向のやり取りを促す。アンケートや質問で参加を促す。",
  },
  anticipation: {
    types: ["text", "countdown", "text", "image"],
    toneHint: "期待感を高める。チラ見せや予告で興味を引く。",
  },
  launch: {
    types: ["text", "image", "cta", "text", "cta"],
    toneHint: "商品・サービスの正式発表。メリットを明確に伝える。",
  },
  urgency: {
    types: ["text", "cta", "countdown", "text", "cta"],
    toneHint: "期間限定・数量限定を強調。行動を急がせる。",
  },
  close: {
    types: ["text", "cta", "text"],
    toneHint: "最終案内。感謝と共に締めくくる。",
  },
};

export function getPhaseForDay(dayIndex: number, totalDays: number): LaunchPhase {
  const ratio = dayIndex / totalDays;
  if (ratio < 0.1) return "pre_launch";
  if (ratio < 0.25) return "awareness";
  if (ratio < 0.45) return "engagement";
  if (ratio < 0.65) return "anticipation";
  if (ratio < 0.8) return "launch";
  if (ratio < 0.92) return "urgency";
  return "close";
}

const FALLBACK_PALETTE = ["#6366f1", "#ec4899", "#f59e0b"] as const;

function parseHexColorLoose(s: string): string | null {
  const m = s.trim().match(/^#([0-9a-fA-F]{6})$/);
  return m ? `#${m[1].toLowerCase()}` : null;
}

/** アカウント分析の colorPalette から一括生成用の単色背景を決定する */
export function resolveAccountPrimaryBackgroundColor(
  profile: AccountProfile
): string {
  const raw = profile.colorPalette
    .map((c) => parseHexColorLoose(String(c)))
    .filter((c): c is string => Boolean(c));
  if (raw.length > 0) return raw[0]!;
  return FALLBACK_PALETTE[0]!;
}

function generateHeadlineForPhase(
  phase: LaunchPhase,
  dayIndex: number,
  slideIndex: number,
  config: GenerationConfig
): string {
  const headlines: Record<LaunchPhase, string[]> = {
    pre_launch: [
      "最近こんなこと感じてない？",
      "ちょっと聞いてほしいことがあるの",
      `${config.targetAudience}のみんなへ`,
      "実は今すごくワクワクしてることがあって",
    ],
    awareness: [
      `${config.targetAudience}あるある`,
      "この悩み、私だけじゃないはず",
      "ずっと感じてた違和感",
      "みんなはどう思う？",
    ],
    engagement: [
      "ぶっちゃけどっち派？",
      "これ共感してくれる人いる？",
      "DM殺到してた質問に答えます",
      "フォロワーさんに聞きたい！",
    ],
    anticipation: [
      "実はずっと準備してたことがあって...",
      "もうすぐお知らせできそう",
      `${config.productName}の裏側チラ見せ`,
      "カウントダウン始めちゃう",
    ],
    launch: [
      `ついに解禁！${config.productName}`,
      "待ってくれてた方、お待たせしました！",
      "今日この瞬間を待ってた",
      "詳細はこちら →",
    ],
    urgency: [
      "残りわずか！",
      "締切まであと少し",
      "まだ迷ってる人へ",
      "この機会を逃さないで",
    ],
    close: [
      "たくさんのご参加ありがとう！",
      "最終案内です",
      "本日で締め切りです",
    ],
  };

  const options = headlines[phase];
  return options[(dayIndex + slideIndex) % options.length];
}

function generateBodyForPhase(
  phase: LaunchPhase,
  dayIndex: number,
  slideIndex: number,
  config: GenerationConfig
): string {
  const bodies: Record<LaunchPhase, string[]> = {
    pre_launch: [
      `${config.targetAudience}の皆さんに向けて、ずっと温めてたプロジェクトがあるんだけど...`,
      "最近のストーリーズ見てくれてる人なら気づいてるかも。何か大きなことが動き出してます。",
    ],
    awareness: [
      `${config.targetAudience}なら絶対わかってくれると思うんだけど、${config.productDescription}って大事だよね。`,
      "私自身もずっとこの問題に向き合ってきて、やっと答えが見えてきた気がする。",
    ],
    engagement: [
      "アンケートの結果がすごいことに！みんなやっぱり同じこと思ってたんだね。",
      "DMで質問してくれた方、ありがとう！一つずつ答えていくね。",
    ],
    anticipation: [
      `${config.productName}、実はもう形になりつつあります。自分でも使ってみて、これはヤバいと思った。`,
      "チラ見せしちゃうとね...もう少しだけ待ってて！",
    ],
    launch: [
      `お待たせしました！${config.productName}、本日リリースです！\n\n${config.productDescription}\n\n詳しくはハイライトをチェック！`,
      `${config.productName}に込めた想いを語らせてください。${config.targetAudience}の皆さんの人生を変える自信があります。`,
    ],
    urgency: [
      `${config.productName}の受付、残り枠わずかです。迷ってる方は今すぐ！`,
      "明日には締め切っちゃうかも。後悔しないでね！",
    ],
    close: [
      `${config.productName}、たくさんの方にお申し込みいただきました！本当にありがとうございます。`,
      "これで一旦締め切ります。参加してくれた皆さん、一緒に頑張ろうね！",
    ],
  };

  const options = bodies[phase];
  return options[(dayIndex + slideIndex) % options.length];
}

function buildReferenceLookup(images: ReferenceImageGenerationInput[]) {
  const byDate = new Map<string, ReferenceImageGenerationInput[]>();
  for (const img of images) {
    const list = byDate.get(img.storyDateKey) || [];
    list.push(img);
    byDate.set(img.storyDateKey, list);
  }
  for (const [, list] of byDate) {
    list.sort((a, b) => a.orderInDay - b.orderInDay);
  }
  const sortedDates = [...byDate.keys()].sort();
  return { byDate, sortedDates };
}

function pickReferenceForSlot(
  dayIndex: number,
  slideIndex: number,
  lookup: ReturnType<typeof buildReferenceLookup>
): ReferenceImageGenerationInput | null {
  const { byDate, sortedDates } = lookup;
  if (sortedDates.length === 0) return null;

  const dateKey = sortedDates[dayIndex % sortedDates.length];
  const list = byDate.get(dateKey);
  if (!list?.length) return null;

  const oneBased = slideIndex + 1;
  const exact = list.find((i) => i.orderInDay === oneBased);
  if (exact) return exact;
  if (list[slideIndex]) return list[slideIndex];
  return list[slideIndex % list.length];
}

function contrastTextForBackground(hex: string): string {
  const raw = hex.replace("#", "");
  if (raw.length !== 6) return "#ffffff";
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55 ? "#111111" : "#ffffff";
}

function applyStoryPlanEntry(
  slide: StorySlide,
  plan: StoryPlan | undefined,
  day: number,
  s: number
): StorySlide {
  if (!plan?.entries?.length) return slide;
  const override = plan.entries.find(
    (e) => e.dayIndex === day && e.slideIndex === s
  );
  if (!override) return slide;
  const next = { ...slide, content: { ...slide.content } };
  if (override.headline !== undefined && override.headline !== "") {
    next.content.headline = override.headline;
  }
  if (override.bodyText !== undefined && override.bodyText !== "") {
    next.content.bodyText = override.bodyText;
  }
  return next;
}

export function generateSlides(
  config: GenerationConfig,
  options?: {
    referenceImages?: ReferenceImageGenerationInput[];
    storyPlan?: StoryPlan;
    accountProfile?: AccountProfile | null;
    /** フェーズごとの背景画像 URL（Gemini/Imagen 等）。スロットはモジュロで割当 */
    phaseBackgroundUrls?: Partial<Record<LaunchPhase, string[]>>;
  }
): StorySlide[] {
  const slides: StorySlide[] = [];
  const colors = ["#6366f1", "#ec4899", "#8b5cf6", "#f59e0b", "#ef4444", "#059669"];
  const refList = options?.referenceImages ?? [];
  const lookup = buildReferenceLookup(refList);
  const storyPlan = options?.storyPlan;
  const accountProfile = options?.accountProfile ?? null;
  const phaseBg = options?.phaseBackgroundUrls ?? {};
  const slidesPerDayByDay = resolveSlidesPerDayByDay(config, storyPlan);
  const accountPrimaryBg = accountProfile
    ? resolveAccountPrimaryBackgroundColor(accountProfile)
    : null;
  const accountTextColor = accountPrimaryBg
    ? contrastTextForBackground(accountPrimaryBg)
    : null;

  for (let day = 0; day < config.totalDays; day++) {
    const phase = getPhaseForDay(day, config.totalDays);
    const template = PHASE_TEMPLATES[phase];
    const slidesThisDay = slidesPerDayByDay[day] ?? 1;

    for (let s = 0; s < slidesThisDay; s++) {
      const typeIndex = s % template.types.length;
      const slideType = template.types[typeIndex];
      const color = colors[(day + s) % colors.length];

      const ref = pickReferenceForSlot(day, s, lookup);

      const headline = generateHeadlineForPhase(phase, day, s, config);
      let bodyText = generateBodyForPhase(phase, day, s, config);

      if (ref?.visionSummary) {
        const hint =
          ref.visionSummary.length > 200
            ? `${ref.visionSummary.slice(0, 200)}…`
            : ref.visionSummary;
        bodyText += `\n\n（参考スライド「${ref.fileName}」の内容・雰囲気）\n${hint}`;
      }

      const bgFromRef = ref?.dominantColors?.[0];

      const pool = phaseBg[phase];
      const phaseBgUrl =
        pool?.length && !ref
          ? pool[(day + s) % pool.length]
          : undefined;

      const useAccountBrand = Boolean(
        accountProfile && !ref && !phaseBgUrl
      );
      const backgroundColor =
        bgFromRef ||
        (useAccountBrand && accountPrimaryBg ? accountPrimaryBg : color);
      const textColor = ref
        ? contrastTextForBackground(backgroundColor)
        : phaseBgUrl
          ? "#ffffff"
          : useAccountBrand && accountTextColor
            ? accountTextColor
            : "#ffffff";

      const slide: StorySlide = {
        id: uuidv4(),
        dayIndex: day,
        slideIndex: s,
        type: slideType,
        content: {
          headline,
          bodyText,
          ...(slideType === "cta" && {
            ctaText: day < config.totalDays * 0.8 ? "もっと知る →" : "今すぐ申し込む →",
            ctaUrl: "#",
          }),
          ...(slideType === "poll" && {
            pollOptions: ["めっちゃわかる！", "気になる！"],
          }),
          ...(slideType === "question" && {
            questionText: "みんなはどう思う？教えて！",
          }),
          ...(slideType === "countdown" && {
            headline: `あと${Math.max(1, config.totalDays - day)}日`,
          }),
          ...(ref && {
            backgroundImageUrl: ref.objectUrl,
            referenceImageAssetId: ref.assetId,
            sourceStoryFileName: ref.fileName,
          }),
          ...(phaseBgUrl && !ref ? { backgroundImageUrl: phaseBgUrl } : {}),
        },
        style: {
          backgroundColor,
          textColor,
          fontFamily: "Noto Sans JP",
          fontSize: slideType === "cta" ? "large" : "medium",
          textAlign: "center",
          overlay:
            ref || phaseBgUrl ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.3)",
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const insertImage = config.insertImages?.find(
        (img) => img.dayIndex === day && img.slideIndex === s
      );
      if (insertImage) {
        slide.content.backgroundImageUrl = insertImage.imageUrl;
        slide.style.overlay = "rgba(0,0,0,0.35)";
        slide.style.backgroundGradient = undefined;
      }

      slides.push(applyStoryPlanEntry(slide, storyPlan, day, s));
    }
  }

  return slides;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const i = dataUrl.indexOf(",");
      resolve(i >= 0 ? dataUrl.slice(i + 1) : dataUrl);
    };
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

/** Instagram ストーリーズ参考画像を Gemini で読み取り、要約テキストを返す */
export async function analyzeStoryImageWithGemini(
  blob: Blob,
  apiKey: string
): Promise<string> {
  const base64 = await blobToBase64(blob);
  const mimeType =
    blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64,
                },
              },
              {
                text: `この画像はInstagramの「ストーリーズ」に投稿されていた参考スライドです。日本語で次を簡潔にまとめてください（合計280文字以内）。
・レイアウト・配色・文字の印象
・写真・イラスト・テキストの比率
・CTAや誘導の有無
・トーン（カジュアル／高級感／教育系など）`,
              },
            ],
          },
        ],
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(errText || `Gemini API エラー (${response.status})`);
  }

  const data = await response.json();
  const text: string =
    data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
  return text || "（分析結果を取得できませんでした）";
}

export function analyzeReferenceData(content: string): ReferenceAnalysis {
  const phrases = content
    .split(/[。！？\n]/)
    .filter((s) => s.trim().length > 5 && s.trim().length < 50)
    .slice(0, 10);

  const hasCTA =
    content.includes("リンク") ||
    content.includes("申し込み") ||
    content.includes("DMして");
  const hasCountdown =
    content.includes("あと") ||
    content.includes("残り") ||
    content.includes("カウントダウン");
  const hasPoll =
    content.includes("アンケート") ||
    content.includes("どっち") ||
    content.includes("投票");

  return {
    flowPattern: hasCTA
      ? "認知→共感→期待→ローンチ→CTA"
      : "認知→共感→教育→ローンチ",
    phrases,
    designPatterns: [
      "テキストオーバーレイ",
      "グラデーション背景",
      ...(hasCountdown ? ["カウントダウンスタンプ"] : []),
      ...(hasPoll ? ["アンケートスタンプ"] : []),
    ],
    ctaPatterns: hasCTA
      ? ["スワイプアップ", "DMでキーワード送信", "ハイライト誘導"]
      : ["ストーリーズ誘導", "プロフィールリンク"],
    summary: `${phrases.length}個の特徴的なフレーズを検出。${
      hasCTA ? "CTA" : "エンゲージメント"
    }重視のフローパターン。`,
  };
}

const DEFAULT_COLORS = ["#6366f1", "#ec4899", "#f59e0b"] as const;

type GeminiAccountAnalysisShape = {
  colorPalette?: string[];
  atmosphere?: string;
  textDensity?: string;
  worldView?: string;
  samplePosts?: string[];
};

function normalizeHexColor(s: string): string | null {
  const t = s.trim();
  const m = t.match(/^#([0-9a-fA-F]{6})$/);
  return m ? `#${m[1].toLowerCase()}` : null;
}

function parseGeminiAccountJson(text: string): GeminiAccountAnalysisShape | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as GeminiAccountAnalysisShape;
  } catch {
    return null;
  }
}

function buildDescriptionFromInstagram(
  payload: InstagramPublicProfilePayload,
  userNotes: string
): string {
  const chunks = [payload.biography.trim(), userNotes.trim()].filter(Boolean);
  return chunks.join("\n\n") || "（プロフィール文なし）";
}

function accountProfileFallbackFromPayload(
  payload: InstagramPublicProfilePayload,
  userNotes: string,
  reason: string
): AccountProfile {
  const username = `@${payload.username.replace(/^@/, "")}`;
  return {
    id: uuidv4(),
    username,
    description: buildDescriptionFromInstagram(payload, userNotes),
    colorPalette: [...DEFAULT_COLORS],
    atmosphere: "要手動調整（AI分析に失敗）",
    textDensity: "medium",
    worldView: `${reason}\n\n@${payload.username} — ${payload.biography || "プロフィール文なし"}`,
    samplePosts: payload.posts
      .map((p) => p.caption)
      .filter((c) => c.length > 0)
      .slice(0, 5),
    analyzedAt: new Date().toISOString(),
  };
}

/**
 * Instagram 取得結果と投稿画像を Gemini で解釈し、AccountProfile を生成する。
 */
export async function analyzeInstagramProfileWithGemini(
  payload: InstagramPublicProfilePayload,
  userNotes: string,
  apiKey: string
): Promise<AccountProfile> {
  const username = `@${payload.username.replace(/^@/, "")}`;
  const description = buildDescriptionFromInstagram(payload, userNotes);

  const captionBlock = payload.posts
    .map((p, i) => `投稿${i + 1}: ${p.caption || "（キャプションなし）"}`)
    .join("\n");

  const introText = `あなたはInstagramマーケティングの専門家です。以下は Instagram Graph API の Business Discovery（公式）で取得した、指定ユーザー名の公開プロアカウントの情報です。

【ユーザー名】${username}
【表示名】${payload.fullName || "（なし）"}
【プロフィール文】
${payload.biography || "（なし）"}
${payload.followerCount != null ? `【フォロワー数（参考）】${payload.followerCount}` : ""}

【最近の投稿キャプション】
${captionBlock || "（キャプションなし）"}

${userNotes.trim() ? `【ユーザーが追記したメモ】\n${userNotes.trim()}` : ""}

添付画像は取得できた範囲の投稿サムネイルです。レイアウト・配色・写真と文字の比率・雰囲気を踏まえて分析してください。

次のキーだけを持つJSONオブジェクト1つだけを出力してください（日本語で値を埋めること。マークダウンやコードフェンスは使わないこと）:
- colorPalette: 文字列の配列でちょうど3要素。アカウントのビジュアルに合うHEX色（例 "#6366f1"）
- atmosphere: 短い1フレーズ。ビジュアルの雰囲気・トーンに加え、背景写真として想起しやすい空間のムード（例: 木と蒸気の温かいサウナ空間、明るいキッチン、海辺の開放感）をひと続きの短い表現で含める
- textDensity: 次のいずれかの文字列のみ: "light", "medium", "heavy"
- worldView: 2〜5文で、ブランドの世界観・よく扱う具体トピック・フォロワーとの関係性に加え、発信ジャンルに合う具体的な場所・空間のイメージ（例: サウナ・スパ施設の内観、カフェ、旅先の風景、ジム）を必ず含める。ストーリー背景用の実写風写真を想像できる情報にすること
- samplePosts: 文字列の配列、最大5件。典型的な投稿内容・デザインのパターンを短く要約`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parts: any[] = [{ text: introText }];

  let imageCount = 0;
  const maxImages = 8;
  for (const p of payload.posts) {
    if (p.imageBase64 && p.mimeType && imageCount < maxImages) {
      parts.push({
        inline_data: {
          mime_type: p.mimeType,
          data: p.imageBase64,
        },
      });
      imageCount++;
    }
  }

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 2048,
          },
        }),
      }
    );
  } catch {
    return accountProfileFallbackFromPayload(
      payload,
      userNotes,
      "ネットワークエラーにより Gemini に接続できませんでした。"
    );
  }

  if (!response.ok) {
    const errText = await response.text();
    return accountProfileFallbackFromPayload(
      payload,
      userNotes,
      `Gemini API エラー: ${errText.slice(0, 200) || response.status}`
    );
  }

  const data = await response.json();
  const rawText: string =
    data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? "";
  const parsed = parseGeminiAccountJson(rawText);

  if (!parsed) {
    return accountProfileFallbackFromPayload(
      payload,
      userNotes,
      "AIの応答を解析できませんでした。設定のAPIキーとモデル利用制限を確認してください。"
    );
  }

  const hexes = (parsed.colorPalette ?? [])
    .map((c) => normalizeHexColor(String(c)))
    .filter((c): c is string => Boolean(c));
  const colorPalette =
    hexes.length >= 3
      ? hexes.slice(0, 3)
      : [
          ...hexes,
          ...DEFAULT_COLORS.filter((c) => !hexes.includes(c)),
        ].slice(0, 3);

  const td = parsed.textDensity?.toLowerCase();
  const textDensity: AccountProfile["textDensity"] =
    td === "light" || td === "heavy" ? td : "medium";

  const samplePosts = Array.isArray(parsed.samplePosts)
    ? parsed.samplePosts.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
    : [];

  return {
    id: uuidv4(),
    username,
    description,
    colorPalette,
    atmosphere:
      (parsed.atmosphere && String(parsed.atmosphere).trim()) ||
      "ナチュラル＆親しみやすい",
    textDensity,
    worldView:
      (parsed.worldView && String(parsed.worldView).trim()) ||
      `${username}の世界観: ${description}`,
    samplePosts,
    analyzedAt: new Date().toISOString(),
  };
}

export async function aiEditSlide(
  slide: StorySlide,
  instruction: string,
  apiKey?: string
): Promise<StorySlide> {
  if (apiKey) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `あなたはInstagramストーリーのコピーライターです。
以下のストーリースライドの内容を、指示に従って修正してください。

現在の内容:
- 見出し: ${slide.content.headline || "なし"}
- 本文: ${slide.content.bodyText || "なし"}
- CTAテキスト: ${slide.content.ctaText || "なし"}

指示: ${instruction}

JSON形式で返してください:
{"headline": "修正後の見出し", "bodyText": "修正後の本文", "ctaText": "修正後のCTA"}`,
                  },
                ],
              },
            ],
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const text =
          data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          const headline =
            parsed.headline || slide.content.headline;
          const bodyText =
            parsed.bodyText || slide.content.bodyText;
          const ctaText = parsed.ctaText || slide.content.ctaText;
          const layers = slide.content.editorTextLayers;
          let editorTextLayers = layers;
          if (layers?.length === 1) {
            const combined = [headline, bodyText]
              .map((s: string | undefined) => String(s ?? "").trim())
              .filter(Boolean)
              .join("\n\n");
            editorTextLayers = [
              { ...layers[0], text: combined || layers[0].text },
            ];
          }
          return {
            ...slide,
            content: {
              ...slide.content,
              headline,
              bodyText,
              ctaText,
              ...(editorTextLayers ? { editorTextLayers } : {}),
            },
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Gemini API failure - fall through to local edit
    }
  }

  return applyLocalEdit(slide, instruction);
}

function applyLocalEdit(
  slide: StorySlide,
  instruction: string
): StorySlide {
  const updated = { ...slide, content: { ...slide.content } };
  const lower = instruction.toLowerCase();

  if (lower.includes("女性") || lower.includes("フェミニン")) {
    updated.style = {
      ...updated.style,
      backgroundColor: "#ec4899",
      textColor: "#ffffff",
    };
    if (updated.content.headline) {
      updated.content.headline = updated.content.headline
        .replace("ヤバい", "素敵")
        .replace("すごい", "魅力的な");
    }
  }

  if (lower.includes("高級") || lower.includes("プレミアム")) {
    updated.style = {
      ...updated.style,
      backgroundColor: "#1a1a2e",
      textColor: "#d4af37",
    };
  }

  if (lower.includes("売り込み") && lower.includes("弱")) {
    if (updated.content.bodyText) {
      updated.content.bodyText = updated.content.bodyText
        .replace("今すぐ", "よかったら")
        .replace("必ず", "もし興味があれば")
        .replace("絶対", "");
    }
    if (updated.content.ctaText) {
      updated.content.ctaText = updated.content.ctaText
        .replace("今すぐ申し込む", "詳しく見てみる")
        .replace("→", "");
    }
  }

  if (lower.includes("カジュアル") || lower.includes("親しみ")) {
    if (updated.content.bodyText) {
      updated.content.bodyText = updated.content.bodyText
        .replace("です。", "だよ。")
        .replace("ます。", "るよ。")
        .replace("ください", "してね");
    }
  }

  updated.updatedAt = new Date().toISOString();
  return updated;
}
