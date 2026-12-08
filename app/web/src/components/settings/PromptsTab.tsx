import { useState } from "react";
import type { PromptsPayload } from "../../types/api";

interface PromptsTabProps {
  prompts: PromptsPayload;
  onSavePrompts?: (overrides: Record<string, string | null>) => Promise<void>;
  onResetPrompts?: () => Promise<void>;
}

const ROLES = ["prober", "teacher", "extractor", "auditor", "side"] as const;

export function PromptsTab({ prompts, onSavePrompts, onResetPrompts }: PromptsTabProps) {
  const [promptRole, setPromptRole] = useState<string>("teacher");
  const [promptDraft, setPromptDraft] = useState<Record<string, string>>({});
  const [promptSavedMsg, setPromptSavedMsg] = useState<string>("");

  return (
    <div role="tabpanel" id="panel-prompts" aria-labelledby="tab-prompts" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {ROLES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setPromptRole(r)}
              className={`h-7 rounded-md px-2.5 text-[12px] font-medium capitalize ${
                promptRole === r
                  ? "bg-amber text-surface-1"
                  : "border border-border-hairline bg-surface-1 text-fg-muted hover:text-fg"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {promptSavedMsg && <span className="text-[11.5px] text-success">{promptSavedMsg}</span>}
          {onResetPrompts && (
            <button
              type="button"
              onClick={async () => {
                await onResetPrompts();
                setPromptDraft({});
                setPromptSavedMsg("Reset to defaults");
              }}
              className="h-7 rounded-md border border-border-hairline px-2.5 text-[11.5px] text-fg-muted hover:text-fg"
            >
              Reset All
            </button>
          )}
          {onSavePrompts && (
            <button
              type="button"
              onClick={async () => {
                await onSavePrompts({
                  [promptRole]: promptDraft[promptRole] ?? prompts.resolved[promptRole] ?? "",
                });
                setPromptSavedMsg("Saved!");
              }}
              className="h-7 rounded-md bg-fg px-3 text-[11.5px] font-medium text-surface-1"
            >
              Save Prompt
            </button>
          )}
        </div>
      </div>
      <textarea
        rows={14}
        aria-label={`System prompt for ${promptRole}`}
        value={promptDraft[promptRole] ?? prompts.resolved[promptRole] ?? ""}
        onChange={(e) => {
          setPromptSavedMsg("");
          setPromptDraft((prev) => ({ ...prev, [promptRole]: e.target.value }));
        }}
        className="w-full rounded-md border border-border-strong bg-surface-0 p-3 font-mono text-[12px] leading-relaxed text-fg"
      />
      <p className="text-[11.5px] text-fg-muted">
        Edits apply on the next turn via your local <code>agy</code> CLI engine without restarting.
      </p>
    </div>
  );
}
