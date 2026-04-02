import JSZip from "jszip";
import { saveAs } from "file-saver";
import type {
  EditorShapeLayer,
  EditorTextLayer,
  ExportConfig,
  LaunchProject,
  StorySlide,
  DayGroup,
  SlideEditorImageLayer,
} from "@/types";
import { getDayGroups } from "@/lib/store";
import { normalizeFullEditorLayerOrder } from "@/lib/editorLayers";
import { DEFAULT_TEXT_BLOCK_RECT } from "@/lib/textBlockRect";
import { storyFontPresetToDesignPx } from "@/lib/editorComposition";

const STORY_WIDTH = 1080;
const STORY_HEIGHT = 1920;

function canvasLinearGradientEndpoints(
  width: number,
  height: number,
  angleDeg: number
): { x0: number; y0: number; x1: number; y1: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = width / 2;
  const cy = height / 2;
  const R = Math.hypot(width, height) / 2 + 2;
  return {
    x0: cx - cos * R,
    y0: cy - sin * R,
    x1: cx + cos * R,
    y1: cy + sin * R,
  };
}

function fillSlideBackgroundOnCanvas(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide,
  width: number,
  height: number
): void {
  const g = slide.style.backgroundGradient;
  if (g?.stops?.length) {
    const { x0, y0, x1, y1 } = canvasLinearGradientEndpoints(
      width,
      height,
      g.angleDeg
    );
    const lg = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const s of g.stops) {
      lg.addColorStop(Math.min(1, Math.max(0, s.position)), s.color);
    }
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  ctx.fillStyle = slide.style.backgroundColor;
  ctx.fillRect(0, 0, width, height);
}

function sortedSlides(project: LaunchProject): StorySlide[] {
  return [...project.slides].sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return a.slideIndex - b.slideIndex;
  });
}

function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, "-").trim() || "project";
}

export function exportAsJSON(project: LaunchProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  saveAs(blob, `${sanitizeFilename(project.name)}.json`);
}

interface ZipManifest {
  id: string;
  name: string;
  description: string;
  startDate: string;
  maxSlidesPerDay: number;
  targetAvgSlidesPerDay: number;
  totalSlidesMax: number;
  totalDays: number;
  status: LaunchProject["status"];
  createdAt: string;
  updatedAt: string;
  slideCount: number;
  dayFolders: { folder: string; slideCount: number }[];
}

export async function exportAsZip(project: LaunchProject): Promise<void> {
  const zip = new JSZip();
  const dayGroups: DayGroup[] = getDayGroups(project);

  const manifest: ZipManifest = {
    id: project.id,
    name: project.name,
    description: project.description,
    startDate: project.startDate,
    maxSlidesPerDay: project.maxSlidesPerDay,
    targetAvgSlidesPerDay: project.targetAvgSlidesPerDay,
    totalSlidesMax: project.totalSlidesMax,
    totalDays: project.totalDays,
    status: project.status,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    slideCount: project.slides.length,
    dayFolders: dayGroups.map((g) => ({
      folder: `day-${g.dayIndex + 1}`,
      slideCount: g.slides.length,
    })),
  };

  zip.file("manifest.json", JSON.stringify(manifest, null, 2));

  for (const group of dayGroups) {
    const folder = zip.folder(`day-${group.dayIndex + 1}`);
    if (!folder) continue;
    for (const slide of group.slides) {
      folder.file(
        `slide-${slide.slideIndex + 1}.json`,
        JSON.stringify(slide, null, 2)
      );
    }
  }

  const blob = await zip.generateAsync({ type: "blob" });
  saveAs(blob, `${sanitizeFilename(project.name)}-story-export.zip`);
}

type CapCutTextPosition = "center_top" | "center";

interface CapCutTextBlock {
  content: string;
  position: CapCutTextPosition;
  fontSize: number;
  color: string;
  align: "left" | "center" | "right";
}

interface CapCutSlide {
  id: string;
  day: number;
  index: number;
  duration: number;
  texts: CapCutTextBlock[];
  background: { color: string };
}

interface CapCutExportPayload {
  version: "1.0";
  type: "capcut_story_import";
  project_name: string;
  slides: CapCutSlide[];
}

