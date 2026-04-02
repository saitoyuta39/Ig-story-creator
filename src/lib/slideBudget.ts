import type {
  GenerationConfig,
  LaunchProject,
  StoryPlan,
  StoryPlanEntry,
} from "@/types";

export interface SlideBudgetParams {
  totalDays: number;
  maxSlidesPerDay: number;
  totalSlidesMax: number;
  targetAvgSlidesPerDay: number;
}

function clampInt(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/** ユーザー設定の整合性（API・Generate タブ用） */
export function validateUserSlideBudget(
  p: SlideBudgetParams
): { ok: true } | { ok: false; message: string } {
  if (!Number.isFinite(p.totalDays) || p.totalDays < 1) {
    return { ok: false, message: "総日数が不正です。" };
  }
  if (!Number.isFinite(p.maxSlidesPerDay) || p.maxSlidesPerDay < 1) {
    return { ok: false, message: "1日あたり上限は1以上にしてください。" };
  }
  if (!Number.isFinite(p.totalSlidesMax) || p.totalSlidesMax < p.totalDays) {
    return {
      ok: false,
      message: `合計上限は総日数（${p.totalDays}日）以上にしてください（各日最低1枚のため）。`,
    };
  }
  const maxPossible = p.totalDays * p.maxSlidesPerDay;
  if (p.totalSlidesMax > maxPossible) {
    return {
      ok: false,
      message: `合計上限は ${maxPossible} 枚以下にしてください（${p.totalDays}日×上限${p.maxSlidesPerDay}枚）。`,
    };
  }
  if (
    Number.isFinite(p.targetAvgSlidesPerDay) &&
    p.targetAvgSlidesPerDay * p.totalDays > p.totalSlidesMax + 1e-6
  ) {
    return {
      ok: false,
      message:
        "目標平均×日数が合計上限を超えています。平均を下げるか合計上限を上げてください。",
    };
  }
  return { ok: true };
}

function effectiveMaxSum(p: SlideBudgetParams): number {
  return Math.min(p.totalSlidesMax, p.totalDays * p.maxSlidesPerDay);
}

/** AI 出力や欠損をユーザー制約内の配列に修復 */
export function repairSlidesPerDayByDay(
  raw: unknown,
  params: SlideBudgetParams
): number[] {
  const v = validateUserSlideBudget(params);
  if (!v.ok) {
    const n = Math.max(1, Math.floor(params.totalDays) || 1);
    return Array.from({ length: n }, () => 1);
  }

  const effCap = effectiveMaxSum(params);
  let arr: number[] = [];
  if (Array.isArray(raw)) {
    arr = raw.map((x) => {
      const n = typeof x === "number" ? x : Number(x);
      return Number.isFinite(n) ? Math.floor(n) : NaN;
    });
  }

  const defaultCell = clampInt(
    params.targetAvgSlidesPerDay,
    1,
    params.maxSlidesPerDay
  );

  while (arr.length < params.totalDays) {
    arr.push(defaultCell);
  }
  if (arr.length > params.totalDays) {
    arr = arr.slice(0, params.totalDays);
  }

  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i]) || arr[i] < 1) {
      arr[i] = 1;
    }
    arr[i] = Math.min(params.maxSlidesPerDay, Math.max(1, arr[i]));
  }

  let sum = arr.reduce((a, b) => a + b, 0);
  while (sum > effCap) {
    let idx = -1;
    let best = -1;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > 1 && arr[i] > best) {
        best = arr[i];
        idx = i;
      }
    }
    if (idx < 0) break;
    arr[idx] -= 1;
    sum -= 1;
  }

  const minSum = params.totalDays;
  while (sum < minSum) {
    let idx = -1;
    let best = Infinity;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] < params.maxSlidesPerDay && arr[i] < best) {
        best = arr[i];
        idx = i;
      }
    }
    if (idx < 0) break;
    if (sum >= effCap) break;
    arr[idx] += 1;
    sum += 1;
  }

  const targetSum = clampInt(
    params.targetAvgSlidesPerDay * params.totalDays,
    minSum,
    effCap
  );

  if (sum < targetSum) {
    while (sum < targetSum) {
      let idx = -1;
      let best = Infinity;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] < params.maxSlidesPerDay && arr[i] < best) {
          best = arr[i];
          idx = i;
        }
      }
      if (idx < 0) break;
      arr[idx] += 1;
      sum += 1;
    }
  } else if (sum > targetSum) {
    while (sum > targetSum) {
      let idx = -1;
      let best = -1;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] > 1 && arr[i] > best) {
          best = arr[i];
          idx = i;
        }
      }
      if (idx < 0) break;
      arr[idx] -= 1;
      sum -= 1;
    }
  }

  while (sum > effCap) {
    let idx = -1;
    let best = -1;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > 1 && arr[i] > best) {
        best = arr[i];
        idx = i;
      }
    }
    if (idx < 0) break;
    arr[idx] -= 1;
    sum -= 1;
  }

  return arr;
}

