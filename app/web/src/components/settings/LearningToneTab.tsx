import { useState } from "react";
import { FolderOpen, Loader2, RotateCcw } from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/utils";
import type {
  AdaptivePreset,
  LearnerProfile,
  LearnerProfileDimensions,
  MicroFeedbackType,
  UserSettings,
} from "../../types/api";

const QUICK_TONE_PRESETS: ReadonlyArray<{ id: AdaptivePreset; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "casual", label: "Casual" },
  { id: "formal", label: "Formal" },
  { id: "concise", label: "Concise" },
  { id: "slow", label: "Slow" },
  { id: "technical", label: "Technical" },
];

export interface LearningToneTabProps {
  draftSettings: UserSettings;
  learnerProfile?: LearnerProfile | null;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
  onCommitSave: () => Promise<void>;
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

function ToggleSwitch({
  checked,
  disabled,
  ariaLabel,
  onChange,
}: Readonly<{
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (checked: boolean) => void;
}>) {
  return (
    <span className="relative inline-flex h-6 w-10 shrink-0 items-center">
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block h-5 w-9 rounded-full border transition-colors duration-150",
          "border-border-strong bg-surface-3 peer-checked:border-amber peer-checked:bg-amber",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-amber",
          "peer-disabled:opacity-45"
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute left-0.5 h-4 w-4 rounded-full transition-transform duration-150",
          "bg-fg peer-checked:translate-x-4 peer-checked:bg-surface-1",
          "peer-disabled:opacity-45"
        )}
      />
    </span>
  );
}

