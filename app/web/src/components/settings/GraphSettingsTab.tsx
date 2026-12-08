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

interface GraphSettingsTabProps {
  draftSettings: UserSettings;
  draftRender: RenderSettings;
  updateSettings: (updater: (s: UserSettings) => UserSettings, instant?: boolean) => void;
  updateRender: (updater: (r: RenderSettings) => RenderSettings) => void;
}

export function GraphSettingsTab({
  draftSettings,
  draftRender,
  updateSettings,
  updateRender,
}: GraphSettingsTabProps) {
  return (
    <div role="tabpanel" id="panel-graph" aria-labelledby="tab-graph" className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex items-center justify-between rounded-lg border border-border-hairline bg-surface-1 p-3.5">
          <span className="text-[13px] font-medium text-fg">Background Extraction</span>
          <input
            type="checkbox"
            checked={draftSettings.graph.enabled}
            onChange={(e) =>
              updateSettings((s) => {
                s.graph.enabled = e.target.checked;
                return s;
              })
            }
            className="h-4 w-4 accent-amber"
          />
        </label>
        <label className="flex items-center justify-between rounded-lg border border-border-hairline bg-surface-1 p-3.5">
          <span className="text-[13px] font-medium text-fg">Cluster Halos</span>
          <input
            type="checkbox"
            checked={draftRender.regions.enabled}
            onChange={(e) =>
              updateRender((r) => {
                r.regions.enabled = e.target.checked;
                return r;
              })
            }
            className="h-4 w-4 accent-amber"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border-hairline bg-surface-1 p-3.5">
          <label htmlFor="extract-chunk-tokens" className="block text-[12.5px] font-medium text-fg">
            Extraction Chunk Tokens (min {EXTRACTION_CHUNK_TOKENS_FLOOR})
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
            className="mt-2 h-8 w-full rounded-md border border-border-hairline bg-surface-0 px-2.5 font-mono text-[12.5px] text-fg tabular-nums focus:border-border-strong focus:outline-none"
          />
        </div>

        <div className="rounded-lg border border-border-hairline bg-surface-1 p-3.5">
          <label htmlFor="compaction-threshold" className="block text-[12.5px] font-medium text-fg">
            Compaction Threshold (min {COMPACTION_THRESHOLD_FLOOR.toLocaleString()})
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
            className="mt-2 h-8 w-full rounded-md border border-border-hairline bg-surface-0 px-2.5 font-mono text-[12.5px] text-fg tabular-nums focus:border-border-strong focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-lg border border-border-hairline bg-surface-1 p-4">
        <h2 className="mb-3 text-[13px] font-semibold text-fg">Canvas Render Ladders</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Node Size</span>
            <select
              value={draftRender.nodeSize}
              onChange={(e) =>
                updateRender((r) => {
                  r.nodeSize = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {NODE_SIZE_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Edge Width</span>
            <select
              value={draftRender.edgeWidth}
              onChange={(e) =>
                updateRender((r) => {
                  r.edgeWidth = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {EDGE_WIDTH_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Arrow Length</span>
            <select
              value={draftRender.arrowLength}
              onChange={(e) =>
                updateRender((r) => {
                  r.arrowLength = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {ARROW_LENGTH_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Label Zoom</span>
            <select
              value={draftRender.labelZoom}
              onChange={(e) =>
                updateRender((r) => {
                  r.labelZoom = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {LABEL_ZOOM_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v} ({(v / 0.5).toFixed(2)}×)
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Label Size</span>
            <select
              value={draftRender.labelSize}
              onChange={(e) =>
                updateRender((r) => {
                  r.labelSize = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {LABEL_SIZE_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Cluster Label Size</span>
            <select
              value={draftRender.clusterLabelSize}
              onChange={(e) =>
                updateRender((r) => {
                  r.clusterLabelSize = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {CLUSTER_LABEL_SIZE_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}px
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Region Blur</span>
            <select
              value={draftRender.regions.blur}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.blur = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {REGION_BLUR_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Region Edge Alpha</span>
            <select
              value={draftRender.regions.edgeAlpha}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.edgeAlpha = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {REGION_EDGE_ALPHA_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Region Dilation</span>
            <select
              value={draftRender.regions.dilation}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.dilation = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {REGION_DILATION_LADDER.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Region Bitmap</span>
            <select
              value={draftRender.regions.bitmap}
              onChange={(e) =>
                updateRender((r) => {
                  r.regions.bitmap = Number(e.target.value);
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              {REGION_BITMAP_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}px
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[12px]">
            <span className="block text-fg-muted">Depth Layout Mode</span>
            <select
              value={draftRender.physics.depthMode}
              onChange={(e) =>
                updateRender((r) => {
                  r.physics.depthMode = e.target.value as DepthMode;
                  return r;
                })
              }
              className="h-8 w-full rounded border border-border-hairline bg-surface-0 px-2 font-mono text-fg"
            >
              <option value="off">off</option>
              <option value="vertical">vertical</option>
              <option value="radial">radial</option>
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}
