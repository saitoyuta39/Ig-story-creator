"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type {
  EditorShapeLayer,
  EditorTextLayer,
  SlideEditorImageLayer,
} from "@/types";
import type { TextBlockRect } from "@/types";
import { clampTextBlockRect } from "@/lib/textBlockRect";
import { snapTextBlockRect, NUDGE } from "@/lib/editorCanvasSnap";

export interface EditorStoryCanvasProps {
  className?: string;
  backgroundColor: string;
  /** グラデーション背景など（backgroundImage 等）。未指定時は backgroundColor のみ */
  canvasBackdropStyle?: CSSProperties;
  /** フルブリードの背景写真（ストーリー生成時の AI / 参考画像など） */
  rasterBackgroundUrl?: string;
  rasterOverlay?: string;
  textLayers: EditorTextLayer[];
  shapeLayers: EditorShapeLayer[];
  imageLayers: SlideEditorImageLayer[];
  layerOrder: string[];
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onTextLayerTextChange: (id: string, text: string) => void;
  onTextLayerRectChange: (id: string, r: TextBlockRect) => void;
  onShapeLayerRectChange: (id: string, r: TextBlockRect) => void;
  onImageRectChange: (id: string, r: TextBlockRect) => void;
  showGrid: boolean;
  snapGuides: boolean;
  showSafeArea: boolean;
  onDuplicateLayer?: (id: string) => void;
  onDeleteLayer?: (id: string) => void;
}

type DragKind =
  | "move"
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w";

type DragScope = "text" | "image" | "shape";

type DragTarget = {
  scope: DragScope;
  id: string;
  kind: DragKind;
  sx: number;
  sy: number;
  rect: TextBlockRect;
};

function applyResizeDrag(
  kind: DragKind,
  r: TextBlockRect,
  dx: number,
  dy: number
): TextBlockRect {
  const { x, y, w, h } = r;
  switch (kind) {
    case "move":
      return { x: x + dx, y: y + dy, w, h };
    case "e":
      return { x, y, w: w + dx, h };
    case "w":
      return { x: x + dx, y, w: w - dx, h };
    case "s":
      return { x, y, w, h: h + dy };
    case "n":
      return { x, y: y + dy, w, h: h - dy };
    case "se":
      return { x, y, w: w + dx, h: h + dy };
    case "sw":
      return { x: x + dx, y, w: w - dx, h: h + dy };
    case "ne":
      return { x, y: y + dy, w: w + dx, h: h - dy };
    case "nw":
      return { x: x + dx, y: y + dy, w: w - dx, h: h - dy };
    default:
      return r;
  }
}

function alignClass(align: EditorTextLayer["textAlign"]): string {
  switch (align) {
    case "left":
      return "text-left";
    case "right":
      return "text-right";
    default:
      return "text-center";
  }
}

const HANDLE_BASE =
  "absolute z-[5] size-2.5 rounded-sm border border-white bg-indigo-500 shadow touch-none";

