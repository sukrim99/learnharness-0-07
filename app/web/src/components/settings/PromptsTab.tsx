import { useState } from "react";
import { Check, Loader2, RotateCcw, Save } from "lucide-react";
import { cn } from "../../lib/utils";
import type { PromptsPayload } from "../../types/api";

export interface PromptsTabProps {
  prompts: PromptsPayload;
  onSavePrompts?: (overrides: Record<string, string | null>) => Promise<void>;
  onResetPrompts?: () => Promise<void>;
}

const ROLE_META = [
  {
    id: "prober",
    label: "Prober",
    hint: "Diagnoses prior knowledge before planning the session DAG.",
  },
  {
    id: "teacher",
    label: "Teacher",
    hint: "Delivers explanations, quizzes, and adaptive coaching turns.",
  },
  {
    id: "extractor",
    label: "Extractor",
    hint: "Distills propositions and implication chains into the Knowledge Graph.",
  },
  {
    id: "auditor",
    label: "Auditor",
    hint: "Reviews graph structure and checks logical consistency.",
  },
  {
    id: "side",
    label: "Side",
    hint: "Answers quick cited tangent questions without derailing the main thread.",
  },
] as const;

type RoleId = (typeof ROLE_META)[number]["id"];

export function PromptsTab({
  prompts,
  onSavePrompts,
  onResetPrompts,
}: Readonly<PromptsTabProps>) {
  const [promptRole, setPromptRole] = useState<RoleId>("teacher");
  const [promptDraft, setPromptDraft] = useState<Record<string, string>>({});
  const [promptSavedMsg, setPromptSavedMsg] = useState<string>("");
  const [busyAction, setBusyAction] = useState<"save" | "reset" | null>(null);

  const currentMeta = ROLE_META.find((r) => r.id === promptRole) ?? ROLE_META[1];
  const currentValue = promptDraft[promptRole] ?? prompts.resolved[promptRole] ?? "";
  const isOverridden = Boolean(prompts.overrides?.[promptRole]);

  return (
    <div role="tabpanel" id="panel-prompts" aria-labelledby="tab-prompts" className="space-y-4">
      <section className="space-y-3.5 rounded-xl border border-border-hairline bg-surface-1 p-4">
        {/* Role Segmented Bar + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="Prompt agent roles"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border-hairline bg-surface-0 p-1"
          >
            {ROLE_META.map((role) => {
              const isSelected = promptRole === role.id;
              const hasOverride = Boolean(prompts.overrides?.[role.id]);
              return (
                <button
                  key={role.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setPromptRole(role.id)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors",
                    isSelected
                      ? "bg-amber text-surface-1 font-semibold"
                      : "text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  <span>{role.label}</span>
                  {hasOverride ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        isSelected ? "bg-surface-1" : "bg-amber"
                      )}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {promptSavedMsg ? (
              <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-success">
                <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
                <span>{promptSavedMsg}</span>
              </span>
            ) : null}
            {onResetPrompts ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={async () => {
                  setBusyAction("reset");
                  try {
                    await onResetPrompts();
                    setPromptDraft({});
                    setPromptSavedMsg("Reset to defaults");
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg-muted transition-colors hover:border-danger/45 hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busyAction === "reset" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>Reset All</span>
              </button>
            ) : null}
            {onSavePrompts ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={async () => {
                  setBusyAction("save");
                  try {
                    await onSavePrompts({
                      [promptRole]: currentValue,
                    });
                    setPromptSavedMsg("Saved");
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-[12px] font-semibold text-surface-1 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {busyAction === "save" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>Save Prompt</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Role Context Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <p className="text-fg-muted">{currentMeta.hint}</p>
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span
              className={cn(
                "rounded-md border px-2 py-0.5",
                isOverridden
                  ? "border-amber/40 bg-amber/10 text-amber"
                  : "border-border-hairline bg-surface-0 text-fg-muted"
              )}
            >
              {isOverridden ? "Customized" : "Default"}
            </span>
            <span className="text-fg-muted">{currentValue.length.toLocaleString()} chars</span>
          </div>
        </div>

        {/* Monospace Prompt Editor */}
        <textarea
          rows={15}
          aria-label={`System prompt for ${promptRole}`}
          value={currentValue}
          onChange={(e) => {
            setPromptSavedMsg("");
            setPromptDraft((prev) => ({ ...prev, [promptRole]: e.target.value }));
          }}
          className="w-full resize-y rounded-xl border border-border-hairline bg-surface-0 p-3.5 font-mono text-[12px] leading-relaxed text-fg transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
        />

        <p className="text-[11.5px] text-fg-muted">
          Edits apply on the next turn via your local{" "}
          <code className="rounded border border-border-hairline bg-surface-0 px-1 py-0.5 font-mono text-[11px] text-fg">
            agy
          </code>{" "}
          CLI engine without restarting.
        </p>
      </section>
    </div>
  );
}
