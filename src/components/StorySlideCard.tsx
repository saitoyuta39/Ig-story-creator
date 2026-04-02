"use client";

import { Pencil } from "lucide-react";
import type { StorySlide } from "@/types";
import { normalizeFullEditorLayerOrder } from "@/lib/editorLayers";
import { DEFAULT_TEXT_BLOCK_RECT } from "@/lib/textBlockRect";
import { cardBackdropStyle } from "@/lib/cardBackdropStyle";

function previewFontStack(family: string): string {
  if (family.includes(",")) return family;
  if (family === "system-ui") return "system-ui, sans-serif";
  return `${family}, sans-serif`;
}

export interface StorySlideCardProps {
  slide: StorySlide;
  isSelected?: boolean;
  onClick?: () => void;
  onEdit?: (slide: StorySlide) => void;
  compact?: boolean;
  /** 編集タブのメインプレビュー用。9:16を保ちつつ高さはビューポートに合わせて拡大 */
  editorPreview?: boolean;
}

const TYPE_BADGE_LABEL: Record<StorySlide["type"], string> = {
  text: "Text",
  image: "Image",
  cta: "CTA",
  countdown: "Countdown",
  poll: "Poll",
  question: "Question",
};

function textAlignClass(align: StorySlide["style"]["textAlign"]): string {
  switch (align) {
    case "left":
      return "text-left";
    case "right":
      return "text-right";
    default:
      return "text-center";
  }
}

type SlideSizeMode = "compact" | "default" | "editor";

function storyPreviewScale(sizeMode: SlideSizeMode): number {
  switch (sizeMode) {
    case "compact":
      return 213 / 1920;
    case "editor":
      return 460 / 1920;
    default:
      return 320 / 1920;
  }
}

