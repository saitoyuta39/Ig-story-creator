"use client";

import { useCallback, useMemo, useState } from "react";
import {
  type LaunchProject,
  type StorySlide,
  type LaunchPhase,
  type DayGroup,
  PHASE_LABELS,
  PHASE_COLORS,
} from "@/types";
import { getDayGroups } from "@/lib/store";
import StorySlideCard from "@/components/StorySlideCard";
import {
  ChevronDown,
  ChevronUp,
  Calendar,
  Filter,
  Search,
  Grid,
  List,
} from "lucide-react";

const PHASE_ORDER: LaunchPhase[] = [
  "pre_launch",
  "awareness",
  "engagement",
  "anticipation",
  "launch",
  "urgency",
  "close",
];

export interface ManageTabProps {
  project: LaunchProject | null;
  onSelectSlide: (slide: StorySlide) => void;
  onUpdateSlides: (slides: StorySlide[]) => void;
}

function formatDayDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
}

function slideMatchesSearch(slide: StorySlide, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const h = slide.content.headline?.toLowerCase() ?? "";
  const b = slide.content.bodyText?.toLowerCase() ?? "";
  return h.includes(q) || b.includes(q);
}

export default function ManageTab({
  project,
  onSelectSlide,
  onUpdateSlides: _onUpdateSlides,
}: ManageTabProps) {
  const [search, setSearch] = useState("");
  const [phaseFilter, setPhaseFilter] = useState<"all" | LaunchPhase>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [expandedByDay, setExpandedByDay] = useState<Record<number, boolean>>(
    {}
  );

  const dayGroups = useMemo(() => {
    if (!project) return [];
    return getDayGroups(project);
  }, [project]);

  const filteredGroups = useMemo(() => {
    return dayGroups
      .map((group) => {
        const phaseOk =
          phaseFilter === "all" || group.phase === phaseFilter;
        const slides = group.slides.filter((s) => slideMatchesSearch(s, search));
        return { ...group, slides, phaseOk };
      })
      .filter((g) => g.phaseOk && g.slides.length > 0);
  }, [dayGroups, phaseFilter, search]);

  const totalVisible = useMemo(
    () => filteredGroups.reduce((n, g) => n + g.slides.length, 0),
    [filteredGroups]
  );

  const expandAll = useCallback(() => {
    setExpandedByDay(
      Object.fromEntries(filteredGroups.map((g) => [g.dayIndex, true]))
    );
  }, [filteredGroups]);

  const collapseAll = useCallback(() => {
    setExpandedByDay({});
  }, []);

  const toggleDay = useCallback((dayIndex: number) => {
    setExpandedByDay((prev) => ({
      ...prev,
      [dayIndex]: !(prev[dayIndex] ?? false),
    }));
  }, []);

  if (!project || project.slides.length === 0) {
    return (
      <div
        className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 px-6 py-16 text-center"
        style={{ backgroundColor: "#2a2a3e" }}
      >
        <Calendar className="size-12 text-indigo-400/80" aria-hidden />
        <h2 className="text-lg font-semibold text-white">
          スライドがありません
        </h2>
        <p className="max-w-md text-sm text-white/60">
          日別の管理は、まず「生成」タブでストーリーを生成してからご利用ください。
        </p>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-4 rounded-2xl border border-white/10 p-4 sm:p-5"
      style={{ backgroundColor: "#1e1e2e" }}
    >
      <div
        className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-md">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="見出し・本文で検索…"
              className="w-full rounded-xl border border-white/10 bg-[#2a2a3e] py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-white/35 outline-none ring-indigo-500/0 transition focus:border-[#6366f1]/50 focus:ring-2 focus:ring-[#6366f1]/30"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center gap-1.5">
            <Filter className="size-4 shrink-0 text-white/45" aria-hidden />
            <select
              value={phaseFilter}
              onChange={(e) =>
                setPhaseFilter(e.target.value as "all" | LaunchPhase)
              }
              className="cursor-pointer appearance-none rounded-xl border border-white/10 bg-[#2a2a3e] py-2 pl-3 pr-9 text-sm text-white outline-none ring-[#6366f1]/0 transition focus:border-[#6366f1]/50 focus:ring-2 focus:ring-[#6366f1]/30"
              aria-label="フェーズで絞り込み"
            >
              <option value="all">全フェーズ</option>
              {PHASE_ORDER.map((phase) => (
                <option key={phase} value={phase}>
                  {PHASE_LABELS[phase]}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-white/40" />
          </div>

          <div
            className="flex rounded-xl border border-white/10 p-0.5"
            style={{ backgroundColor: "#2a2a3e" }}
            role="group"
            aria-label="表示切替"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-lg p-2 transition ${
                viewMode === "grid"
                  ? "bg-[#6366f1] text-white shadow-sm"
                  : "text-white/55 hover:text-white/90"
              }`}
              aria-pressed={viewMode === "grid"}
              title="グリッド"
            >
              <Grid className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`rounded-lg p-2 transition ${
                viewMode === "list"
                  ? "bg-[#6366f1] text-white shadow-sm"
                  : "text-white/55 hover:text-white/90"
              }`}
              aria-pressed={viewMode === "list"}
              title="リスト"
            >
              <List className="size-4" />
            </button>
          </div>

          <span className="whitespace-nowrap text-sm text-white/55">
            合計 <strong className="font-semibold text-white">{totalVisible}</strong>{" "}
            枚
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={expandAll}
          className="rounded-lg border border-white/10 bg-[#2a2a3e] px-3 py-1.5 text-xs font-medium text-white/85 transition hover:border-[#6366f1]/40 hover:bg-white/5"
        >
          すべて展開
        </button>
        <button
          type="button"
          onClick={collapseAll}
          className="rounded-lg border border-white/10 bg-[#2a2a3e] px-3 py-1.5 text-xs font-medium text-white/85 transition hover:border-[#6366f1]/40 hover:bg-white/5"
        >
          すべて折りたたむ
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {filteredGroups.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/50">
            条件に一致するスライドがありません。
          </p>
        ) : (
          filteredGroups.map((group) => (
            <DaySection
              key={group.dayIndex}
              group={group}
              expanded={expandedByDay[group.dayIndex] ?? false}
              onToggle={() => toggleDay(group.dayIndex)}
              viewMode={viewMode}
              onSelectSlide={onSelectSlide}
            />
          ))
        )}
      </div>
    </div>
  );
}

function DaySection({
  group,
  expanded,
  onToggle,
  viewMode,
  onSelectSlide,
}: {
  group: DayGroup;
  expanded: boolean;
  onToggle: () => void;
  viewMode: "grid" | "list";
  onSelectSlide: (slide: StorySlide) => void;
}) {
  const phaseColor = PHASE_COLORS[group.phase];
  const phaseLabel = PHASE_LABELS[group.phase];

  return (
    <div
      className="overflow-hidden rounded-xl border border-white/10"
      style={{ backgroundColor: "#2a2a3e" }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.04]"
      >
        <span className="shrink-0 text-white/50">
          {expanded ? (
            <ChevronUp className="size-5" />
          ) : (
            <ChevronDown className="size-5" />
          )}
        </span>
        <Calendar className="size-4 shrink-0 text-white/40" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-white">
              {group.dayIndex + 1}日目
            </span>
            <span className="text-sm text-white/55">
              {formatDayDate(group.date)}
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm"
              style={{ backgroundColor: phaseColor }}
            >
              {phaseLabel}
            </span>
            <span className="text-xs text-white/45">
              {group.slides.length} 枚
            </span>
          </div>
        </div>
      </button>

      {expanded ? (
        viewMode === "grid" ? (
          <div className="border-t border-white/10 px-3 pb-4 pt-3">
            <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-1 [scrollbar-color:rgba(255,255,255,0.2)_transparent]">
              {group.slides.map((slide) => (
                <div key={slide.id} className="shrink-0">
                  <StorySlideCard
                    slide={slide}
                    compact
                    onClick={() => onSelectSlide(slide)}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 border-t border-white/10 px-4 pb-4 pt-3">
            {group.slides.map((slide) => (
              <div key={slide.id} className="flex justify-center sm:justify-start">
                <StorySlideCard
                  slide={slide}
                  compact={false}
                  onClick={() => onSelectSlide(slide)}
                />
              </div>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
