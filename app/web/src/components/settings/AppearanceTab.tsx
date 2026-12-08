import { PROSE_FONT_MAX, PROSE_FONT_MIN } from "../../lib/domain";
import { cn } from "../../lib/utils";
import type { UserSettings } from "../../types/api";

interface AppearanceTabProps {
  draftSettings: UserSettings;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
}

const WIDTH_OPTIONS: Array<{
  id: "narrow" | "standard" | "wide";
  label: string;
}> = [
  { id: "narrow", label: "Narrow (60ch)" },
  { id: "standard", label: "Standard (68ch)" },
  { id: "wide", label: "Wide (78ch)" },
];

const FONT_OPTIONS: Array<{
  id: string;
  value: string | null;
  label: string;
}> = [
  { id: "sans", value: null, label: "Clean Sans" },
  { id: "serif", value: "serif", label: "Editorial Serif" },
  { id: "system", value: "system", label: "System UI" },
];

export function AppearanceTab({ draftSettings, updateSettings }: AppearanceTabProps) {
  const activeWidth = draftSettings.appearance.transcriptWidth ?? "standard";
  const rawFont = draftSettings.appearance.fontFamily ?? null;
  const activeFontId =
    rawFont === "serif" ? "serif" : rawFont === "system" ? "system" : "sans";
  const previewFontFamily =
    activeFontId === "serif"
      ? "var(--font-serif)"
      : activeFontId === "system"
        ? 'system-ui, "Segoe UI", sans-serif'
        : "var(--font-sans)";

  return (
    <div role="tabpanel" id="panel-appearance" aria-labelledby="tab-appearance" className="space-y-4">
      <div className="rounded-lg border border-border-hairline bg-surface-1 p-3.5">
        <label htmlFor="settings-theme-select" className="mb-1.5 block text-[12px] font-medium text-fg">
          Theme (11 Built-in Dark &amp; Light Presets)
        </label>
        <select
          id="settings-theme-select"
          value={draftSettings.appearance.theme ?? "dark-editorial"}
          onChange={(e) =>
            updateSettings((s) => {
              s.appearance.theme = e.target.value;
              return s;
            })
          }
          className="h-8 w-full rounded-md border border-border-strong bg-surface-2 px-2.5 text-[12.5px] text-fg"
        >
          <option value="dark-editorial">Dark Editorial (Default)</option>
          <option value="light-ivory">Light Ivory</option>
          <option value="catppuccin-mocha">Catppuccin Mocha</option>
          <option value="catppuccin-latte">Catppuccin Latte (Light)</option>
          <option value="rose-pine">Rosé Pine</option>
          <option value="rose-pine-dawn">Rosé Pine Dawn (Light)</option>
          <option value="gruvbox-dark">Gruvbox Dark</option>
          <option value="gruvbox-light">Gruvbox Light</option>
          <option value="nord-night">Nord Night</option>
          <option value="pastel-paper">Pastel Paper (Light)</option>
          <option value="tokyo-night">Tokyo Night</option>
        </select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border-hairline bg-surface-1 p-3.5">
          <div className="mb-2 text-[12px] font-medium text-fg">Reading Width</div>
          <div role="group" aria-label="Reading width" className="grid grid-cols-3 gap-1">
            {WIDTH_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={activeWidth === opt.id}
                onClick={() =>
                  updateSettings((s) => {
                    s.appearance.transcriptWidth = opt.id;
                    return s;
                  })
                }
                className={cn(
                  "h-8 rounded-md border px-2 text-[11.5px] font-medium transition-colors",
                  activeWidth === opt.id
                    ? "border-amber/50 bg-amber/15 text-fg"
                    : "border-border-hairline bg-surface-0 text-fg-muted hover:border-border-strong hover:text-fg"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-border-hairline bg-surface-1 p-3.5">
          <div className="mb-2 text-[12px] font-medium text-fg">Reading Font</div>
          <div role="group" aria-label="Reading font" className="grid grid-cols-3 gap-1">
            {FONT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={activeFontId === opt.id}
                onClick={() =>
                  updateSettings((s) => {
                    s.appearance.fontFamily = opt.value;
                    return s;
                  })
                }
                className={cn(
                  "h-8 rounded-md border px-2 text-[11.5px] font-medium transition-colors",
                  activeFontId === opt.id
                    ? "border-amber/50 bg-amber/15 text-fg"
                    : "border-border-hairline bg-surface-0 text-fg-muted hover:border-border-strong hover:text-fg"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <label className="flex items-center justify-between rounded-lg border border-border-hairline bg-surface-1 p-4">
        <div>
          <div className="text-[13.5px] font-semibold text-fg">Serif Session Titles</div>
          <div className="mt-0.5 text-[12px] text-fg-muted">
            Use editorial Georgia/Newsreader serif for Classroom Session header titles.
          </div>
        </div>
        <input
          type="checkbox"
          checked={draftSettings.appearance.sessionNameSerif}
          onChange={(e) =>
            updateSettings((s) => {
              s.appearance.sessionNameSerif = e.target.checked;
              return s;
            })
          }
          className="h-4 w-4 accent-amber"
        />
      </label>

      <div className="space-y-4 rounded-lg border border-border-hairline bg-surface-1 p-4">
        <div className="flex items-center gap-4">
          <label htmlFor="prose-font-slider" className="w-40 text-[13px] font-medium text-fg">
            Prose Font Size
          </label>
          <input
            id="prose-font-slider"
            type="range"
            min={PROSE_FONT_MIN}
            max={PROSE_FONT_MAX}
            step={1}
            value={draftSettings.appearance.proseFontSize}
            onChange={(e) =>
              updateSettings((s) => {
                s.appearance.proseFontSize = Number(e.target.value);
                return s;
              })
            }
            className="lh-slider flex-1"
          />
          <span className="w-12 text-right font-mono text-[12.5px] text-amber tabular-nums">
            {draftSettings.appearance.proseFontSize}px
          </span>
        </div>

        <div className="flex items-center gap-4">
          <label htmlFor="heading-weight-slider" className="w-40 text-[13px] font-medium text-fg">
            Heading Weight
          </label>
          <input
            id="heading-weight-slider"
            type="range"
            min={100}
            max={900}
            step={100}
            value={draftSettings.appearance.mdRendering.headingWeight}
            onChange={(e) =>
              updateSettings((s) => {
                s.appearance.mdRendering.headingWeight = Number(e.target.value);
                return s;
              })
            }
            className="lh-slider flex-1"
          />
          <span className="w-12 text-right font-mono text-[12.5px] text-amber tabular-nums">
            {draftSettings.appearance.mdRendering.headingWeight}
          </span>
        </div>
      </div>

      {/* Live reading preview */}
      <div
        data-theme={draftSettings.appearance.theme ?? "dark-editorial"}
        className="rounded-lg border border-border-hairline bg-surface-1 p-5 text-fg"
      >
        <div
          style={{
            fontFamily: draftSettings.appearance.sessionNameSerif
              ? "var(--font-serif)"
              : previewFontFamily,
            fontSize: `calc(${draftSettings.appearance.proseFontSize}px * 1.375)`,
            fontWeight: draftSettings.appearance.mdRendering.headingWeight,
            lineHeight: 1.25,
          }}
          className="text-fg"
        >
          Unbiased Estimation &amp; Sampling Variance
        </div>
        <p
          style={{
            fontFamily: previewFontFamily,
            fontSize: `${draftSettings.appearance.proseFontSize}px`,
            lineHeight: "var(--lh-prose-leading)",
            letterSpacing: "var(--lh-prose-tracking)",
          }}
          className="mt-2.5 text-fg/90"
        >
          Each single uniform draw can be far from the mean, yet their expected value{" "}
          <code className="rounded border border-border-hairline bg-surface-0 px-1.5 py-0.5 font-mono text-[0.88em] text-fg">
            E[X̄] = μ
          </code>{" "}
          cancels random error exactly across repeated samples.
        </p>
      </div>
    </div>
  );
}