function SlideInner({
  slide,
  sizeMode,
}: {
  slide: StorySlide;
  sizeMode: SlideSizeMode;
}) {
  const { type, content, style } = slide;
  const color = style.textColor;
  const align = textAlignClass(style.textAlign);
  const compact = sizeMode === "compact";
  const editor = sizeMode === "editor";
  const headlineCls = compact
    ? "text-[11px] leading-tight"
    : editor
      ? "text-base leading-snug"
      : "text-sm leading-snug";
  const bodyCls = compact
    ? "text-[9px] leading-tight"
    : editor
      ? "text-sm leading-snug"
      : "text-xs leading-snug";
  const countdownCls = compact ? "text-3xl" : editor ? "text-6xl" : "text-5xl";
  const ctaChipCls = compact ? "text-[10px]" : editor ? "text-xs" : "text-[10px]";
  const pollOptCls = compact ? "text-[9px]" : editor ? "text-[10px]" : "text-[9px]";
  const questionHintCls = compact ? "text-[9px]" : editor ? "text-[10px]" : "text-[9px]";

  if (type === "countdown") {
    return (
      <div
        className={`flex min-h-0 flex-1 flex-col justify-center px-2 ${align}`}
        style={{ color }}
      >
        <p
          className={`line-clamp-2 font-bold tabular-nums ${countdownCls}`}
          style={{ fontFamily: style.fontFamily }}
        >
          {content.headline ?? "—"}
        </p>
        {content.bodyText ? (
          <p
            className={`mt-1 line-clamp-3 font-normal ${bodyCls}`}
            style={{ fontFamily: style.fontFamily }}
          >
            {content.bodyText}
          </p>
        ) : null}
      </div>
    );
  }

  if (type === "cta") {
    return (
      <>
        <div
          className={`flex min-h-0 flex-1 flex-col gap-1 px-2 pt-2 ${align}`}
          style={{ color }}
        >
          {content.headline ? (
            <p
              className={`line-clamp-2 font-bold ${headlineCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.headline}
            </p>
          ) : null}
          {content.bodyText ? (
            <p
              className={`line-clamp-4 font-normal ${bodyCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.bodyText}
            </p>
          ) : null}
        </div>
        <div className="shrink-0 px-2 pb-2">
          <div
            className={`w-full truncate rounded-xl bg-white/25 px-2 py-1.5 text-center font-semibold backdrop-blur-sm ${ctaChipCls}`}
            style={{ color }}
          >
            {content.ctaText ?? "Tap here"}
          </div>
        </div>
      </>
    );
  }

  if (type === "poll") {
    const a = content.pollOptions?.[0] ?? "Option 1";
    const b = content.pollOptions?.[1] ?? "Option 2";
    return (
      <>
        <div
          className={`flex min-h-0 flex-1 flex-col gap-1 px-2 pt-2 ${align}`}
          style={{ color }}
        >
          {content.headline ? (
            <p
              className={`line-clamp-2 font-bold ${headlineCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.headline}
            </p>
          ) : null}
          {content.bodyText ? (
            <p
              className={`mt-0.5 line-clamp-2 font-normal ${bodyCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.bodyText}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col gap-1 px-2 pb-2">
          <div
            className={`line-clamp-2 rounded-lg bg-white/30 px-2 py-1 text-left font-medium ${pollOptCls}`}
            style={{ color }}
          >
            {a}
          </div>
          <div
            className={`line-clamp-2 rounded-lg bg-white/18 px-2 py-1 text-left font-medium ${pollOptCls}`}
            style={{ color }}
          >
            {b}
          </div>
        </div>
      </>
    );
  }

  if (type === "question") {
    const prompt = content.questionText ?? content.headline;
    return (
      <>
        <div
          className={`flex min-h-0 flex-1 flex-col gap-1 px-2 pt-2 ${align}`}
          style={{ color }}
        >
          {prompt ? (
            <p
              className={`line-clamp-3 font-bold ${headlineCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {prompt}
            </p>
          ) : null}
          {content.bodyText ? (
            <p
              className={`line-clamp-2 font-normal ${bodyCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.bodyText}
            </p>
          ) : null}
        </div>
        <div className="shrink-0 px-2 pb-2">
          <div
            className={`line-clamp-1 rounded-lg border border-current/35 bg-black/10 px-2 py-1.5 opacity-85 ${questionHintCls}`}
            style={{ color }}
          >
            Type a response…
          </div>
        </div>
      </>
    );
  }

  if (type === "image") {
    const src = content.imageUrl ?? content.backgroundImageUrl;
    return (
      <div className="relative flex min-h-0 flex-1 flex-col">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        ) : null}
        <div
          className={`relative z-[1] flex min-h-0 flex-1 flex-col justify-between gap-1 p-2 ${align}`}
          style={{ color }}
        >
          {content.headline ? (
            <p
              className={`line-clamp-2 font-bold drop-shadow-sm ${headlineCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.headline}
            </p>
          ) : null}
          {content.bodyText ? (
            <p
              className={`line-clamp-3 font-normal drop-shadow-sm ${bodyCls}`}
              style={{ fontFamily: style.fontFamily }}
            >
              {content.bodyText}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  if (
    type === "text" &&
    (content.editorTextLayers?.length ||
      content.editorShapeLayers?.length ||
      content.editorImageLayers?.length)
  ) {
    const texts = content.editorTextLayers ?? [];
    const shapes = content.editorShapeLayers ?? [];
    const images = content.editorImageLayers ?? [];
    const order = normalizeFullEditorLayerOrder(
      images,
      texts,
      shapes,
      content.editorLayerOrder
    );
    const pxScale = storyPreviewScale(sizeMode);
    return (
      <>
        {order.map((lid, zi) => {
          const tl = texts.find((t) => t.id === lid);
          if (tl) {
            return (
              <div
                key={lid}
                className={`absolute overflow-hidden ${textAlignClass(tl.textAlign)}`}
                style={{
                  left: `${tl.rect.x * 100}%`,
                  top: `${tl.rect.y * 100}%`,
                  width: `${tl.rect.w * 100}%`,
                  height: `${tl.rect.h * 100}%`,
                  zIndex: 10 + zi,
                  color: tl.color,
                  fontFamily: previewFontStack(tl.fontFamily),
                  fontSize: Math.max(5, tl.fontSizePx * pxScale),
                  fontWeight: tl.fontWeight,
                  lineHeight: tl.lineHeight,
                  letterSpacing: tl.letterSpacing * pxScale,
                  padding: compact ? "2px" : "4px",
                  textShadow: tl.textShadow,
                }}
              >
                <span
                  className="block min-h-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                  style={{
                    backgroundColor: tl.textHighlight,
                    borderRadius: tl.textHighlight ? 3 : undefined,
                    padding: tl.textHighlight ? "1px 4px" : undefined,
                  }}
                >
                  {tl.text}
                </span>
              </div>
            );
          }
          const sl = shapes.find((s) => s.id === lid);
          if (sl) {
            const r = sl.rect;
            const base = {
              left: `${r.x * 100}%`,
              top: `${r.y * 100}%`,
              width: `${r.w * 100}%`,
              height: `${r.h * 100}%`,
              zIndex: 10 + zi,
            } as const;
            if (sl.shapeType === "ellipse") {
              return (
                <div
                  key={lid}
                  className="absolute rounded-full"
                  style={{
                    ...base,
                    backgroundColor: sl.fill,
                    border:
                      sl.strokeWidth > 0
                        ? `${Math.max(1, sl.strokeWidth * pxScale * 4)}px solid ${sl.stroke}`
                        : undefined,
                  }}
                />
              );
            }
            if (sl.shapeType === "line") {
              return (
                <div
                  key={lid}
                  className="absolute flex items-center justify-center"
                  style={base}
                >
                  <div
                    className="w-full"
                    style={{
                      height: Math.max(1, (sl.strokeWidth || 2) * pxScale * 3),
                      backgroundColor: sl.fill,
                      borderRadius: 1,
                    }}
                  />
                </div>
              );
            }
            return (
              <div
                key={lid}
                className="absolute"
                style={{
                  ...base,
                  backgroundColor: sl.fill,
                  borderRadius: sl.borderRadius * pxScale * 2,
                  border:
                    sl.strokeWidth > 0
                      ? `${Math.max(1, sl.strokeWidth * pxScale * 4)}px solid ${sl.stroke}`
                      : undefined,
                }}
              />
            );
          }
          const imgLayer = images.find((l) => l.id === lid);
          if (!imgLayer?.displayUrl) return null;
          const r = imgLayer.rect;
          const filter = `brightness(${imgLayer.brightness ?? 100}%) contrast(${imgLayer.contrast ?? 100}%) saturate(${imgLayer.saturation ?? 100}%)`;
          return (
            <div
              key={lid}
              className="absolute overflow-hidden rounded-sm"
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                zIndex: 10 + zi,
                opacity: imgLayer.opacity ?? 1,
                transform: `rotate(${imgLayer.rotationDeg ?? 0}deg)`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgLayer.displayUrl}
                alt=""
                className="h-full w-full object-cover"
                style={{ filter }}
                draggable={false}
              />
            </div>
          );
        })}
      </>
    );
  }

  if (type === "text" && slide.style.textBlockRect) {
    const r = slide.style.textBlockRect;
    return (
      <div
        className={`absolute z-[1] flex min-h-0 flex-col justify-start gap-0.5 overflow-hidden ${align}`}
        style={{
          color,
          left: `${r.x * 100}%`,
          top: `${r.y * 100}%`,
          width: `${r.w * 100}%`,
          height: `${r.h * 100}%`,
          fontFamily: style.fontFamily,
          padding: compact ? "2px" : "4px",
        }}
      >
        {content.headline ? (
          <p
            className={`line-clamp-3 shrink-0 font-bold ${headlineCls}`}
            style={{ fontFamily: style.fontFamily }}
          >
            {content.headline}
          </p>
        ) : null}
        {content.bodyText ? (
          <p
            className={`line-clamp-[14] min-h-0 flex-1 overflow-hidden font-normal ${bodyCls}`}
            style={{ fontFamily: style.fontFamily }}
          >
            {content.bodyText}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col justify-center gap-1 px-2 py-2 ${align}`}
      style={{ color }}
    >
      {content.headline ? (
        <p
          className={`line-clamp-3 font-bold ${headlineCls}`}
          style={{ fontFamily: style.fontFamily }}
        >
          {content.headline}
        </p>
      ) : null}
      {content.bodyText ? (
        <p
          className={`line-clamp-6 font-normal ${bodyCls}`}
          style={{ fontFamily: style.fontFamily }}
        >
          {content.bodyText}
        </p>
      ) : null}
    </div>
  );
}

export default function StorySlideCard({
  slide,
  isSelected = false,
  onClick,
  onEdit,
  compact = false,
  editorPreview = false,
}: StorySlideCardProps) {
  const sizeMode: SlideSizeMode = compact
    ? "compact"
    : editorPreview
      ? "editor"
      : "default";
  const sizeClass = compact
    ? "h-[213px] w-[120px]"
    : editorPreview
      ? "aspect-[9/16] h-[min(460px,calc(100dvh-12.5rem))] w-auto max-w-full shrink-0"
      : "h-[320px] w-[180px]";
  const iconSize = compact ? "size-3.5" : editorPreview ? "size-5" : "size-4";
  const badgeText = compact ? "text-[8px]" : editorPreview ? "text-[9px]" : "text-[8px]";

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`group relative flex flex-col overflow-hidden rounded-2xl shadow-md transition-shadow hover:shadow-lg ${onClick || onEdit ? "cursor-pointer" : "cursor-default"} ${sizeClass} ${
        isSelected ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-white" : ""
      }`}
      style={cardBackdropStyle(slide)}
    >
      {slide.type !== "image" && slide.content.backgroundImageUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={slide.content.backgroundImageUrl}
            alt=""
            className="pointer-events-none absolute inset-0 z-0 size-full object-cover"
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{ background: slide.style.overlay ?? "rgba(0,0,0,0.35)" }}
            aria-hidden
          />
        </>
      ) : null}
      <span
        className={`absolute right-1 top-1 z-20 rounded px-1 py-0.5 font-semibold uppercase tracking-wide text-white/95 backdrop-blur-sm ${badgeText} ${editorPreview ? "px-1.5 py-0.5" : ""}`}
        style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      >
        {TYPE_BADGE_LABEL[slide.type]}
      </span>

      <div className="relative z-[2] flex min-h-0 flex-1 flex-col">
        <SlideInner slide={slide} sizeMode={sizeMode} />
      </div>

      {onEdit ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div
            className="absolute inset-0 bg-black/20"
            aria-hidden
          />
          <button
            type="button"
            className={`pointer-events-auto relative z-[1] rounded-full bg-white/95 p-2 text-gray-800 shadow-md transition-transform hover:scale-105 ${compact ? "p-1.5" : ""}`}
            aria-label="Edit slide"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(slide);
            }}
          >
            <Pencil className={iconSize} strokeWidth={2} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
