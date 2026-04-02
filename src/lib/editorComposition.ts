import { v4 as uuidv4 } from "uuid";
import type {
  EditorShapeLayer,
  EditorTextLayer,
  SlideEditorImageLayer,
  StorySlide,
  StoryStyle,
} from "@/types";
import {
  DEFAULT_TEXT_BLOCK_RECT,
  normalizeTextBlockRect,
} from "@/lib/textBlockRect";

const LEGACY_TEXT_ID = "text";

export const DEFAULT_EDITOR_SHAPE_RECT = {
  x: 0.15,
  y: 0.42,
  w: 0.7,
  h: 0.12,
} as const;

export function storyFontPresetToDesignPx(
  fontSize: StoryStyle["fontSize"]
): number {
  switch (fontSize) {
    case "small":
      return 40;
    case "large":
      return 72;
    default:
      return 56;
  }
}

export function createDefaultEditorTextLayer(
  style: StoryStyle,
  rect?: import("@/types").TextBlockRect
): EditorTextLayer {
  const r = rect ? normalizeTextBlockRect(rect) : { ...DEFAULT_TEXT_BLOCK_RECT };
  return {
    id: uuidv4(),
    rect: r,
    text: "",
    fontFamily: style.fontFamily,
    fontSizePx: storyFontPresetToDesignPx(style.fontSize),
    fontWeight: 600,
    textAlign: style.textAlign,
    color: style.textColor,
    lineHeight: 1.35,
    letterSpacing: 0,
  };
}

export function headlineBodyToSingleText(
  headline?: string,
  body?: string
): string {
  const h = headline?.trim() ?? "";
  const b = body?.trim() ?? "";
  if (h && b) return `${h}\n\n${b}`;
  return h || b;
}

/** スライドから編集用のテキストレイヤー配列を得る（未設定なら見出し／本文から1枚生成） */
export function getEditorTextLayersForSlide(slide: StorySlide): EditorTextLayer[] {
  if (slide.type !== "text") return [];
  const existing = slide.content.editorTextLayers;
  if (existing?.length) {
    return existing.map((l) => ({ ...l, rect: normalizeTextBlockRect(l.rect) }));
  }
  const text = headlineBodyToSingleText(
    slide.content.headline,
    slide.content.bodyText
  );
  const layer = createDefaultEditorTextLayer(
    slide.style,
    slide.style.textBlockRect
  );
  layer.text = text || "テキスト";
  return [layer];
}

export function getEditorShapeLayersForSlide(slide: StorySlide): EditorShapeLayer[] {
  const s = slide.content.editorShapeLayers;
  if (!s?.length) return [];
  return s.map((l) => ({
    ...l,
    rect: normalizeTextBlockRect(l.rect),
  }));
}

export function syncHeadlineBodyFromTextLayers(
  layers: EditorTextLayer[]
): { headline?: string; bodyText?: string } {
  if (!layers.length) return {};
  const first = layers[0].text;
  const nl = first.indexOf("\n");
  const headline =
    nl >= 0 ? first.slice(0, nl).trim() : first.trim() || undefined;
  const firstRest = nl >= 0 ? first.slice(nl + 1).trim() : "";
  const rest = layers
    .slice(1)
    .map((l) => l.text.trim())
    .filter(Boolean);
  const bodyParts = [firstRest, ...rest].filter(Boolean);
  const bodyText = bodyParts.length ? bodyParts.join("\n\n") : undefined;
  return { headline, bodyText };
}

export function replaceLegacyTextId(
  order: string[],
  firstTextLayerId: string | undefined
): string[] {
  if (!firstTextLayerId) return order;
  return order.map((id) => (id === LEGACY_TEXT_ID ? firstTextLayerId : id));
}

export function createDefaultShapeLayer(): EditorShapeLayer {
  return {
    id: uuidv4(),
    rect: normalizeTextBlockRect({ ...DEFAULT_EDITOR_SHAPE_RECT }),
    shapeType: "rect",
    fill: "rgba(255,255,255,0.18)",
    stroke: "rgba(255,255,255,0.35)",
    strokeWidth: 1,
    borderRadius: 8,
  };
}

export function duplicateTextLayer(layer: EditorTextLayer): EditorTextLayer {
  return {
    ...layer,
    id: uuidv4(),
    rect: normalizeTextBlockRect({
      x: Math.min(0.92, layer.rect.x + 0.02),
      y: Math.min(0.92, layer.rect.y + 0.02),
      w: layer.rect.w,
      h: layer.rect.h,
    }),
  };
}

export function duplicateShapeLayer(layer: EditorShapeLayer): EditorShapeLayer {
  return {
    ...layer,
    id: uuidv4(),
    rect: normalizeTextBlockRect({
      x: Math.min(0.92, layer.rect.x + 0.02),
      y: Math.min(0.92, layer.rect.y + 0.02),
      w: layer.rect.w,
      h: layer.rect.h,
    }),
  };
}

export function allCanvasLayerIds(
  images: SlideEditorImageLayer[],
  shapes: EditorShapeLayer[],
  texts: EditorTextLayer[]
): Set<string> {
  return new Set([
    ...images.map((l) => l.id),
    ...shapes.map((l) => l.id),
    ...texts.map((l) => l.id),
  ]);
}

export function defaultCanvasLayerOrder(
  images: SlideEditorImageLayer[],
  shapes: EditorShapeLayer[],
  texts: EditorTextLayer[]
): string[] {
  return [
    ...images.map((l) => l.id),
    ...shapes.map((l) => l.id),
    ...texts.map((l) => l.id),
  ];
}

export function normalizeCanvasLayerOrder(
  images: SlideEditorImageLayer[],
  texts: EditorTextLayer[],
  shapes: EditorShapeLayer[],
  order: string[] | undefined
): string[] {
  const ids = allCanvasLayerIds(images, shapes, texts);
  const firstTextId = texts[0]?.id;
  const baseRaw =
    order?.length && order.some((id) => ids.has(id) || id === LEGACY_TEXT_ID)
      ? [...order]
      : defaultCanvasLayerOrder(images, shapes, texts);
  const base = replaceLegacyTextId(baseRaw, firstTextId);
  const filtered = base.filter((id) => ids.has(id));
  const dedup: string[] = [];
  const seen = new Set<string>();
  for (const id of filtered) {
    if (!ids.has(id) || seen.has(id)) continue;
    seen.add(id);
    dedup.push(id);
  }
  for (const id of ids) {
    if (!dedup.includes(id)) dedup.push(id);
  }
  return dedup;
}
