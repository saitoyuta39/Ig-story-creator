"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Sidebar from "@/components/Sidebar";
import AccountAnalysisTab from "@/components/tabs/AccountAnalysisTab";
import GenerateTab from "@/components/tabs/GenerateTab";
import PlanDialogueTab from "@/components/tabs/PlanDialogueTab";
import ManageTab from "@/components/tabs/ManageTab";
import EditTab from "@/components/tabs/EditTab";
import ExportTab from "@/components/tabs/ExportTab";
import SettingsTab from "@/components/tabs/SettingsTab";
import DashboardTab from "@/components/tabs/DashboardTab";
import type {
  LaunchProject,
  StorySlide,
  AccountProfile,
  GenerationConfig,
  StoryPlan,
} from "@/types";
import {
  createProject,
  saveToStorage,
  loadFromStorage,
  stripBlobUrlsFromSlides,
  hydrateSlidesWithReferenceBlobs,
  STORAGE_KEY,
} from "@/lib/store";
import { generateSlides } from "@/lib/ai";
import { getReferenceBlob } from "@/lib/referenceImagesDb";
import { migrateLaunchProject } from "@/lib/slideBudget";

export default function Home() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [projects, setProjects] = useState<LaunchProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [pendingGenerationConfig, setPendingGenerationConfig] =
    useState<GenerationConfig | null>(null);
  const [selectedSlide, setSelectedSlide] = useState<StorySlide | null>(null);
  const [geminiServerConfigured, setGeminiServerConfigured] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const projectRef = useRef(project);
  projectRef.current = project;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const savedList = loadFromStorage<LaunchProject[]>("projects");
      const savedActiveId = loadFromStorage<string>("active-project-id");
      const legacyProject = loadFromStorage<LaunchProject>("project");

      let list: LaunchProject[] = [];
      let activeId: string | null = null;

      if (Array.isArray(savedList) && savedList.length > 0) {
        list = savedList.map((p) =>
          migrateLaunchProject(p as unknown as Record<string, unknown>)
        );
        activeId =
          savedActiveId && list.some((p) => p.id === savedActiveId)
            ? savedActiveId
            : list[0].id;
      } else if (legacyProject) {
        list = [
          migrateLaunchProject(legacyProject as unknown as Record<string, unknown>),
        ];
        activeId = list[0].id;
      }

      if (list.length > 0) {
        const hydrated = await Promise.all(
          list.map(async (p) => ({
            ...p,
            slides: await hydrateSlidesWithReferenceBlobs(
              p.slides,
              getReferenceBlob
            ),
          }))
        );
        if (!cancelled) {
          setProjects(hydrated);
          setActiveProjectId(activeId);
        }
      } else if (!cancelled) {
        setProjects([]);
        setActiveProjectId(null);
      }

      if (!cancelled) setIsLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    const stripped = projects.map((p) => ({
      ...p,
      slides: stripBlobUrlsFromSlides(p.slides),
    }));
    saveToStorage("projects", stripped);
    saveToStorage("active-project-id", activeProjectId);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(`${STORAGE_KEY}-project`);
      } catch {
        /* ignore */
      }
    }
  }, [projects, activeProjectId, isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.removeItem(`${STORAGE_KEY}-gemini-key`);
    } catch {
      /* ignore */
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/gemini/status");
        const data = (await res.json()) as { configured?: boolean };
        if (!cancelled) setGeminiServerConfigured(Boolean(data.configured));
      } catch {
        if (!cancelled) setGeminiServerConfigured(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded]);

  const handleCreateProject = useCallback(() => {
    const newProject = createProject(
      "新規ローンチプロジェクト",
      "Instagramストーリーローンチ"
    );
    setProjects((prev) => [...prev, newProject]);
    setActiveProjectId(newProject.id);
    setPendingGenerationConfig(null);
    setSelectedSlide(null);
    setActiveTab("account");
  }, []);

  const handleSelectProject = useCallback((id: string) => {
    setActiveProjectId(id);
    setPendingGenerationConfig(null);
    setSelectedSlide(null);
  }, []);

  const handleUpdateProjectMeta = useCallback(
    (id: string, name: string, description: string) => {
      const now = new Date().toISOString();
      setProjects((list) =>
        list.map((p) =>
          p.id === id
            ? { ...p, name: name.trim() || p.name, description, updatedAt: now }
            : p
        )
      );
    },
    []
  );

  const handleDeleteProject = useCallback((id: string) => {
    let nextList: LaunchProject[] = [];
    setProjects((prev) => {
      nextList = prev.filter((p) => p.id !== id);
      return nextList;
    });
    setActiveProjectId((cur) => {
      if (cur !== id) return cur;
      return nextList[0]?.id ?? null;
    });
    setSelectedSlide((slide) => {
      if (!slide) return null;
      const stillExists = nextList.some((p) =>
        p.slides.some((s) => s.id === slide.id)
      );
      return stillExists ? slide : null;
    });
    setPendingGenerationConfig(null);
  }, []);

  const handleUpdateProfile = useCallback((profile: AccountProfile) => {
    if (!activeProjectId) return;
    const id = activeProjectId;
    const now = new Date().toISOString();
    setProjects((list) =>
      list.map((p) =>
        p.id === id
          ? { ...p, accountProfile: profile, updatedAt: now }
          : p
      )
    );
  }, [activeProjectId]);

  const handlePatchProject = useCallback(
    (patch: Partial<LaunchProject>) => {
      if (!activeProjectId) return;
      const id = activeProjectId;
      const now = new Date().toISOString();
      setProjects((list) =>
        list.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: now } : p
        )
      );
    },
    [activeProjectId]
  );

  const handleStartPlanning = useCallback((config: GenerationConfig) => {
    setPendingGenerationConfig(config);
    setActiveTab("plan");
  }, []);

  const handleClearPendingPlan = useCallback(() => {
    setPendingGenerationConfig(null);
  }, []);

  const handleApplyStoryPlan = useCallback(
    async (plan: StoryPlan, config: GenerationConfig) => {
      const targetId = activeProjectId;
      if (!targetId) return;

      const profile = projectRef.current?.accountProfile ?? null;

      setProjects((list) =>
        list.map((p) =>
          p.id === targetId ? { ...p, status: "generating" } : p
        )
      );

      await new Promise((r) => setTimeout(r, 200));

      const slides = generateSlides(config, {
        storyPlan: plan,
        accountProfile: profile,
      });

      setProjects((list) =>
        list.map((p) =>
          p.id === targetId
            ? {
                ...p,
                slides,
                startDate: config.startDate,
                maxSlidesPerDay: config.maxSlidesPerDay,
                targetAvgSlidesPerDay: config.targetAvgSlidesPerDay,
                totalSlidesMax: config.totalSlidesMax,
                totalDays: config.totalDays,
                status: "generated",
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
      setActiveTab("manage");
    },
    [activeProjectId]
  );

  const handleSelectSlide = useCallback(
    (slide: StorySlide | null) => {
      setSelectedSlide(slide);
      if (slide && activeTab === "manage") {
        setActiveTab("edit");
      }
    },
    [activeTab]
  );

  const handleUpdateSlide = useCallback(
    (updatedSlide: StorySlide) => {
      if (!activeProjectId) return;
      const id = activeProjectId;
      setSelectedSlide(updatedSlide);
      setProjects((list) =>
        list.map((p) =>
          p.id === id
            ? {
                ...p,
                slides: p.slides.map((s) =>
                  s.id === updatedSlide.id ? updatedSlide : s
                ),
                status: "editing",
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
    },
    [activeProjectId]
  );

  const handleUpdateSlides = useCallback(
    (slides: StorySlide[]) => {
      if (!activeProjectId) return;
      const id = activeProjectId;
      setProjects((list) =>
        list.map((p) =>
          p.id === id
            ? { ...p, slides, updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    [activeProjectId]
  );

  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#11111b]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#6366f1] border-t-transparent" />
          <p className="text-[#9399b2]">読み込み中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen overflow-hidden bg-[#11111b]">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        geminiConfigured={geminiServerConfigured}
      />

      <main
        className={
          activeTab === "edit"
            ? "flex min-h-0 flex-1 flex-col overflow-hidden"
            : "flex-1 overflow-y-auto"
        }
      >
        <div
          className={
            activeTab === "edit"
              ? "animate-fade-in flex min-h-0 flex-1 flex-col"
              : "animate-fade-in p-6"
          }
        >
          {activeTab === "dashboard" && (
            <DashboardTab
              projects={projects}
              activeProjectId={activeProjectId}
              project={project}
              onCreateProject={handleCreateProject}
              onSelectProject={handleSelectProject}
              onUpdateProjectMeta={handleUpdateProjectMeta}
              onDeleteProject={handleDeleteProject}
              onTabChange={setActiveTab}
            />
          )}
          {activeTab === "account" && (
            <AccountAnalysisTab
              accountProfile={project?.accountProfile ?? null}
              onUpdateProfile={handleUpdateProfile}
              geminiServerConfigured={geminiServerConfigured}
            />
          )}
          {activeTab === "generate" && (
            <GenerateTab
              project={project}
              geminiServerConfigured={geminiServerConfigured}
              onStartPlanning={handleStartPlanning}
            />
          )}
          {activeTab === "plan" && (
            <PlanDialogueTab
              project={project}
              pendingConfig={pendingGenerationConfig}
              onClearPending={handleClearPendingPlan}
              onComplete={handleApplyStoryPlan}
              onGoToGenerate={() => setActiveTab("generate")}
            />
          )}
          {activeTab === "manage" && (
            <ManageTab
              project={project}
              onSelectSlide={handleSelectSlide}
              onUpdateSlides={handleUpdateSlides}
            />
          )}
          {activeTab === "edit" && (
            <EditTab
              project={project}
              selectedSlide={selectedSlide}
              onSelectSlide={handleSelectSlide}
              onUpdateSlide={handleUpdateSlide}
              onPatchProject={handlePatchProject}
              geminiServerConfigured={geminiServerConfigured}
            />
          )}
          {activeTab === "export" && <ExportTab project={project} />}
          {activeTab === "settings" && (
            <SettingsTab geminiServerConfigured={geminiServerConfigured} />
          )}
        </div>
      </main>
    </div>
  );
}
