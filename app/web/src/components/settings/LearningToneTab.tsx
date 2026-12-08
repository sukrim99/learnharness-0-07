import { useState } from "react";
import { FolderOpen, Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/utils";
import type {
  AdaptivePreset,
  LearnerProfile,
  LearnerProfileDimensions,
  MicroFeedbackType,
  UserSettings,
} from "../../types/api";

const QUICK_TONE_PRESETS: Array<{ id: AdaptivePreset; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "casual", label: "Casual" },
  { id: "formal", label: "Formal" },
  { id: "concise", label: "Concise" },
  { id: "slow", label: "Slow" },
  { id: "technical", label: "Technical" },
];

interface LearningToneTabProps {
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

export function LearningToneTab({
  draftSettings,
  learnerProfile,
  updateSettings,
  onCommitSave,
  onPatchLearnerProfile,
  onResetLearnerProfile,
}: LearningToneTabProps) {
  const [profileBusy, setProfileBusy] = useState(false);
  const [obsidianStatusMsg, setObsidianStatusMsg] = useState<string | null>(null);

  const handleBrowseObsidianVault = async () => {
    const res = await api.pickFolder();
    if (res.path) {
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

  return (
    <div role="tabpanel" id="panel-learning" aria-labelledby="tab-learning" className="space-y-5">
      {/* Adaptive Learner Profile (AT5) */}
      <div className="space-y-4 rounded-lg border border-border-hairline bg-surface-1 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[13.5px] font-semibold text-fg">Adaptive Learner Profile</div>
            <div className="mt-0.5 text-[12px] text-fg-muted">
              Automatically mirrors your language, formality, pacing, and technical depth across sessions.
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-fg">
            <span>Auto-Adapt Tone</span>
            <input
              type="checkbox"
              aria-label="Auto-Adapt Tone"
              disabled={profileBusy || !onPatchLearnerProfile}
              checked={learnerProfile?.autoAdapt ?? true}
              onChange={async (e) => {
                if (!onPatchLearnerProfile) return;
                setProfileBusy(true);
                try {
                  await onPatchLearnerProfile({ autoAdapt: e.target.checked });
                } finally {
                  setProfileBusy(false);
                }
              }}
              className="h-4 w-4 accent-amber"
            />
          </label>
        </div>

        <div>
          <div className="mb-2 text-[12px] font-medium text-fg-muted">Quick Preset Override</div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TONE_PRESETS.map((preset) => {
              const activePreset =
                (learnerProfile?.explicitOverrides?.preset as string | undefined) ?? "auto";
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
                    "h-7 rounded-md border px-2.5 text-[12px] font-medium transition-colors disabled:opacity-45",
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

        <div>
          <div className="mb-2 text-[12px] font-medium text-fg-muted">Detected Profile Summary</div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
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
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-md border border-border-hairline bg-surface-0 px-3 py-2"
              >
                <div className="text-[11px] text-fg-muted">{item.label}</div>
                <div className="mt-0.5 font-mono text-[12.5px] font-medium text-fg tabular-nums">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-border-hairline pt-3">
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
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg transition-colors hover:border-danger/45 hover:text-danger disabled:opacity-45"
          >
            {profileBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : null}
            <span>Reset Profile</span>
          </button>
        </div>
      </div>

      {/* Runtime Learning Tools (Isolated MCP) */}
      <div className="space-y-4 rounded-lg border border-border-hairline bg-surface-1 p-4">
        <div>
          <div className="text-[13.5px] font-semibold text-fg">
            Runtime Learning Tools (Isolated MCP)
          </div>
          <div className="mt-0.5 text-[12px] text-fg-muted">
            Optional read-only documentation and personal knowledge lookups scoped to active sessions.
          </div>
        </div>

        <label className="flex items-center justify-between rounded-md border border-border-hairline bg-surface-0 p-3">
          <div>
            <div className="text-[13px] font-medium text-fg">Docs Lookup (Context7 + Fetch)</div>
            <div className="mt-0.5 text-[11.5px] text-fg-muted">
              Allow Teacher to retrieve official library documentation during lessons.
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="Docs Lookup (Context7 + Fetch)"
            checked={draftSettings.agent.learningTools?.docsLookup ?? true}
            onChange={(e) =>
              updateSettings((s) => {
                s.agent.learningTools ??= {
                  docsLookup: true,
                  obsidianReadOnly: false,
                  obsidianVaultPath: "",
                };
                s.agent.learningTools.docsLookup = e.target.checked;
                return s;
              })
            }
            className="h-4 w-4 accent-amber"
          />
        </label>

        <label className="flex items-center justify-between rounded-md border border-border-hairline bg-surface-0 p-3">
          <div>
            <div className="text-[13px] font-medium text-fg">Obsidian Vault (Read-Only)</div>
            <div className="mt-0.5 text-[11.5px] text-fg-muted">
              Allow read-only lookups against your local Obsidian notes vault.
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="Obsidian Vault (Read-Only)"
            checked={draftSettings.agent.learningTools?.obsidianReadOnly ?? false}
            onChange={(e) =>
              updateSettings((s) => {
                s.agent.learningTools ??= {
                  docsLookup: true,
                  obsidianReadOnly: false,
                  obsidianVaultPath: "",
                };
                s.agent.learningTools.obsidianReadOnly = e.target.checked;
                return s;
              })
            }
            className="h-4 w-4 accent-amber"
          />
        </label>

        <div className="space-y-2">
          <label
            htmlFor="settings-obsidian-vault-path"
            className="block text-[12.5px] font-medium text-fg"
          >
            Obsidian Vault Path
          </label>
          <div className="flex gap-2">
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
              className="h-8 flex-1 rounded-md border border-border-hairline bg-surface-0 px-3 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleBrowseObsidianVault()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg hover:bg-surface-3"
            >
              <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Browse</span>
            </button>
          </div>
          {obsidianStatusMsg ? (
            <p className="font-mono text-[11.5px] text-fg-muted">{obsidianStatusMsg}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
