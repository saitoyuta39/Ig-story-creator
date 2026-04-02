import type { AccountProfile, LaunchPhase } from "@/types";
import { ALL_LAUNCH_PHASES, PHASE_LABELS } from "@/types";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const IMAGEN_MODELS = [
  "imagen-4.0-fast-generate-001",
  "imagen-4.0-generate-001",
] as const;

/** Energy, light, and pacing only—place and genre come from brand analysis in buildImagenPrompt. */
const PHASE_PROMPT_EN: Record<LaunchPhase, string> = {
  pre_launch:
    "Teaser energy: low-key lighting, quiet and understated, subtle sense of something ahead; restrained contrast and gentle bokeh.",
  awareness:
    "Bright, open, welcoming light; approachable contrast; inviting sense of depth in a real space.",
  engagement:
    "Livelier light and rhythm, playful highlights and reflections; energetic but still photorealistic.",
  anticipation:
    "Warm building highlights, rising intensity, stronger depth and forward pull in the environment.",
  launch:
    "Peak visual impact and celebratory mood. Generic unbranded environmental props allowed when they fit the brand; no branded packaging, no readable labels or legible text on objects.",
  urgency:
    "Strong contrast, directional light, time-pressured mood; must remain a coherent real location or landscape, not graphic abstraction.",
  close:
    "Calm closure: softer light, peaceful resolution, gentle elegant finish.",
};

const DESCRIPTION_PLACEHOLDER = "（プロフィール文なし）";
const MAX_DESCRIPTION_CHARS = 280;
const MAX_SAMPLE_POSTS_TOTAL_CHARS = 400;
const MAX_SAMPLE_POSTS_ITEMS = 5;

function buildSamplePostsSnippet(posts: string[]): string {
  const items = posts
    .slice(0, MAX_SAMPLE_POSTS_ITEMS)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!items.length) return "";
  let acc = "";
  for (const s of items) {
    const next = acc ? `${acc}; ${s}` : s;
    if (next.length > MAX_SAMPLE_POSTS_TOTAL_CHARS) break;
    acc = next;
  }
  return acc;
}

function buildImagenPrompt(phase: LaunchPhase, profile: AccountProfile): string {
  const palette = profile.colorPalette.slice(0, 5).join(", ");
  const mood = profile.atmosphere.trim().slice(0, 160);
  const world = profile.worldView.trim().slice(0, 280);
  const phaseLine = PHASE_PROMPT_EN[phase];
  const phaseJa = PHASE_LABELS[phase];

  const rawDesc = profile.description.trim();
  const descForPrompt =
    rawDesc && rawDesc !== DESCRIPTION_PLACEHOLDER
      ? rawDesc.slice(0, MAX_DESCRIPTION_CHARS)
      : "";
  const sampleSnippet = buildSamplePostsSnippet(profile.samplePosts ?? []);

  const parts: string[] = [
    `Photorealistic vertical photograph for an Instagram story (9:16). Real unoccupied environment or landscape: editorial interior, lifestyle location, or outdoor scene. Professional photography quality, natural soft light, shallow depth of field with gentle bokeh. No people, no human silhouettes.`,
    `Primary creative direction: interpret the analyzed brand atmosphere and context into a specific real place. Setting, materials, lighting, and overall mood must follow that analysis closely. Choose a real environment type that matches this account's content niche and publishing theme (e.g. wellness or sauna interior, cafe, travel landscape)—not a generic unrelated place. The launch phase line below only adjusts energy, contrast, lighting intensity, and pacing—not a different unrelated scene genre.`,
  ];

  if (descForPrompt) {
    parts.push(`Account bio and notes (theme cues): ${descForPrompt}.`);
  }

  if (sampleSnippet) {
    parts.push(
      `Typical post themes / subjects for visual context: ${sampleSnippet}.`
    );
  }

  if (mood) {
    parts.push(
      `Analyzed brand atmosphere (main guide for mood and place): ${mood}.`
    );
  } else {
    parts.push(
      `No atmosphere text was provided; use a neutral refined real interior or calm outdoor scene that harmonizes with the palette below.`
    );
  }

  if (world) {
    parts.push(`Brand context and worldview: ${world}.`);
  }

  parts.push(
    `Color palette from brand analysis—express through natural light, surfaces, reflections, and subtle environmental accents; never as flat abstract color blocks only: ${palette || "warm neutral tones"}.`,
    `Launch phase pacing (${phaseJa}): ${phaseLine}`,
    `Leave calmer or slightly softer regions for story text overlay; avoid extreme busy high-contrast clutter in the center.`,
    `No text, no letters, no numbers, no logos, no trademarks, no readable text on signs or packaging, no identifiable people, no faces.`
  );

  return parts.join(" ");
}

