import {
  ARROW_LENGTH_LADDER,
  CLUSTER_LABEL_SIZE_LADDER,
  COMPACTION_THRESHOLD_FLOOR,
  EDGE_WIDTH_LADDER,
  EXTRACTION_CHUNK_TOKENS_FLOOR,
  LABEL_SIZE_LADDER,
  LABEL_ZOOM_LADDER,
  NODE_SIZE_LADDER,
  REGION_BITMAP_OPTIONS,
  REGION_BLUR_LADDER,
  REGION_DILATION_LADDER,
  REGION_EDGE_ALPHA_LADDER,
} from "../../lib/domain";
import type { DepthMode, RenderSettings, UserSettings } from "../../types/api";

export interface GraphSettingsTabProps {
  draftSettings: UserSettings;
  draftRender: RenderSettings;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
  updateRender: (updater: (r: RenderSettings) => RenderSettings) => void;
}

function ToggleSwitch({
  checked,
  ariaLabel,
  onChange,
}: Readonly<{
  checked: boolean;
  ariaLabel: string;
  onChange: (checked: boolean) => void;
}>) {
  return (
    <span className="relative inline-flex h-6 w-10 shrink-0 items-center">
      <input
        type="checkbox"
        aria-label={ariaLabel}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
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
  );
}

const SELECT_CLS =
  "h-9 w-full rounded-lg border border-border-hairline bg-surface-0 px-2.5 font-mono text-[12px] text-fg tabular-nums transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none";

export function GraphSettingsTab({
  draftSettings,
  draftRender,
  updateSettings,
  updateRender,
}: Readonly<GraphSettingsTabProps>) {
  return (
    <div role="tabpanel" id="panel-graph" aria-labelledby="tab-graph" className="space-y-4">
      {/* Toggle Pair */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border-hairline bg-surface-1 p-4 transition-colors hover:border-border-strong">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-fg">Background Extraction</div>
            <p className="mt-0.5 text-[11.5px] text-fg-muted">
              Auto-extract propositions from turns
            </p>
          </div>
          <ToggleSwitch
            ariaLabel="Background Extraction"
            checked={draftSettings.graph.enabled}
            onChange={(checked) =>
              updateSettings((s) => {
                s.graph.enabled = checked;
                return s;
              })
            }
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border-hairline bg-surface-1 p-4 transition-colors hover:border-border-strong">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-fg">Cluster Halos</div>
            <p className="mt-0.5 text-[11.5px] text-fg-muted">
              Soft birth-session background regions
            </p>
          </div>
          <ToggleSwitch
            ariaLabel="Cluster Halos"
            checked={draftRender.regions.enabled}
            onChange={(checked) =>
              updateRender((r) => {
                r.regions.enabled = checked;
                return r;
              })
            }
          />
        </label>
      </div>

      {/* Numeric Threshold Inputs */}
      <section className="rounded-xl border border-border-hairline bg-surface-1 p-4">
        <h3 className="text-[13px] font-semibold text-fg">Token Thresholds</h3>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="extract-chunk-tokens"
              className="flex items-baseline justify-between gap-2 text-[12px] font-medium text-fg"
            >
              <span>Extraction Chunk Tokens</span>
              <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                min {EXTRACTION_CHUNK_TOKENS_FLOOR}
              </span>
            </label>
            <input
              id="extract-chunk-tokens"
              type="number"
              min={EXTRACTION_CHUNK_TOKENS_FLOOR}
              step={256}
              value={draftSettings.graph.extractionChunkTokens}
              onChange={(e) =>
                updateSettings((s) => {
                  s.graph.extractionChunkTokens = Math.max(
                    EXTRACTION_CHUNK_TOKENS_FLOOR,
                    Number(e.target.value) || EXTRACTION_CHUNK_TOKENS_FLOOR
                  );
                  return s;
                })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12.5px] text-fg tabular-nums transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="compaction-threshold"
              className="flex items-baseline justify-between gap-2 text-[12px] font-medium text-fg"
            >
              <span>Compaction Threshold</span>
              <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                min {COMPACTION_THRESHOLD_FLOOR.toLocaleString()}
              </span>
            </label>
            <input
              id="compaction-threshold"
              type="number"
              min={COMPACTION_THRESHOLD_FLOOR}
              step={5000}
              value={draftSettings.compaction.thresholdTokens}
              onChange={(e) =>
                updateSettings((s) => {
                  s.compaction.thresholdTokens = Math.max(
                    COMPACTION_THRESHOLD_FLOOR,
                    Number(e.target.value) || COMPACTION_THRESHOLD_FLOOR
                  );
                  return s;
                })
              }
              className="mt-1.5 h-9 w-full rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12.5px] text-fg tabular-nums transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Canvas Render Ladders */}
      <section className="rounded-xl border border-border-hairline bg-surface-1 p-4">
        <div>
          <h3 className="text-[13px] font-semibold text-fg">Canvas Render Ladders</h3>
          <p className="mt-0.5 text-[12px] text-fg-muted">
            World-space node geometry, zoom thresholds, and birth-session halo rendering.
          </p>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Node Size</span>
            <select
              value={draftRender.nodeSize}
              onChange={(e) =>
                updateRender((r) => {
                  r.nodeSize = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {NODE_SIZE_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Edge Width</span>
            <select
              value={draftRender.edgeWidth}
              onChange={(e) =>
                updateRender((r) => {
                  r.edgeWidth = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {EDGE_WIDTH_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Arrow Length</span>
            <select
              value={draftRender.arrowLength}
              onChange={(e) =>
                updateRender((r) => {
                  r.arrowLength = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {ARROW_LENGTH_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Label Zoom</span>
            <select
              value={draftRender.labelZoom}
              onChange={(e) =>
                updateRender((r) => {
                  r.labelZoom = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {LABEL_ZOOM_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v} ({(v / 0.5).toFixed(2)}×)
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Label Size</span>
            <select
              value={draftRender.labelSize}
              onChange={(e) =>
                updateRender((r) => {
                  r.labelSize = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {LABEL_SIZE_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Cluster Label Size</span>
            <select
              value={draftRender.clusterLabelSize}
              onChange={(e) =>
                updateRender((r) => {
                  r.clusterLabelSize = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {CLUSTER_LABEL_SIZE_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}px
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Region Blur</span>
            <select
              value={draftRender.regions.blur}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.blur = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {REGION_BLUR_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Region Edge Alpha</span>
            <select
              value={draftRender.regions.edgeAlpha}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.edgeAlpha = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {REGION_EDGE_ALPHA_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Region Dilation</span>
            <select
              value={draftRender.regions.dilation}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.dilation = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {REGION_DILATION_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Region Bitmap</span>
            <select
              value={draftRender.regions.bitmap}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.bitmap = Number(e.target.value);
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              {REGION_BITMAP_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}px
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-[12px]">
            <span className="block font-medium text-fg-muted">Depth Layout Mode</span>
            <select
              value={draftRender.physics.depthMode}
              onChange={(e) =>
                updateRender((r) => {
                  r.physics.depthMode = e.target.value as DepthMode;
                  return r;
                })
              }
              className={SELECT_CLS}
            >
              <option value="off">off</option>
              <option value="vertical">vertical</option>
              <option value="radial">radial</option>
            </select>
          </label>
        </div>
      </section>
    </div>
  );
}
