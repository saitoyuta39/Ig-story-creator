"use client";

import { useMemo, useState, useEffect } from "react";
import type { LaunchProject, LaunchPhase } from "@/types";
import { PHASE_COLORS, PHASE_LABELS } from "@/types";
import { getDayGroups } from "@/lib/store";
import { cardBackdropStyle } from "@/lib/cardBackdropStyle";
import {
  ArrowRight,
  Calendar,
  Download,
  Layers,
  PenTool,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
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

const STATUS_LABELS: Record<LaunchProject["status"], string> = {
  draft: "下書き",
  generating: "生成中",
  generated: "生成済み",
  editing: "編集中",
  finalized: "確定",
};

interface DashboardTabProps {
  projects: LaunchProject[];
  activeProjectId: string | null;
  project: LaunchProject | null;
  onCreateProject: () => void;
  onSelectProject: (id: string) => void;
  onUpdateProjectMeta: (id: string, name: string, description: string) => void;
  onDeleteProject: (id: string) => void;
  onTabChange: (tab: string) => void;
}

function countDaysByPhase(project: LaunchProject): Record<LaunchPhase, number> {
  const counts = PHASE_ORDER.reduce(
    (acc, phase) => {
      acc[phase] = 0;
      return acc;
    },
    {} as Record<LaunchPhase, number>
  );
  for (const group of getDayGroups(project)) {
    counts[group.phase] += 1;
  }
  return counts;
}

function recentSlides(project: LaunchProject, n: number) {
  const sorted = [...project.slides].sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    return a.slideIndex - b.slideIndex;
  });
  return sorted.slice(-n);
}

function SlideThumbnail({ slide }: { slide: LaunchProject["slides"][number] }) {
  const headline =
    slide.content.headline?.trim() ||
    slide.content.bodyText?.trim()?.slice(0, 24) ||
    "スライド";
  return (
    <div
      className="relative flex aspect-[9/16] w-full max-w-[72px] flex-col overflow-hidden rounded-lg border border-white/10 shadow-sm"
      style={cardBackdropStyle(slide)}
    >
      {slide.type !== "image" && slide.content.backgroundImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={slide.content.backgroundImageUrl}
          alt=""
          className="pointer-events-none absolute inset-0 z-0 size-full object-cover"
        />
      ) : null}
      <div
        className="relative z-[1] flex flex-1 flex-col justify-end p-1.5 text-[8px] font-medium leading-tight"
        style={{ color: slide.style.textColor }}
      >
        <span className="line-clamp-3 break-words opacity-95">{headline}</span>
      </div>
    </div>
  );
}

