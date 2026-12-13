import { useState } from "react";
import { AlertCircle, CheckCircle2, FolderOpen, Loader2 } from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/utils";
import type { UserSettings } from "../../types/api";

export interface CodeGraphTabProps {
  draftSettings: UserSettings;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
  onCommitSave: () => Promise<void>;
}

interface StatusFeedback {
  tone: "ok" | "warn" | "error";
  text: string;
}

export function CodeGraphTab({
  draftSettings,
  updateSettings,
  onCommitSave,
}: Readonly<CodeGraphTabProps>) {
  const [checking, setChecking] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<StatusFeedback | null>(null);

  const handleBrowseDefaultRepo = async () => {
    const res = await api.pickFolder();
    if (res.path) {
      setStatusFeedback(null);
      updateSettings((s) => {
        s.agent.codegraph.defaultRepo = res.path!;
        return s;
      });
    } else if (res.unsupported) {
      setStatusFeedback({
        tone: "warn",
        text: "Browser mode: paste the full local folder path directly.",
      });
    }
  };

  const handleCheckStatus = async () => {
    const repo = draftSettings.agent.codegraph.defaultRepo.trim();
    if (!repo || checking) return;
    setChecking(true);
    try {
      const res = await api.codegraphStatus(repo);
      setStatusFeedback({
        tone: res.indexed ? "ok" : "warn",
        text: `${res.indexed ? "Indexed" : "Fallback mode"}: ${res.summary}`,
      });
    } catch (err) {
      setStatusFeedback({
        tone: "error",
        text: err instanceof Error ? err.message : "Unable to check CodeGraph status.",
      });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div role="tabpanel" id="panel-codegraph" aria-labelledby="tab-codegraph" className="space-y-4">
      <section className="divide-y divide-border-hairline rounded-xl border border-border-hairline bg-surface-1">
        {/* Enable CodeGraph Toggle Row */}
        <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-4">
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-fg">Enable CodeGraph Tooling</div>
            <p className="mt-0.5 text-[12px] text-fg-muted">
              Allows Prober &amp; Teacher to run automatic symbol exploration against an attached repository.
            </p>
          </div>
          <span className="relative inline-flex h-6 w-10 shrink-0 items-center">
            <input
              type="checkbox"
              aria-label="Enable CodeGraph tooling"
              checked={draftSettings.agent.codegraph.enabled}
              onChange={(e) =>
                updateSettings((s) => {
                  s.agent.codegraph.enabled = e.target.checked;
                  return s;
                })
              }
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none block h-5 w-9 rounded-full border border-border-strong bg-surface-3 transition-colors duration-150 peer-checked:border-amber peer-checked:bg-amber peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-amber"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0.5 h-4 w-4 rounded-full bg-fg transition-transform duration-150 peer-checked:translate-x-4 peer-checked:bg-surface-1"
            />
          </span>
        </label>

        {/* Default Repository Path Row */}
        <div className="space-y-3 px-4 py-4">
          <div>
            <label htmlFor="settings-default-repo" className="block text-[13px] font-semibold text-fg">
              Default Repository Path
            </label>
            <p className="mt-0.5 text-[12px] text-fg-muted">
              Pre-filled in CodeGraph Explorer and attached to new codebase study sessions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              id="settings-default-repo"
              type="text"
              value={draftSettings.agent.codegraph.defaultRepo}
              onChange={(e) =>
                updateSettings(
                  (s) => {
                    s.agent.codegraph.defaultRepo = e.target.value;
                    return s;
                  },
                  false
                )
              }
              onBlur={() => void onCommitSave()}
              placeholder="D:\CODE-REPO\my-project"
              className="h-9 min-w-[220px] flex-1 rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12px] text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleBrowseDefaultRepo()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3"
            >
              <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Browse</span>
            </button>
            <button
              type="button"
              disabled={!draftSettings.agent.codegraph.defaultRepo.trim() || checking}
              onClick={() => void handleCheckStatus()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : null}
              <span>{checking ? "Checking…" : "Check Status"}</span>
            </button>
          </div>

          {statusFeedback ? (
            <div
              className={cn(
                "flex items-start gap-2 rounded-lg border bg-surface-0 px-3 py-2.5 font-mono text-[11.5px]",
                statusFeedback.tone === "ok" && "border-success/35 text-success",
                statusFeedback.tone === "warn" && "border-amber/35 text-amber",
                statusFeedback.tone === "error" && "border-danger/40 text-danger"
              )}
            >
              {statusFeedback.tone === "ok" ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="break-words">{statusFeedback.text}</span>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
