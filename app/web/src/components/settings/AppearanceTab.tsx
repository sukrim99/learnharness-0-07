import { Check } from "lucide-react";
import { PROSE_FONT_MAX, PROSE_FONT_MIN } from "../../lib/domain";
import { cn } from "../../lib/utils";
import type { UserSettings } from "../../types/api";

export interface AppearanceTabProps {
  draftSettings: UserSettings;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
}

interface ThemePreset {
  id: string;
  label: string;
  shortLabel: string;
  mode: "dark" | "light";
  swatches: readonly [string, string, string];
}

const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: "dark-editorial",
    label: "Dark Studio (Default)",
    shortLabel: "Dark Studio",
    mode: "dark",
    swatches: ["#141414", "#1b1b1d", "#e8b84b"],
  },
  {
    id: "light-ivory",
    label: "Light Ivory",
    shortLabel: "Light Ivory",
    mode: "light",
    swatches: ["#faf8f2", "#eae6dc", "#b87a14"],
  },
  {
    id: "catppuccin-mocha",
    label: "Catppuccin Mocha",
    shortLabel: "Mocha",
    mode: "dark",
    swatches: ["#1e1e2e", "#313244", "#f9e2af"],
  },
  {
    id: "catppuccin-latte",
    label: "Catppuccin Latte (Light)",
    shortLabel: "Latte",
    mode: "light",
    swatches: ["#eff1f5", "#dce0e8", "#df8e1d"],
  },
  {
    id: "rose-pine",
    label: "Rosé Pine",
    shortLabel: "Rosé Pine",
    mode: "dark",
    swatches: ["#1f1d2e", "#312e47", "#f6c177"],
  },
  {
    id: "rose-pine-dawn",
    label: "Rosé Pine Dawn (Light)",
    shortLabel: "Rosé Dawn",
    mode: "light",
    swatches: ["#faf4ed", "#f2e9e1", "#ea9d34"],
  },
  {
    id: "gruvbox-dark",
    label: "Gruvbox Dark",
    shortLabel: "Gruvbox Dark",
    mode: "dark",
    swatches: ["#282828", "#3c3836", "#fabd2f"],
  },
  {
    id: "gruvbox-light",
    label: "Gruvbox Light",
    shortLabel: "Gruvbox Light",
    mode: "light",
    swatches: ["#fbf1c7", "#ebdbb2", "#b57614"],
  },
  {
    id: "nord-night",
    label: "Nord Night",
    shortLabel: "Nord Night",
    mode: "dark",
    swatches: ["#2e3440", "#434c5e", "#ebcb8b"],
  },
  {
    id: "pastel-paper",
    label: "Pastel Paper (Light)",
    shortLabel: "Pastel Paper",
    mode: "light",
    swatches: ["#f8fafc", "#e2e8f0", "#d97706"],
  },
  {
    id: "tokyo-night",
    label: "Tokyo Night",
    shortLabel: "Tokyo Night",
    mode: "dark",
    swatches: ["#1a1b26", "#2f3549", "#e0af68"],
  },
];

const WIDTH_OPTIONS: ReadonlyArray<{
  id: "narrow" | "standard" | "wide";
  label: string;
  measure: string;
}> = [
  { id: "narrow", label: "Narrow", measure: "60ch" },
  { id: "standard", label: "Standard", measure: "68ch" },
  { id: "wide", label: "Wide", measure: "78ch" },
];

const FONT_OPTIONS: ReadonlyArray<{
  id: string;
  value: string | null;
  label: string;
}> = [
  { id: "sans", value: null, label: "Clean Sans" },
  { id: "serif", value: "serif", label: "Editorial Serif" },
  { id: "system", value: "system", label: "System UI" },
];

