"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import type {
  BackgroundLibraryEntry,
  EditorShapeLayer,
  EditorTextLayer,
  LaunchProject,
  SlideEditorImageLayer,
  SlideEditorLayerId,
  StoryBackgroundGradient,
  StorySlide,
  StoryStyle,
} from "@/types";
import { aiEditSlide } from "@/lib/ai";
import StorySlideCard from "@/components/StorySlideCard";
import EditorStoryCanvas from "@/components/EditorStoryCanvas";
import {
  normalizeTextBlockRect,
  DEFAULT_EDITOR_IMAGE_RECT,
} from "@/lib/textBlockRect";
import {
  moveLayerBackward,
  moveLayerForward,
  normalizeFullEditorLayerOrder,
} from "@/lib/editorLayers";
import {
  createDefaultEditorTextLayer,
  createDefaultShapeLayer,
  duplicateShapeLayer,
  duplicateTextLayer,
  getEditorShapeLayersForSlide,
  getEditorTextLayersForSlide,
  syncHeadlineBodyFromTextLayers,
} from "@/lib/editorComposition";
import {
  putReferenceBlob,
  deleteReferenceBlob,
  getReferenceBlob,
} from "@/lib/referenceImagesDb";
import { cardBackdropStyle } from "@/lib/cardBackdropStyle";
import {
  Wand2,
  Save,
  RotateCcw,
  Type,
  Palette,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  MessageSquare,
  ImagePlus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Layers,
  Plus,
  Square,
  Grid3x3,
  Magnet,
  Shield,
  Upload,
} from "lucide-react";

export interface EditTabProps {
  project: LaunchProject | null;
  selectedSlide: StorySlide | null;
  onSelectSlide: (slide: StorySlide | null) => void;
  onUpdateSlide: (slide: StorySlide) => void;
  onPatchProject: (patch: Partial<LaunchProject>) => void;
  geminiServerConfigured: boolean;
}

const SURFACE = "#1e1e2e";
const SURFACE_LIGHT = "#2a2a3e";
const PRIMARY = "#6366f1";

const QUICK_INSTRUCTIONS = [
  "もっと女性向けに",
  "売り込み感を弱めて",
  "高級感を出して",
  "カジュアルにして",
  "CTAを強くして",
] as const;

const EDITOR_FONT_OPTIONS: { label: string; value: string }[] = [
  { label: "Noto Sans JP", value: "Noto Sans JP" },
  { label: "Zen Kaku Gothic New", value: "Zen Kaku Gothic New" },
  { label: "M PLUS Rounded 1c", value: "M PLUS Rounded 1c" },
  { label: "Shippori Mincho", value: "Shippori Mincho" },
  { label: "Inter", value: "Inter" },
  { label: "システム UI", value: "system-ui" },
];

function sortSlides(slides: StorySlide[]): StorySlide[] {
  return [...slides].sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return a.slideIndex - b.slideIndex;
  });
}

type GradientStop = { color: string; position: number };

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function cloneStops(stops: GradientStop[]): GradientStop[] {
  return stops.map((s) => ({
    color: s.color,
    position: clamp01(s.position),
  }));
}

function buildGradientFromState(
  angleDeg: number,
  stops: GradientStop[]
): StoryBackgroundGradient | undefined {
  if (stops.length < 2) return undefined;
  const sorted = cloneStops(stops).sort((a, b) => a.position - b.position);
  return {
    kind: "linear",
    angleDeg,
    stops: sorted,
  };
}

function cloneSlide(slide: StorySlide): StorySlide {
  return structuredClone(slide);
}

function layerLabel(
  id: string,
  textLayers: EditorTextLayer[],
  shapeLayers: EditorShapeLayer[],
  imageLayers: SlideEditorImageLayer[]
): string {
  if (textLayers.some((t) => t.id === id))
    return `テキスト ${textLayers.findIndex((t) => t.id === id) + 1}`;
  if (shapeLayers.some((s) => s.id === id)) {
    const s = shapeLayers.find((x) => x.id === id);
    const n = shapeLayers.findIndex((x) => x.id === id) + 1;
    if (s?.shapeType === "ellipse") return `円 ${n}`;
    if (s?.shapeType === "line") return `線 ${n}`;
    return `図形 ${n}`;
  }
  if (imageLayers.some((i) => i.id === id))
    return `画像 ${imageLayers.findIndex((i) => i.id === id) + 1}`;
  return id;
}

