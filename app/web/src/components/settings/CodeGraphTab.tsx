import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { api } from "../../lib/api";
import type { UserSettings } from "../../types/api";

interface CodeGraphTabProps {
  draftSettings: UserSettings;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
  onCommitSave: () => Promise<void>;
}

export function CodeGraphTab({ draftSettings, updateSettings, onCommitSave }: CodeGraphTabProps) {
  const [cgStatusMsg, setCgStatusMsg] = useState<string | null>(null);

  const handleBrowseDefaultRepo = async () => {
    const res = await api.pickFolder();
    if (res.path) {
      updateSettings((s) => {
        s.agent.codegraph.defaultRepo = res.path!;
        return s;
      });
    } else if (res.unsupported) {
      setCgStatusMsg("Browser mode: paste the full local folder path directly.");
    }
  };

  return (
    <div role="tabpanel" id="panel-codegraph" aria-labelledby="tab-codegraph" className="space-y-4">
      <div className="flex items-center justify-between rounded-lg border border-border-hairline bg-surface-1 p-4">
        <div>
          <div className="text-[13.5px] font-semibold text-fg">Enable CodeGraph Tooling</div>
          <div className="mt-0.5 text-[12px] text-fg-muted">
            Allows Prober &amp; Teacher to run automatic symbol exploration against an attached repository.
          </div>
        </div>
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
          className="h-4 w-4 accent-amber"
        />
      </div>

      <div className="space-y-3 rounded-lg border border-border-hairline bg-surface-1 p-4">
        <label htmlFor="settings-default-repo" className="block text-[13px] font-semibold text-fg">
          Default Repository Path
        </label>
        <div className="flex gap-2">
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
            className="h-8 flex-1 rounded-md border border-border-hairline bg-surface-0 px-3 font-mono text-[12px] text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleBrowseDefaultRepo()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg hover:bg-surface-3"
          >
            <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Browse</span>
          </button>
          <button
            type="button"
            disabled={!draftSettings.agent.codegraph.defaultRepo.trim()}
            onClick={async () => {
              const res = await api.codegraphStatus(draftSettings.agent.codegraph.defaultRepo.trim());
              setCgStatusMsg(`${res.indexed ? "Indexed" : "Fallback mode"}: ${res.summary}`);
            }}
            className="inline-flex h-8 items-center rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg hover:bg-surface-3 disabled:opacity-45"
          >
            Check Status
          </button>
        </div>
        {cgStatusMsg ? <p className="font-mono text-[11.5px] text-fg-muted">{cgStatusMsg}</p> : null}
      </div>
    </div>
  );
}