const CURSOR: Record<DragKind, string> = {
  move: "grab",
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

function syncEditable(
  el: HTMLDivElement | null,
  text: string,
  activeEl: Element | null
) {
  if (!el || activeEl === el) return;
  if (el.innerText !== text) el.innerText = text;
}

const HANDLE_POSITIONS: [DragKind, string][] = [
  ["nw", "-left-1 -top-1"],
  ["n", "left-1/2 -top-1 -translate-x-1/2"],
  ["ne", "-right-1 -top-1"],
  ["e", "-right-1 top-1/2 -translate-y-1/2"],
  ["se", "-right-1 -bottom-1"],
  ["s", "bottom-1 left-1/2 -translate-x-1/2"],
  ["sw", "-left-1 -bottom-1"],
  ["w", "-left-1 top-1/2 -translate-y-1/2"],
];

const ZOOM_MIN = 0.55;
const ZOOM_MAX = 1.85;
const ZOOM_STEP = 0.08;

export default function EditorStoryCanvas({
  className = "",
  backgroundColor,
  canvasBackdropStyle,
  rasterBackgroundUrl,
  rasterOverlay,
  textLayers,
  shapeLayers,
  imageLayers,
  layerOrder,
  selectedLayerId,
  onSelectLayer,
  onTextLayerTextChange,
  onTextLayerRectChange,
  onShapeLayerRectChange,
  onImageRectChange,
  showGrid,
  snapGuides,
  showSafeArea,
  onDuplicateLayer,
  onDeleteLayer,
}: EditorStoryCanvasProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragTarget | null>(null);
  const textRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const [zoom, setZoom] = useState(1);
  const [canvasH, setCanvasH] = useState(1920);

  const textById = useMemo(() => {
    const m = new Map<string, EditorTextLayer>();
    for (const l of textLayers) m.set(l.id, l);
    return m;
  }, [textLayers]);

  const shapeById = useMemo(() => {
    const m = new Map<string, EditorShapeLayer>();
    for (const l of shapeLayers) m.set(l.id, l);
    return m;
  }, [shapeLayers]);

  const imageById = useMemo(() => {
    const m = new Map<string, SlideEditorImageLayer>();
    for (const l of imageLayers) m.set(l.id, l);
    return m;
  }, [imageLayers]);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setCanvasH(Math.max(1, el.clientHeight));
    });
    ro.observe(el);
    setCanvasH(Math.max(1, el.clientHeight));
    return () => ro.disconnect();
  }, []);

  const designToPx = useCallback(
    (designPx: number) => (designPx * canvasH) / 1920,
    [canvasH]
  );

  const endDrag = useCallback(() => {
    dragRef.current = null;
  }, []);

  const applySnap = useCallback(
    (r: TextBlockRect) => snapTextBlockRect(r, snapGuides),
    [snapGuides]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      const el = innerRef.current;
      if (!d || !el) return;
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw < 1 || ch < 1) return;
      const dx = (e.clientX - d.sx) / cw;
      const dy = (e.clientY - d.sy) / ch;
      const next = clampTextBlockRect(
        applyResizeDrag(d.kind, d.rect, dx, dy)
      );
      if (d.scope === "text") onTextLayerRectChange(d.id, next);
      else if (d.scope === "shape") onShapeLayerRectChange(d.id, next);
      else onImageRectChange(d.id, next);
    };
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      if (d) {
        const el = innerRef.current;
        if (el) {
          const cw = el.clientWidth;
          const ch = el.clientHeight;
          if (cw >= 1 && ch >= 1) {
            const dx = (e.clientX - d.sx) / cw;
            const dy = (e.clientY - d.sy) / ch;
            const raw = applyResizeDrag(d.kind, d.rect, dx, dy);
            const next = applySnap(clampTextBlockRect(raw));
            if (d.scope === "text") onTextLayerRectChange(d.id, next);
            else if (d.scope === "shape")
              onShapeLayerRectChange(d.id, next);
            else onImageRectChange(d.id, next);
          }
        }
        endDrag();
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [
    endDrag,
    applySnap,
    onImageRectChange,
    onShapeLayerRectChange,
    onTextLayerRectChange,
  ]);

  const startDrag = useCallback(
    (
      scope: DragScope,
      id: string,
      kind: DragKind,
      e: React.PointerEvent,
      r: TextBlockRect
    ) => {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current = {
        scope,
        id,
        kind,
        sx: e.clientX,
        sy: e.clientY,
        rect: { ...r },
      };
    },
    []
  );

  useLayoutEffect(() => {
    const ae = document.activeElement;
    for (const tl of textLayers) {
      const el = textRefs.current.get(tl.id);
      syncEditable(el ?? null, tl.text, ae);
    }
  }, [textLayers]);

  const canvasFontStack = useCallback((family: string) => {
    if (family.includes(",")) return family;
    if (family === "system-ui") return "system-ui, sans-serif";
    return `${family}, sans-serif`;
  }, []);

  const onCanvasKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const id = selectedLayerId;
      if ((e.ctrlKey || e.metaKey) && e.key === "d") {
        if (id && onDuplicateLayer) {
          e.preventDefault();
          onDuplicateLayer(id);
        }
        return;
      }
      if (!id) return;
      const t = e.target as HTMLElement;
      if (t.isContentEditable) {
        if (e.key === "Escape") {
          e.preventDefault();
          onSelectLayer(null);
          rootRef.current?.focus();
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && onDeleteLayer) {
        e.preventDefault();
        onDeleteLayer(id);
        return;
      }

      let dx = 0;
      let dy = 0;
      if (e.key === "ArrowLeft") dx = -NUDGE;
      else if (e.key === "ArrowRight") dx = NUDGE;
      else if (e.key === "ArrowUp") dy = -NUDGE;
      else if (e.key === "ArrowDown") dy = NUDGE;
      else return;

      e.preventDefault();
      const tl = textById.get(id);
      const sl = shapeById.get(id);
      const il = imageById.get(id);
      if (tl)
        onTextLayerRectChange(
          id,
          applySnap(
            clampTextBlockRect({
              ...tl.rect,
              x: tl.rect.x + dx,
              y: tl.rect.y + dy,
            })
          )
        );
      else if (sl)
        onShapeLayerRectChange(
          id,
          applySnap(
            clampTextBlockRect({
              ...sl.rect,
              x: sl.rect.x + dx,
              y: sl.rect.y + dy,
            })
          )
        );
      else if (il)
        onImageRectChange(
          id,
          applySnap(
            clampTextBlockRect({
              ...il.rect,
              x: il.rect.x + dx,
              y: il.rect.y + dy,
            })
          )
        );
    },
    [
      selectedLayerId,
      textById,
      shapeById,
      imageById,
      onSelectLayer,
      onDeleteLayer,
      onDuplicateLayer,
      onTextLayerRectChange,
      onShapeLayerRectChange,
      onImageRectChange,
      applySnap,
    ]
  );

  const onWheelZoom = useCallback((e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setZoom((z) =>
      Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z - e.deltaY * 0.0015))
    );
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_STEP));
  }, []);
  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_STEP));
  }, []);
  const zoomReset = useCallback(() => setZoom(1), []);

  const renderTextLayer = (tl: EditorTextLayer, zIndex: number) => {
    const selected = selectedLayerId === tl.id;
    const r = tl.rect;
    const align = alignClass(tl.textAlign);
    const fs = designToPx(tl.fontSizePx);
    const lh = tl.lineHeight;
    const ls = designToPx(tl.letterSpacing);

    return (
      <div
        key={tl.id}
        className="absolute box-border overflow-visible"
        style={{
          left: `${r.x * 100}%`,
          top: `${r.y * 100}%`,
          width: `${r.w * 100}%`,
          height: `${r.h * 100}%`,
          zIndex,
        }}
      >
        <div
          className={`relative box-border flex h-full flex-col overflow-visible rounded-md ${
            selected
              ? "ring-2 ring-indigo-400/90 ring-offset-1 ring-offset-transparent"
              : ""
          }`}
        >
          <div
            className={`relative z-[1] flex min-h-0 flex-1 flex-col overflow-hidden px-1 py-0.5 ${align}`}
            onPointerDown={(e) => {
              const t = e.target as HTMLElement;
              if (t.isContentEditable) return;
              onSelectLayer(tl.id);
              startDrag("text", tl.id, "move", e, r);
            }}
          >
            <div
              className="mx-0.5 mb-0.5 h-1 shrink-0 cursor-grab rounded-full bg-white/20 hover:bg-white/30 active:cursor-grabbing"
              aria-label="ドラッグして移動"
              title="ドラッグして移動"
              onPointerDown={(e) => {
                onSelectLayer(tl.id);
                startDrag("text", tl.id, "move", e, r);
              }}
            />
            <div
              ref={(el) => {
                textRefs.current.set(tl.id, el);
              }}
              role="textbox"
              tabIndex={0}
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              className="min-h-[1.5em] w-full max-w-full flex-1 cursor-text select-text overflow-y-auto whitespace-pre-wrap outline-none [overflow-wrap:anywhere]"
              style={{
                fontFamily: canvasFontStack(tl.fontFamily),
                fontSize: fs,
                fontWeight: tl.fontWeight,
                lineHeight: lh,
                letterSpacing: `${ls}px`,
                color: tl.color,
                textShadow: tl.textShadow || undefined,
                backgroundColor: tl.textHighlight || undefined,
                borderRadius: tl.textHighlight ? 4 : undefined,
                padding: tl.textHighlight ? "2px 6px" : undefined,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectLayer(tl.id);
              }}
              onInput={(e) =>
                onTextLayerTextChange(
                  tl.id,
                  (e.currentTarget as HTMLDivElement).innerText
                )
              }
            />
          </div>
          {selected
            ? HANDLE_POSITIONS.map(([kind, pos]) => (
                <span
                  key={kind}
                  role="button"
                  tabIndex={0}
                  aria-label="サイズ変更"
                  className={`${HANDLE_BASE} ${pos}`}
                  style={{ cursor: CURSOR[kind] }}
                  onPointerDown={(e) =>
                    startDrag("text", tl.id, kind, e, r)
                  }
                />
              ))
            : null}
        </div>
      </div>
    );
  };

  const renderShapeLayer = (sl: EditorShapeLayer, zIndex: number) => {
    const selected = selectedLayerId === sl.id;
    const r = sl.rect;

    const shapeFill = (
      <>
        {sl.shapeType === "ellipse" ? (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: sl.fill,
              borderRadius: "50%",
              border:
                sl.strokeWidth > 0
                  ? `${sl.strokeWidth}px solid ${sl.stroke}`
                  : undefined,
            }}
          />
        ) : sl.shapeType === "line" ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div
              className="w-full"
              style={{
                height: Math.max(2, sl.strokeWidth || 2),
                backgroundColor: sl.fill,
                borderRadius: 1,
              }}
            />
          </div>
        ) : (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: sl.fill,
              borderRadius: sl.borderRadius,
              border:
                sl.strokeWidth > 0
                  ? `${sl.strokeWidth}px solid ${sl.stroke}`
                  : undefined,
            }}
          />
        )}
      </>
    );

    return (
      <div
        key={sl.id}
        className="absolute box-border"
        style={{
          left: `${r.x * 100}%`,
          top: `${r.y * 100}%`,
          width: `${r.w * 100}%`,
          height: `${r.h * 100}%`,
          zIndex,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelectLayer(sl.id);
        }}
      >
        <div
          className={`relative h-full w-full ${
            selected
              ? "ring-2 ring-indigo-400/90 ring-offset-1 ring-offset-transparent"
              : ""
          }`}
        >
          <button
            type="button"
            aria-label="図形を移動"
            className="absolute inset-0 z-[1] cursor-grab active:cursor-grabbing"
            onPointerDown={(e) =>
              startDrag("shape", sl.id, "move", e, r)
            }
          />
          {shapeFill}
          {selected
            ? HANDLE_POSITIONS.map(([kind, pos]) => (
                <span
                  key={kind}
                  role="button"
                  tabIndex={0}
                  aria-label="サイズ変更"
                  className={`${HANDLE_BASE} ${pos}`}
                  style={{ cursor: CURSOR[kind] }}
                  onPointerDown={(e) =>
                    startDrag("shape", sl.id, kind, e, r)
                  }
                />
              ))
            : null}
        </div>
      </div>
    );
  };

  const renderImageLayer = (img: SlideEditorImageLayer, zIndex: number) => {
    const selected = selectedLayerId === img.id;
    const ir = img.rect;
    const op = img.opacity ?? 1;
    const rot = img.rotationDeg ?? 0;
    const br = img.brightness ?? 100;
    const ct = img.contrast ?? 100;
    const sat = img.saturation ?? 100;
    const filter = `brightness(${br}%) contrast(${ct}%) saturate(${sat}%)`;

    return (
      <div
        key={img.id}
        className="absolute box-border"
        style={{
          left: `${ir.x * 100}%`,
          top: `${ir.y * 100}%`,
          width: `${ir.w * 100}%`,
          height: `${ir.h * 100}%`,
          zIndex,
          opacity: op,
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          onSelectLayer(img.id);
        }}
      >
        <div
          className={`relative h-full w-full overflow-hidden rounded-md ${
            selected
              ? "ring-2 ring-indigo-400/90 ring-offset-1 ring-offset-transparent"
              : ""}`}
          style={{ transform: `rotate(${rot}deg)` }}
        >
          {img.displayUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={img.displayUrl}
              alt=""
              className="pointer-events-none h-full w-full object-cover"
              style={{ filter }}
              draggable={false}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center border border-dashed border-white/25 bg-white/5 text-[10px] text-white/40">
              読込中…
            </div>
          )}
          <button
            type="button"
            aria-label="画像を移動"
            className="absolute inset-0 z-[1] cursor-grab active:cursor-grabbing"
            onPointerDown={(e) =>
              startDrag("image", img.id, "move", e, ir)
            }
          />
        </div>
        {selected
          ? HANDLE_POSITIONS.map(([kind, pos]) => (
              <span
                key={kind}
                role="button"
                tabIndex={0}
                aria-label="サイズ変更"
                className={`${HANDLE_BASE} ${pos}`}
                style={{ cursor: CURSOR[kind] }}
                onPointerDown={(e) =>
                  startDrag("image", img.id, kind, e, ir)
                }
              />
            ))
          : null}
      </div>
    );
  };

  const renderLayer = (layerId: string, zi: number) => {
    const z = 10 + zi;
    const tl = textById.get(layerId);
    if (tl) return renderTextLayer(tl, z);
    const sl = shapeById.get(layerId);
    if (sl) return renderShapeLayer(sl, z);
    const il = imageById.get(layerId);
    if (il) return renderImageLayer(il, z);
    return null;
  };

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className={`relative shrink-0 outline-none ${className}`}
      onKeyDown={onCanvasKeyDown}
      onWheel={onWheelZoom}
    >
      <div className="pointer-events-none absolute left-1 top-8 z-[60] flex flex-col gap-0.5 rounded-lg border border-white/10 bg-black/50 p-0.5 text-[10px] text-white/90 backdrop-blur-sm">
        <button
          type="button"
          className="rounded px-1.5 py-0.5 hover:bg-white/15"
          onClick={(e) => {
            e.stopPropagation();
            zoomOut();
          }}
        >
          −
        </button>
        <button
          type="button"
          className="rounded px-1.5 py-0.5 hover:bg-white/15"
          onClick={(e) => {
            e.stopPropagation();
            zoomIn();
          }}
        >
          +
        </button>
        <button
          type="button"
          className="rounded px-1 py-0.5 text-[9px] hover:bg-white/15"
          title="リセット"
          onClick={(e) => {
            e.stopPropagation();
            zoomReset();
          }}
        >
          1:1
        </button>
      </div>

      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl"
        style={{ touchAction: "none" }}
      >
        <div
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: "center center",
            width: "100%",
            height: "100%",
          }}
        >
          <div
            ref={innerRef}
            className="relative aspect-[9/16] h-full max-h-full w-auto max-w-full overflow-hidden rounded-2xl shadow-md"
            style={{
              backgroundColor,
              ...canvasBackdropStyle,
            }}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) onSelectLayer(null);
            }}
          >
            {rasterBackgroundUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={rasterBackgroundUrl}
                  alt=""
                  className="pointer-events-none absolute inset-0 z-0 size-full object-cover"
                  draggable={false}
                />
                {rasterOverlay ? (
                  <div
                    className="pointer-events-none absolute inset-0 z-[1]"
                    style={{ background: rasterOverlay }}
                    aria-hidden
                  />
                ) : null}
              </>
            ) : null}
            <span
              className="pointer-events-none absolute right-1 top-1 z-50 rounded bg-black/45 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white/95 backdrop-blur-sm"
              aria-hidden
            >
              編集
            </span>
            <p className="pointer-events-none absolute bottom-1 left-1 z-50 max-w-[90%] text-[9px] text-white/40">
              Ctrl+ホイールでズーム · 矢印で微移動 · Ctrl+D で複製 · Del
              で削除
            </p>

            {showGrid ? (
              <div
                className="pointer-events-none absolute inset-0 z-[40] opacity-[0.12]"
                style={{
                  backgroundImage: `
                  linear-gradient(to right, white 1px, transparent 1px),
                  linear-gradient(to bottom, white 1px, transparent 1px)
                `,
                  backgroundSize: "6.25% 6.25%",
                }}
              />
            ) : null}

            {showSafeArea ? (
              <div
                className="pointer-events-none absolute inset-0 z-[35] border-2 border-dashed border-amber-400/35"
                style={{
                  margin: "5%",
                }}
              />
            ) : null}

            {layerOrder.map((id, i) => renderLayer(id, i))}
          </div>
        </div>
      </div>
    </div>
  );
}
