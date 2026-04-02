import type {
  EditorShapeLayer,
  EditorTextLayer,
  SlideEditorImageLayer,
  SlideEditorLayerId,
} from "@/types";
import {
  defaultCanvasLayerOrder,
  normalizeCanvasLayerOrder,
} from "@/lib/editorComposition";

const LEGACY_TEXT_TOKEN = "text";

/** 画像のみ＋従来の "text" トークン用（既存データ互換） */
export function defaultEditorLayerOrder(
  layers: Pick<SlideEditorImageLayer, "id">[]
): SlideEditorLayerId[] {
  if (layers.length === 0) return [LEGACY_TEXT_TOKEN];
  return [...layers.map((l) => l.id), LEGACY_TEXT_TOKEN];
}

/** 画像のみ＋ "text" トークン用（既存データ互換） */
export function normalizeEditorLayerOrder(
  layers: SlideEditorImageLayer[],
  order: SlideEditorLayerId[] | undefined
): SlideEditorLayerId[] {
  const ids = new Set(layers.map((l) => l.id));
  const base = order?.length ? [...order] : defaultEditorLayerOrder(layers);
  const filtered = base.filter(
    (id) => id === LEGACY_TEXT_TOKEN || ids.has(id)
  );
  for (const id of ids) {
    if (!filtered.includes(id)) filtered.splice(filtered.length - 1, 0, id);
  }
  if (!filtered.includes(LEGACY_TEXT_TOKEN)) filtered.push(LEGACY_TEXT_TOKEN);
  const seen = new Set<SlideEditorLayerId>();
  const dedup: SlideEditorLayerId[] = [];
  for (const id of filtered) {
    if (seen.has(id)) continue;
    seen.add(id);
    dedup.push(id);
  }
  for (const id of ids) {
    if (!dedup.includes(id)) dedup.splice(dedup.length - 1, 0, id);
  }
  if (!dedup.includes(LEGACY_TEXT_TOKEN)) dedup.push(LEGACY_TEXT_TOKEN);
  return dedup;
}

export function normalizeFullEditorLayerOrder(
  imageLayers: SlideEditorImageLayer[],
  textLayers: EditorTextLayer[],
  shapeLayers: EditorShapeLayer[],
  order: string[] | undefined
): string[] {
  return normalizeCanvasLayerOrder(imageLayers, textLayers, shapeLayers, order);
}

export function persistEditorImageLayers(
  layers: SlideEditorImageLayer[] | undefined
): SlideEditorImageLayer[] | undefined {
  if (layers == null) return undefined;
  if (layers.length === 0) return undefined;
  return layers.map(
    ({
      id,
      assetId,
      rect,
      opacity,
      rotationDeg,
      brightness,
      contrast,
      saturation,
    }) => ({
      id,
      assetId,
      rect,
      ...(opacity != null && opacity !== 1 ? { opacity } : {}),
      ...(rotationDeg != null && rotationDeg !== 0 ? { rotationDeg } : {}),
      ...(brightness != null && brightness !== 100 ? { brightness } : {}),
      ...(contrast != null && contrast !== 100 ? { contrast } : {}),
      ...(saturation != null && saturation !== 100 ? { saturation } : {}),
    })
  );
}

export function moveLayerForward(
  order: SlideEditorLayerId[],
  id: SlideEditorLayerId
): SlideEditorLayerId[] {
  const i = order.indexOf(id);
  if (i < 0 || i >= order.length - 1) return order;
  const next = [...order];
  [next[i], next[i + 1]] = [next[i + 1], next[i]];
  return next;
}

export function moveLayerBackward(
  order: SlideEditorLayerId[],
  id: SlideEditorLayerId
): SlideEditorLayerId[] {
  const i = order.indexOf(id);
  if (i <= 0) return order;
  const next = [...order];
  [next[i], next[i - 1]] = [next[i - 1], next[i]];
  return next;
}

export { defaultCanvasLayerOrder };