function formatUpdatedAt(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString("ja-JP", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function DashboardTab({
  projects,
  activeProjectId,
  project,
  onCreateProject,
  onSelectProject,
  onUpdateProjectMeta,
  onDeleteProject,
  onTabChange,
}: DashboardTabProps) {
  const phaseDayCounts = useMemo(
    () => (project ? countDaysByPhase(project) : null),
    [project]
  );

  const lastFiveSlides = useMemo(
    () => (project ? recentSlides(project, 5) : []),
    [project]
  );

  const [editTarget, setEditTarget] = useState<LaunchProject | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");

  useEffect(() => {
    if (editTarget) {
      setEditName(editTarget.name);
      setEditDescription(editTarget.description);
    }
  }, [editTarget]);

  const openEdit = (p: LaunchProject) => {
    setEditTarget(p);
  };

  const closeEdit = () => setEditTarget(null);

  const saveEdit = () => {
    if (!editTarget) return;
    onUpdateProjectMeta(editTarget.id, editName, editDescription);
    closeEdit();
  };

  const confirmDelete = (p: LaunchProject) => {
    const ok = window.confirm(
      `「${p.name}」を削除しますか？スライドや設定はすべて失われ、元に戻せません。`
    );
    if (ok) onDeleteProject(p.id);
  };

  const emptyState = projects.length === 0;

  if (emptyState) {
    return (
      <div className="min-h-full bg-[#1e1e2e] px-6 py-10 text-[#cdd6f4]">
        <div className="mx-auto max-w-4xl text-center">
          <h1 className="bg-gradient-to-r from-indigo-300 via-violet-300 to-pink-300 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl md:text-5xl">
            Instagram ストーリーローンチ クリエイター
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#9399b2]">
            アカウント分析と生成設定のあと、AI
            と対話してストーリー構成・文案を固め、スライドを一括生成。日別管理・編集・CapCut
            / Canva 向けエクスポートまで一つの流れで進められます。
          </p>
          <button
            type="button"
            onClick={onCreateProject}
            className="mt-10 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6366f1] to-violet-500 px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-900/40 transition hover:brightness-110"
          >
            <Sparkles className="h-5 w-5" aria-hidden />
            新規プロジェクト作成
          </button>
        </div>

        <div className="mx-auto mt-16 grid max-w-4xl gap-4 sm:grid-cols-2">
          {[
            {
              title: "構成の相談",
              body: "Claude との対話でローンチ知見を踏まえたメッセージ方針を決め、確定後にスライドへ反映。",
              icon: Layers,
            },
            {
              title: "一括スライド生成",
              body: "設定と対話プランに基づき、日別・フェーズ別のストーリー案をまとめて作成。",
              icon: Sparkles,
            },
            {
              title: "日別管理",
              body: "カレンダー視点で各日の枚数やフェーズを確認し、並べ替えや調整ができます。",
              icon: Calendar,
            },
            {
              title: "外部ツール連携",
              body: "画像 ZIP、JSON、CapCut / Canva 向けなど、配信先に合わせて書き出し。",
              icon: Download,
            },
          ].map(({ title, body, icon: Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/5 bg-[#2a2a3e] p-5 text-left shadow-sm"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#6366f1]/20 text-[#6366f1]">
                <Icon className="h-5 w-5" aria-hidden />
              </div>
              <h3 className="text-lg font-semibold text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#9399b2]">{body}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const sortedProjects = useMemo(
    () =>
      [...projects].sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      ),
    [projects]
  );

  const totalSlides = project?.slides.length ?? 0;
  const budgetSummary = project
    ? `1日上限 ${project.maxSlidesPerDay} · 目標平均 ${project.targetAvgSlidesPerDay} · 合計上限 ${project.totalSlidesMax}`
    : "—";

  return (
    <div className="min-h-full bg-[#1e1e2e] px-6 py-8 text-[#cdd6f4]">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">ダッシュボード</h1>
          <p className="mt-1 text-sm text-[#9399b2]">
            プロジェクトの切り替え・名前の編集・削除ができます。
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateProject}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6366f1] to-violet-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-900/30 transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" aria-hidden />
          新規プロジェクト
        </button>
      </header>

      <section className="mb-10">
        <h2 className="mb-3 text-sm font-semibold text-white">プロジェクト一覧</h2>
        <div className="space-y-2">
          {sortedProjects.map((p) => {
            const isActive = p.id === activeProjectId;
            return (
              <div
                key={p.id}
                className={
                  isActive
                    ? "flex flex-wrap items-center gap-3 rounded-xl border border-[#6366f1]/40 bg-[#6366f1]/10 px-4 py-3"
                    : "flex flex-wrap items-center gap-3 rounded-xl border border-white/5 bg-[#2a2a3e] px-4 py-3"
                }
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-white">{p.name}</p>
                  {p.description ? (
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#9399b2]">
                      {p.description}
                    </p>
                  ) : null}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6c7086]">
                    <span
                      className="rounded-full border border-white/10 bg-[#1e1e2e] px-2 py-0.5 text-[#cdd6f4]"
                      style={{
                        borderColor: `${PHASE_COLORS.pre_launch}55`,
                      }}
                    >
                      {STATUS_LABELS[p.status]}
                    </span>
                    <span>更新 {formatUpdatedAt(p.updatedAt)}</span>
                    <span>
                      {p.slides.length} スライド · {p.totalDays} 日
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {!isActive ? (
                    <button
                      type="button"
                      onClick={() => onSelectProject(p.id)}
                      className="rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-1.5 text-xs font-medium text-[#cdd6f4] hover:border-[#6366f1]/40 hover:text-white"
                    >
                      開く
                    </button>
                  ) : (
                    <span className="rounded-lg border border-[#6366f1]/30 bg-[#6366f1]/20 px-3 py-1.5 text-xs font-medium text-white">
                      選択中
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-1.5 text-xs font-medium text-[#cdd6f4] hover:border-white/20 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    編集
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmDelete(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    削除
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {!project ? (
        <p className="rounded-xl border border-dashed border-white/10 bg-[#2a2a3e]/50 px-4 py-8 text-center text-sm text-[#9399b2]">
          上の一覧からプロジェクトを選ぶか、新規作成してください。
        </p>
      ) : (
        <>
          <header className="mb-8 flex flex-wrap items-start justify-between gap-4 border-t border-white/5 pt-10">
            <div>
              <h2 className="text-xl font-bold text-white">{project.name}</h2>
              {project.description ? (
                <p className="mt-1 max-w-2xl text-sm text-[#9399b2]">
                  {project.description}
                </p>
              ) : null}
            </div>
            <span
              className="shrink-0 rounded-full border border-white/10 bg-[#2a2a3e] px-3 py-1 text-xs font-medium text-[#cdd6f4]"
              style={{
                borderColor: `${PHASE_COLORS.pre_launch}55`,
              }}
            >
              {STATUS_LABELS[project.status]}
            </span>
          </header>

          <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "総スライド数", value: String(totalSlides) },
              { label: "日数", value: String(project.totalDays) },
              { label: "枚数バジェット", value: budgetSummary },
              { label: "ステータス", value: STATUS_LABELS[project.status] },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-white/5 bg-[#2a2a3e] px-4 py-4"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-[#9399b2]">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-semibold text-white">
                  {card.value}
                </p>
              </div>
            ))}
          </div>

          <section className="mb-10">
            <h2 className="mb-4 text-sm font-semibold text-white">
              フェーズタイムライン
            </h2>
            <div className="flex flex-col gap-3">
              {PHASE_ORDER.map((phase) => {
                const days = phaseDayCounts?.[phase] ?? 0;
                const color = PHASE_COLORS[phase];
                return (
                  <div
                    key={phase}
                    className="flex items-center gap-4 rounded-xl border border-white/5 bg-[#2a2a3e] px-4 py-3"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/10"
                      style={{ backgroundColor: color }}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-white">
                        {PHASE_LABELS[phase]}
                      </p>
                      <p className="text-xs text-[#9399b2]">{days} 日</p>
                    </div>
                    <div
                      className="hidden h-2 flex-1 max-w-[120px] rounded-full bg-white/5 sm:block"
                      title={`${days} 日`}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: project.totalDays
                            ? `${Math.min(100, (days / project.totalDays) * 100)}%`
                            : "0%",
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mb-10">
            <h2 className="mb-4 text-sm font-semibold text-white">
              クイックアクション
            </h2>
            <div className="flex flex-wrap gap-3">
              {[
                { tab: "generate", label: "ストーリー生成", icon: Sparkles },
                { tab: "manage", label: "日別管理", icon: Calendar },
                { tab: "edit", label: "編集", icon: PenTool },
                { tab: "export", label: "エクスポート", icon: Download },
              ].map(({ tab, label, icon: Icon }) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onTabChange(tab)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#2a2a3e] px-4 py-3 text-sm font-medium text-[#cdd6f4] transition hover:border-[#6366f1]/50 hover:bg-[#6366f1]/10 hover:text-white"
                >
                  <Icon className="h-4 w-4 text-[#6366f1]" aria-hidden />
                  {label}
                  <ArrowRight className="h-4 w-4 opacity-50" aria-hidden />
                </button>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-4 text-sm font-semibold text-white">
              最近のスライド
            </h2>
            {lastFiveSlides.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 bg-[#2a2a3e]/50 px-4 py-8 text-center text-sm text-[#9399b2]">
                まだスライドがありません。ストーリー生成から追加してください。
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {lastFiveSlides.map((slide) => (
                  <div key={slide.id} className="shrink-0">
                    <SlideThumbnail slide={slide} />
                    <p className="mt-1.5 text-center text-[10px] text-[#9399b2]">
                      {slide.dayIndex + 1}日目 · {slide.slideIndex + 1}枚目
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {editTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-project-title-main"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#2a2a3e] p-6 shadow-xl">
            <h2
              id="edit-project-title-main"
              className="text-lg font-semibold text-white"
            >
              プロジェクトを編集
            </h2>
            <div className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="edit-name-main"
                  className="text-xs font-medium text-[#9399b2]"
                >
                  名前
                </label>
                <input
                  id="edit-name-main"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white outline-none focus:border-[#6366f1]/50"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-desc-main"
                  className="text-xs font-medium text-[#9399b2]"
                >
                  説明
                </label>
                <textarea
                  id="edit-desc-main"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={3}
                  className="mt-1 w-full resize-none rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm text-white outline-none focus:border-[#6366f1]/50"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeEdit}
                className="rounded-lg px-4 py-2 text-sm font-medium text-[#9399b2] hover:bg-white/5"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={saveEdit}
                className="rounded-lg bg-[#6366f1] px-4 py-2 text-sm font-medium text-white hover:brightness-110"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