function fontSizeToPx(size: StorySlide["style"]["fontSize"]): number {
  switch (size) {
    case "small":
      return 48;
    case "large":
      return 88;
    default:
      return 64;
  }
}

export function exportForCapCut(project: LaunchProject): void {
  const slides: CapCutSlide[] = sortedSlides(project).map((slide) => {
    const headline = slide.content.headline?.trim() ?? "";
    const body = slide.content.bodyText?.trim() ?? "";
    const texts: CapCutTextBlock[] = [];
    if (headline) {
      texts.push({
        content: headline,
        position: "center_top",
        fontSize: fontSizeToPx(slide.style.fontSize) + 8,
        color: slide.style.textColor,
        align: slide.style.textAlign,
      });
    }
    if (body) {
      texts.push({
        content: body,
        position: "center",
        fontSize: fontSizeToPx(slide.style.fontSize),
        color: slide.style.textColor,
        align: slide.style.textAlign,
      });
    }
    return {
      id: slide.id,
      day: slide.dayIndex + 1,
      index: slide.slideIndex + 1,
      duration: 5,
      texts,
      background: { color: slide.style.backgroundColor },
    };
  });

  const payload: CapCutExportPayload = {
    version: "1.0",
    type: "capcut_story_import",
    project_name: project.name,
    slides,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  saveAs(blob, `${sanitizeFilename(project.name)}-capcut.json`);
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportForCanva(project: LaunchProject): void {
  const header =
    "Day,Slide,Type,Headline,Body Text,CTA Text,Background Color,Text Color";
  const rows = sortedSlides(project).map((slide) => {
    const day = String(slide.dayIndex + 1);
    const slideNum = String(slide.slideIndex + 1);
    const cells = [
      day,
      slideNum,
      slide.type,
      slide.content.headline ?? "",
      slide.content.bodyText ?? "",
      slide.content.ctaText ?? "",
      slide.style.backgroundColor,
      slide.style.textColor,
    ].map((c) => escapeCsvCell(c));
    return cells.join(",");
  });
  const csv = [header, ...rows].join("\r\n");
  const blob = new Blob(["\ufeff" + csv], {
    type: "text/csv;charset=utf-8",
  });
  saveAs(blob, `${sanitizeFilename(project.name)}-canva.csv`);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          const t = chunk + ch;
          if (ctx.measureText(t).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = t;
          }
        }
        line = chunk;
      } else {
        line = word;
      }
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** Japanese / CJK: split by grapheme-friendly chunks when spaces are rare */
function wrapLinesCJK(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function wrapTextForCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const spaceRatio = (trimmed.match(/\s/g) ?? []).length / trimmed.length;
  if (spaceRatio > 0.08) {
    return wrapLines(ctx, trimmed, maxWidth);
  }
  return wrapLinesCJK(ctx, trimmed, maxWidth);
}

function canvasFontSize(slide: StorySlide): { headline: number; body: number } {
  const base = fontSizeToPx(slide.style.fontSize);
  return { headline: Math.round(base * 1.15), body: base };
}

function drawSlideTextOnCanvas(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide,
  padding: number,
  maxTextWidth: number
): void {
  const { headline: hSize, body: bSize } = canvasFontSize(slide);
  const rect = slide.style.textBlockRect;

  if (slide.type === "text" && rect) {
    const bx = rect.x * STORY_WIDTH;
    const by = rect.y * STORY_HEIGHT;
    const bw = rect.w * STORY_WIDTH;
    const bh = rect.h * STORY_HEIGHT;
    const pad = Math.max(10, Math.min(56, bw * 0.045));
    const innerMaxW = Math.max(32, bw - pad * 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();

    ctx.textBaseline = "top";
    ctx.fillStyle = slide.style.textColor;
    ctx.font = `bold ${hSize}px ${slide.style.fontFamily}, sans-serif`;

    const align = slide.style.textAlign;
    const setX = (lineWidth: number): number => {
      if (align === "left") return bx + pad;
      if (align === "right") return bx + bw - pad - lineWidth;
      return bx + (bw - lineWidth) / 2;
    };

    let y = by + pad;
    const headline = slide.content.headline?.trim() ?? "";
    if (headline) {
      const hLines = wrapTextForCanvas(ctx, headline, innerMaxW);
      const lineHeight = hSize * 1.2;
      for (const line of hLines) {
        const w = ctx.measureText(line).width;
        ctx.fillText(line, setX(w), y);
        y += lineHeight;
      }
      y += hSize * 0.45;
    }

    ctx.font = `${bSize}px ${slide.style.fontFamily}, sans-serif`;
    const body = slide.content.bodyText?.trim() ?? "";
    if (body) {
      const bLines = wrapTextForCanvas(ctx, body, innerMaxW);
      const lineHeight = bSize * 1.35;
      for (const line of bLines) {
        const w = ctx.measureText(line).width;
        ctx.fillText(line, setX(w), y);
        y += lineHeight;
        if (y > by + bh - pad) break;
      }
    }

    ctx.restore();
    return;
  }

  ctx.textBaseline = "top";
  ctx.fillStyle = slide.style.textColor;
  ctx.font = `bold ${hSize}px ${slide.style.fontFamily}, sans-serif`;

  const align = slide.style.textAlign;
  const setX = (lineWidth: number): number => {
    if (align === "left") return padding;
    if (align === "right") return STORY_WIDTH - padding - lineWidth;
    return (STORY_WIDTH - lineWidth) / 2;
  };

  let y = 280;
  const headline = slide.content.headline?.trim() ?? "";
  if (headline) {
    const hLines = wrapTextForCanvas(ctx, headline, maxTextWidth);
    const lineHeight = hSize * 1.2;
    for (const line of hLines) {
      const w = ctx.measureText(line).width;
      ctx.fillText(line, setX(w), y);
      y += lineHeight;
    }
    y += 48;
  }

  ctx.font = `${bSize}px ${slide.style.fontFamily}, sans-serif`;
  const body = slide.content.bodyText?.trim() ?? "";
  if (body) {
    const bLines = wrapTextForCanvas(ctx, body, maxTextWidth);
    const lineHeight = bSize * 1.35;
    for (const line of bLines) {
      const w = ctx.measureText(line).width;
      ctx.fillText(line, setX(w), y);
      y += lineHeight;
      if (y > STORY_HEIGHT - padding) break;
    }
  }
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (iw < 1 || ih < 1) return;
  const ir = iw / ih;
  const cr = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (ir > cr) {
    sw = sh * cr;
    sx = (iw - sw) / 2;
  } else {
    sh = sw / cr;
    sy = (ih - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function canvasFontStackExport(family: string): string {
  if (family.includes(",")) return family;
  return `${family}, sans-serif`;
}

function getSyntheticExportTextLayer(slide: StorySlide): EditorTextLayer | null {
  if (slide.type !== "text") return null;
  const h = slide.content.headline?.trim() ?? "";
  const b = slide.content.bodyText?.trim() ?? "";
  const text = [h, b].filter(Boolean).join("\n\n");
  if (!text) return null;
  return {
    id: `legacy-${slide.id}`,
    rect: slide.style.textBlockRect ?? DEFAULT_TEXT_BLOCK_RECT,
    text,
    fontFamily: slide.style.fontFamily,
    fontSizePx: storyFontPresetToDesignPx(slide.style.fontSize),
    fontWeight: 600,
    textAlign: slide.style.textAlign,
    color: slide.style.textColor,
    lineHeight: 1.35,
    letterSpacing: 0,
  };
}

function drawEditorTextLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  layer: EditorTextLayer,
  storyW: number,
  storyH: number
): void {
  const bx = layer.rect.x * storyW;
  const by = layer.rect.y * storyH;
  const bw = layer.rect.w * storyW;
  const bh = layer.rect.h * storyH;
  const pad = Math.max(8, Math.min(48, bw * 0.045));
  const innerMaxW = Math.max(32, bw - pad * 2);
  const face = canvasFontStackExport(layer.fontFamily);

  ctx.save();
  ctx.beginPath();
  ctx.rect(bx, by, bw, bh);
  ctx.clip();

  ctx.textBaseline = "top";
  const align = layer.textAlign;
  const setX = (lineWidth: number): number => {
    if (align === "left") return bx + pad;
    if (align === "right") return bx + bw - pad - lineWidth;
    return bx + (bw - lineWidth) / 2;
  };

  const lineHeightPx = layer.fontSizePx * layer.lineHeight;
  const letterPx =
    (layer.letterSpacing * storyH) / 1920;
  let y = by + pad;

  const paragraphs = layer.text.split(/\n/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      y += lineHeightPx * 0.35;
      continue;
    }
    ctx.font = `${layer.fontWeight} ${layer.fontSizePx}px ${face}`;
    const lines = wrapTextForCanvas(ctx, trimmed, innerMaxW);
    for (const line of lines) {
      if (y > by + bh - pad) break;
      const w = ctx.measureText(line).width;
      const x = setX(w);
      if (layer.textHighlight) {
        ctx.fillStyle = layer.textHighlight;
        ctx.fillRect(x - 3, y - 2, w + 6, lineHeightPx * 0.92);
      }
      ctx.fillStyle = layer.color;
      if (layer.textShadow) {
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;
      }
      ctx.fillText(line, x + letterPx * 0.5, y);
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      y += lineHeightPx;
    }
    y += lineHeightPx * 0.2;
  }

  ctx.restore();
}

function drawShapeLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  layer: EditorShapeLayer,
  storyW: number,
  storyH: number
): void {
  const x = layer.rect.x * storyW;
  const y = layer.rect.y * storyH;
  const w = layer.rect.w * storyW;
  const h = layer.rect.h * storyH;
  ctx.save();
  if (layer.shapeType === "ellipse") {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = layer.fill;
    ctx.fill();
    if (layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.stroke();
    }
  } else if (layer.shapeType === "line") {
    ctx.strokeStyle = layer.fill;
    ctx.lineWidth = Math.max(2, layer.strokeWidth || 2);
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
  } else {
    const r = Math.min(layer.borderRadius, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.fillStyle = layer.fill;
    ctx.fill();
    if (layer.strokeWidth > 0) {
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x, y, w, h, r);
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.stroke();
    }
  }
  ctx.restore();
}

async function drawEditorImageLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  layer: SlideEditorImageLayer,
  storyW: number,
  storyH: number
): Promise<void> {
  const src = layer.displayUrl;
  if (!src) return;
  const img = await loadImage(src);
  if (!img) return;
  const x = layer.rect.x * storyW;
  const y = layer.rect.y * storyH;
  const w = layer.rect.w * storyW;
  const h = layer.rect.h * storyH;
  ctx.save();
  ctx.globalAlpha = layer.opacity ?? 1;
  ctx.filter = `brightness(${layer.brightness ?? 100}%) contrast(${layer.contrast ?? 100}%) saturate(${layer.saturation ?? 100}%)`;
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.translate(cx, cy);
  ctx.rotate(((layer.rotationDeg ?? 0) * Math.PI) / 180);
  ctx.translate(-cx, -cy);
  drawImageCover(ctx, img, x, y, w, h);
  ctx.restore();
}

async function drawComposedTextSlide(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide
): Promise<void> {
  const bgUrl = slide.content.backgroundImageUrl;
  if (bgUrl) {
    const bgImg = await loadImage(bgUrl);
    if (bgImg) {
      drawImageCover(ctx, bgImg, 0, 0, STORY_WIDTH, STORY_HEIGHT);
      const overlay = slide.style.overlay ?? "rgba(0,0,0,0.35)";
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
    } else {
      fillSlideBackgroundOnCanvas(ctx, slide, STORY_WIDTH, STORY_HEIGHT);
    }
  } else {
    fillSlideBackgroundOnCanvas(ctx, slide, STORY_WIDTH, STORY_HEIGHT);
  }

  let textLayers: EditorTextLayer[] = slide.content.editorTextLayers?.length
    ? slide.content.editorTextLayers
    : [];
  if (!textLayers.length) {
    const syn = getSyntheticExportTextLayer(slide);
    if (syn) textLayers = [syn];
  }

  const images = slide.content.editorImageLayers ?? [];
  const shapes = slide.content.editorShapeLayers ?? [];
  const order = normalizeFullEditorLayerOrder(
    images,
    textLayers,
    shapes,
    slide.content.editorLayerOrder
  );

  const textById = new Map(textLayers.map((t) => [t.id, t]));
  const shapeById = new Map(shapes.map((s) => [s.id, s]));
  const imageById = new Map(images.map((i) => [i.id, i]));

  for (const lid of order) {
    const tl = textById.get(lid);
    if (tl) {
      drawEditorTextLayerOnCanvas(ctx, tl, STORY_WIDTH, STORY_HEIGHT);
      continue;
    }
    const sl = shapeById.get(lid);
    if (sl) {
      drawShapeLayerOnCanvas(ctx, sl, STORY_WIDTH, STORY_HEIGHT);
      continue;
    }
    const il = imageById.get(lid);
    if (il) {
      await drawEditorImageLayerOnCanvas(ctx, il, STORY_WIDTH, STORY_HEIGHT);
    }
  }
}

export function exportSlideAsImage(slide: StorySlide): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("exportSlideAsImage requires a browser environment"));
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = STORY_WIDTH;
    canvas.height = STORY_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Could not get 2d context"));
      return;
    }

    const padding = 72;
    const maxTextWidth = STORY_WIDTH - padding * 2;
    // 参考ストーリーズ画像はプレビュー用。一括画像出力では背景写真を載せず、配色＋テキストのみにする
    const skipReferenceRaster =
      Boolean(slide.content.referenceImageAssetId) &&
      !slide.content.userBackgroundAssetId;
    const bgUrl = skipReferenceRaster
      ? undefined
      : slide.content.backgroundImageUrl || slide.content.imageUrl;

    const toBlob = () => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Failed to create PNG blob"));
        },
        "image/png",
        1
      );
    };

    const useEditorComposer =
      slide.type === "text" &&
      (Boolean(slide.content.editorImageLayers?.length) ||
        Boolean(slide.content.editorShapeLayers?.length) ||
        Boolean(slide.content.editorTextLayers?.length));

    if (useEditorComposer) {
      void (async () => {
        try {
          await drawComposedTextSlide(ctx, slide);
          toBlob();
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      })();
      return;
    }

    const drawOverlayAndText = () => {
      if (bgUrl || slide.style.backgroundGradient) {
        const overlay = slide.style.overlay ?? "rgba(0,0,0,0.35)";
        ctx.fillStyle = overlay;
        ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
      }
      drawSlideTextOnCanvas(ctx, slide, padding, maxTextWidth);
      toBlob();
    };

    if (bgUrl) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        ctx.drawImage(img, 0, 0, STORY_WIDTH, STORY_HEIGHT);
        drawOverlayAndText();
      };
      img.onerror = () => {
        fillSlideBackgroundOnCanvas(ctx, slide, STORY_WIDTH, STORY_HEIGHT);
        drawOverlayAndText();
      };
      img.src = bgUrl;
    } else {
      fillSlideBackgroundOnCanvas(ctx, slide, STORY_WIDTH, STORY_HEIGHT);
      if (slide.style.backgroundGradient) {
        drawOverlayAndText();
      } else {
        drawSlideTextOnCanvas(ctx, slide, padding, maxTextWidth);
        toBlob();
      }
    }
  });
}

export async function handleExport(
  project: LaunchProject,
  config: ExportConfig
): Promise<void> {
  switch (config.format) {
    case "json":
      exportAsJSON(project);
      return;
    case "zip":
      await exportAsZip(project);
      return;
    case "capcut":
      exportForCapCut(project);
      return;
    case "canva":
      exportForCanva(project);
      return;
    case "images": {
      const zip = new JSZip();
      const slides = sortedSlides(project);
      for (const slide of slides) {
        const blob = await exportSlideAsImage(slide);
        const path = `day-${slide.dayIndex + 1}/slide-${slide.slideIndex + 1}.png`;
        zip.file(path, blob);
      }
      const out = await zip.generateAsync({ type: "blob" });
      saveAs(out, `${sanitizeFilename(project.name)}-story-images.zip`);
      return;
    }
    default: {
      const _exhaustive: never = config.format;
      void _exhaustive;
    }
  }
}
