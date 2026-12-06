import { useEffect, useState } from "react";
import {
  Check,
  FolderOpen,
  Loader2,
  RefreshCw,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import {
  ARROW_LENGTH_LADDER,
  CLUSTER_LABEL_SIZE_LADDER,
  COMPACTION_THRESHOLD_FLOOR,
  EDGE_WIDTH_LADDER,
  EXTRACTION_CHUNK_TOKENS_FLOOR,
  LABEL_SIZE_LADDER,
  LABEL_ZOOM_LADDER,
  NODE_SIZE_LADDER,
  PROSE_FONT_MAX,
  PROSE_FONT_MIN,
  REGION_BITMAP_OPTIONS,
  REGION_BLUR_LADDER,
  REGION_DILATION_LADDER,
  REGION_EDGE_ALPHA_LADDER,
  THINKING_LEVELS,
} from "../lib/domain";
import { cn } from "../lib/utils";
import type {
  AgyModel,
  AgyUsageRow,
  DepthMode,
  RenderSettings,
  ThinkingLevel,
  UserSettings,
} from "../types/api";
import { NativeDialog } from "./NativeDialog";

interface SettingsModalProps {
  open: boolean;
  settings: UserSettings;
  renderSettings: RenderSettings;
  models: AgyModel[];
  usage: AgyUsageRow[];
  agyReady: boolean;
  onClose: () => void;
  onSave: (nextSettings: UserSettings, nextRender: RenderSettings) => Promise<void>;
  onRefreshAgy: () => Promise<void>;
  prompts?: { defaults: Record<string, string>; overrides: Record<string, string>; resolved: Record<string, string> } | null;
  onSavePrompts?: (overrides: Record<string, string | null>) => Promise<void>;
  onResetPrompts?: () => Promise<void>;
}

type TabId = "engine" | "models" | "codegraph" | "graph" | "appearance" | "prompts";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "engine", label: "Engine & Quota" },
  { id: "models", label: "Model Slots" },
  { id: "codegraph", label: "CodeGraph" },
  { id: "graph", label: "Knowledge Graph" },
  { id: "appearance", label: "Appearance" },
  { id: "prompts", label: "Prompts" },
];

