"use client";

import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Shield,
} from "lucide-react";
import { clearAllReferenceBlobs } from "@/lib/referenceImagesDb";

export interface SettingsTabProps {
  geminiServerConfigured: boolean;
}

const APP_STORAGE_PREFIX = "instagram-story-creator";

const APP_NAME = "Instagram Story Launch Creator";
const APP_VERSION = "0.1.0";

const FEATURES = [
  "過去ストーリーズ画像の一括アップロード（ファイル名で日付・順番を表現）",
  "参考データの取り込みと分析",
  "対象アカウントの世界観・トーンのAI分析",
  "ストーリーローンチの自動生成と日別管理",
  "アプリ内でのAI編集・手動編集",
  "外部ツール連携用のエクスポート",
];

export default function SettingsTab({
  geminiServerConfigured,
}: SettingsTabProps) {
  async function handleClearLocalData() {
    const ok = window.confirm(
      "ローカルに保存されたアプリデータをすべて削除します。この操作は取り消せません。続行しますか？"
    );
    if (!ok) return;

    if (typeof window === "undefined") return;
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(APP_STORAGE_PREFIX)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
    await clearAllReferenceBlobs().catch(() => {});
    window.location.reload();
  }

  return (
    <div
      className="mx-auto flex max-w-2xl flex-col gap-6 p-4 text-zinc-100"
      style={{ color: "#e4e4e7" }}
    >
      <section
        className="rounded-2xl border border-white/10 p-6 shadow-lg"
        style={{ backgroundColor: "#1e1e2e" }}
      >
        <h2 className="mb-4 text-lg font-semibold tracking-tight">
          Gemini API（サーバー設定）
        </h2>
        <p className="mb-4 text-sm leading-relaxed text-zinc-400">
          アカウント分析・AI 編集・Imagen 背景などは、Next.js サーバー上の環境変数{" "}
          <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs text-zinc-200">
            GEMINI_API_KEY
          </code>{" "}
          を使用します。キーはブラウザに保存されず、
          <span className="text-zinc-300"> .env.local </span>
          に記載してください（変更後は{" "}
          <code className="rounded bg-white/10 px-1 py-0.5 text-[11px]">
            npm run dev
          </code>{" "}
          の再起動が必要です）。
        </p>
        <div
          className="mb-4 flex items-start gap-3 rounded-xl border border-white/5 p-4"
          style={{ backgroundColor: "#2a2a3e" }}
        >
          <Shield
            className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500"
            aria-hidden
          />
          <p className="text-xs leading-relaxed text-zinc-500">
            本番環境ではホスティングのシークレット管理にキーを置き、リポジトリにコミットしないでください。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {geminiServerConfigured ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-400">
              <CheckCircle className="h-4 w-4" aria-hidden />
              サーバーが GEMINI_API_KEY を認識しています
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm text-amber-400">
              <AlertCircle className="h-4 w-4" aria-hidden />
              GEMINI_API_KEY が未設定か、再起動されていません
            </span>
          )}
        </div>
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#6366f1] underline-offset-4 hover:underline"
        >
          Google AI Studio でキーを取得
          <ExternalLink className="h-4 w-4" />
        </a>
      </section>

      <section
        className="rounded-2xl border border-white/10 p-6 shadow-lg"
        style={{ backgroundColor: "#1e1e2e" }}
      >
        <h2 className="mb-4 text-lg font-semibold tracking-tight">
          アプリについて
        </h2>
        <div
          className="rounded-xl border border-white/5 p-4"
          style={{ backgroundColor: "#2a2a3e" }}
        >
          <p className="text-base font-semibold text-white">{APP_NAME}</p>
          <p className="mt-1 text-sm text-zinc-500">バージョン {APP_VERSION}</p>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            約1ヶ月分の Instagram
            ストーリーローンチを、参考データとアカウントの世界観に合わせて生成・管理・編集するためのツールです。
          </p>
          <ul className="mt-4 space-y-2 text-sm text-zinc-300">
            {FEATURES.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#6366f1]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        className="rounded-2xl border border-white/10 p-6 shadow-lg"
        style={{ backgroundColor: "#1e1e2e" }}
      >
        <h2 className="mb-4 text-lg font-semibold tracking-tight">データ管理</h2>
        <p className="mb-4 text-sm leading-relaxed text-zinc-400">
          プロジェクトや設定などのデータは、お使いのブラウザの{" "}
          <span className="text-zinc-300">localStorage</span>{" "}
          に保存されます。他の端末とは同期されません。
        </p>
        <button
          type="button"
          onClick={handleClearLocalData}
          className="rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-2.5 text-sm font-medium transition hover:bg-red-500/20 active:scale-[0.98]"
          style={{ color: "#ef4444", borderColor: "rgba(239, 68, 68, 0.45)" }}
        >
          ローカルデータをクリア
        </button>
      </section>
    </div>
  );
}