function extractBase64Images(json: unknown): string[] {
  if (!json || typeof json !== "object") return [];
  const root = json as Record<string, unknown>;
  const preds = root.predictions;
  const out: string[] = [];
  if (Array.isArray(preds)) {
    for (const p of preds) {
      if (!p || typeof p !== "object") continue;
      const o = p as Record<string, unknown>;
      let b64: string | undefined;
      if (typeof o.bytesBase64Encoded === "string") b64 = o.bytesBase64Encoded;
      else if (typeof o.bytes_base64_encoded === "string")
        b64 = o.bytes_base64_encoded;
      else if (o.image && typeof o.image === "object") {
        const im = (o.image as Record<string, unknown>).bytesBase64Encoded;
        if (typeof im === "string") b64 = im;
      }
      if (!b64 && typeof o.imageBytes === "string") b64 = o.imageBytes;
      if (b64) out.push(b64);
    }
  }
  const gen = root.generatedImages;
  if (Array.isArray(gen)) {
    for (const g of gen) {
      if (!g || typeof g !== "object") continue;
      const img = (g as Record<string, unknown>).image;
      if (img && typeof img === "object") {
        const ib = (img as Record<string, unknown>).imageBytes;
        if (typeof ib === "string") out.push(ib);
      }
    }
  }
  return out;
}

function isLaunchPhase(s: string): s is LaunchPhase {
  return (ALL_LAUNCH_PHASES as readonly string[]).includes(s);
}

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    accountProfile?: AccountProfile;
    phase?: string;
    sampleCount?: number;
  };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Gemini API キーがありません。サーバーの .env.local に GEMINI_API_KEY を設定してください。",
      },
      { status: 503 }
    );
  }

  const profile = body.accountProfile;
  if (!profile || typeof profile !== "object") {
    return NextResponse.json(
      { error: "accountProfile が必要です。" },
      { status: 400 }
    );
  }

  const phaseRaw = typeof body.phase === "string" ? body.phase : "";
  if (!isLaunchPhase(phaseRaw)) {
    return NextResponse.json(
      { error: "有効な phase（起動フェーズ）を指定してください。" },
      { status: 400 }
    );
  }

  const sampleCount = Math.min(
    4,
    Math.max(1, Math.floor(Number(body.sampleCount) || 2))
  );
  const prompt = buildImagenPrompt(phaseRaw, profile as AccountProfile);

  let lastErr = "";
  for (const model of IMAGEN_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          sampleCount,
          aspectRatio: "9:16",
          personGeneration: "dont_allow",
        },
      }),
    });

    const text = await res.text();
    if (!res.ok) {
      lastErr = text.slice(0, 400) || `HTTP ${res.status}`;
      continue;
    }

    let json: unknown;
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      lastErr = "Imagen の応答を JSON として解析できませんでした。";
      continue;
    }

    const images = extractBase64Images(json);
    if (images.length > 0) {
      return NextResponse.json({
        model,
        mimeType: "image/png",
        images,
      });
    }

    lastErr =
      (json && typeof json === "object" && "error" in json
        ? JSON.stringify((json as { error: unknown }).error)
        : null) || "画像データが応答に含まれませんでした。";
  }

  return NextResponse.json(
    {
      error: `Imagen 画像生成に失敗しました: ${lastErr}`,
    },
    { status: 502 }
  );
}
