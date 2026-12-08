import {
  availableEffortsForModel,
  resolveEffortModelChange,
  resolveModelEffortChange,
} from "../../lib/domain";
import type { AgyModel, ThinkingLevel, UserSettings } from "../../types/api";

interface ModelsTabProps {
  draftSettings: UserSettings;
  models: AgyModel[];
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
}

const SLOTS = [
  { slot: "strong", title: "Strong Slot", desc: "Used by Prober, Teacher, and Practice Generator." },
  { slot: "cheap", title: "Cheap Slot", desc: "Used by Extractor, Auditor, and Practice Grader." },
  { slot: "vision", title: "Vision Slot", desc: "Used for visual/document interpretation tasks." },
] as const;

export function ModelsTab({ draftSettings, models, updateSettings }: ModelsTabProps) {
  return (
    <div role="tabpanel" id="panel-models" aria-labelledby="tab-models" className="space-y-4">
      {SLOTS.map(({ slot, title, desc }) => {
        const cfg = draftSettings.models[slot];
        const availableEfforts = availableEffortsForModel(cfg.model.id, models);
        const displayedEffort =
          availableEfforts.length === 0
            ? "auto"
            : availableEfforts.includes(cfg.thinkingLevel)
              ? cfg.thinkingLevel
              : availableEfforts[0];

        return (
          <div
            key={slot}
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border-hairline bg-surface-1 p-4"
          >
            <div>
              <div className="text-[13.5px] font-semibold text-fg">{title}</div>
              <div className="mt-0.5 text-[12px] text-fg-muted">{desc}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={`${title} model`}
                value={cfg.model.id}
                onChange={(e) => {
                  const nextModelId = e.target.value;
                  updateSettings((s) => {
                    s.models[slot].model.id = nextModelId;
                    s.models[slot].thinkingLevel = resolveModelEffortChange(
                      nextModelId,
                      s.models[slot].thinkingLevel
                    );
                    return s;
                  });
                }}
                className="h-8 rounded-md border border-border-hairline bg-surface-0 px-2.5 font-mono text-[12px] text-fg focus:border-border-strong focus:outline-none"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                aria-label={`${title} thinking effort`}
                disabled={availableEfforts.length === 0}
                value={displayedEffort}
                title={
                  availableEfforts.length === 0
                    ? "This model manages reasoning effort automatically"
                    : "Select reasoning effort"
                }
                onChange={(e) => {
                  const nextEffort = e.target.value as ThinkingLevel;
                  updateSettings((s) => {
                    const resolved = resolveEffortModelChange(
                      s.models[slot].model.id,
                      nextEffort,
                      models
                    );
                    s.models[slot].model.id = resolved.modelId;
                    s.models[slot].thinkingLevel = resolved.effort;
                    return s;
                  });
                }}
                className="h-8 rounded-md border border-border-hairline bg-surface-0 px-2 font-mono text-[12px] text-fg focus:border-border-strong focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
              >
                {availableEfforts.length === 0 ? (
                  <option value="auto">Auto</option>
                ) : (
                  availableEfforts.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        );
      })}
    </div>
  );
}
