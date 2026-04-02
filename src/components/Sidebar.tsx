"use client";

import { useEffect, useState } from "react";
import {
  Calendar,
  Download,
  LayoutDashboard,
  MessageCircle,
  PenTool,
  Settings,
  Sparkles,
  UserCircle,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "dashboard", label: "ダッシュボード", icon: LayoutDashboard },
  { id: "account", label: "アカウント分析", icon: UserCircle },
  { id: "generate", label: "ストーリー生成", icon: Sparkles },
  { id: "plan", label: "構成の相談", icon: MessageCircle },
  { id: "manage", label: "日別管理", icon: Calendar },
  { id: "edit", label: "編集", icon: PenTool },
  { id: "export", label: "エクスポート", icon: Download },
  { id: "settings", label: "設定", icon: Settings },
] as const;

type SidebarProps = {
  activeTab: string;
  onTabChange: (tab: string) => void;
  geminiConfigured: boolean;
};

export default function Sidebar({
  activeTab,
  onTabChange,
  geminiConfigured,
}: SidebarProps) {
  const [anthropicOk, setAnthropicOk] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/story-plan/status");
        const data = (await res.json()) as { configured?: boolean };
        if (!cancelled) setAnthropicOk(Boolean(data.configured));
      } catch {
        if (!cancelled) setAnthropicOk(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <aside
      className="flex h-screen w-64 shrink-0 flex-col border-r border-white/5 bg-[#1e1e2e]"
      aria-label="メインナビゲーション"
    >
      <div className="border-b border-white/5 px-5 py-6">
        <h1 className="bg-gradient-to-r from-indigo-400 via-violet-400 to-pink-400 bg-clip-text text-xl font-semibold tracking-tight text-transparent">
          IG Story Launch
        </h1>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              className={
                isActive
                  ? "flex w-full items-center gap-3 rounded-lg bg-[#6366f1] px-3 py-2.5 text-left text-sm font-medium text-white shadow-sm shadow-indigo-900/30 transition-colors"
                  : "flex w-full items-center gap-3 rounded-lg bg-transparent px-3 py-2.5 text-left text-sm font-medium text-[#9399b2] transition-colors hover:bg-white/5 hover:text-[#cdd6f4]"
              }
            >
              <Icon
                className="h-[18px] w-[18px] shrink-0 opacity-90"
                aria-hidden
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/5 px-4 py-4 space-y-2">
        <div className="flex items-center gap-2.5 rounded-lg bg-[#11111b]/60 px-3 py-2.5">
          <span
            className={
              geminiConfigured
                ? "h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]"
                : "h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.45)]"
            }
            aria-hidden
          />
          <span className="text-xs font-medium text-[#9399b2]">Gemini API</span>
          <span className="ml-auto text-[10px] font-medium uppercase tracking-wide text-[#6c7086]">
            {geminiConfigured ? "接続" : "未設定"}
          </span>
        </div>
        <div className="flex items-center gap-2.5 rounded-lg bg-[#11111b]/60 px-3 py-2.5">
          <span
            className={
              anthropicOk === true
                ? "h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]"
                : anthropicOk === false
                  ? "h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.45)]"
                  : "h-2 w-2 shrink-0 rounded-full bg-zinc-500"
            }
            aria-hidden
          />
          <span className="text-xs font-medium text-[#9399b2]">Claude API</span>
          <span className="ml-auto text-[10px] font-medium uppercase tracking-wide text-[#6c7086]">
            {anthropicOk === null
              ? "…"
              : anthropicOk
                ? "接続"
                : "未設定"}
          </span>
        </div>
      </div>
    </aside>
  );
}
