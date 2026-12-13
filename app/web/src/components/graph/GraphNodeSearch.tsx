import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ChevronDown, ChevronUp, CornerDownLeft, Search, X } from "lucide-react";
import { clusterColorForIndex } from "../../lib/domain";
import { cn } from "../../lib/utils";
import type { GraphCluster } from "../../types/api";

export interface GraphNodeSearchItem {
  readonly id: string;
  readonly name: string;
  readonly statement: string;
  readonly clusterLabel?: string;
  readonly colorHex: string;
  readonly colorRgb: [number, number, number];
}

export interface GraphNodeSearchProps {
  readonly query: string;
  readonly onQueryChange: (next: string) => void;
  readonly activeClusterId: string | null;
  readonly onClusterChange: (clusterId: string | null) => void;
  readonly clusters: readonly GraphCluster[];
  readonly matchedNodes: readonly GraphNodeSearchItem[];
  readonly totalNodeCount: number;
  readonly onFocusNode: (nodeId: string) => void;
  readonly onCycleMatch?: (direction: "prev" | "next") => void;
}

const MAX_VISIBLE_RESULTS = 8;

function HighlightedName({ name, query }: { readonly name: string; readonly query: string }) {
  const clean = query.trim();
  if (!clean) return <>{name}</>;
  const idx = name.toLowerCase().indexOf(clean.toLowerCase());
  if (idx < 0) return <>{name}</>;
  const before = name.slice(0, idx);
  const match = name.slice(idx, idx + clean.length);
  const after = name.slice(idx + clean.length);
  return (
    <>
      {before}
      <mark className="rounded-[2px] bg-amber/20 px-0.5 text-fg">{match}</mark>
      {after}
    </>
  );
}