export default function EditTab({
  project,
  selectedSlide,
  onSelectSlide,
  onUpdateSlide,
  onPatchProject,
  geminiServerConfigured,
}: EditTabProps) {
  const slides = useMemo(
    () => (project ? sortSlides(project.slides) : []),
    [project]
  );

  const [rightTab, setRightTab] = useState<"ai" | "manual">("ai");
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  const [headline, setHeadline] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [ctaText, setCtaText] = useState("");
  const [bgColor, setBgColor] = useState("#6366f1");
  const [bgMode, setBgMode] = useState<"solid" | "gradient">("solid");
  const [gradientAngle, setGradientAngle] = useState(135);
  const [gradientStops, setGradientStops] = useState<GradientStop[]>([
    { color: "#6366f1", position: 0 },
    { color: "#a855f7", position: 1 },
  ]);
  const [textColor, setTextColor] = useState("#ffffff");
  const [fontSize, setFontSize] = useState<StoryStyle["fontSize"]>("medium");
  const [textAlign, setTextAlign] = useState<StoryStyle["textAlign"]>("center");

  const [editorTextLayers, setEditorTextLayers] = useState<EditorTextLayer[]>(
    []
  );
  const [editorShapeLayers, setEditorShapeLayers] = useState<
    EditorShapeLayer[]
  >([]);
  const [editorImageLayers, setEditorImageLayers] = useState<
    SlideEditorImageLayer[]
  >([]);
  const [editorLayerOrder, setEditorLayerOrder] = useState<string[]>([]);
  const [selectedEditorLayer, setSelectedEditorLayer] =
    useState<SlideEditorLayerId | null>(null);

  const [showGrid, setShowGrid] = useState(false);
  const [snapGuides, setSnapGuides] = useState(true);
  const [showSafeArea, setShowSafeArea] = useState(false);

  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const bgLibraryInputRef = useRef<HTMLInputElement>(null);
  const layersRef = useRef({
    texts: [] as EditorTextLayer[],
    shapes: [] as EditorShapeLayer[],
    images: [] as SlideEditorImageLayer[],
  });

  const [undoSnapshot, setUndoSnapshot] = useState<StorySlide | null>(null);
  const prevSelectedIdRef = useRef<string | null>(null);

  const normalizedOrder = useMemo(
    () =>
      normalizeFullEditorLayerOrder(
        editorImageLayers,
        editorTextLayers,
        editorShapeLayers,
        editorLayerOrder
      ),
    [
      editorImageLayers,
      editorTextLayers,
      editorShapeLayers,
      editorLayerOrder,
    ]
  );

  const backgroundLibrary = project?.backgroundImageLibrary;
  const libraryKey = useMemo(
    () => (backgroundLibrary ?? []).map((e) => e.assetId).join("\0"),
    [backgroundLibrary]
  );

  const [bgLibThumbs, setBgLibThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      for (const entry of backgroundLibrary ?? []) {
        const blob = await getReferenceBlob(entry.assetId);
        if (cancelled) return;
        if (blob) next[entry.assetId] = URL.createObjectURL(blob);
      }
      if (cancelled) {
        for (const u of Object.values(next)) URL.revokeObjectURL(u);
        return;
      }
      setBgLibThumbs((prev) => {
        for (const u of Object.values(prev)) URL.revokeObjectURL(u);
        return next;
      });
    })();
    return () => {
      cancelled = true;
      setBgLibThumbs((prev) => {
        for (const u of Object.values(prev)) URL.revokeObjectURL(u);
        return {};
      });
    };
  }, [project?.id, libraryKey]);

  const resolvedSlideBackground = useMemo(() => {
    if (bgMode !== "gradient") {
      return {
        backgroundColor: bgColor,
        backgroundGradient: undefined,
      };
    }
    const backgroundGradient = buildGradientFromState(
      gradientAngle,
      gradientStops
    );
    const sorted = cloneStops(gradientStops).sort(
      (a, b) => a.position - b.position
    );
    const backgroundColor = sorted[0]?.color ?? bgColor;
    return { backgroundColor, backgroundGradient };
  }, [bgColor, bgMode, gradientAngle, gradientStops]);

  const editorCanvasBackdrop = useMemo(() => {
    if (!selectedSlide) {
      return { backgroundColor: bgColor } as const;
    }
    const previewSlide: StorySlide = {
      ...selectedSlide,
      style: {
        ...selectedSlide.style,
        backgroundColor: resolvedSlideBackground.backgroundColor,
        backgroundGradient: resolvedSlideBackground.backgroundGradient,
      },
    };
    return cardBackdropStyle(previewSlide);
  }, [selectedSlide, bgColor, resolvedSlideBackground]);

  const editorRasterBg =
    selectedSlide?.type === "text" && selectedSlide.content.backgroundImageUrl
      ? selectedSlide.content.backgroundImageUrl
      : undefined;

  useEffect(() => {
    layersRef.current = {
      texts: editorTextLayers,
      shapes: editorShapeLayers,
      images: editorImageLayers,
    };
  }, [editorTextLayers, editorShapeLayers, editorImageLayers]);

  useEffect(() => {
    if (!selectedSlide) {
      setHeadline("");
      setBodyText("");
      setCtaText("");
      setEditorTextLayers([]);
      setEditorShapeLayers([]);
      setEditorImageLayers([]);
      setEditorLayerOrder([]);
      setUndoSnapshot(null);
      prevSelectedIdRef.current = null;
      return;
    }
    if (prevSelectedIdRef.current !== selectedSlide.id) {
      setUndoSnapshot(null);
      prevSelectedIdRef.current = selectedSlide.id;
    }

    setBgColor(selectedSlide.style.backgroundColor);
    const g = selectedSlide.style.backgroundGradient;
    if (g?.stops && g.stops.length >= 2) {
      setBgMode("gradient");
      setGradientAngle(
        typeof g.angleDeg === "number" && Number.isFinite(g.angleDeg)
          ? g.angleDeg
          : 135
      );
      setGradientStops(cloneStops(g.stops as GradientStop[]));
    } else {
      setBgMode("solid");
      setGradientAngle(135);
      setGradientStops([
        { color: selectedSlide.style.backgroundColor, position: 0 },
        { color: "#a855f7", position: 1 },
      ]);
    }
    setTextColor(selectedSlide.style.textColor);
    setFontSize(selectedSlide.style.fontSize);
    setTextAlign(selectedSlide.style.textAlign);

    if (selectedSlide.type === "text") {
      const texts = getEditorTextLayersForSlide(selectedSlide);
      const shapes = getEditorShapeLayersForSlide(selectedSlide);
      const imgs = selectedSlide.content.editorImageLayers;
      setEditorTextLayers(texts.map((l) => ({ ...l })));
      setEditorShapeLayers(shapes.map((l) => ({ ...l })));
      setEditorImageLayers(imgs ? imgs.map((l) => ({ ...l })) : []);
      setEditorLayerOrder(
        normalizeFullEditorLayerOrder(
          imgs ?? [],
          texts,
          shapes,
          selectedSlide.content.editorLayerOrder
        )
      );
      const sync = syncHeadlineBodyFromTextLayers(texts);
      setHeadline(sync.headline ?? selectedSlide.content.headline ?? "");
      setBodyText(sync.bodyText ?? selectedSlide.content.bodyText ?? "");
    } else {
      setHeadline(selectedSlide.content.headline ?? "");
      setBodyText(selectedSlide.content.bodyText ?? "");
      setCtaText(selectedSlide.content.ctaText ?? "");
      setEditorTextLayers([]);
      setEditorShapeLayers([]);
      setEditorImageLayers([]);
      setEditorLayerOrder([]);
    }
    setSelectedEditorLayer(null);
  }, [selectedSlide?.id, selectedSlide?.updatedAt, selectedSlide?.type]);

  const selectedTextLayer = useMemo(
    () =>
      selectedEditorLayer
        ? editorTextLayers.find((t) => t.id === selectedEditorLayer)
        : undefined,
    [editorTextLayers, selectedEditorLayer]
  );

  const selectedShapeLayer = useMemo(
    () =>
      selectedEditorLayer
        ? editorShapeLayers.find((s) => s.id === selectedEditorLayer)
        : undefined,
    [editorShapeLayers, selectedEditorLayer]
  );

  const selectedImageLayer = useMemo(
    () =>
      selectedEditorLayer
        ? editorImageLayers.find((i) => i.id === selectedEditorLayer)
        : undefined,
    [editorImageLayers, selectedEditorLayer]
  );

  const updateTextLayer = useCallback(
    (id: string, patch: Partial<EditorTextLayer>) => {
      setEditorTextLayers((prev) =>
        prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
      );
    },
    []
  );

  const updateShapeLayer = useCallback(
    (id: string, patch: Partial<EditorShapeLayer>) => {
      setEditorShapeLayers((prev) =>
        prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
      );
    },
    []
  );

  const updateImageLayer = useCallback(
    (id: string, patch: Partial<SlideEditorImageLayer>) => {
      setEditorImageLayers((prev) =>
        prev.map((l) => (l.id === id ? { ...l, ...patch } : l))
      );
    },
    []
  );

  const handleTextLayerRect = useCallback((id: string, r: import("@/types").TextBlockRect) => {
    updateTextLayer(id, { rect: normalizeTextBlockRect(r) });
  }, [updateTextLayer]);

  const handleShapeLayerRect = useCallback((id: string, r: import("@/types").TextBlockRect) => {
    updateShapeLayer(id, { rect: normalizeTextBlockRect(r) });
  }, [updateShapeLayer]);

  const handleImageRectChange = useCallback(
    (id: string, r: import("@/types").TextBlockRect) => {
      updateImageLayer(id, { rect: normalizeTextBlockRect(r) });
    },
    [updateImageLayer]
  );

  const handleAddTextLayer = useCallback(() => {
    if (!selectedSlide || selectedSlide.type !== "text") return;
    setEditorTextLayers((prev) => {
      const layer = createDefaultEditorTextLayer(selectedSlide.style);
      layer.text = "テキスト";
      layer.rect = normalizeTextBlockRect({
        x: 0.12,
        y: Math.min(0.72, 0.18 + prev.length * 0.07),
        w: 0.76,
        h: 0.14,
      });
      const next = [...prev, layer];
      const { shapes, images } = layersRef.current;
      setEditorLayerOrder((ord) =>
        normalizeFullEditorLayerOrder(images, next, shapes, [
          ...ord.filter((x) => x !== layer.id),
          layer.id,
        ])
      );
      setSelectedEditorLayer(layer.id);
      return next;
    });
  }, [selectedSlide]);

  const handleAddShapeLayer = useCallback(() => {
    if (!selectedSlide || selectedSlide.type !== "text") return;
    setEditorShapeLayers((prev) => {
      const layer = createDefaultShapeLayer();
      const next = [...prev, layer];
      const { texts, images } = layersRef.current;
      setEditorLayerOrder((ord) =>
        normalizeFullEditorLayerOrder(images, texts, next, [
          ...ord.filter((x) => x !== layer.id),
          layer.id,
        ])
      );
      setSelectedEditorLayer(layer.id);
      return next;
    });
  }, [selectedSlide]);

  const handleImageFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file?.type.startsWith("image/")) return;
      const layerId = uuidv4();
      const assetId = `editor-img-${layerId}`;
      try {
        await putReferenceBlob(assetId, file);
      } catch {
        return;
      }
      const displayUrl = URL.createObjectURL(file);
      const newLayer: SlideEditorImageLayer = {
        id: layerId,
        assetId,
        rect: DEFAULT_EDITOR_IMAGE_RECT,
        displayUrl,
        opacity: 1,
        rotationDeg: 0,
        brightness: 100,
        contrast: 100,
        saturation: 100,
      };
      setEditorImageLayers((layers) => {
        const next = [...layers, newLayer];
        const { texts, shapes } = layersRef.current;
        setEditorLayerOrder((ord) =>
          normalizeFullEditorLayerOrder(next, texts, shapes, [
            ...ord.filter((x) => x !== newLayer.id),
            newLayer.id,
          ])
        );
        return next;
      });
    },
    []
  );

  const applyUserBackgroundFromLibrary = useCallback(
    async (assetId: string) => {
      if (!selectedSlide) return;
      const prevUrl = selectedSlide.content.backgroundImageUrl;
      if (prevUrl?.startsWith("blob:")) URL.revokeObjectURL(prevUrl);
      const blob = await getReferenceBlob(assetId);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      onUpdateSlide({
        ...selectedSlide,
        content: {
          ...selectedSlide.content,
          userBackgroundAssetId: assetId,
          backgroundImageUrl: url,
          referenceImageAssetId: undefined,
          sourceStoryFileName: undefined,
        },
        style: {
          ...selectedSlide.style,
          overlay: selectedSlide.style.overlay ?? "rgba(0,0,0,0.35)",
          backgroundGradient: undefined,
        },
        updatedAt: new Date().toISOString(),
      });
    },
    [selectedSlide, onUpdateSlide]
  );

  const clearUserBackground = useCallback(() => {
    if (!selectedSlide) return;
    const prevUrl = selectedSlide.content.backgroundImageUrl;
    if (prevUrl?.startsWith("blob:")) URL.revokeObjectURL(prevUrl);
    onUpdateSlide({
      ...selectedSlide,
      content: {
        ...selectedSlide.content,
        userBackgroundAssetId: undefined,
        backgroundImageUrl: undefined,
      },
      updatedAt: new Date().toISOString(),
    });
  }, [selectedSlide, onUpdateSlide]);

  const handleBgLibraryFiles = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      e.target.value = "";
      if (!project || !files?.length) return;
      const newEntries: BackgroundLibraryEntry[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const assetId = `bg-lib-${uuidv4()}`;
        try {
          await putReferenceBlob(assetId, file);
        } catch {
          continue;
        }
        newEntries.push({
          id: uuidv4(),
          assetId,
          createdAt: new Date().toISOString(),
        });
      }
      if (newEntries.length === 0) return;
      onPatchProject({
        backgroundImageLibrary: [
          ...(project.backgroundImageLibrary ?? []),
          ...newEntries,
        ],
      });
    },
    [project, onPatchProject]
  );

  const handleRemoveEditorImage = useCallback((id: string) => {
    setEditorImageLayers((prev) => {
      const layer = prev.find((l) => l.id === id);
      if (layer?.displayUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(layer.displayUrl);
      }
      if (layer?.assetId) {
        void deleteReferenceBlob(layer.assetId);
      }
      const next = prev.filter((l) => l.id !== id);
      const { texts, shapes } = layersRef.current;
      setEditorLayerOrder((ord) =>
        normalizeFullEditorLayerOrder(
          next,
          texts,
          shapes,
          ord.filter((x) => x !== id)
        )
      );
      setSelectedEditorLayer((sel) => (sel === id ? null : sel));
      return next;
    });
  }, []);

  const handleRemoveTextLayer = useCallback(
    (id: string) => {
      setEditorTextLayers((prev) => {
        const next = prev.filter((l) => l.id !== id);
        const { images, shapes } = layersRef.current;
        setEditorLayerOrder((ord) =>
          normalizeFullEditorLayerOrder(
            images,
            next,
            shapes,
            ord.filter((x) => x !== id)
          )
        );
        setSelectedEditorLayer((sel) => (sel === id ? null : sel));
        return next;
      });
    },
    []
  );

  const handleRemoveShapeLayer = useCallback(
    (id: string) => {
      setEditorShapeLayers((prev) => {
        const next = prev.filter((l) => l.id !== id);
        const { images, texts } = layersRef.current;
        setEditorLayerOrder((ord) =>
          normalizeFullEditorLayerOrder(
            images,
            texts,
            next,
            ord.filter((x) => x !== id)
          )
        );
        setSelectedEditorLayer((sel) => (sel === id ? null : sel));
        return next;
      });
    },
    []
  );

  const handleDuplicateLayer = useCallback((id: string) => {
    setEditorTextLayers((p) => {
      const found = p.find((t) => t.id === id);
      if (!found) return p;
      const dup = duplicateTextLayer(found);
      const next = [...p, dup];
      const { images, shapes } = layersRef.current;
      setEditorLayerOrder((ord) =>
        normalizeFullEditorLayerOrder(images, next, shapes, [
          ...ord.filter((x) => x !== dup.id),
          dup.id,
        ])
      );
      setSelectedEditorLayer(dup.id);
      return next;
    });

    setEditorShapeLayers((p) => {
      const found = p.find((s) => s.id === id);
      if (!found) return p;
      const dup = duplicateShapeLayer(found);
      const next = [...p, dup];
      const { images, texts } = layersRef.current;
      setEditorLayerOrder((ord) =>
        normalizeFullEditorLayerOrder(images, texts, next, [
          ...ord.filter((x) => x !== dup.id),
          dup.id,
        ])
      );
      setSelectedEditorLayer(dup.id);
      return next;
    });

    setEditorImageLayers((p) => {
      const found = p.find((i) => i.id === id);
      if (!found) return p;
      const dup: SlideEditorImageLayer = {
        ...found,
        id: uuidv4(),
        assetId: found.assetId,
        rect: normalizeTextBlockRect({
          x: Math.min(0.88, found.rect.x + 0.03),
          y: Math.min(0.88, found.rect.y + 0.03),
          w: found.rect.w,
          h: found.rect.h,
        }),
      };
      const next = [...p, dup];
      const { texts, shapes } = layersRef.current;
      setEditorLayerOrder((ord) =>
        normalizeFullEditorLayerOrder(next, texts, shapes, [
          ...ord.filter((x) => x !== dup.id),
          dup.id,
        ])
      );
      setSelectedEditorLayer(dup.id);
      return next;
    });
  }, []);

  const handleDeleteLayer = useCallback(
    (id: string) => {
      if (editorImageLayers.some((i) => i.id === id)) {
        handleRemoveEditorImage(id);
        return;
      }
      if (editorTextLayers.some((t) => t.id === id)) {
        handleRemoveTextLayer(id);
        return;
      }
      if (editorShapeLayers.some((s) => s.id === id)) {
        handleRemoveShapeLayer(id);
      }
    },
    [
      editorImageLayers,
      editorTextLayers,
      editorShapeLayers,
      handleRemoveEditorImage,
      handleRemoveTextLayer,
      handleRemoveShapeLayer,
    ]
  );

  const handleLayerMoveFront = useCallback(
    (id: SlideEditorLayerId) => {
      setEditorLayerOrder((prev) =>
        moveLayerForward(
          normalizeFullEditorLayerOrder(
            editorImageLayers,
            editorTextLayers,
            editorShapeLayers,
            prev
          ),
          id
        )
      );
    },
    [editorImageLayers, editorTextLayers, editorShapeLayers]
  );

  const handleLayerMoveBack = useCallback(
    (id: SlideEditorLayerId) => {
      setEditorLayerOrder((prev) =>
        moveLayerBackward(
          normalizeFullEditorLayerOrder(
            editorImageLayers,
            editorTextLayers,
            editorShapeLayers,
            prev
          ),
          id
        )
      );
    },
    [editorImageLayers, editorTextLayers, editorShapeLayers]
  );

  const selectedIndex = useMemo(() => {
    if (!selectedSlide) return -1;
    return slides.findIndex((s) => s.id === selectedSlide.id);
  }, [slides, selectedSlide]);

  const previewSlide = useMemo((): StorySlide | null => {
    if (!selectedSlide) return null;
    const textSync = syncHeadlineBodyFromTextLayers(editorTextLayers);
    const baseContent = {
      ...selectedSlide.content,
      headline: (textSync.headline ?? headline) || undefined,
      bodyText: (textSync.bodyText ?? bodyText) || undefined,
      ctaText: ctaText || undefined,
    };
    const textExtras =
      selectedSlide.type === "text"
        ? {
            editorTextLayers:
              editorTextLayers.length > 0 ? editorTextLayers : undefined,
            editorShapeLayers:
              editorShapeLayers.length > 0 ? editorShapeLayers : undefined,
            editorImageLayers: editorImageLayers.length
              ? editorImageLayers
              : undefined,
            editorLayerOrder:
              editorTextLayers.length > 0 ||
              editorShapeLayers.length > 0 ||
              editorImageLayers.length > 0
                ? normalizedOrder
                : undefined,
          }
        : {};
    const firstRect = editorTextLayers[0]?.rect;
    return {
      ...selectedSlide,
      content: { ...baseContent, ...textExtras },
      style: {
        ...selectedSlide.style,
        backgroundColor: resolvedSlideBackground.backgroundColor,
        backgroundGradient: resolvedSlideBackground.backgroundGradient,
        textColor,
        fontSize,
        textAlign,
        ...(selectedSlide.type === "text" && firstRect
          ? { textBlockRect: firstRect }
          : {}),
      },
    };
  }, [
    selectedSlide,
    headline,
    bodyText,
    ctaText,
    resolvedSlideBackground,
    textColor,
    fontSize,
    textAlign,
    editorTextLayers,
    editorShapeLayers,
    editorImageLayers,
    normalizedOrder,
  ]);

  const goPrev = useCallback(() => {
    if (selectedIndex <= 0) return;
    onSelectSlide(slides[selectedIndex - 1]);
  }, [selectedIndex, slides, onSelectSlide]);

  const goNext = useCallback(() => {
    if (selectedIndex < 0 || selectedIndex >= slides.length - 1) return;
    onSelectSlide(slides[selectedIndex + 1]);
  }, [selectedIndex, slides, onSelectSlide]);

  const appendQuickInstruction = useCallback((text: string) => {
    setAiInstruction((prev) =>
      prev.trim() ? `${prev.trim()}\n${text}` : text
    );
  }, []);

  const handleAiEdit = useCallback(async () => {
    if (!selectedSlide || !aiInstruction.trim() || aiLoading) return;
    const slideForAi = previewSlide ?? selectedSlide;
    const before = cloneSlide(selectedSlide);
    setAiLoading(true);
    try {
      let updated: StorySlide;
      if (geminiServerConfigured) {
        const res = await fetch("/api/gemini/edit-slide", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slide: slideForAi,
            instruction: aiInstruction.trim(),
          }),
        });
        const data = (await res.json()) as { slide?: StorySlide };
        if (res.ok && data.slide) {
          updated = data.slide;
        } else {
          updated = await aiEditSlide(slideForAi, aiInstruction.trim());
        }
      } else {
        updated = await aiEditSlide(slideForAi, aiInstruction.trim());
      }
      setUndoSnapshot(before);
      onUpdateSlide(updated);
    } finally {
      setAiLoading(false);
    }
  }, [
    selectedSlide,
    previewSlide,
    aiInstruction,
    aiLoading,
    geminiServerConfigured,
    onUpdateSlide,
  ]);

  const buildTextSlidePayload = useCallback(() => {
    const sync = syncHeadlineBodyFromTextLayers(editorTextLayers);
    const order = normalizeFullEditorLayerOrder(
      editorImageLayers,
      editorTextLayers,
      editorShapeLayers,
      editorLayerOrder
    );
    return {
      editorTextLayers:
        editorTextLayers.length > 0 ? editorTextLayers : undefined,
      editorShapeLayers:
        editorShapeLayers.length > 0 ? editorShapeLayers : undefined,
      editorImageLayers: editorImageLayers.length
        ? editorImageLayers
        : undefined,
      editorLayerOrder:
        editorTextLayers.length > 0 ||
        editorShapeLayers.length > 0 ||
        editorImageLayers.length > 0
          ? order
          : undefined,
      headline: sync.headline,
      bodyText: sync.bodyText,
      textBlockRect: editorTextLayers[0]?.rect,
    };
  }, [
    editorTextLayers,
    editorShapeLayers,
    editorImageLayers,
    editorLayerOrder,
  ]);

  const handleManualSave = useCallback(() => {
    if (!selectedSlide) return;
    const before = cloneSlide(selectedSlide);
    const textPayload =
      selectedSlide.type === "text" ? buildTextSlidePayload() : null;
    const updated: StorySlide = {
      ...selectedSlide,
      content: {
        ...selectedSlide.content,
        headline: headline || undefined,
        bodyText: bodyText || undefined,
        ...(selectedSlide.type === "cta" ? { ctaText: ctaText || undefined } : {}),
        ...(textPayload
          ? {
              headline: textPayload.headline,
              bodyText: textPayload.bodyText,
              editorTextLayers: textPayload.editorTextLayers,
              editorShapeLayers: textPayload.editorShapeLayers,
              editorImageLayers: textPayload.editorImageLayers,
              editorLayerOrder: textPayload.editorLayerOrder,
            }
          : {}),
      },
      style: {
        ...selectedSlide.style,
        backgroundColor: resolvedSlideBackground.backgroundColor,
        backgroundGradient: resolvedSlideBackground.backgroundGradient,
        textColor,
        fontSize,
        textAlign,
        ...(textPayload?.textBlockRect
          ? { textBlockRect: textPayload.textBlockRect }
          : {}),
      },
      updatedAt: new Date().toISOString(),
    };
    setUndoSnapshot(before);
    onUpdateSlide(updated);
  }, [
    selectedSlide,
    headline,
    bodyText,
    ctaText,
    resolvedSlideBackground,
    textColor,
    fontSize,
    textAlign,
    buildTextSlidePayload,
    onUpdateSlide,
  ]);

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) return;
    onUpdateSlide(undoSnapshot);
    setUndoSnapshot(null);
  }, [undoSnapshot, onUpdateSlide]);

  const setGradientStopColor = useCallback((index: number, color: string) => {
    setGradientStops((prev) =>
      prev.map((s, i) => (i === index ? { ...s, color } : s))
    );
  }, []);

  const setGradientStopPosition = useCallback(
    (index: number, position: number) => {
      setGradientStops((prev) =>
        prev.map((s, i) =>
          i === index ? { ...s, position: clamp01(position) } : s
        )
      );
    },
    []
  );

  const addGradientStop = useCallback(() => {
    setGradientStops((prev) => {
      if (prev.length >= 6) return prev;
      const sorted = [...prev].sort((a, b) => a.position - b.position);
      let pos = 0.5;
      if (sorted.length >= 2) {
        let bestGap = 0;
        for (let i = 0; i < sorted.length - 1; i++) {
          const gap = sorted[i + 1].position - sorted[i].position;
          if (gap > bestGap) {
            bestGap = gap;
            pos = sorted[i].position + gap / 2;
          }
        }
      }
      const color = sorted[Math.floor(sorted.length / 2)]?.color ?? "#ffffff";
      return [...prev, { color, position: clamp01(pos) }];
    });
  }, []);

  const removeGradientStop = useCallback((index: number) => {
    setGradientStops((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((_, i) => i !== index);
    });
  }, []);

  const canNavigate = slides.length > 0 && selectedIndex >= 0;
  const showEmptyCenter = !selectedSlide || !previewSlide;

  const orderForList = normalizedOrder;

  return (
    <div
      className="flex min-h-0 flex-1 gap-3 p-3"
      style={{ backgroundColor: SURFACE, color: "#e2e8f0" }}
    >
      <aside
        className="flex min-h-0 w-[140px] shrink-0 flex-col overflow-hidden rounded-xl border border-white/5"
        style={{ backgroundColor: SURFACE_LIGHT }}
      >
        <div className="border-b border-white/5 px-2 py-2 text-xs font-semibold text-white/70">
          スライド
        </div>
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
          {slides.length === 0 ? (
            <p className="px-1 text-[11px] leading-snug text-white/45">
              プロジェクトにスライドがありません
            </p>
          ) : (
            slides.map((slide) => (
              <div key={slide.id} className="flex justify-center">
                <StorySlideCard
                  slide={slide}
                  compact
                  isSelected={selectedSlide?.id === slide.id}
                  onClick={() => onSelectSlide(slide)}
                />
              </div>
            ))
          )}
        </div>
      </aside>

      <section
        className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-xl border border-white/5 px-3 py-3 sm:px-4 sm:py-4"
        style={{ backgroundColor: SURFACE_LIGHT }}
      >
        {showEmptyCenter ? (
          <p className="max-w-[200px] text-center text-sm text-white/50">
            スライドを選択してください
          </p>
        ) : (
          <div className="flex w-full flex-col items-center gap-4">
            <div className="flex items-center gap-2 text-sm text-white/80">
              <span className="tabular-nums">
                {selectedSlide!.dayIndex + 1}日目
              </span>
              <span className="text-white/35">·</span>
              <span className="tabular-nums">
                {selectedSlide!.slideIndex + 1}枚目
              </span>
              <span className="text-white/35">/</span>
              <span className="tabular-nums text-white/55">
                全{slides.length}枚
              </span>
            </div>

            <div className="flex items-center justify-center gap-3 sm:gap-5">
              <button
                type="button"
                aria-label="前のスライド"
                disabled={!canNavigate || selectedIndex <= 0}
                onClick={goPrev}
                className="shrink-0 rounded-lg p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronLeft className="size-8 sm:size-9" strokeWidth={1.75} />
              </button>

              {selectedSlide!.type === "text" ? (
                <EditorStoryCanvas
                  className="aspect-[9/16] h-[min(460px,calc(100dvh-12.5rem))] w-auto max-w-full"
                  backgroundColor={resolvedSlideBackground.backgroundColor}
                  canvasBackdropStyle={editorCanvasBackdrop}
                  rasterBackgroundUrl={editorRasterBg}
                  rasterOverlay={selectedSlide?.style.overlay}
                  textLayers={editorTextLayers}
                  shapeLayers={editorShapeLayers}
                  imageLayers={editorImageLayers}
                  layerOrder={normalizedOrder}
                  selectedLayerId={selectedEditorLayer}
                  onSelectLayer={setSelectedEditorLayer}
                  onTextLayerTextChange={(id, text) =>
                    updateTextLayer(id, { text })
                  }
                  onTextLayerRectChange={handleTextLayerRect}
                  onShapeLayerRectChange={handleShapeLayerRect}
                  onImageRectChange={handleImageRectChange}
                  showGrid={showGrid}
                  snapGuides={snapGuides}
                  showSafeArea={showSafeArea}
                  onDuplicateLayer={handleDuplicateLayer}
                  onDeleteLayer={handleDeleteLayer}
                />
              ) : (
                <StorySlideCard slide={previewSlide!} editorPreview />
              )}

              <button
                type="button"
                aria-label="次のスライド"
                disabled={
                  !canNavigate || selectedIndex >= slides.length - 1
                }
                onClick={goNext}
                className="shrink-0 rounded-lg p-2 text-white/80 transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronRight className="size-8 sm:size-9" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!undoSnapshot}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 disabled:opacity-40"
              >
                <RotateCcw className="size-3.5" />
                元に戻す
              </button>
            </div>
          </div>
        )}
      </section>

      <aside
        className="flex min-h-0 w-[min(100%,380px)] shrink-0 flex-col overflow-hidden rounded-xl border border-white/5"
        style={{ backgroundColor: SURFACE_LIGHT }}
      >
        <div className="flex border-b border-white/5">
          <button
            type="button"
            onClick={() => setRightTab("ai")}
            className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
              rightTab === "ai"
                ? "text-white"
                : "text-white/45 hover:text-white/70"
            }`}
            style={{
              borderBottom:
                rightTab === "ai" ? `2px solid ${PRIMARY}` : "2px solid transparent",
            }}
          >
            <Sparkles className="size-3.5" />
            AI編集
          </button>
          <button
            type="button"
            onClick={() => setRightTab("manual")}
            className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
              rightTab === "manual"
                ? "text-white"
                : "text-white/45 hover:text-white/70"
            }`}
            style={{
              borderBottom:
                rightTab === "manual"
                  ? `2px solid ${PRIMARY}`
                  : "2px solid transparent",
            }}
          >
            <MessageSquare className="size-3.5" />
            手動編集
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto p-3">
          {!selectedSlide ? (
            <p className="text-center text-sm text-white/45">
              スライドを選択してください
            </p>
          ) : rightTab === "ai" ? (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-white/65">
                  <Type className="size-3.5" />
                  修正の指示
                </span>
                <textarea
                  value={aiInstruction}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  rows={5}
                  placeholder="例: もっと短く、フレンドリーに"
                  className="resize-none rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white placeholder:text-white/30 focus:border-indigo-500/60 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                />
              </label>

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-white/45">
                  クイック指示
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_INSTRUCTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => appendQuickInstruction(q)}
                      className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white/80 transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/10"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleAiEdit}
                disabled={aiLoading || !aiInstruction.trim()}
                className="mt-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity disabled:opacity-45"
                style={{ backgroundColor: PRIMARY }}
              >
                {aiLoading ? (
                  <>
                    <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    処理中…
                  </>
                ) : (
                  <>
                    <Wand2 className="size-4" />
                    AIで修正
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="space-y-3 rounded-lg border border-white/10 bg-[#1e1e2e] p-3">
                <p className="flex items-center gap-2 text-xs font-semibold text-white/80">
                  <ImagePlus className="size-3.5 text-violet-300" />
                  背景画像ライブラリ
                </p>
                <p className="text-[10px] leading-snug text-white/40">
                  ローカルから追加した画像はプロジェクトに保存されます。サムネイルをタップするたびに、このスライドの背景に何度でも設定できます。
                </p>
                <input
                  ref={bgLibraryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleBgLibraryFiles(e)}
                />
                <button
                  type="button"
                  disabled={!project}
                  onClick={() => bgLibraryInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    background:
                      "linear-gradient(90deg, #7c3aed 0%, #a855f7 100%)",
                  }}
                >
                  <Upload className="size-4 shrink-0" />
                  ファイルをアップロード
                </button>
                <div className="flex border-b border-white/10">
                  <span
                    className="flex-1 border-b-2 pb-2 text-center text-xs font-semibold text-white"
                    style={{ borderColor: PRIMARY }}
                  >
                    画像
                  </span>
                  <span className="flex-1 pb-2 text-center text-xs text-white/35">
                    動画
                  </span>
                  <span className="flex-1 pb-2 text-center text-xs text-white/35">
                    オーディオ
                  </span>
                </div>
                <p className="text-[10px] text-white/35">
                  ※ 動画・オーディオは未対応（表示のみ）
                </p>
                <div className="grid max-h-52 grid-cols-3 gap-2 overflow-y-auto pr-0.5">
                  {(backgroundLibrary ?? []).length === 0 ? (
                    <p className="col-span-3 py-6 text-center text-[11px] text-white/35">
                      まだありません。上のボタンから追加してください。
                    </p>
                  ) : (
                    (backgroundLibrary ?? []).map((entry) => {
                      const src = bgLibThumbs[entry.assetId];
                      const isCurrent =
                        selectedSlide.content.userBackgroundAssetId ===
                        entry.assetId;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          title="このスライドの背景に設定"
                          onClick={() =>
                            void applyUserBackgroundFromLibrary(entry.assetId)
                          }
                          className={`relative aspect-[9/16] overflow-hidden rounded-lg border bg-black/40 transition hover:ring-2 hover:ring-violet-400/50 ${
                            isCurrent
                              ? "border-violet-500/60 ring-2 ring-violet-400/70"
                              : "border-white/10"
                          }`}
                        >
                          {src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={src}
                              alt=""
                              className="size-full object-cover"
                              draggable={false}
                            />
                          ) : (
                            <span className="flex size-full items-center justify-center text-[10px] text-white/30">
                              …
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
                <button
                  type="button"
                  onClick={clearUserBackground}
                  disabled={!selectedSlide.content.userBackgroundAssetId}
                  className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white/80 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  背景画像を外す
                </button>
              </div>

              <div className="space-y-3 border-b border-white/5 pb-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-white/65">
                  <Palette className="size-3.5" />
                  スライド背景（色）
                </p>
                <div className="flex rounded-lg border border-white/10 bg-[#1e1e2e] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const sorted = [...gradientStops].sort(
                        (a, b) => a.position - b.position
                      );
                      setBgMode("solid");
                      setBgColor(sorted[0]?.color ?? bgColor);
                    }}
                    className={`flex-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                      bgMode === "solid"
                        ? "bg-indigo-500/35 text-white"
                        : "text-white/45 hover:text-white/75"
                    }`}
                  >
                    単色
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBgMode("gradient");
                      setGradientStops((prev) => {
                        if (prev.length < 2) {
                          return [
                            { color: bgColor, position: 0 },
                            { color: "#a855f7", position: 1 },
                          ];
                        }
                        const byPos = prev
                          .map((stop, idx) => ({ stop, idx }))
                          .sort(
                            (a, b) => a.stop.position - b.stop.position
                          );
                        const firstIdx = byPos[0]?.idx ?? 0;
                        return prev.map((s, i) =>
                          i === firstIdx ? { ...s, color: bgColor } : s
                        );
                      });
                    }}
                    className={`flex-1 rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                      bgMode === "gradient"
                        ? "bg-indigo-500/35 text-white"
                        : "text-white/45 hover:text-white/75"
                    }`}
                  >
                    グラデーション
                  </button>
                </div>
                {bgMode === "solid" ? (
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-white/45">背景色</span>
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent"
                    />
                  </label>
                ) : (
                  <div className="space-y-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-white/45">
                        角度（{gradientAngle}°）
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={gradientAngle}
                        onChange={(e) =>
                          setGradientAngle(Number(e.target.value))
                        }
                        className="w-full accent-indigo-400"
                      />
                    </label>
                    <div className="space-y-2">
                      <span className="text-[11px] text-white/45">
                        色のストップ（位置 0〜100%）
                      </span>
                      {[...gradientStops]
                        .map((s, i) => ({ s, i }))
                        .sort((a, b) => a.s.position - b.s.position)
                        .map(({ s, i }) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-end gap-2 rounded-lg border border-white/10 bg-[#1e1e2e] p-2"
                          >
                            <label className="flex min-w-[4.5rem] flex-1 flex-col gap-0.5">
                              <span className="text-[10px] text-white/35">
                                色
                              </span>
                              <input
                                type="color"
                                value={s.color}
                                onChange={(e) =>
                                  setGradientStopColor(i, e.target.value)
                                }
                                className="h-8 w-full min-w-0 cursor-pointer rounded border border-white/10 bg-transparent"
                              />
                            </label>
                            <label className="flex w-[5.5rem] flex-col gap-0.5">
                              <span className="text-[10px] text-white/35">
                                位置 %
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                value={Math.round(s.position * 100)}
                                onChange={(e) =>
                                  setGradientStopPosition(
                                    i,
                                    (Number(e.target.value) || 0) / 100
                                  )
                                }
                                className="rounded border border-white/10 bg-[#2a2a3e] px-2 py-1 text-xs text-white"
                              />
                            </label>
                            <button
                              type="button"
                              title="このストップを削除"
                              disabled={gradientStops.length <= 2}
                              onClick={() => removeGradientStop(i)}
                              className="mb-0.5 rounded border border-white/10 px-2 py-1 text-[10px] text-rose-200/90 transition hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              削除
                            </button>
                          </div>
                        ))}
                    </div>
                    <button
                      type="button"
                      disabled={gradientStops.length >= 6}
                      onClick={addGradientStop}
                      className="w-full rounded-lg border border-dashed border-white/20 py-2 text-[11px] font-medium text-white/60 transition hover:border-indigo-500/40 hover:bg-indigo-500/10 hover:text-white/85 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      ＋ ストップを追加（最大6）
                    </button>
                    <p className="text-[10px] leading-snug text-white/35">
                      単色に戻すと、グラデの先頭の色が背景色として使われます。
                    </p>
                  </div>
                )}
              </div>

              {selectedSlide.type !== "text" ? (
                <>
                  <div className="space-y-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-white/65">
                        見出し
                      </span>
                      <input
                        type="text"
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        className="rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white focus:border-indigo-500/60 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-white/65">
                        本文
                      </span>
                      <textarea
                        value={bodyText}
                        onChange={(e) => setBodyText(e.target.value)}
                        rows={4}
                        className="resize-y rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white focus:border-indigo-500/60 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                      />
                    </label>
                    {selectedSlide.type === "cta" ? (
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-white/65">
                          CTAテキスト
                        </span>
                        <input
                          type="text"
                          value={ctaText}
                          onChange={(e) => setCtaText(e.target.value)}
                          className="rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white focus:border-indigo-500/60 focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                        />
                      </label>
                    ) : null}
                  </div>
                  <div className="space-y-3 border-t border-white/5 pt-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-white/45">文字色</span>
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] text-white/45">
                        文字サイズ
                      </span>
                      <select
                        value={fontSize}
                        onChange={(e) =>
                          setFontSize(e.target.value as StoryStyle["fontSize"])
                        }
                        className="rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white"
                      >
                        <option value="small">小</option>
                        <option value="medium">中</option>
                        <option value="large">大</option>
                      </select>
                    </label>
                    <div>
                      <span className="text-[11px] text-white/45">配置</span>
                      <div className="mt-1 flex gap-1">
                        {(
                          [
                            { v: "left" as const, Icon: AlignLeft },
                            { v: "center" as const, Icon: AlignCenter },
                            { v: "right" as const, Icon: AlignRight },
                          ] as const
                        ).map(({ v, Icon }) => (
                          <button
                            key={v}
                            type="button"
                            aria-label={v}
                            onClick={() => setTextAlign(v)}
                            className={`flex flex-1 items-center justify-center rounded-lg border py-2 transition-colors ${
                              textAlign === v
                                ? "border-indigo-500/70 bg-indigo-500/20 text-white"
                                : "border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
                            }`}
                          >
                            <Icon className="size-4" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : null}

              {selectedSlide.type === "text" ? (
                <>
                  <div className="flex flex-wrap gap-2 border-b border-white/5 pb-3">
                    <button
                      type="button"
                      onClick={() => setShowGrid((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        showGrid
                          ? "border-indigo-500/60 bg-indigo-500/20 text-white"
                          : "border-white/10 bg-white/5 text-white/75"
                      }`}
                    >
                      <Grid3x3 className="size-3.5" />
                      グリッド
                    </button>
                    <button
                      type="button"
                      onClick={() => setSnapGuides((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        snapGuides
                          ? "border-indigo-500/60 bg-indigo-500/20 text-white"
                          : "border-white/10 bg-white/5 text-white/75"
                      }`}
                    >
                      <Magnet className="size-3.5" />
                      スナップ
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSafeArea((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                        showSafeArea
                          ? "border-amber-500/50 bg-amber-500/15 text-white"
                          : "border-white/10 bg-white/5 text-white/75"
                      }`}
                    >
                      <Shield className="size-3.5" />
                      セーフ
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleAddTextLayer}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-medium text-white/85 min-[380px]:flex-none"
                    >
                      <Plus className="size-3.5" />
                      テキスト
                    </button>
                    <button
                      type="button"
                      onClick={handleAddShapeLayer}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-medium text-white/85 min-[380px]:flex-none"
                    >
                      <Square className="size-3.5" />
                      図形
                    </button>
                    <input
                      ref={imageFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageFileChange}
                    />
                    <button
                      type="button"
                      onClick={() => imageFileInputRef.current?.click()}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-[11px] font-medium text-white/85 min-[380px]:flex-none"
                    >
                      <ImagePlus className="size-3.5" />
                      画像
                    </button>
                  </div>

                  <div className="space-y-2 border-t border-white/5 pt-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-white/65">
                      <Layers className="size-3.5" />
                      レイヤー
                    </p>
                    <p className="text-[10px] text-white/40">
                      上ほど前面。キャンバスをクリックでフォーカス後、矢印キーで移動、Ctrl+D
                      で複製、Del で削除。
                    </p>
                    <ul className="space-y-1.5">
                      {[...orderForList].reverse().map((layerId) => {
                        const ord = orderForList;
                        const idx = ord.indexOf(layerId);
                        return (
                          <li
                            key={layerId}
                            className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5"
                          >
                            <button
                              type="button"
                              className="min-w-0 flex-1 truncate text-left text-[11px] text-white/85"
                              onClick={() => setSelectedEditorLayer(layerId)}
                            >
                              {layerLabel(
                                layerId,
                                editorTextLayers,
                                editorShapeLayers,
                                editorImageLayers
                              )}
                            </button>
                            <button
                              type="button"
                              title="最前面へ"
                              aria-label="最前面へ"
                              disabled={idx >= ord.length - 1}
                              onClick={() => handleLayerMoveFront(layerId)}
                              className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-25"
                            >
                              <ChevronUp className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="最背面へ"
                              aria-label="最背面へ"
                              disabled={idx <= 0}
                              onClick={() => handleLayerMoveBack(layerId)}
                              className="rounded p-1 text-white/60 hover:bg-white/10 hover:text-white disabled:opacity-25"
                            >
                              <ChevronDown className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              title="削除"
                              aria-label="削除"
                              onClick={() => handleDeleteLayer(layerId)}
                              className="rounded p-1 text-rose-300/90 hover:bg-rose-500/20"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {selectedTextLayer ? (
                    <div className="space-y-3 border-t border-white/5 pt-3">
                      <p className="text-xs font-semibold text-white/65">
                        選択中のテキスト
                      </p>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">内容</span>
                        <textarea
                          value={selectedTextLayer.text}
                          onChange={(e) =>
                            updateTextLayer(selectedTextLayer.id, {
                              text: e.target.value,
                            })
                          }
                          rows={3}
                          className="resize-y rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">フォント</span>
                        <select
                          value={selectedTextLayer.fontFamily}
                          onChange={(e) =>
                            updateTextLayer(selectedTextLayer.id, {
                              fontFamily: e.target.value,
                            })
                          }
                          className="rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white"
                        >
                          {!EDITOR_FONT_OPTIONS.some(
                            (f) => f.value === selectedTextLayer.fontFamily
                          ) ? (
                            <option value={selectedTextLayer.fontFamily}>
                              {selectedTextLayer.fontFamily}（現在）
                            </option>
                          ) : null}
                          {EDITOR_FONT_OPTIONS.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">
                            サイズ(px)
                          </span>
                          <input
                            type="number"
                            min={24}
                            max={140}
                            value={Math.round(selectedTextLayer.fontSizePx)}
                            onChange={(e) =>
                              updateTextLayer(selectedTextLayer.id, {
                                fontSizePx: Number(e.target.value) || 40,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-sm text-white"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">太さ</span>
                          <select
                            value={selectedTextLayer.fontWeight}
                            onChange={(e) =>
                              updateTextLayer(selectedTextLayer.id, {
                                fontWeight: Number(e.target.value),
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-sm text-white"
                          >
                            <option value={400}>標準</option>
                            <option value={500}>中</option>
                            <option value={600}>やや太</option>
                            <option value={700}>太字</option>
                          </select>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">
                            行間
                          </span>
                          <input
                            type="number"
                            step={0.05}
                            min={1}
                            max={2.5}
                            value={selectedTextLayer.lineHeight}
                            onChange={(e) =>
                              updateTextLayer(selectedTextLayer.id, {
                                lineHeight: Number(e.target.value) || 1.35,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-sm text-white"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">
                            字間(px)
                          </span>
                          <input
                            type="number"
                            step={0.5}
                            min={-2}
                            max={20}
                            value={selectedTextLayer.letterSpacing}
                            onChange={(e) =>
                              updateTextLayer(selectedTextLayer.id, {
                                letterSpacing: Number(e.target.value) || 0,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-sm text-white"
                          />
                        </label>
                      </div>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">文字色</span>
                        <input
                          type="color"
                          value={selectedTextLayer.color}
                          onChange={(e) =>
                            updateTextLayer(selectedTextLayer.id, {
                              color: e.target.value,
                            })
                          }
                          className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          影 (CSS)
                        </span>
                        <input
                          type="text"
                          value={selectedTextLayer.textShadow ?? ""}
                          onChange={(e) =>
                            updateTextLayer(selectedTextLayer.id, {
                              textShadow: e.target.value || undefined,
                            })
                          }
                          placeholder="0 2px 8px rgba(0,0,0,0.45)"
                          className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-xs text-white placeholder:text-white/25"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          背面ハイライト
                        </span>
                        <input
                          type="text"
                          value={selectedTextLayer.textHighlight ?? ""}
                          onChange={(e) =>
                            updateTextLayer(selectedTextLayer.id, {
                              textHighlight: e.target.value || undefined,
                            })
                          }
                          placeholder="rgba(0,0,0,0.35) または空"
                          className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-xs text-white placeholder:text-white/25"
                        />
                      </label>
                      <div>
                        <span className="text-[11px] text-white/45">配置</span>
                        <div className="mt-1 flex gap-1">
                          {(
                            [
                              { v: "left" as const, Icon: AlignLeft },
                              { v: "center" as const, Icon: AlignCenter },
                              { v: "right" as const, Icon: AlignRight },
                            ] as const
                          ).map(({ v, Icon }) => (
                            <button
                              key={v}
                              type="button"
                              aria-label={v}
                              onClick={() =>
                                updateTextLayer(selectedTextLayer.id, {
                                  textAlign: v,
                                })
                              }
                              className={`flex flex-1 items-center justify-center rounded-lg border py-2 transition-colors ${
                                selectedTextLayer.textAlign === v
                                  ? "border-indigo-500/70 bg-indigo-500/20 text-white"
                                  : "border-white/10 bg-white/5 text-white/60 hover:bg-white/10"
                              }`}
                            >
                              <Icon className="size-4" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {selectedShapeLayer ? (
                    <div className="space-y-3 border-t border-white/5 pt-3">
                      <p className="text-xs font-semibold text-white/65">
                        選択中の図形
                      </p>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">種類</span>
                        <select
                          value={selectedShapeLayer.shapeType}
                          onChange={(e) =>
                            updateShapeLayer(selectedShapeLayer.id, {
                              shapeType: e.target.value as EditorShapeLayer["shapeType"],
                            })
                          }
                          className="rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white"
                        >
                          <option value="rect">角丸矩形</option>
                          <option value="ellipse">円・楕円</option>
                          <option value="line">ライン</option>
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">塗り</span>
                          <input
                            type="text"
                            value={selectedShapeLayer.fill}
                            onChange={(e) =>
                              updateShapeLayer(selectedShapeLayer.id, {
                                fill: e.target.value,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-xs text-white"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">線色</span>
                          <input
                            type="text"
                            value={selectedShapeLayer.stroke}
                            onChange={(e) =>
                              updateShapeLayer(selectedShapeLayer.id, {
                                stroke: e.target.value,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-xs text-white"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-white/45">
                            線の太さ
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={16}
                            value={selectedShapeLayer.strokeWidth}
                            onChange={(e) =>
                              updateShapeLayer(selectedShapeLayer.id, {
                                strokeWidth: Number(e.target.value) || 0,
                              })
                            }
                            className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-sm text-white"
                          />
                        </label>
                        {selectedShapeLayer.shapeType === "rect" ? (
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] text-white/45">
                              角丸(px)
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={80}
                              value={selectedShapeLayer.borderRadius}
                              onChange={(e) =>
                                updateShapeLayer(selectedShapeLayer.id, {
                                  borderRadius: Number(e.target.value) || 0,
                                })
                              }
                              className="rounded-lg border border-white/10 bg-[#1e1e2e] px-2 py-1.5 text-sm text-white"
                            />
                          </label>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {selectedImageLayer ? (
                    <div className="space-y-3 border-t border-white/5 pt-3">
                      <p className="text-xs font-semibold text-white/65">
                        選択中の画像
                      </p>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          不透明度 ({Math.round((selectedImageLayer.opacity ?? 1) * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={selectedImageLayer.opacity ?? 1}
                          onChange={(e) =>
                            updateImageLayer(selectedImageLayer.id, {
                              opacity: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          回転 (度)
                        </span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={selectedImageLayer.rotationDeg ?? 0}
                          onChange={(e) =>
                            updateImageLayer(selectedImageLayer.id, {
                              rotationDeg: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          明るさ ({selectedImageLayer.brightness ?? 100}%)
                        </span>
                        <input
                          type="range"
                          min={40}
                          max={180}
                          value={selectedImageLayer.brightness ?? 100}
                          onChange={(e) =>
                            updateImageLayer(selectedImageLayer.id, {
                              brightness: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          コントラスト ({selectedImageLayer.contrast ?? 100}%)
                        </span>
                        <input
                          type="range"
                          min={40}
                          max={180}
                          value={selectedImageLayer.contrast ?? 100}
                          onChange={(e) =>
                            updateImageLayer(selectedImageLayer.id, {
                              contrast: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">
                          彩度 ({selectedImageLayer.saturation ?? 100}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          value={selectedImageLayer.saturation ?? 100}
                          onChange={(e) =>
                            updateImageLayer(selectedImageLayer.id, {
                              saturation: Number(e.target.value),
                            })
                          }
                          className="w-full"
                        />
                      </label>
                    </div>
                  ) : null}
                </>
              ) : null}

              <button
                type="button"
                onClick={handleManualSave}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/15"
              >
                <Save className="size-4" />
                保存
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
