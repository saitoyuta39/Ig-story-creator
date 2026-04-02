import { v4 as uuidv4 } from "uuid";
import type {
  LaunchProject,
  ReferenceData,
  StorySlide,
  AccountProfile,
  DayGroup,
  LaunchPhase,
} from "@/types";
import { persistEditorImageLayers } from "@/lib/editorLayers";

export const STORAGE_KEY = "instagram-story-creator";

function getPhaseForDay(dayIndex: number, totalDays: number): LaunchPhase {
  const ratio = dayIndex / totalDays;
  if (ratio < 0.1) return "pre_launch";
  if (ratio < 0.25) return "awareness";
  if (ratio < 0.45) return "engagement";
  if (ratio < 0.65) return "anticipation";
  if (ratio < 0.8) return "launch";
  if (ratio < 0.92) return "urgency";
  return "close";
}

export function getDayGroups(project: LaunchProject): DayGroup[] {
  const groups: Map<number, StorySlide[]> = new Map();

  for (const slide of project.slides) {
    const existing = groups.get(slide.dayIndex) || [];
    existing.push(slide);
    groups.set(slide.dayIndex, existing);
  }

  const startDate = new Date(project.startDate);
  const result: DayGroup[] = [];

  for (let day = 0; day < project.totalDays; day++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + day);
    const slides = groups.get(day) || [];
    slides.sort((a, b) => a.slideIndex - b.slideIndex);

    result.push({
      dayIndex: day,
      date: date.toISOString().split("T")[0],
      label: `${day + 1}日目`,
      phase: getPhaseForDay(day, project.totalDays),
      slides,
    });
  }

  return result;
}

export function saveToStorage(key: string, data: unknown): void {
  if (typeof window !== "undefined") {
    localStorage.setItem(`${STORAGE_KEY}-${key}`, JSON.stringify(data));
  }
}

export function loadFromStorage<T>(key: string): T | null {
  if (typeof window !== "undefined") {
    const raw = localStorage.getItem(`${STORAGE_KEY}-${key}`);
    if (raw) return JSON.parse(raw) as T;
  }
  return null;
}

export function createProject(
  name: string,
  description: string
): LaunchProject {
  return {
    id: uuidv4(),
    name,
    description,
    referenceDataIds: [],
    startDate: new Date().toISOString().split("T")[0],
    maxSlidesPerDay: 10,
    targetAvgSlidesPerDay: 6,
    totalSlidesMax: 102,
    totalDays: 17,
    slides: [],
    status: "draft",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function createReferenceData(
  name: string,
  type: ReferenceData["type"],
  content: string
): ReferenceData {
  return {
    id: uuidv4(),
    name,
    type,
    content,
    uploadedAt: new Date().toISOString(),
  };
}

export function createSlide(
  dayIndex: number,
  slideIndex: number,
  type: StorySlide["type"] = "text"
): StorySlide {
  return {
    id: uuidv4(),
    dayIndex,
    slideIndex,
    type,
    content: {
      headline: "",
      bodyText: "",
    },
    style: {
      backgroundColor: "#1e1e2e",
      textColor: "#ffffff",
      fontFamily: "Noto Sans JP",
      fontSize: "medium",
      textAlign: "center",
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function createAccountProfile(
  username: string
): AccountProfile {
  return {
    id: uuidv4(),
    username,
    description: "",
    colorPalette: ["#6366f1", "#ec4899", "#f59e0b"],
    atmosphere: "",
    textDensity: "medium",
    worldView: "",
    samplePosts: [],
    analyzedAt: new Date().toISOString(),
  };
}

/** localStorage 保存用: blob: URL は容量・寿命の都合で落とし、assetId で復元する */
export function stripBlobUrlsFromSlides(slides: StorySlide[]): StorySlide[] {
  return slides.map((s) => ({
    ...s,
    content: {
      ...s.content,
      ...(s.content.backgroundImageUrl?.startsWith("blob:")
        ? { backgroundImageUrl: undefined }
        : {}),
      ...(s.content.imageUrl?.startsWith("blob:")
        ? { imageUrl: undefined }
        : {}),
      editorImageLayers: persistEditorImageLayers(s.content.editorImageLayers),
    },
  }));
}

export async function hydrateSlidesWithReferenceBlobs(
  slides: StorySlide[],
  getBlob: (id: string) => Promise<Blob | undefined>
): Promise<StorySlide[]> {
  return Promise.all(
    slides.map(async (s) => {
      let next = s;
      const userBgId = s.content.userBackgroundAssetId;
      const refId = s.content.referenceImageAssetId;
      if (userBgId) {
        const blob = await getBlob(userBgId);
        if (blob) {
          const url = URL.createObjectURL(blob);
          next = {
            ...next,
            content: {
              ...next.content,
              backgroundImageUrl: url,
            },
          };
        }
      } else if (refId) {
        const blob = await getBlob(refId);
        if (blob) {
          const url = URL.createObjectURL(blob);
          next = {
            ...next,
            content: {
              ...next.content,
              backgroundImageUrl: url,
            },
          };
        }
      }
      const layers = next.content.editorImageLayers;
      if (!layers?.length) return next;
      const resolved = await Promise.all(
        layers.map(async (l) => {
          const blob = await getBlob(l.assetId);
          const displayUrl = blob ? URL.createObjectURL(blob) : undefined;
          return { ...l, displayUrl };
        })
      );
      return {
        ...next,
        content: {
          ...next.content,
          editorImageLayers: resolved,
        },
      };
    })
  );
}
