import { useMemo, useState } from "react";
import { ArrowRight, GitBranch, Search, X } from "lucide-react";
import { clusterColorForIndex } from "../lib/domain";
import type { GraphView } from "../types/api";
import { InlineConfirmDelete } from "./InlineConfirmDelete";

export interface ChainsTableProps {
  readonly view: GraphView;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onDeleteChain: (chainId: string) => void;
}

export function ChainsTable({ view, onSelectNode, onDeleteChain }: ChainsTableProps) {
  const [filter, setFilter] = useState("");

  const nodeNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of view.nodes) {
      if (!item.isImp && item.node) {
        map.set(item.id, item.node.name);
      }
    }
    return map;
  }, [view.nodes]);

  const clusterByNode = useMemo(() => {
    const map = new Map<string, { label: string; colorIdx: number }>();
    view.clusters.forEach((c, idx) => {
      for (const m of c.members) {
        map.set(m, { label: c.label, colorIdx: idx });
      }
    });
    return map;
  }, [view.clusters]);

  const q = filter.trim().toLowerCase();
  const rows = useMemo(() => {
    if (!q) return view.chains;
    return view.chains.filter((ch) => {
      const concName = nodeNameMap.get(ch.conclusion) ?? ch.conclusion;
      const premNames = ch.premises.map((p) => nodeNameMap.get(p) ?? p).join(" ");
      const clusterLabel = clusterByNode.get(ch.conclusion)?.label ?? "";
      return (
        concName.toLowerCase().includes(q) ||
        premNames.toLowerCase().includes(q) ||
        clusterLabel.toLowerCase().includes(q) ||
        ch.id.toLowerCase().includes(q)
      );
    });
  }, [view.chains, nodeNameMap, clusterByNode, q]);

  return (
    <div className="flex h-full flex-col bg-surface-1 pt-[72px]">
      {/* Precision Sub-Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline px-6 py-3.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[15.5px] font-semibold tracking-tight text-fg">
            Implication Chains
          </h1>
          <span className="rounded-full border border-border-hairline bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] font-medium text-fg-muted tabular-nums">
            {q ? `${rows.length} / ${view.chains.length}` : `${view.chains.length}`}
          </span>
        </div>

        <div className="relative flex w-64 items-center sm:w-72">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter implication chains"
            placeholder="Filter premises, conclusion, or cluster…"
            autoComplete="off"
            spellCheck={false}
            className="h-8 w-full rounded-xl border border-border-hairline bg-surface-0/90 pl-8 pr-8 text-[12.5px] text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong/80 focus:border-amber/70 focus:bg-surface-0 focus:outline-none focus:ring-2 focus:ring-amber/20"
          />
          {filter ? (
            <button
              type="button"
              onClick={() => setFilter("")}
              aria-label="Clear chain filter"
              className="absolute right-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Table Body */}
      <div className="min-h-0 flex-1 overflow-auto px-6 py-4">
        {view.chains.length === 0 ? (
          <div className="mx-auto mt-10 flex max-w-md flex-col items-center justify-center rounded-2xl border border-border-hairline bg-surface-2/75 px-6 py-10 text-center">
            <GitBranch className="h-5 w-5 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="mt-3 text-[14px] font-semibold text-fg">
              No implication chains yet
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
              Implication chains link premise concepts to conclusions automatically as you complete
              teaching sessions or import markdown and text notes.
            </p>
          </div>
        ) : rows.length === 0 ? (
          <div className="mx-auto mt-10 flex max-w-md flex-col items-center justify-center gap-2.5 rounded-2xl border border-border-hairline bg-surface-2/75 px-6 py-9 text-center">
            <p className="text-[13px] text-fg-muted">
              No implication chains match &ldquo;{filter.trim()}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setFilter("")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-3 px-3 text-[12px] font-medium text-fg transition-colors hover:border-amber/50"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Clear filter</span>
            </button>
          </div>
        ) : (
          <table className="w-full border-separate border-spacing-0 text-left text-[12.5px]">
            <caption className="visually-hidden">Knowledge graph implication chains</caption>
            <thead className="sticky top-0 z-10">
              <tr className="bg-surface-2/95 text-[11.5px] font-semibold text-fg-muted backdrop-blur-md">
                <th
                  scope="col"
                  className="rounded-tl-xl border-y border-l border-border-hairline px-3.5 py-2.5"
                >
                  Premises
                </th>
                <th
                  scope="col"
                  className="w-9 border-y border-border-hairline px-1 py-2.5 text-center"
                >
                  <span className="visually-hidden">Implies</span>
                </th>
                <th scope="col" className="border-y border-border-hairline px-3.5 py-2.5">
                  Conclusion
                </th>
                <th scope="col" className="border-y border-border-hairline px-3.5 py-2.5">
                  Cluster
                </th>
                <th
                  scope="col"
                  className="border-y border-border-hairline px-3.5 py-2.5 font-mono"
                >
                  Chain ID
                </th>
                <th
                  scope="col"
                  className="w-28 rounded-tr-xl border-y border-r border-border-hairline px-3.5 py-2.5 text-right"
                >
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((ch) => {
                const concTitle = nodeNameMap.get(ch.conclusion) ?? ch.conclusion;
                const cluster = clusterByNode.get(ch.conclusion);
                const color = cluster ? clusterColorForIndex(cluster.colorIdx) : null;
                return (
                  <tr key={ch.id} className="group transition-colors hover:bg-surface-2/65">
                    <td className="border-b border-border-hairline px-3.5 py-3 align-middle">
                      <div className="flex flex-wrap gap-1.5">
                        {ch.premises.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onSelectNode(pid)}
                            title="Focus premise node on canvas"
                            className="inline-flex min-h-[26px] items-center rounded-lg border border-border-hairline bg-surface-2 px-2.5 py-0.5 text-[12px] font-medium text-fg transition-colors hover:border-amber/50 hover:bg-surface-3"
                          >
                            {nodeNameMap.get(pid) ?? pid}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="border-b border-border-hairline px-1 py-3 text-center align-middle text-fg-muted">
                      <ArrowRight
                        className="mx-auto h-3.5 w-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </td>
                    <td className="border-b border-border-hairline px-3.5 py-3 align-middle">
                      <button
                        type="button"
                        onClick={() => onSelectNode(ch.conclusion)}
                        title="Focus conclusion node on canvas"
                        className="inline-flex min-h-[26px] items-center rounded-lg border border-border-strong/70 bg-surface-3/85 px-2.5 py-0.5 text-[12px] font-semibold text-fg transition-colors hover:border-amber/60 hover:bg-surface-3"
                      >
                        {concTitle}
                      </button>
                    </td>
                    <td className="border-b border-border-hairline px-3.5 py-3 align-middle">
                      {cluster && color ? (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-fg"
                          style={{
                            backgroundColor: `rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.14)`,
                            border: `1px solid rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.35)`,
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: color.hex }}
                            aria-hidden="true"
                          />
                          <span className="max-w-[148px] truncate">{cluster.label}</span>
                        </span>
                      ) : (
                        <span className="text-fg-muted">—</span>
                      )}
                    </td>
                    <td className="border-b border-border-hairline px-3.5 py-3 align-middle font-mono text-[11px] text-fg-muted tabular-nums">
                      {ch.id}
                    </td>
                    <td className="border-b border-border-hairline px-3.5 py-3 text-right align-middle">
                      <InlineConfirmDelete
                        label={`chain ${ch.id}`}
                        onConfirm={() => onDeleteChain(ch.id)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