export function parseStoryPlanEntries(raw: unknown): StoryPlanEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((e) => {
      const o = e as Record<string, unknown>;
      return {
        dayIndex: Number(o.dayIndex),
        slideIndex: Number(o.slideIndex),
        headline: typeof o.headline === "string" ? o.headline : undefined,
        bodyText: typeof o.bodyText === "string" ? o.bodyText : undefined,
      };
    })
    .filter(
      (e) =>
        Number.isFinite(e.dayIndex) &&
        e.dayIndex >= 0 &&
        Number.isFinite(e.slideIndex) &&
        e.slideIndex >= 0
    );
}

/** entries の slideIndex が日別枚数を超えないよう間引き（正規化） */
export function normalizeStoryPlanEntries(
  plan: StoryPlan,
  slidesPerDayByDay: number[]
): StoryPlan {
  const entries = plan.entries.filter((e) => {
    const cap = slidesPerDayByDay[e.dayIndex];
    if (cap === undefined) return false;
    return e.slideIndex >= 0 && e.slideIndex < cap;
  });
  return { ...plan, entries, slidesPerDayByDay };
}

/** localStorage 等の旧データ（slidesPerDay のみ）を新形式へ */
export function migrateLaunchProject(
  raw: Record<string, unknown>
): LaunchProject {
  const totalDays =
    typeof raw.totalDays === "number" && raw.totalDays >= 1
      ? raw.totalDays
      : 17;
  const legacySpd =
    typeof raw.slidesPerDay === "number" && raw.slidesPerDay >= 1
      ? raw.slidesPerDay
      : undefined;

  const maxSlidesPerDay =
    typeof raw.maxSlidesPerDay === "number" && raw.maxSlidesPerDay >= 1
      ? raw.maxSlidesPerDay
      : legacySpd ?? 7;
  const targetAvgSlidesPerDay =
    typeof raw.targetAvgSlidesPerDay === "number" &&
    raw.targetAvgSlidesPerDay >= 1
      ? raw.targetAvgSlidesPerDay
      : legacySpd ?? maxSlidesPerDay;
  const totalSlidesMax =
    typeof raw.totalSlidesMax === "number" && raw.totalSlidesMax >= totalDays
      ? raw.totalSlidesMax
      : (legacySpd ?? maxSlidesPerDay) * totalDays;

  const { slidesPerDay: _s, ...rest } = raw as Record<string, unknown> & {
    slidesPerDay?: number;
  };

  return {
    ...rest,
    totalDays,
    maxSlidesPerDay,
    targetAvgSlidesPerDay,
    totalSlidesMax,
  } as LaunchProject;
}

export function migrateGenerationConfig(
  raw: Record<string, unknown>
): GenerationConfig {
  const totalDays =
    typeof raw.totalDays === "number" && raw.totalDays >= 1
      ? raw.totalDays
      : 17;
  const legacySpd =
    typeof raw.slidesPerDay === "number" && raw.slidesPerDay >= 1
      ? raw.slidesPerDay
      : undefined;

  const maxSlidesPerDay =
    typeof raw.maxSlidesPerDay === "number" && raw.maxSlidesPerDay >= 1
      ? raw.maxSlidesPerDay
      : legacySpd ?? 7;
  const targetAvgSlidesPerDay =
    typeof raw.targetAvgSlidesPerDay === "number" &&
    raw.targetAvgSlidesPerDay >= 1
      ? raw.targetAvgSlidesPerDay
      : legacySpd ?? maxSlidesPerDay;
  const totalSlidesMax =
    typeof raw.totalSlidesMax === "number" && raw.totalSlidesMax >= totalDays
      ? raw.totalSlidesMax
      : (legacySpd ?? maxSlidesPerDay) * totalDays;

  return {
    startDate:
      typeof raw.startDate === "string"
        ? raw.startDate
        : new Date().toISOString().split("T")[0],
    maxSlidesPerDay,
    targetAvgSlidesPerDay,
    totalSlidesMax,
    totalDays,
    insertImages: raw.insertImages as GenerationConfig["insertImages"],
    tone: typeof raw.tone === "string" ? raw.tone : "親しみやすい",
    style: typeof raw.style === "string" ? raw.style : "ナチュラル",
    targetAudience:
      typeof raw.targetAudience === "string" ? raw.targetAudience : "",
    productName: typeof raw.productName === "string" ? raw.productName : "",
    productDescription:
      typeof raw.productDescription === "string"
        ? raw.productDescription
        : "",
    launchDate:
      typeof raw.launchDate === "string"
        ? raw.launchDate
        : new Date().toISOString().split("T")[0],
    useGeminiStoryBackgrounds: Boolean(raw.useGeminiStoryBackgrounds),
  };
}
