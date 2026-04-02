/**
 * 想定ファイル名: YYYYMMDD-順番.拡張子
 * 例: 20260301-1.jpg（2026年3月1日のストーリーズ1枚目）
 */
export type ParsedStoryFilename =
  | { ok: true; storyDateKey: string; orderInDay: number; baseName: string }
  | { ok: false; reason: string; baseName: string };

export function parseStoryFilename(fileName: string): ParsedStoryFilename {
  const base = fileName.replace(/^.*[/\\]/, "").replace(/\.[^.]+$/i, "");

  const m = base.match(/^(\d{8})-(\d+)$/);
  if (!m) {
    return {
      ok: false,
      baseName: base,
      reason:
        "ファイル名は「YYYYMMDD-その日の順番」にしてください（例: 20260301-1.jpg）",
    };
  }

  const storyDateKey = m[1];
  const orderInDay = parseInt(m[2], 10);
  if (orderInDay < 1 || orderInDay > 999) {
    return {
      ok: false,
      baseName: base,
      reason: "順番は 1〜999 の整数にしてください",
    };
  }

  const y = parseInt(storyDateKey.slice(0, 4), 10);
  const mo = parseInt(storyDateKey.slice(4, 6), 10);
  const d = parseInt(storyDateKey.slice(6, 8), 10);
  const dt = new Date(y, mo - 1, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== mo - 1 ||
    dt.getDate() !== d
  ) {
    return {
      ok: false,
      baseName: base,
      reason: "日付（YYYYMMDD）がカレンダー上無効です",
    };
  }

  return { ok: true, storyDateKey, orderInDay, baseName: base };
}

export function formatStoryDateLabel(storyDateKey: string): string {
  if (storyDateKey.length !== 8) return storyDateKey;
  const y = storyDateKey.slice(0, 4);
  const m = storyDateKey.slice(4, 6);
  const d = storyDateKey.slice(6, 8);
  return `${y}/${m}/${d}`;
}
