import type { CSSProperties } from "react";
import type { StorySlide } from "@/types";

/** StorySlideCard 外枠・編集キャンバス用の背景スタイル（単色 / 線形グラデ） */
export function cardBackdropStyle(slide: StorySlide): CSSProperties {
  const rasterForUnderlay =
    slide.type !== "image" && slide.content.backgroundImageUrl;
  if (rasterForUnderlay) {
    return { backgroundColor: slide.style.backgroundColor };
  }
  const g = slide.style.backgroundGradient;
  if (g?.stops?.length) {
    const stops = g.stops
      .map((s) => `${s.color} ${Math.round(s.position * 100)}%`)
      .join(", ");
    return {
      backgroundColor: slide.style.backgroundColor,
      backgroundImage: `linear-gradient(${g.angleDeg}deg, ${stops})`,
    };
  }
  return { backgroundColor: slide.style.backgroundColor };
}
