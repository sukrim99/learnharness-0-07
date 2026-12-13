import { useEffect, useRef, useState } from "react";
import {
  Check,
  Code2,
  Cpu,
  FileText,
  Loader2,
  Network,
  Palette,
  Settings as SettingsIcon,
  Sliders,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../lib/utils";
import type {
  AdaptivePreset,
  AgyModel,
  AgyUsageRow,
  LearnerProfile,
  LearnerProfileDimensions,
  MicroFeedbackType,
  PromptsPayload,
  RenderSettings,
  UserSettings,
} from "../types/api";
import { NativeDialog } from "./NativeDialog";
import { AppearanceTab } from "./settings/AppearanceTab";
import { CodeGraphTab } from "./settings/CodeGraphTab";
import { EngineTab } from "./settings/EngineTab";
import { GraphSettingsTab } from "./settings/GraphSettingsTab";
import { LearningToneTab } from "./settings/LearningToneTab";
import { ModelsTab } from "./settings/ModelsTab";
import { PromptsTab } from "./settings/PromptsTab";

export interface SettingsModalProps {
  open: boolean;
  settings: UserSettings;
  renderSettings: RenderSettings;
  models: AgyModel[];
  usage: AgyUsageRow[];
  agyReady: boolean;
  onClose: () => void;
  onSave: (nextSettings: UserSettings, nextRender: RenderSettings) => Promise<void>;
  onRefreshAgy: () => Promise<void>;
  prompts?: PromptsPayload | null;
  onSavePrompts?: (overrides: Record<string, string | null>) => Promise<void>;
  onResetPrompts?: () => Promise<void>;
  learnerProfile?: LearnerProfile | null;
  onPatchLearnerProfile?: (payload: {
    chatId?: string;
    preset?: AdaptivePreset;
    microFeedback?: MicroFeedbackType;
    autoAdapt?: boolean;
    dimensions?: Partial<LearnerProfileDimensions>;
    explicitOverrides?: Record<string, unknown>;
  }) => Promise<void>;
  onResetLearnerProfile?: () => Promise<void>;
}

type TabId = "engine" | "models" | "learning" | "codegraph" | "graph" | "appearance" | "prompts";

interface TabMeta {
  id: TabId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}

const TABS: readonly TabMeta[] = [
  {
    id: "engine",
    label: "Engine & Quota",
    subtitle: "Monitor local Antigravity CLI connectivity and subscription quota pools.",
    icon: Cpu,
  },
  {
    id: "models",
    label: "Model Slots",
    subtitle: "Assign models and reasoning effort across teaching, background, and vision slots.",
    icon: Sliders,
  },
  {
    id: "learning",
    label: "Learning & Tone",
    subtitle: "Calibrate adaptive tone mirroring and isolated runtime MCP lookup tools.",
    icon: Sparkles,
  },
  {
    id: "codegraph",
    label: "CodeGraph",
    subtitle: "Configure automatic repository symbol exploration and default project paths.",
    icon: Code2,
  },
  {
    id: "graph",
    label: "Knowledge Graph",
    subtitle: "Tune extraction thresholds, compaction limits, and canvas render ladders.",
    icon: Network,
  },
  {
    id: "appearance",
    label: "Appearance",
    subtitle: "Customize built-in themes, reading measure, typography, and live prose preview.",
    icon: Palette,
  },
  {
    id: "prompts",
    label: "Prompts",
    subtitle: "Inspect and override runtime instructions for each agent role.",
    icon: FileText,
  },
];

export function SettingsModal({
  open,
  settings,
  renderSettings,
  models,
  usage,
  agyReady,
  onClose,
  onSave,
  onRefreshAgy,
  prompts,
  onSavePrompts,
  onResetPrompts,
  learnerProfile,
  onPatchLearnerProfile,
  onResetLearnerProfile,
}: Readonly<SettingsModalProps>) {
  const [tab, setTab] = useState<TabId>("engine");
  const [draftSettings, setDraftSettings] = useState<UserSettings>(settings);
  const [draftRender, setDraftRender] = useState<RenderSettings>(renderSettings);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  const draftSettingsRef = useRef<UserSettings>(settings);
  const draftRenderRef = useRef<RenderSettings>(renderSettings);
  const savedTimerRef = useRef<number | null>(null);
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (open) {
      const clonedSettings = structuredClone(settings);
      const clonedRender = structuredClone(renderSettings);
      draftSettingsRef.current = clonedSettings;
      draftRenderRef.current = clonedRender;
      setDraftSettings(clonedSettings);
      setDraftRender(clonedRender);
      setSavedFlag(false);
    }
  }, [open, settings, renderSettings]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const commitSave = async (nextS: UserSettings, nextR: RenderSettings) => {
    setSaving(true);
    try {
      await onSave(nextS, nextR);
      setSavedFlag(true);
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      savedTimerRef.current = window.setTimeout(() => {
        setSavedFlag(false);
        savedTimerRef.current = null;
      }, 1500);
    } finally {
      setSaving(false);
    }
  };

  const updateSettings = (updater: (s: UserSettings) => UserSettings, instant = true) => {
    setDraftSettings((prev) => {
      const next = updater(structuredClone(prev));
      draftSettingsRef.current = next;
      if (instant) {
        void commitSave(next, draftRenderRef.current);
      }
      return next;
    });
  };

  const updateRender = (updater: (r: RenderSettings) => RenderSettings) => {
    setDraftRender((prev) => {
      const next = updater(structuredClone(prev));
      draftRenderRef.current = next;
      void commitSave(draftSettingsRef.current, next);
      return next;
    });
  };

  const selectAndFocusTab = (nextId: TabId) => {
    setTab(nextId);
    tabRefs.current[nextId]?.focus();
  };

  const activeMeta = TABS.find((t) => t.id === tab) ?? TABS[0];

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="settings-dialog-title"
      className="h-[min(660px,88vh)] w-[min(860px,94vw)] overflow-hidden rounded-2xl"
    >
      <div className="flex h-full flex-col md:flex-row">
        {/* Left Navigation Rail */}
        <aside className="flex shrink-0 flex-col border-b border-border-hairline bg-surface-0/85 p-3 md:w-[216px] md:border-r md:border-b-0">
          <div className="flex items-center justify-between gap-2 px-1.5 pt-1 pb-2.5 md:pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-hairline bg-surface-2 text-amber">
                <SettingsIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h1
                id="settings-dialog-title"
                className="text-[14.5px] font-semibold tracking-[-0.01em] text-fg"
              >
                Settings
              </h1>
            </div>
            <div aria-live="polite" className="flex h-5 items-center">
              {saving ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-border-hairline bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-fg-muted">
                  <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} aria-hidden="true" />
                  <span>Saving…</span>
                </span>
              ) : savedFlag ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-success/35 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
                  <Check className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
                  <span>Saved</span>
                </span>
              ) : null}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Settings sections"
            aria-orientation="vertical"
            className="flex gap-1 overflow-x-auto pb-0.5 md:mt-1 md:flex-1 md:flex-col md:gap-0.5 md:overflow-x-visible md:overflow-y-auto md:pb-0"
          >
            {TABS.map((t, idx) => {
              const Icon = t.icon;
              const isSelected = tab === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[t.id] = el;
                  }}
                  role="tab"
                  type="button"
                  id={`tab-${t.id}`}
                  aria-selected={isSelected}
                  aria-controls={`panel-${t.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
                      e.preventDefault();
                      selectAndFocusTab(TABS[(idx + 1) % TABS.length].id);
                    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
                      e.preventDefault();
                      selectAndFocusTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
                    } else if (e.key === "Home") {
                      e.preventDefault();
                      selectAndFocusTab(TABS[0].id);
                    } else if (e.key === "End") {
                      e.preventDefault();
                      selectAndFocusTab(TABS[TABS.length - 1].id);
                    }
                  }}
                  className={cn(
                    "group flex h-9 shrink-0 items-center gap-2.5 rounded-lg border px-2.5 text-left text-[12.5px] font-medium transition-colors duration-150 md:w-full",
                    isSelected
                      ? "border-border-hairline bg-surface-3 text-fg"
                      : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      isSelected ? "text-amber" : "text-fg-muted group-hover:text-fg"
                    )}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Content Pane */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface-2">
          {/* Active Section Header */}
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border-hairline px-6 py-4">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg">
                {activeMeta.label}
              </h2>
              <p className="mt-0.5 text-[12px] text-fg-muted">{activeMeta.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Settings"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>

          {/* Scrollable Tab Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {tab === "engine" ? (
              <EngineTab
                agyReady={agyReady}
                models={models}
                usage={usage}
                onRefreshAgy={onRefreshAgy}
              />
            ) : null}

            {tab === "models" ? (
              <ModelsTab
                draftSettings={draftSettings}
                models={models}
                updateSettings={updateSettings}
              />
            ) : null}

            {tab === "learning" ? (
              <LearningToneTab
                draftSettings={draftSettings}
                learnerProfile={learnerProfile}
                updateSettings={updateSettings}
                onCommitSave={() => commitSave(draftSettingsRef.current, draftRenderRef.current)}
                onPatchLearnerProfile={onPatchLearnerProfile}
                onResetLearnerProfile={onResetLearnerProfile}
              />
            ) : null}

            {tab === "codegraph" ? (
              <CodeGraphTab
                draftSettings={draftSettings}
                updateSettings={updateSettings}
                onCommitSave={() => commitSave(draftSettingsRef.current, draftRenderRef.current)}
              />
            ) : null}

            {tab === "graph" ? (
              <GraphSettingsTab
                draftSettings={draftSettings}
                draftRender={draftRender}
                updateSettings={updateSettings}
                updateRender={updateRender}
              />
            ) : null}

            {tab === "appearance" ? (
              <AppearanceTab
                draftSettings={draftSettings}
                updateSettings={updateSettings}
              />
            ) : null}

            {tab === "prompts" ? (
              prompts ? (
                <PromptsTab
                  prompts={prompts}
                  onSavePrompts={onSavePrompts}
                  onResetPrompts={onResetPrompts}
                />
              ) : (
                <div
                  role="tabpanel"
                  id="panel-prompts"
                  aria-labelledby="tab-prompts"
                  className="rounded-xl border border-border-hairline bg-surface-1 p-5 text-[12.5px] text-fg-muted"
                >
                  Runtime prompt definitions are not available in the current session payload.
                </div>
              )
            ) : null}
          </div>

          {/* Footer */}
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border-hairline bg-surface-2 px-6 py-3">
            <span className="text-[12px] text-fg-muted">Changes save automatically</span>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 items-center rounded-lg bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-opacity hover:opacity-90"
            >
              Done
            </button>
          </footer>
        </div>
      </div>
    </NativeDialog>
  );
}
