import type { TextBlockRect } from "@/types";

/** 従来の canvas 出力に近い初期矩形（左右約 8% 余白） */
export const DEFAULT_TEXT_BLOCK_RECT: TextBlockRect = {
  x: 0.067,
  y: 0.14,
  w: 0.866,
  h: 0.52,
};

/** 編集タブで新規挿入する画像の初期枠 */
export const DEFAULT_EDITOR_IMAGE_RECT: TextBlockRect = {
  x: 0.1,
  y: 0.3,
  w: 0.8,
  h: 0.38,
};

const MIN_W = 0.12;
const MIN_H = 0.08;

export function normalizeTextBlockRect(
  r: TextBlockRect | undefined
): TextBlockRect {
  if (!r) return { ...DEFAULT_TEXT_BLOCK_RECT };
  return clampTextBlockRect(r);
}

export function clampTextBlockRect(r: TextBlockRect): TextBlockRect {
  let w = Math.max(MIN_W, Math.min(1, r.w));
  let h = Math.max(MIN_H, Math.min(1, r.h));
  let x = Math.max(0, Math.min(1 - w, r.x));
  let y = Math.max(0, Math.min(1 - h, r.y));
  if (x + w > 1) w = 1 - x;
  if (y + h > 1) h = 1 - y;
  return { x, y, w, h };
}
