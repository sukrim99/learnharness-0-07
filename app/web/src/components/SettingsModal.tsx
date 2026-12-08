import { useEffect, useState } from "react";
import { Check, Loader2, Settings as SettingsIcon, X } from "lucide-react";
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

interface SettingsModalProps {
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

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "engine", label: "Engine & Quota" },
  { id: "models", label: "Model Slots" },
  { id: "learning", label: "Learning & Tone" },
  { id: "codegraph", label: "CodeGraph" },
  { id: "graph", label: "Knowledge Graph" },
  { id: "appearance", label: "Appearance" },
  { id: "prompts", label: "Prompts" },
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
}: SettingsModalProps) {
  const [tab, setTab] = useState<TabId>("engine");
  const [draftSettings, setDraftSettings] = useState<UserSettings>(settings);
  const [draftRender, setDraftRender] = useState<RenderSettings>(renderSettings);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftSettings(structuredClone(settings));
      setDraftRender(structuredClone(renderSettings));
      setSavedFlag(false);
    }
  }, [open, settings, renderSettings]);

  const commitSave = async (nextS: UserSettings, nextR: RenderSettings) => {
    setSaving(true);
    try {
      await onSave(nextS, nextR);
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1400);
    } finally {
      setSaving(false);
    }
  };

  const updateSettings = (updater: (s: UserSettings) => UserSettings, instant = true) => {
    setDraftSettings((prev) => {
      const next = updater(structuredClone(prev));
      if (instant) {
        void commitSave(next, draftRender);
      }
      return next;
    });
  };

  const updateRender = (updater: (r: RenderSettings) => RenderSettings) => {
    setDraftRender((prev) => {
      const next = updater(structuredClone(prev));
      void commitSave(draftSettings, next);
      return next;
    });
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="settings-dialog-title"
      className="h-[min(640px,88vh)] w-[min(760px,94vw)] overflow-hidden"
    >
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-hairline px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <SettingsIcon className="h-4.5 w-4.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <h1 id="settings-dialog-title" className="text-[15px] font-semibold text-fg">
              Settings
            </h1>
            {saving ? (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-fg-muted">
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} aria-hidden="true" />
                Saving…
              </span>
            ) : savedFlag ? (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-success">
                <Check className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
                Saved
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* 7-Tab Bar */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-hairline bg-surface-0/60 px-4 py-2"
        >
          {TABS.map((t, idx) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  setTab(TABS[(idx + 1) % TABS.length].id);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  setTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
                }
              }}
              className={cn(
                "shrink-0 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                tab === t.id
                  ? "border border-border-hairline bg-surface-3 text-fg"
                  : "text-fg-muted hover:bg-surface-2 hover:text-fg"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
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
              onCommitSave={() => commitSave(draftSettings, draftRender)}
              onPatchLearnerProfile={onPatchLearnerProfile}
              onResetLearnerProfile={onResetLearnerProfile}
            />
          ) : null}

          {tab === "codegraph" ? (
            <CodeGraphTab
              draftSettings={draftSettings}
              updateSettings={updateSettings}
              onCommitSave={() => commitSave(draftSettings, draftRender)}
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

          {tab === "prompts" && prompts ? (
            <PromptsTab
              prompts={prompts}
              onSavePrompts={onSavePrompts}
              onResetPrompts={onResetPrompts}
            />
          ) : null}
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-border-hairline bg-surface-2 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-md bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </NativeDialog>
  );
}
