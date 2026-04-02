"use client";

import type { InstagramPublicProfilePayload } from "@/lib/instagram-fetch";
import type { AccountProfile } from "@/types";
import {
  Eye,
  Loader2,
  Palette,
  RefreshCw,
  Search,
  Type,
  UserCircle,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export interface AccountAnalysisTabProps {
  accountProfile: AccountProfile | null;
  onUpdateProfile: (profile: AccountProfile) => void;
  geminiServerConfigured: boolean;
}

function displayUsername(raw: string): string {
  return raw.replace(/^@+/, "");
}

type InstagramEnvStatus = {
  configured: boolean;
};

const TEXT_DENSITY_OPTIONS: {
  value: AccountProfile["textDensity"];
  label: string;
}[] = [
  { value: "light", label: "少なめ" },
  { value: "medium", label: "普通" },
  { value: "heavy", label: "多め" },
];

export default function AccountAnalysisTab({
  accountProfile,
  onUpdateProfile,
  geminiServerConfigured,
}: AccountAnalysisTabProps) {
  const [usernameInput, setUsernameInput] = useState("");
  const [descriptionInput, setDescriptionInput] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [igEnv, setIgEnv] = useState<InstagramEnvStatus | null>(null);
  const [igEnvLoading, setIgEnvLoading] = useState(true);
  const colorInputRef = useRef<HTMLInputElement>(null);
  const [paletteEditIndex, setPaletteEditIndex] = useState<number | null>(
    null
  );

  const refreshInstagramEnv = useCallback(async () => {
    setIgEnvLoading(true);
    try {
      const res = await fetch("/api/instagram/status");
      const data = (await res.json()) as InstagramEnvStatus;
      setIgEnv(data);
    } catch {
      setIgEnv({ configured: false });
    } finally {
      setIgEnvLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshInstagramEnv();
  }, [refreshInstagramEnv]);

  useEffect(() => {
    if (accountProfile) {
      setUsernameInput(displayUsername(accountProfile.username));
      setDescriptionInput(accountProfile.description);
    }
  }, [accountProfile?.id]);

  const runAnalysis = async () => {
    if (!geminiServerConfigured) {
      setAnalysisError(
        "サーバーに GEMINI_API_KEY が設定されていません。.env.local を確認し、開発サーバーを再起動してください。"
      );
      return;
    }

    if (!igEnv?.configured) {
      setAnalysisError(
        "サーバーの .env に INSTAGRAM_ACCESS_TOKEN と INSTAGRAM_BUSINESS_ACCOUNT_ID を設定してください。"
      );
      return;
    }

    const targetUser = displayUsername(usernameInput).trim();
    if (!targetUser) {
      setAnalysisError("分析対象の Instagram ユーザー名を入力してください。");
      return;
    }

    setAnalyzing(true);
    setAnalysisError(null);

    try {
      const res = await fetch(
        `/api/instagram/profile?username=${encodeURIComponent(targetUser)}`
      );
      const data = (await res.json()) as
        | { error?: string; code?: string }
        | InstagramPublicProfilePayload;

      if (
        !res.ok ||
        (typeof data === "object" &&
          data !== null &&
          "error" in data &&
          data.error)
      ) {
        const msg =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : `取得に失敗しました（HTTP ${res.status}）`;
        throw new Error(msg);
      }

      const gemRes = await fetch("/api/gemini/analyze-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: data as InstagramPublicProfilePayload,
          userNotes: descriptionInput,
        }),
      });
      const gemData = (await gemRes.json()) as {
        profile?: AccountProfile;
        error?: string;
      };
      if (!gemRes.ok || !gemData.profile) {
        throw new Error(
          gemData.error ||
            `AI 分析に失敗しました（HTTP ${gemRes.status}）`
        );
      }
      onUpdateProfile(gemData.profile);
    } catch (e) {
      setAnalysisError(e instanceof Error ? e.message : "分析に失敗しました");
    } finally {
      setAnalyzing(false);
    }
  };

  const openColorPicker = (index: number) => {
    setPaletteEditIndex(index);
    const el = colorInputRef.current;
    if (el && accountProfile) {
      el.value = accountProfile.colorPalette[index];
    }
    requestAnimationFrame(() => {
      el?.click();
    });
  };

  const onPaletteColorPicked = (hex: string) => {
    if (!accountProfile || paletteEditIndex === null) return;
    const next = [...accountProfile.colorPalette];
    next[paletteEditIndex] = hex;
    onUpdateProfile({ ...accountProfile, colorPalette: next });
    setPaletteEditIndex(null);
  };

  const targetUsernameFilled = displayUsername(usernameInput).trim().length > 0;

  const canAnalyze =
    !igEnvLoading &&
    igEnv?.configured === true &&
    targetUsernameFilled &&
    geminiServerConfigured;

  const analyzeBlockedHint = (() => {
    if (igEnvLoading) return "環境変数を確認しています…";
    if (!geminiServerConfigured) {
      return "サーバーに GEMINI_API_KEY が無いか、.env 変更後に dev を再起動していません。";
    }
    if (!igEnv?.configured) {
      return "サーバーに INSTAGRAM_ACCESS_TOKEN と INSTAGRAM_BUSINESS_ACCOUNT_ID が無いか、.env 変更後に dev を再起動していません。";
    }
    if (!targetUsernameFilled) {
      return "分析するアカウントのユーザー名を入力してください。";
    }
    return null;
  })();

  const surface = "bg-[#1e1e2e]";
  const card = "rounded-xl border border-white/10 bg-[#2a2a3e] shadow-lg shadow-black/20";

  return (
    <div className={`flex min-h-0 flex-1 gap-6 p-6 ${surface}`}>
      <div className="min-w-0 flex-1 space-y-6 overflow-y-auto">
        <section className={card}>
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[#cdd6f4]">
              <UserCircle className="h-5 w-5 text-[#6366f1]" />
              対象アカウント
            </h2>
            <p className="mt-1 text-sm text-[#9399b2]">
              Meta の{" "}
              <a
                href="https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#6366f1] underline-offset-2 hover:underline"
              >
                Instagram Graph API（Business Discovery）
              </a>
              で、入力した<strong>他者</strong>の公開プロアカウントを取得し、Gemini
              で分析します。API
              呼び出しの「送信元」となる、あなたのプロアカウント ID とアクセストークンはサーバーの
              .env に置きます（画面上では入力しません）。
            </p>
          </div>
          <div className="space-y-4 p-5">
            <div>
              <span className="mb-2 block text-sm font-medium text-[#bac2de]">
                サーバー設定（.env）
              </span>
              {igEnvLoading ? (
                <p className="flex items-center gap-2 text-sm text-[#9399b2]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  環境変数を確認中…
                </p>
              ) : igEnv?.configured ? (
                <p className="text-sm text-emerald-300/90">
                  INSTAGRAM_ACCESS_TOKEN と INSTAGRAM_BUSINESS_ACCOUNT_ID
                  が設定されています。
                </p>
              ) : (
                <p className="text-sm leading-relaxed text-amber-200/90">
                  <code className="rounded bg-black/30 px-1 py-0.5 text-xs">
                    INSTAGRAM_ACCESS_TOKEN
                  </code>{" "}
                  と{" "}
                  <code className="rounded bg-black/30 px-1 py-0.5 text-xs">
                    INSTAGRAM_BUSINESS_ACCOUNT_ID
                  </code>{" "}
                  を .env.local に設定し、開発サーバーを再起動してください（README
                  参照）。
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="account-username"
                className="mb-2 block text-sm font-medium text-[#bac2de]"
              >
                分析するアカウントのユーザー名
              </label>
              <div className="flex items-stretch overflow-hidden rounded-lg border border-white/10 bg-[#1e1e2e] focus-within:ring-2 focus-within:ring-[#6366f1]/50">
                <span className="flex items-center border-r border-white/10 bg-white/5 px-3 text-sm text-[#9399b2]">
                  @
                </span>
                <input
                  id="account-username"
                  type="text"
                  autoComplete="off"
                  placeholder="対象のプロアカウント（公開）"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-[#cdd6f4] placeholder:text-[#6c7086] outline-none"
                />
              </div>
              <p className="mt-1.5 text-xs text-[#6c7086]">
                ビジネスまたはクリエイター・公開プロフィールである必要があります。
              </p>
            </div>

            <div>
              <label
                htmlFor="account-description"
                className="mb-2 block text-sm font-medium text-[#bac2de]"
              >
                補足メモ（任意）
              </label>
              <textarea
                id="account-description"
                rows={4}
                placeholder="取得したプロフィールに加え、分析に含めたいトーン・ターゲットなど"
                value={descriptionInput}
                onChange={(e) => setDescriptionInput(e.target.value)}
                className="w-full resize-y rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] placeholder:text-[#6c7086] outline-none focus:ring-2 focus:ring-[#6366f1]/50"
              />
            </div>
            <button
              type="button"
              disabled={analyzing || !canAnalyze}
              onClick={() => void runAnalysis()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#6366f1] px-4 py-2.5 text-sm font-medium text-white shadow-md shadow-indigo-950/40 transition hover:bg-[#5558e3] enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              {analyzing ? "取得・分析中…" : "アカウント分析を実行"}
            </button>
            {!canAnalyze && !analyzing && analyzeBlockedHint && (
              <p className="text-xs leading-relaxed text-[#6c7086]">
                ボタンが無効な理由: {analyzeBlockedHint}
              </p>
            )}
            {analysisError && (
              <p className="text-sm text-red-400" role="alert">
                {analysisError}
              </p>
            )}
          </div>
        </section>

        {accountProfile && (
          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <h2 className="text-lg font-semibold text-[#cdd6f4]">
                分析結果
              </h2>
              <button
                type="button"
                disabled={analyzing || !canAnalyze}
                onClick={() => void runAnalysis()}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2 text-sm font-medium text-[#bac2de] transition hover:border-[#6366f1]/40 hover:text-[#cdd6f4] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#6366f1]" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-[#6366f1]" />
                )}
                再分析
              </button>
            </div>

            <div className="space-y-6 p-5">
              <input
                ref={colorInputRef}
                type="color"
                defaultValue="#6366f1"
                className="absolute h-0 w-0 opacity-0"
                aria-hidden
                tabIndex={-1}
                onChange={(e) => onPaletteColorPicked(e.target.value)}
              />

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[#9399b2]">
                  <Palette className="h-4 w-4 text-[#6366f1]" />
                  カラーパレット
                </h3>
                <div className="flex flex-wrap items-center gap-3">
                  {accountProfile.colorPalette.map((hex, i) => (
                    <button
                      key={`palette-${i}`}
                      type="button"
                      title="クリックして色を変更"
                      onClick={() => openColorPicker(i)}
                      className="h-11 w-11 rounded-full border-2 border-white/20 shadow-md ring-offset-2 ring-offset-[#2a2a3e] transition hover:scale-105 hover:ring-2 hover:ring-[#6366f1] focus:outline-none focus:ring-2 focus:ring-[#6366f1]"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[#9399b2]">
                  <Eye className="h-4 w-4 text-[#6366f1]" />
                  雰囲気
                </h3>
                <input
                  type="text"
                  value={accountProfile.atmosphere}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...accountProfile,
                      atmosphere: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-2.5 text-sm text-[#cdd6f4] outline-none focus:ring-2 focus:ring-[#6366f1]/50"
                />
              </div>

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-[#9399b2]">
                  <Type className="h-4 w-4 text-[#6366f1]" />
                  テキスト量
                </h3>
                <div className="flex flex-wrap gap-3">
                  {TEXT_DENSITY_OPTIONS.map(({ value, label }) => (
                    <label
                      key={value}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition ${
                        accountProfile.textDensity === value
                          ? "border-[#6366f1] bg-[#6366f1]/15 text-[#cdd6f4]"
                          : "border-white/10 bg-[#1e1e2e] text-[#9399b2] hover:border-white/20"
                      }`}
                    >
                      <input
                        type="radio"
                        name="textDensity"
                        value={value}
                        checked={accountProfile.textDensity === value}
                        onChange={() =>
                          onUpdateProfile({
                            ...accountProfile,
                            textDensity: value,
                          })
                        }
                        className="sr-only"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-[#9399b2]">
                  世界観
                </h3>
                <textarea
                  rows={5}
                  value={accountProfile.worldView}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...accountProfile,
                      worldView: e.target.value,
                    })
                  }
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#1e1e2e] px-3 py-3 text-sm leading-relaxed text-[#cdd6f4] outline-none focus:ring-2 focus:ring-[#6366f1]/50"
                />
              </div>
            </div>
          </section>
        )}
      </div>

      <aside className="hidden w-80 shrink-0 lg:block">
        <div className={`sticky top-6 ${card} p-5`}>
          <h3 className="mb-4 text-sm font-semibold text-[#cdd6f4]">
            各項目の効果
          </h3>
          <ul className="space-y-4 text-sm text-[#9399b2]">
            <li>
              <span className="font-medium text-[#bac2de]">.env の認証情報</span>
              <p className="mt-1 leading-relaxed">
                あなたの Instagram プロアカウントの数値 ID と、Business
                Discovery が使えるアクセストークン（通常は Facebook
                ユーザー長期トークン系）をサーバーだけが読みます。分析対象は別ユーザーのユーザー名で指定します。
              </p>
            </li>
            <li>
              <span className="font-medium text-[#bac2de]">ユーザー名</span>
              <p className="mt-1 leading-relaxed">
                分析したいアカウントの Instagram ユーザー名。@
                は付けなくても構いません。
              </p>
            </li>
            <li>
              <span className="font-medium text-[#bac2de]">補足メモ</span>
              <p className="mt-1 leading-relaxed">
                API で取得したプロフィールに加え、分析プロンプトへ渡す追加の文脈として使われます。
              </p>
            </li>
            <li>
              <span className="font-medium text-[#bac2de]">カラーパレット</span>
              <p className="mt-1 leading-relaxed">
                スライドの背景・装飾・強調色の基準になります。スウォッチをクリックしてブランドに合わせて調整できます。
              </p>
            </li>
            <li>
              <span className="font-medium text-[#bac2de]">雰囲気</span>
              <p className="mt-1 leading-relaxed">
                コピーの温度感（カジュアル／高級感など）の指針になります。
              </p>
            </li>
            <li>
              <span className="font-medium text-[#bac2de]">テキスト量</span>
              <p className="mt-1 leading-relaxed">
                1枚あたりの文字の多さの目安です。視認性とテンポのバランスに影響します。
              </p>
            </li>
            <li>
              <span className="font-medium text-[#bac2de]">世界観</span>
              <p className="mt-1 leading-relaxed">
                ストーリー全体の一貫したナラティブ・価値観の説明として、生成時の文脈に使われます。
              </p>
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
