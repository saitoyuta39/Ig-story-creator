import type { TextBlockRect } from "@/types";
import { clampTextBlockRect } from "@/lib/textBlockRect";

const SNAP = 0.02;
const SAFE = 0.05;

/** ドラッグ終了時にセンター・安全余白付近へ寄せる */
export function snapTextBlockRect(
  r: TextBlockRect,
  enabled: boolean
): TextBlockRect {
  if (!enabled) return clampTextBlockRect(r);
  let { x, y, w, h } = r;
  const cx = x + w / 2;
  const cy = y + h / 2;
  let nx = x;
  let ny = y;
  if (Math.abs(cx - 0.5) < SNAP) nx = 0.5 - w / 2;
  if (Math.abs(cy - 0.5) < SNAP) ny = 0.5 - h / 2;
  if (Math.abs(x - SAFE) < SNAP) nx = SAFE;
  if (Math.abs(x + w - (1 - SAFE)) < SNAP) nx = 1 - SAFE - w;
  return clampTextBlockRect({ x: nx, y: ny, w, h });
}

export const NUDGE = 0.008;