export const GraphNodeSearch = memo(function GraphNodeSearch({
  query,
  onQueryChange,
  activeClusterId,
  onClusterChange,
  clusters,
  matchedNodes,
  totalNodeCount,
  onFocusNode,
  onCycleMatch,
}: GraphNodeSearchProps) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const hasQuery = query.trim().length > 0;
  const hasFilter = hasQuery || activeClusterId !== null;

  const visibleMatches = useMemo(
    () => matchedNodes.slice(0, MAX_VISIBLE_RESULTS),
    [matchedNodes]
  );

  // Reset highlighted option whenever search query or active cluster changes
  useEffect(() => {
    setActiveIdx(0);
  }, [query, activeClusterId]);

  const safeActiveIdx =
    visibleMatches.length === 0 ? -1 : Math.min(activeIdx, visibleMatches.length - 1);

  const activeOptionId =
    open && safeActiveIdx >= 0 && visibleMatches[safeActiveIdx]
      ? `${listboxId}-opt-${visibleMatches[safeActiveIdx].id}`
      : undefined;

  // Close popover on outside pointerdown
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  // Global "/" shortcut to focus node search (guarded against inputs & open dialogs)
  useEffect(() => {
    const handleGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      inputRef.current?.focus();
      setOpen(true);
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const selectNode = useCallback(
    (nodeId: string) => {
      onFocusNode(nodeId);
      setOpen(false);
      setFocused(false);
      inputRef.current?.blur();
    },
    [onFocusNode]
  );

  const handleClear = useCallback(() => {
    onQueryChange("");
    onClusterChange(null);
    setActiveIdx(0);
    inputRef.current?.focus();
  }, [onQueryChange, onClusterChange]);

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setFocused(false);
      inputRef.current?.blur();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIdx(0);
        return;
      }
      if (visibleMatches.length > 0) {
        setActiveIdx((prev) => (prev + 1) % visibleMatches.length);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIdx(Math.max(0, visibleMatches.length - 1));
        return;
      }
      if (visibleMatches.length > 0) {
        setActiveIdx((prev) => (prev - 1 + visibleMatches.length) % visibleMatches.length);
      }
      return;
    }

    if (e.key === "Enter") {
      if (open && safeActiveIdx >= 0 && visibleMatches[safeActiveIdx]) {
        e.preventDefault();
        selectNode(visibleMatches[safeActiveIdx].id);
        return;
      }
      if (!open && matchedNodes.length > 0) {
        e.preventDefault();
        if (onCycleMatch) {
          onCycleMatch(e.shiftKey ? "prev" : "next");
        } else {
          selectNode(matchedNodes[0].id);
        }
      }
    }
  };

  const activeClusterLabel = useMemo(() => {
    if (!activeClusterId) return null;
    return clusters.find((c) => c.id === activeClusterId)?.label ?? null;
  }, [activeClusterId, clusters]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex w-full min-w-0 items-center transition-[max-width] duration-200",
        open || focused ? "max-w-[380px]" : "max-w-[340px]"
      )}
    >
      {/* Pill-Elevated Search Well */}
      <div
        className={cn(
          "flex h-8 w-full min-w-0 items-center gap-1.5 rounded-xl border bg-surface-0/90 px-2.5 transition-[border-color,box-shadow,background-color] duration-200",
          open || focused
            ? "border-amber/70 bg-surface-0 ring-2 ring-amber/20"
            : "border-border-hairline hover:border-border-strong/80"
        )}
      >
        <Search
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-colors",
            open || focused || hasFilter ? "text-amber" : "text-fg-muted"
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />

        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          aria-label="Search knowledge nodes"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onFocus={() => {
            setFocused(true);
            setOpen(true);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            onQueryChange(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Search knowledge nodes…"
          className="min-w-0 flex-1 bg-transparent text-[12.5px] text-fg placeholder:text-fg-muted focus:outline-none"
        />

        {hasFilter ? (
          <div className="flex shrink-0 items-center gap-0.5">
            <span
              className={cn(
                "rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-medium tabular-nums",
                matchedNodes.length > 0
                  ? "border-amber/25 bg-amber/12 text-amber"
                  : "border-border-hairline bg-surface-2 text-fg-muted"
              )}
              title={
                activeClusterLabel
                  ? `${matchedNodes.length} of ${totalNodeCount} nodes (cluster: ${activeClusterLabel})`
                  : `${matchedNodes.length} of ${totalNodeCount} nodes`
              }
            >
              {matchedNodes.length} / {totalNodeCount}
            </span>

            {onCycleMatch && matchedNodes.length > 0 ? (
              <div className="ml-0.5 flex items-center">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onCycleMatch("prev")}
                  aria-label="Previous matching node"
                  title="Previous match"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                >
                  <ChevronUp className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onCycleMatch("next")}
                  aria-label="Next matching node"
                  title="Next match"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                >
                  <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            ) : null}

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleClear}
              aria-label="Clear node search and filter"
              title="Clear search"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        ) : !focused ? (
          <kbd
            aria-hidden="true"
            className="pointer-events-none inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded border border-border-hairline bg-surface-2 px-1.5 font-mono text-[10.5px] font-medium text-fg-muted"
          >
            /
          </kbd>
        ) : null}
      </div>

      {/* Interactive Results & Cluster Filter Popover */}
      {open ? (
        <div className="absolute top-[calc(100%+8px)] left-1/2 z-40 w-[min(440px,calc(100cqw-24px))] -translate-x-1/2 overflow-hidden rounded-2xl border border-border-strong/80 bg-surface-2/95 backdrop-blur-xl shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)]">
          {/* Cluster Filter Chips Strip */}
          {clusters.length > 0 ? (
            <div
              role="group"
              aria-label="Filter by topic cluster"
              className="flex items-center gap-1.5 overflow-x-auto border-b border-border-hairline bg-surface-0/55 px-2.5 py-2"
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onClusterChange(null)}
                aria-pressed={activeClusterId === null}
                className={cn(
                  "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                  activeClusterId === null
                    ? "border-amber/50 bg-surface-3 text-fg"
                    : "border-border-hairline bg-surface-2/75 text-fg-muted hover:bg-surface-3 hover:text-fg"
                )}
              >
                <span>All</span>
                <span className="font-mono text-[10px] opacity-75 tabular-nums">
                  {totalNodeCount}
                </span>
              </button>

              {clusters.map((cluster, idx) => {
                const color = clusterColorForIndex(idx);
                const isActive = activeClusterId === cluster.id;
                return (
                  <button
                    key={cluster.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onClusterChange(isActive ? null : cluster.id)}
                    aria-pressed={isActive}
                    className={cn(
                      "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors",
                      isActive
                        ? "text-fg"
                        : "border-border-hairline bg-surface-2/75 text-fg-muted hover:bg-surface-3 hover:text-fg"
                    )}
                    style={
                      isActive
                        ? {
                            backgroundColor: `rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.18)`,
                            borderColor: `rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.55)`,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color.hex }}
                      aria-hidden="true"
                    />
                    <span className="max-w-[128px] truncate">{cluster.label}</span>
                    <span className="font-mono text-[10px] opacity-75 tabular-nums">
                      {cluster.members.length}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Results Listbox */}
          <div
            id={listboxId}
            role="listbox"
            aria-label="Matching knowledge nodes"
            className="max-h-[304px] overflow-y-auto p-1.5"
          >
            {totalNodeCount === 0 ? (
              <div className="px-3 py-6 text-center text-[12.5px] text-fg-muted">
                No knowledge nodes yet. Start a learning session or drop notes on the canvas.
              </div>
            ) : visibleMatches.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-3 py-6 text-center">
                <p className="text-[12.5px] text-fg-muted">
                  {hasQuery
                    ? `No nodes match "${query.trim()}"`
                    : "No nodes found in the selected cluster"}
                </p>
                {hasFilter ? (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleClear}
                    className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-3 px-2.5 text-[11.5px] font-medium text-fg transition-colors hover:border-amber/50"
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    <span>Clear filter</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-0.5">
                {visibleMatches.map((item, idx) => {
                  const isActive = idx === safeActiveIdx;
                  return (
                    <button
                      key={item.id}
                      id={`${listboxId}-opt-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectNode(item.id)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors",
                        isActive ? "bg-surface-3 text-fg" : "text-fg hover:bg-surface-3/65"
                      )}
                    >
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.colorHex }}
                        aria-hidden="true"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold leading-snug text-fg">
                          <HighlightedName name={item.name} query={query} />
                        </div>
                        <div className="mt-0.5 truncate text-[11.5px] leading-snug text-fg-muted">
                          {item.statement}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 self-center">
                        {item.clusterLabel ? (
                          <span
                            className="hidden max-w-[108px] truncate rounded-full px-2 py-0.5 text-[10.5px] font-medium text-fg sm:inline-block"
                            style={{
                              backgroundColor: `rgba(${item.colorRgb[0]}, ${item.colorRgb[1]}, ${item.colorRgb[2]}, 0.14)`,
                              border: `1px solid rgba(${item.colorRgb[0]}, ${item.colorRgb[1]}, ${item.colorRgb[2]}, 0.32)`,
                            }}
                          >
                            {item.clusterLabel}
                          </span>
                        ) : null}
                        {isActive ? (
                          <CornerDownLeft
                            className="h-3.5 w-3.5 shrink-0 text-amber"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : null}
                      </div>
                    </button>
                  );
                })}

                {matchedNodes.length > MAX_VISIBLE_RESULTS ? (
                  <div className="px-2.5 pt-1.5 pb-1 text-center font-mono text-[10.5px] text-fg-muted tabular-nums">
                    +{matchedNodes.length - MAX_VISIBLE_RESULTS} more matches — type to narrow
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Footer Hint Strip */}
          <div className="flex items-center justify-between gap-2 border-t border-border-hairline bg-surface-0/65 px-3 py-1.5 text-[11px] text-fg-muted">
            <span>↑↓ Select · ↵ Focus node · Esc Close</span>
            <span className="font-mono text-[10.5px] tabular-nums">
              {matchedNodes.length} / {totalNodeCount}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
});