export function SettingsModal({
  open,
  settings,
  renderSettings,
  models,
  usage,
  agyReady,
  onClose,
  onSave,
  onRefreshAgy,
  prompts,
  onSavePrompts,
  onResetPrompts,
}: SettingsModalProps) {
  const [tab, setTab] = useState<TabId>("engine");
  const [promptRole, setPromptRole] = useState<string>("teacher");
  const [promptDraft, setPromptDraft] = useState<Record<string, string>>({});
  const [promptSavedMsg, setPromptSavedMsg] = useState<string>("");
  const [draftSettings, setDraftSettings] = useState<UserSettings>(settings);
  const [draftRender, setDraftRender] = useState<RenderSettings>(renderSettings);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [cgStatusMsg, setCgStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraftSettings(structuredClone(settings));
      setDraftRender(structuredClone(renderSettings));
      setSavedFlag(false);
    }
  }, [open, settings, renderSettings]);

  const commitSave = async (nextS: UserSettings, nextR: RenderSettings) => {
    setSaving(true);
    try {
      await onSave(nextS, nextR);
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1400);
    } finally {
      setSaving(false);
    }
  };

  const updateSettings = (updater: (s: UserSettings) => UserSettings, instant = true) => {
    setDraftSettings((prev) => {
      const next = updater(structuredClone(prev));
      if (instant) {
        void commitSave(next, draftRender);
      }
      return next;
    });
  };

  const updateRender = (updater: (r: RenderSettings) => RenderSettings) => {
    setDraftRender((prev) => {
      const next = updater(structuredClone(prev));
      void commitSave(draftSettings, next);
      return next;
    });
  };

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
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="settings-dialog-title"
      className="h-[min(640px,88vh)] w-[min(760px,94vw)] overflow-hidden"
    >
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-hairline px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <SettingsIcon className="h-4.5 w-4.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <h1 id="settings-dialog-title" className="text-[15px] font-semibold text-fg">
              Settings
            </h1>
            {saving ? (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-fg-muted">
                <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2} aria-hidden="true" />
                Saving…
              </span>
            ) : savedFlag ? (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-success">
                <Check className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
                Saved
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* 5-Tab Bar */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-hairline bg-surface-0/60 px-4 py-2"
        >
          {TABS.map((t, idx) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  e.preventDefault();
                  setTab(TABS[(idx + 1) % TABS.length].id);
                } else if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  setTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
                }
              }}
              className={cn(
                "shrink-0 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                tab === t.id
                  ? "bg-surface-3 text-fg border border-border-hairline"
                  : "text-fg-muted hover:bg-surface-2 hover:text-fg"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === "engine" ? (
            <div
              role="tabpanel"
              id="panel-engine"
              aria-labelledby="tab-engine"
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-surface-1 p-4">
                <div>
                  <div className="text-[13.5px] font-semibold text-fg">
                    Local Antigravity CLI (agy)
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[12px] text-fg-muted">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        agyReady ? "bg-success" : "bg-amber"
                      )}
                    />
                    <span>
                      {agyReady
                        ? `Connected · ${models.length} models available`
                        : "Waiting for AGY probe or using fallback model list"}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={async () => {
                    setRefreshing(true);
                    try {
                      await onRefreshAgy();
                    } finally {
                      setRefreshing(false);
                    }
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3 disabled:opacity-45"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Refresh Models &amp; Quota</span>
                </button>
              </div>

              <div>
                <h2 className="mb-2.5 text-[13px] font-semibold text-fg">
                  Subscription Quota Pools
                </h2>
                {usage.length === 0 ? (
                  <div className="rounded-lg border border-border-hairline bg-surface-1 p-4 text-[12.5px] text-fg-muted">
                    No quota telemetry rows returned yet. Click &ldquo;Refresh Models &amp; Quota&rdquo; above.
                  </div>
                ) : (
                  <table className="w-full border-collapse rounded-lg border border-border-hairline text-left text-[12.5px]">
                    <caption className="visually-hidden">AGY subscription quota pools</caption>
                    <thead>
                      <tr className="border-b border-border-hairline bg-surface-0 text-[11.5px] text-fg-muted">
                        <th scope="col" className="px-3 py-2">
                          Pool
                        </th>
                        <th scope="col" className="px-3 py-2">
                          Window
                        </th>
                        <th scope="col" className="px-3 py-2">
                          Remaining
                        </th>
                        <th scope="col" className="px-3 py-2">
                          Reset
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline bg-surface-1">
                      {usage.map((row, idx) => (
                        <tr key={`${row.pool}-${idx}`}>
                          <td className="px-3 py-2 font-medium text-fg">{row.pool}</td>
                          <td className="px-3 py-2 text-fg-muted">{row.window}</td>
                          <td className="px-3 py-2 font-mono text-fg tabular-nums">
                            {row.remaining}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11.5px] text-fg-muted tabular-nums">
                            {row.resetAt || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : null}

          {tab === "models" ? (
            <div
              role="tabpanel"
              id="panel-models"
              aria-labelledby="tab-models"
              className="space-y-4"
            >
              {(
                [
                  {
                    slot: "strong",
                    title: "Strong Slot",
                    desc: "Used by Prober, Teacher, and Practice Generator.",
                  },
                  {
                    slot: "cheap",
                    title: "Cheap Slot",
                    desc: "Used by Extractor, Auditor, and Practice Grader.",
                  },
                  {
                    slot: "vision",
                    title: "Vision Slot",
                    desc: "Used for visual/document interpretation tasks.",
                  },
                ] as const
              ).map(({ slot, title, desc }) => {
                const cfg = draftSettings.models[slot];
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
                        onChange={(e) =>
                          updateSettings((s) => {
                            s.models[slot].model.id = e.target.value;
                            return s;
                          })
                        }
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
                        value={cfg.thinkingLevel}
                        onChange={(e) =>
                          updateSettings((s) => {
                            s.models[slot].thinkingLevel = e.target.value as ThinkingLevel;
                            return s;
                          })
                        }
                        className="h-8 rounded-md border border-border-hairline bg-surface-0 px-2 font-mono text-[12px] text-fg focus:border-border-strong focus:outline-none"
                      >
                        {THINKING_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {tab === "codegraph" ? (
            <div
              role="tabpanel"
              id="panel-codegraph"
              aria-labelledby="tab-codegraph"
              className="space-y-4"
            >
              <div className="flex items-center justify-between rounded-lg border border-border-hairline bg-surface-1 p-4">
                <div>
                  <div className="text-[13.5px] font-semibold text-fg">
                    Enable CodeGraph Tooling
                  </div>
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

              <div className="rounded-lg border border-border-hairline bg-surface-1 p-4 space-y-3">
                <label
                  htmlFor="settings-default-repo"
                  className="block text-[13px] font-semibold text-fg"
                >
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
                    onBlur={() => void commitSave(draftSettings, draftRender)}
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
                      const res = await api.codegraphStatus(
                        draftSettings.agent.codegraph.defaultRepo.trim()
                      );
                      setCgStatusMsg(
                        `${res.indexed ? "Indexed" : "Fallback mode"}: ${res.summary}`
                      );
                    }}
                    className="inline-flex h-8 items-center rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg hover:bg-surface-3 disabled:opacity-45"
                  >
                    Check Status
                  </button>
                </div>
                {cgStatusMsg ? (
                  <p className="font-mono text-[11.5px] text-fg-muted">{cgStatusMsg}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {tab === "graph" ? (
            <div
              role="tabpanel"
              id="panel-graph"
              aria-labelledby="tab-graph"
              className="space-y-4"
            >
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
                  <label
                    htmlFor="extract-chunk-tokens"
                    className="block text-[12.5px] font-medium text-fg"
                  >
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
                  <label
                    htmlFor="compaction-threshold"
                    className="block text-[12.5px] font-medium text-fg"
                  >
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
                <h2 className="mb-3 text-[13px] font-semibold text-fg">
                  Canvas Render Ladders
                </h2>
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
          ) : null}

          
          {tab === "appearance" ? (
            <div className="mb-4 rounded-lg border border-border-hairline bg-surface-1 p-3.5">
              <label className="mb-1.5 block text-[12px] font-medium text-fg">
                Theme (11 Built-in Dark & Light Presets)
              </label>
              <select
                value={draftSettings.appearance.theme ?? "dark-editorial"}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    appearance: { ...prev.appearance, theme: e.target.value },
                  }))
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
          ) : null}

          {tab === "prompts" && prompts ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  {["prober", "teacher", "extractor", "auditor", "side"].map((r) => (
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
          ) : null}

          {tab === "appearance" ? (
            <div
              role="tabpanel"
              id="panel-appearance"
              aria-labelledby="tab-appearance"
              className="space-y-4"
            >
              <label className="flex items-center justify-between rounded-lg border border-border-hairline bg-surface-1 p-4">
                <div>
                  <div className="text-[13.5px] font-semibold text-fg">
                    Serif Session Titles
                  </div>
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

              <div className="rounded-lg border border-border-hairline bg-surface-1 p-4 space-y-4">
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="prose-font-slider"
                    className="w-40 text-[13px] font-medium text-fg"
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
                  <span className="w-12 text-right font-mono text-[12.5px] text-amber tabular-nums">
                    {draftSettings.appearance.proseFontSize}px
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <label
                    htmlFor="heading-weight-slider"
                    className="w-40 text-[13px] font-medium text-fg"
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
                  <span className="w-12 text-right font-mono text-[12.5px] text-amber tabular-nums">
                    {draftSettings.appearance.mdRendering.headingWeight}
                  </span>
                </div>
              </div>

              {/* Live 2-line preview */}
              <div className="rounded-lg border border-border-hairline bg-surface-0 p-4">
                <div
                  style={{
                    fontSize: `calc(${draftSettings.appearance.proseFontSize}px * 1.375)`,
                    fontWeight: draftSettings.appearance.mdRendering.headingWeight,
                    lineHeight: 1.25,
                  }}
                  className={cn(
                    "text-fg",
                    draftSettings.appearance.sessionNameSerif ? "font-serif" : "font-sans"
                  )}
                >
                  Unbiased Estimation &amp; Sampling Variance
                </div>
                <p
                  style={{
                    fontSize: `${draftSettings.appearance.proseFontSize}px`,
                    lineHeight: 1.5,
                  }}
                  className="mt-2 text-fg-muted"
                >
                  Each single uniform draw can be far from the mean, yet their expected value cancels random error exactly.
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Sticky Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-border-hairline bg-surface-2 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-md bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </NativeDialog>
  );
}
