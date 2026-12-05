import { useMemo, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { clusterColorForIndex } from "../lib/domain";
import type { GraphView } from "../types/api";
import { InlineConfirmDelete } from "./InlineConfirmDelete";

interface ChainsTableProps {
  view: GraphView;
  onSelectNode: (nodeId: string) => void;
  onDeleteChain: (chainId: string) => void;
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
      return (
        concName.toLowerCase().includes(q) ||
        premNames.toLowerCase().includes(q) ||
        ch.id.toLowerCase().includes(q)
      );
    });
  }, [view.chains, nodeNameMap, q]);

  return (
    <div className="flex h-full flex-col bg-surface-1 pt-16">
      <div className="flex items-center justify-between gap-4 border-b border-border-hairline px-6 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[15px] font-semibold text-fg">Implication Chains</h1>
          <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[11.5px] text-fg-muted tabular-nums">
            {rows.length} / {view.chains.length}
          </span>
        </div>

        <div className="relative flex w-64 items-center">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter implication chains"
            placeholder="Filter premises or conclusion…"
            className="h-8 w-full rounded-md border border-border-hairline bg-surface-0 pl-8 pr-7 text-[12.5px] text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
          />
          {filter ? (
            <button
              type="button"
              onClick={() => setFilter("")}
              aria-label="Clear chain filter"
              className="absolute right-1 inline-flex h-6 w-6 items-center justify-center rounded text-fg-muted hover:text-fg"
            >
              <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-6 py-4">
        {rows.length === 0 ? (
          <div className="flex h-48 items-center justify-center rounded-lg border border-border-hairline bg-surface-2 text-[13px] text-fg-muted">
            No matching implication chains.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-[12.5px]">
            <caption className="visually-hidden">Knowledge graph implication chains</caption>
            <thead>
              <tr className="border-b border-border-hairline bg-surface-2 text-[11.5px] font-medium text-fg-muted">
                <th scope="col" className="px-3 py-2.5">
                  Premises
                </th>
                <th scope="col" className="w-8 px-1 py-2.5 text-center">
                  <span className="visually-hidden">Implies</span>
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Conclusion
                </th>
                <th scope="col" className="px-3 py-2.5">
                  Cluster
                </th>
                <th scope="col" className="px-3 py-2.5 font-mono">
                  Chain ID
                </th>
                <th scope="col" className="w-24 px-3 py-2.5 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {rows.map((ch) => {
                const concTitle = nodeNameMap.get(ch.conclusion) ?? ch.conclusion;
                const cluster = clusterByNode.get(ch.conclusion);
                const color = cluster ? clusterColorForIndex(cluster.colorIdx) : null;
                return (
                  <tr key={ch.id} className="transition-colors hover:bg-surface-2/70">
                    <td className="px-3 py-2.5 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {ch.premises.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onSelectNode(pid)}
                            className="inline-flex min-h-[24px] items-center rounded bg-surface-2 px-2 py-0.5 text-[12px] text-fg border border-border-hairline transition-colors hover:bg-surface-3"
                          >
                            {nodeNameMap.get(pid) ?? pid}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-1 py-2.5 text-center align-middle text-fg-muted">
                      <ArrowRight className="mx-auto h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectNode(ch.conclusion)}
                        className="inline-flex min-h-[24px] items-center rounded bg-surface-3 px-2 py-0.5 text-[12px] font-medium text-fg border border-border-hairline transition-colors hover:border-amber/60"
                      >
                        {concTitle}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 align-middle">
                      {cluster && color ? (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: `rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.14)`,
                            border: `1px solid rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.35)`,
                            color: "#e6e6e6",
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: color.hex }}
                          />
                          <span className="max-w-[140px] truncate">{cluster.label}</span>
                        </span>
                      ) : (
                        <span className="text-fg-muted">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 align-middle font-mono text-[11px] text-fg-muted">
                      {ch.id}
                    </td>
                    <td className="px-3 py-2.5 text-right align-middle">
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
