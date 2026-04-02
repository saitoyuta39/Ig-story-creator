import type { AccountProfile, LaunchPhase } from "@/types";
import { ALL_LAUNCH_PHASES, PHASE_LABELS } from "@/types";

export type GeminiBgProgress = (message: string) => void;

function base64ToBlob(base64: string, mimeType: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

/**
 * 指定フェーズ 1 つについて Imagen で背景を生成し、blob: URL の配列にする。
 */
export async function fetchSinglePhaseBackgroundBlobUrls(
  profile: AccountProfile,
  phase: LaunchPhase,
  options?: {
    sampleCount?: number;
  }
): Promise<string[]> {
  const sampleCount = Math.min(
    4,
    Math.max(1, options?.sampleCount ?? 2)
  );
  const res = await fetch("/api/gemini/story-backgrounds", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      accountProfile: profile,
      phase,
      sampleCount,
    }),
  });

  const data = (await res.json()) as {
    images?: string[];
    mimeType?: string;
    error?: string;
  };

  if (!res.ok || data.error) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }

  const mime = data.mimeType?.startsWith("image/") ? data.mimeType : "image/png";
  const b64List = Array.isArray(data.images) ? data.images : [];
  const urls: string[] = [];
  for (const b64 of b64List) {
    if (typeof b64 !== "string" || !b64.length) continue;
    const blob = base64ToBlob(b64, mime);
    urls.push(URL.createObjectURL(blob));
  }
  return urls;
}

/**
 * フェーズごとに Imagen（Gemini API）で背景を生成し、blob: URL の配列にする。
 */
export async function fetchPhaseBackgroundBlobUrls(
  profile: AccountProfile,
  options?: {
    onProgress?: GeminiBgProgress;
    sampleCountPerPhase?: number;
  }
): Promise<Partial<Record<LaunchPhase, string[]>>> {
  const sampleCount = Math.min(
    4,
    Math.max(1, options?.sampleCountPerPhase ?? 2)
  );
  const out: Partial<Record<LaunchPhase, string[]>> = {};

  for (const phase of ALL_LAUNCH_PHASES) {
    options?.onProgress?.(
      `AI 背景を生成しています… ${PHASE_LABELS[phase]}`
    );
    const urls = await fetchSinglePhaseBackgroundBlobUrls(profile, phase, {
      sampleCount,
    });
    if (urls.length > 0) {
      out[phase] = urls;
    }
  }

  return out;
}

/** blob URL から Blob を復元して IndexedDB 用に保存する */
export async function blobUrlsToPhaseBlobs(
  urlsByPhase: Partial<Record<LaunchPhase, string[]>>
): Promise<Partial<Record<LaunchPhase, Blob[]>>> {
  const out: Partial<Record<LaunchPhase, Blob[]>> = {};
  for (const phase of ALL_LAUNCH_PHASES) {
    const urls = urlsByPhase[phase];
    if (!urls?.length) continue;
    const blobs: Blob[] = [];
    for (const u of urls) {
      try {
        const r = await fetch(u);
        blobs.push(await r.blob());
      } catch {
        /* skip */
      }
    }
    if (blobs.length) out[phase] = blobs;
  }
  return out;
}
