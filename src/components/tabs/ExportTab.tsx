"use client";

import { useCallback, useState } from "react";
import type { ComponentType, CSSProperties } from "react";
import type { ExportConfig, LaunchProject } from "@/types";
import { handleExport } from "@/lib/export";
import {
  Archive,
  Check,
  Download,
  FileJson,
  Film,
  Image,
  Loader2,
  Palette,
} from "lucide-react";

export interface ExportTabProps {
  project: LaunchProject | null;
}

type ExportFormat = ExportConfig["format"];

type FormatOption = {
  format: ExportFormat;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string; style?: CSSProperties }>;
  badge?: "最優先" | "優先";
};

const FORMAT_OPTIONS: FormatOption[] = [
  {
    format: "json",
    title: "JSON形式",
    description: "プロジェクトデータをJSON形式でエクスポート",
    icon: FileJson,
  },
  {
    format: "zip",
    title: "ZIP形式",
    description: "日別フォルダに整理されたデータ",
    icon: Archive,
  },
  {
    format: "capcut",
    title: "CapCut連携",
    description: "CapCut用のインポートデータ",
    icon: Film,
    badge: "最優先",
  },
  {
    format: "canva",
    title: "Canva連携",
    description: "Canva用のCSVデータ",
    icon: Palette,
    badge: "優先",
  },
  {
    format: "images",
    title: "画像一括出力",
    description: "全スライドを画像として出力",
    icon: Image,
  },
];

const surface = "bg-[#1e1e2e]";
const lighter = "bg-[#2a2a3e]";
const primary = "#6366f1";

const STORY_RESOLUTION = { width: 1080, height: 1920 } as const;

export default function ExportTab({ project }: ExportTabProps) {
  const [format, setFormat] = useState<ExportFormat>("json");
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canExport =
    project !== null && Array.isArray(project.slides) && project.slides.length > 0;

  const runExport = useCallback(async () => {
    if (!project || !canExport) return;
    setError(null);
    setSuccess(false);
    setLoading(true);
    try {
      const config: ExportConfig = {
        format,
        includeMetadata,
        resolution: { ...STORY_RESOLUTION },
      };
      await handleExport(project, config);
      setSuccess(true);
    } catch (e) {
      setSuccess(false);
      setError(e instanceof Error ? e.message : "エクスポートに失敗しました");
    } finally {
      setLoading(false);
    }
  }, [project, canExport, format, includeMetadata]);

  const onSelectFormat = (f: ExportFormat) => {
    setFormat(f);
    setSuccess(false);
    setError(null);
  };

  if (!canExport) {
    return (
      <div
        className={`flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-white/10 ${lighter} p-10 text-center`}
      >
        <div className="mb-3 rounded-full bg-white/5 p-4">
          <Download className="h-10 w-10 text-white/30" />
        </div>
        <p className="max-w-md text-base font-medium text-white/90">
          エクスポートできません
        </p>
        <p className="mt-2 max-w-md text-sm text-white/50">
          {!project
            ? "プロジェクトを選択するか、スライドを含むプロジェクトを用意してください。"
            : "スライドがまだありません。生成・編集タブでコンテンツを追加してからお試しください。"}
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${surface} min-h-0 rounded-xl p-1`}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FORMAT_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const selected = format === opt.format;
          return (
            <button
              key={opt.format}
              type="button"
              disabled={loading}
              onClick={() => onSelectFormat(opt.format)}
              className={`relative flex flex-col items-start rounded-xl border-2 p-5 text-left transition-all ${lighter} ${
                selected
                  ? "border-[#6366f1] shadow-[0_0_0_1px_rgba(99,102,241,0.25)]"
                  : "border-white/10 hover:border-white/20"
              } ${loading ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
            >
              {selected && (
                <span
                  className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-[#6366f1]/20"
                  aria-hidden
                >
                  <Check className="h-4 w-4 text-[#6366f1]" />
                </span>
              )}
              {opt.badge && (
                <span
                  className={`mb-3 inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                    opt.badge === "最優先"
                      ? "bg-indigo-500/25 text-indigo-200"
                      : "bg-violet-500/20 text-violet-200"
                  }`}
                >
                  {opt.badge}
                </span>
              )}
              {!opt.badge && <div className="mb-3 h-[22px]" aria-hidden />}
              <Icon
                className={`mb-4 h-12 w-12 shrink-0 ${selected ? "text-[#6366f1]" : "text-white/45"}`}
              />
              <span className="text-base font-bold text-white">{opt.title}</span>
              <span className="mt-2 text-sm leading-relaxed text-white/55">
                {opt.description}
              </span>
            </button>
          );
        })}
      </div>

      <section
        className={`rounded-xl border border-white/10 ${lighter} p-5 shadow-lg`}
      >
        <h2 className="mb-4 text-lg font-semibold text-white">エクスポートオプション</h2>
        <div className="space-y-4">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={includeMetadata}
              disabled={loading}
              onChange={(e) => {
                setIncludeMetadata(e.target.checked);
                setSuccess(false);
                setError(null);
              }}
              className="h-4 w-4 rounded border-white/20 bg-[#1e1e2e] text-[#6366f1] focus:ring-[#6366f1] focus:ring-offset-0"
            />
            <span className="text-sm text-white/85">メタデータを含める</span>
          </label>

          <div className="rounded-lg border border-white/10 bg-[#1e1e2e] px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-white/40">
              解像度（Instagram Story）
            </p>
            <p className="mt-1 font-mono text-sm text-white/90">
              {STORY_RESOLUTION.width} × {STORY_RESOLUTION.height}
            </p>
            <p className="mt-1 text-xs text-white/45">編集不可・標準サイズ</p>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}

        {success && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            <Check className="h-4 w-4 shrink-0" />
            <span>エクスポートが完了しました</span>
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={runExport}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-4 text-base font-semibold text-white shadow-lg transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: `linear-gradient(135deg, ${primary} 0%, #4f46e5 50%, #7c3aed 100%)`,
          }}
        >
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              エクスポート中…
            </>
          ) : (
            <>
              <Download className="h-5 w-5" />
              エクスポート実行
            </>
          )}
        </button>
      </section>
    </div>
  );
}