export function AppearanceTab({
  draftSettings,
  updateSettings,
}: Readonly<AppearanceTabProps>) {
  const activeTheme = draftSettings.appearance.theme ?? "dark-editorial";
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

  const activeThemeMeta =
    THEME_PRESETS.find((t) => t.id === activeTheme) ?? THEME_PRESETS[0];

  const handleSelectTheme = (themeId: string) => {
    updateSettings((s) => {
      s.appearance.theme = themeId;
      return s;
    });
  };

  return (
    <div role="tabpanel" id="panel-appearance" aria-labelledby="tab-appearance" className="space-y-4">
      {/* Theme Selector + Visual Swatches */}
      <section className="rounded-xl border border-border-hairline bg-surface-1 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <label
              htmlFor="settings-theme-select"
              className="block text-[13.5px] font-semibold text-fg"
            >
              Theme Preset
            </label>
            <p className="mt-0.5 text-[12px] text-fg-muted">
              11 calibrated dark &amp; light studio palettes with semantic tokens.
            </p>
          </div>
          <select
            id="settings-theme-select"
            value={activeTheme}
            onChange={(e) => handleSelectTheme(e.target.value)}
            className="h-9 min-w-[200px] rounded-lg border border-border-hairline bg-surface-0 px-3 text-[12.5px] text-fg transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
          >
            {THEME_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <div
          role="group"
          aria-label="Visual theme swatches"
          className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
        >
          {THEME_PRESETS.map((preset) => {
            const isSelected = activeTheme === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectTheme(preset.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors duration-150",
                  isSelected
                    ? "border-amber/60 bg-amber/10 text-fg"
                    : "border-border-hairline bg-surface-0 text-fg-muted hover:border-border-strong hover:text-fg"
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex shrink-0 items-center -space-x-1"
                  >
                    {preset.swatches.map((hex, i) => (
                      <span
                        key={`${preset.id}-${i}`}
                        className="h-3.5 w-3.5 rounded-full border border-border-strong"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span className="truncate text-[11.5px] font-medium">
                    {preset.shortLabel}
                  </span>
                </span>
                {isSelected ? (
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-amber"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Reading Width & Reading Font */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-border-hairline bg-surface-1 p-4">
          <div className="mb-2.5 text-[12.5px] font-semibold text-fg">Reading Width</div>
          <div
            role="group"
            aria-label="Reading width"
            className="grid grid-cols-3 gap-1 rounded-lg border border-border-hairline bg-surface-0 p-1"
          >
            {WIDTH_OPTIONS.map((opt) => {
              const isSelected = activeWidth === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    updateSettings((s) => {
                      s.appearance.transcriptWidth = opt.id;
                      return s;
                    })
                  }
                  className={cn(
                    "flex h-9 flex-col items-center justify-center rounded-md border px-1.5 transition-colors",
                    isSelected
                      ? "border-amber/45 bg-amber/15 text-fg"
                      : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  <span className="text-[11.5px] font-medium leading-tight">{opt.label}</span>
                  <span className="font-mono text-[10px] text-fg-muted tabular-nums">
                    {opt.measure}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-border-hairline bg-surface-1 p-4">
          <div className="mb-2.5 text-[12.5px] font-semibold text-fg">Reading Font</div>
          <div
            role="group"
            aria-label="Reading font"
            className="grid grid-cols-3 gap-1 rounded-lg border border-border-hairline bg-surface-0 p-1"
          >
            {FONT_OPTIONS.map((opt) => {
              const isSelected = activeFontId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    updateSettings((s) => {
                      s.appearance.fontFamily = opt.value;
                      return s;
                    })
                  }
                  className={cn(
                    "h-9 rounded-md border px-2 text-[11.5px] font-medium transition-colors",
                    isSelected
                      ? "border-amber/45 bg-amber/15 text-fg"
                      : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Serif Session Titles + Typography Sliders */}
      <section className="divide-y divide-border-hairline rounded-xl border border-border-hairline bg-surface-1">
        <label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-4">
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-fg">Serif Session Titles</div>
            <p className="mt-0.5 text-[12px] text-fg-muted">
              Use Newsreader editorial serif for Classroom Session header titles.
            </p>
          </div>
          <span className="relative inline-flex h-6 w-10 shrink-0 items-center">
            <input
              type="checkbox"
              aria-label="Serif Session Titles"
              checked={draftSettings.appearance.sessionNameSerif}
              onChange={(e) =>
                updateSettings((s) => {
                  s.appearance.sessionNameSerif = e.target.checked;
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

        <div className="flex items-center gap-4 px-4 py-3.5">
          <label
            htmlFor="prose-font-slider"
            className="w-36 shrink-0 text-[12.5px] font-medium text-fg"
          >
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
          <span className="w-12 text-right font-mono text-[12.5px] font-medium text-amber tabular-nums">
            {draftSettings.appearance.proseFontSize}px
          </span>
        </div>

        <div className="flex items-center gap-4 px-4 py-3.5">
          <label
            htmlFor="heading-weight-slider"
            className="w-36 shrink-0 text-[12.5px] font-medium text-fg"
          >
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
          <span className="w-12 text-right font-mono text-[12.5px] font-medium text-amber tabular-nums">
            {draftSettings.appearance.mdRendering.headingWeight}
          </span>
        </div>
      </section>

      {/* Live Reading Preview */}
      <section
        data-theme={activeTheme}
        className="overflow-hidden rounded-xl border border-border-hairline bg-surface-1 text-fg"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-hairline bg-surface-0 px-4 py-2">
          <span className="text-[11.5px] font-medium text-fg-muted">Live Reading Preview</span>
          <span className="font-mono text-[11px] text-fg-muted tabular-nums">
            {activeThemeMeta.shortLabel} · {draftSettings.appearance.proseFontSize}px · w
            {draftSettings.appearance.mdRendering.headingWeight}
          </span>
        </div>
        <div className="p-5">
          <div
            style={{
              fontFamily: draftSettings.appearance.sessionNameSerif
                ? "var(--font-serif)"
                : previewFontFamily,
              fontSize: `calc(${draftSettings.appearance.proseFontSize}px * 1.375)`,
              fontWeight: draftSettings.appearance.mdRendering.headingWeight,
              lineHeight: 1.25,
              letterSpacing: "-0.015em",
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
            Each single uniform draw can sit far from the mean, yet their expected value{" "}
            <code className="rounded border border-border-hairline bg-surface-0 px-1.5 py-0.5 font-mono text-[0.88em] text-fg">
              E[X̄] = μ
            </code>{" "}
            cancels random error exactly across repeated samples.
          </p>
        </div>
      </section>
    </div>
  );
}