export function LearningToneTab({
  draftSettings,
  learnerProfile,
  updateSettings,
  onCommitSave,
  onPatchLearnerProfile,
  onResetLearnerProfile,
}: Readonly<LearningToneTabProps>) {
  const [profileBusy, setProfileBusy] = useState(false);
  const [obsidianStatusMsg, setObsidianStatusMsg] = useState<string | null>(null);

  const handleBrowseObsidianVault = async () => {
    const res = await api.pickFolder();
    if (res.path) {
      setObsidianStatusMsg(null);
      updateSettings((s) => {
        s.agent.learningTools ??= {
          docsLookup: true,
          obsidianReadOnly: false,
          obsidianVaultPath: "",
        };
        s.agent.learningTools.obsidianVaultPath = res.path!;
        return s;
      });
    } else if (res.unsupported) {
      setObsidianStatusMsg("Browser mode: paste the full Obsidian vault folder path directly.");
    }
  };

  const activePreset =
    (learnerProfile?.explicitOverrides?.preset as string | undefined) ?? "auto";

  const profileMetrics = [
    { label: "Language", value: learnerProfile?.dimensions.language || "auto" },
    {
      label: "Register",
      value: `${Math.round((learnerProfile?.dimensions.formality ?? 0.5) * 100)}%`,
    },
    {
      label: "Mastery",
      value: `${Math.round((learnerProfile?.dimensions.masteryLevel ?? 0.5) * 100)}%`,
    },
    { label: "Style", value: learnerProfile?.dimensions.learningStyle || "balanced" },
    { label: "Pacing", value: learnerProfile?.dimensions.pacing || "moderate" },
    { label: "Verbosity", value: learnerProfile?.dimensions.verbosity || "balanced" },
    {
      label: "Confidence",
      value: `${Math.round((learnerProfile?.confidenceScore ?? 0) * 100)}%`,
    },
    {
      label: "Sessions observed",
      value: String(learnerProfile?.sessionsObserved ?? 0),
    },
  ];

  return (
    <div role="tabpanel" id="panel-learning" aria-labelledby="tab-learning" className="space-y-5">
      {/* Adaptive Learner Profile (AT5) */}
      <section className="divide-y divide-border-hairline rounded-xl border border-border-hairline bg-surface-1">
        <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-4">
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-fg">Adaptive Learner Profile</div>
            <p className="mt-0.5 text-[12px] text-fg-muted">
              Automatically mirrors your language, formality, pacing, and technical depth across sessions.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="text-[12px] font-medium text-fg-muted">Auto-Adapt</span>
            <ToggleSwitch
              ariaLabel="Auto-Adapt Tone"
              disabled={profileBusy || !onPatchLearnerProfile}
              checked={learnerProfile?.autoAdapt ?? true}
              onChange={async (checked) => {
                if (!onPatchLearnerProfile) return;
                setProfileBusy(true);
                try {
                  await onPatchLearnerProfile({ autoAdapt: checked });
                } finally {
                  setProfileBusy(false);
                }
              }}
            />
          </div>
        </label>

        {/* Quick Preset Override */}
        <div className="px-4 py-4">
          <div className="mb-2.5 text-[12px] font-medium text-fg-muted">Quick Preset Override</div>
          <div role="group" aria-label="Tone presets" className="flex flex-wrap gap-1.5">
            {QUICK_TONE_PRESETS.map((preset) => {
              const isActive = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={profileBusy || !onPatchLearnerProfile}
                  aria-pressed={isActive}
                  onClick={async () => {
                    if (!onPatchLearnerProfile) return;
                    setProfileBusy(true);
                    try {
                      await onPatchLearnerProfile({ preset: preset.id });
                    } finally {
                      setProfileBusy(false);
                    }
                  }}
                  className={cn(
                    "h-8 rounded-lg border px-3 text-[12px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                    isActive
                      ? "border-amber/50 bg-amber/15 text-fg"
                      : "border-border-hairline bg-surface-0 text-fg-muted hover:border-border-strong hover:text-fg"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Detected Profile 4-Column Telemetry Grid */}
        <div className="px-4 py-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-fg-muted">Detected Profile Summary</span>
            <span className="font-mono text-[11px] text-fg-muted tabular-nums">
              {learnerProfile?.signalsCount ?? 0} signals
            </span>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border-hairline bg-border-hairline sm:grid-cols-4">
            {profileMetrics.map((item) => (
              <div key={item.label} className="bg-surface-0 px-3 py-2.5">
                <div className="text-[11px] text-fg-muted">{item.label}</div>
                <div className="mt-0.5 truncate font-mono text-[12.5px] font-medium text-fg tabular-nums">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Subtle Reset Footer */}
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[11.5px] text-fg-muted">
            Updates passively from quizzes, pacing cues, and side questions.
          </span>
          <button
            type="button"
            disabled={profileBusy || !onResetLearnerProfile}
            onClick={async () => {
              if (!onResetLearnerProfile) return;
              setProfileBusy(true);
              try {
                await onResetLearnerProfile();
              } finally {
                setProfileBusy(false);
              }
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg-muted transition-colors hover:border-danger/45 hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-45"
          >
            {profileBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Reset Profile</span>
          </button>
        </div>
      </section>

      {/* Runtime Learning Tools (Isolated MCP) */}
      <section className="divide-y divide-border-hairline rounded-xl border border-border-hairline bg-surface-1">
        <div className="px-4 py-3.5">
          <h3 className="text-[13.5px] font-semibold text-fg">
            Runtime Learning Tools (Isolated MCP)
          </h3>
          <p className="mt-0.5 text-[12px] text-fg-muted">
            Optional read-only documentation and personal knowledge lookups scoped to active sessions.
          </p>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-surface-2/40">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-fg">Docs Lookup (Context7 + Fetch)</div>
            <p className="mt-0.5 text-[11.5px] text-fg-muted">
              Allow Teacher to retrieve official library documentation during lessons.
            </p>
          </div>
          <ToggleSwitch
            ariaLabel="Docs Lookup (Context7 + Fetch)"
            checked={draftSettings.agent.learningTools?.docsLookup ?? true}
            onChange={(checked) =>
              updateSettings((s) => {
                s.agent.learningTools ??= {
                  docsLookup: true,
                  obsidianReadOnly: false,
                  obsidianVaultPath: "",
                };
                s.agent.learningTools.docsLookup = checked;
                return s;
              })
            }
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-surface-2/40">
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-fg">Obsidian Vault (Read-Only)</div>
            <p className="mt-0.5 text-[11.5px] text-fg-muted">
              Allow read-only lookups against your local Obsidian notes vault.
            </p>
          </div>
          <ToggleSwitch
            ariaLabel="Obsidian Vault (Read-Only)"
            checked={draftSettings.agent.learningTools?.obsidianReadOnly ?? false}
            onChange={(checked) =>
              updateSettings((s) => {
                s.agent.learningTools ??= {
                  docsLookup: true,
                  obsidianReadOnly: false,
                  obsidianVaultPath: "",
                };
                s.agent.learningTools.obsidianReadOnly = checked;
                return s;
              })
            }
          />
        </label>

        <div className="space-y-2 px-4 py-4">
          <label
            htmlFor="settings-obsidian-vault-path"
            className="block text-[12.5px] font-medium text-fg"
          >
            Obsidian Vault Path
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="settings-obsidian-vault-path"
              type="text"
              value={draftSettings.agent.learningTools?.obsidianVaultPath ?? ""}
              onChange={(e) =>
                updateSettings(
                  (s) => {
                    s.agent.learningTools ??= {
                      docsLookup: true,
                      obsidianReadOnly: false,
                      obsidianVaultPath: "",
                    };
                    s.agent.learningTools.obsidianVaultPath = e.target.value;
                    return s;
                  },
                  false
                )
              }
              onBlur={() => void onCommitSave()}
              placeholder="D:\Notes\ObsidianVault"
              className="h-9 min-w-[200px] flex-1 rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12px] text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleBrowseObsidianVault()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3"
            >
              <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Browse</span>
            </button>
          </div>
          {obsidianStatusMsg ? (
            <p className="rounded-lg border border-border-hairline bg-surface-0 px-3 py-2 font-mono text-[11.5px] text-fg-muted">
              {obsidianStatusMsg}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
