import {
  availableEffortsForModel,
  resolveEffortModelChange,
  resolveModelEffortChange,
} from "../../lib/domain";
import { cn } from "../../lib/utils";
import type { AgyModel, ThinkingLevel, UserSettings } from "../../types/api";

export interface ModelsTabProps {
  draftSettings: UserSettings;
  models: AgyModel[];
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
}

const SLOTS = [
  {
    slot: "strong",
    title: "Strong Slot",
    badge: "Primary",
    accentBadge: true,
    desc: "Used by Prober, Teacher, and Practice Generator.",
  },
  {
    slot: "cheap",
    title: "Cheap Slot",
    badge: "Background",
    accentBadge: false,
    desc: "Used by Extractor, Auditor, and Practice Grader.",
  },
  {
    slot: "vision",
    title: "Vision Slot",
    badge: "Multimodal",
    accentBadge: false,
    desc: "Used for visual and document interpretation tasks.",
  },
] as const;

export function ModelsTab({
  draftSettings,
  models,
  updateSettings,
}: Readonly<ModelsTabProps>) {
  return (
    <div role="tabpanel" id="panel-models" aria-labelledby="tab-models" className="space-y-3.5">
      {SLOTS.map(({ slot, title, badge, accentBadge, desc }) => {
        const cfg = draftSettings.models[slot];
        const availableEfforts = availableEffortsForModel(cfg.model.id, models);
        const displayedEffort =
          availableEfforts.length === 0
            ? "auto"
            : availableEfforts.includes(cfg.thinkingLevel)
              ? cfg.thinkingLevel
              : availableEfforts[0];

        return (
          <section
            key={slot}
            className="rounded-xl border border-border-hairline bg-surface-1 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[13.5px] font-semibold text-fg">{title}</h3>
                  <span
                    className={cn(
                      "rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium",
                      accentBadge
                        ? "border-amber/35 bg-amber/10 text-amber"
                        : "border-border-hairline bg-surface-0 text-fg-muted"
                    )}
                  >
                    {badge}
                  </span>
                </div>
                <p className="mt-0.5 text-[12px] text-fg-muted">{desc}</p>
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_168px]">
              <label className="space-y-1.5">
                <span className="block text-[11.5px] font-medium text-fg-muted">Model</span>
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
                  className="h-9 w-full rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12px] text-fg transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="block text-[11.5px] font-medium text-fg-muted">
                  Reasoning Effort
                </span>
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
                  className="h-9 w-full rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12px] text-fg transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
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
              </label>
            </div>
          </section>
        );
      })}
    </div>
  );
}
