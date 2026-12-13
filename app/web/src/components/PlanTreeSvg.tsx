import { memo, useMemo, useState } from "react";
import { Check, GitBranch } from "lucide-react";
import { derivePlanStatuses, topologicalOrder } from "../lib/domain";
import { cn } from "../lib/utils";
import type { ChatMessage, PlanNodeStatus, PlanTree } from "../types/api";

export interface PlanTreeSvgProps {
  tree: PlanTree | undefined;
  messages: ChatMessage[];
  statusesOverride?: Record<string, PlanNodeStatus>;
  orderOverride?: string[];
  onSelectNode: (nodeId: string, title: string) => void;
}

interface PositionedNode {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  status: PlanNodeStatus;
}

export const PlanTreeSvg = memo(function PlanTreeSvg({
  tree,
  messages,
  statusesOverride,
  orderOverride,
  onSelectNode,
}: Readonly<PlanTreeSvgProps>) {
  const [hovered, setHovered] = useState<PositionedNode | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const statuses = useMemo(
    () =>
      statusesOverride && Object.keys(statusesOverride).length > 0
        ? statusesOverride
        : derivePlanStatuses(tree, messages),
    [statusesOverride, tree, messages]
  );

  const layout = useMemo(() => {
    if (!tree || !tree.nodes || tree.nodes.length === 0) {
      return {
        nodes: [] as PositionedNode[],
        edges: [] as Array<{ from: PositionedNode; to: PositionedNode }>,
        width: 280,
        height: 140,
      };
    }
    const order =
      orderOverride && orderOverride.length > 0 ? orderOverride : topologicalOrder(tree);
    const titleMap = new Map(tree.nodes.map((n) => [n.id, n.title]));
    const preds = new Map<string, string[]>();
    for (const id of order) preds.set(id, []);
    for (const e of tree.edges) {
      if (preds.has(e.to)) preds.get(e.to)!.push(e.from);
    }

    const depth = new Map<string, number>();
    for (const id of order) {
      const ps = preds.get(id) ?? [];
      let d = 0;
      for (const p of ps) {
        d = Math.max(d, (depth.get(p) ?? 0) + 1);
      }
      depth.set(id, d);
    }

    const layers = new Map<number, string[]>();
    let maxLayer = 0;
    for (const id of order) {
      const d = depth.get(id) ?? 0;
      maxLayer = Math.max(maxLayer, d);
      if (!layers.has(d)) layers.set(d, []);
      layers.get(d)!.push(id);
    }

    const width = 280;
    const nodeH = 48;
    const rowGap = 76;
    const topPad = 24;

    const posMap = new Map<string, PositionedNode>();
    const positioned: PositionedNode[] = [];

    for (let layer = 0; layer <= maxLayer; layer++) {
      const ids = layers.get(layer) ?? [];
      const count = ids.length;
      const nodeW =
        count <= 1
          ? 168
          : count === 2
            ? 124
            : Math.max(82, Math.floor((width - 12 - (count - 1) * 8) / count));
      const spacing = count > 1 ? Math.min(nodeW + 12, (width - nodeW - 8) / (count - 1)) : 0;
      const startX = width / 2 - ((count - 1) * spacing) / 2;
      ids.forEach((id, idx) => {
        const p: PositionedNode = {
          id,
          title: titleMap.get(id) ?? id,
          x: startX + idx * spacing,
          y: topPad + layer * rowGap + nodeH / 2,
          w: nodeW,
          h: nodeH,
          status: statuses[id] ?? "upcoming",
        };
        posMap.set(id, p);
        positioned.push(p);
      });
    }

    const edges: Array<{ from: PositionedNode; to: PositionedNode }> = [];
    for (const e of tree.edges) {
      const from = posMap.get(e.from);
      const to = posMap.get(e.to);
      if (from && to) edges.push({ from, to });
    }

    const height = Math.max(168, topPad * 2 + (maxLayer + 1) * rowGap);
    return { nodes: positioned, edges, width, height };
  }, [tree, statuses, orderOverride]);

  const doneCount = useMemo(
    () => Object.values(statuses).filter((s) => s === "done").length,
    [statuses]
  );
  const totalCount = tree?.nodes.length ?? 0;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  if (!tree || totalCount === 0) {
    return (
      <aside
        aria-label="Lesson plan tree"
        className="flex h-full w-[304px] shrink-0 flex-col border-l border-border-hairline bg-surface-0"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-hairline px-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
            <GitBranch className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span>Lesson Plan DAG</span>
          </div>
        </div>
        <div className="p-4">
          <div className="rounded-xl border border-border-hairline bg-surface-1 p-4 text-[12.5px] leading-relaxed text-fg-muted">
            The Teacher constructs an acyclic roadmap here once probing finishes and planning begins.
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Lesson plan tree"
      className="relative flex h-full w-[304px] shrink-0 flex-col border-l border-border-hairline bg-surface-0"
    >
      <div className="shrink-0 border-b border-border-hairline px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
            <GitBranch className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span>Lesson Plan DAG</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="font-semibold text-fg">{pct}%</span>
            <span className="text-fg-muted">
              {doneCount}/{totalCount}
            </span>
          </div>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-300",
              pct === 100 ? "bg-success" : "bg-amber"
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3">
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label={`Lesson plan DAG with ${totalCount} concepts`}
          className="mx-auto block select-none"
        >
          <defs>
            <marker
              id="lh-plan-arrow"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path
                d="M0,0.5 L6.5,3.5 L0,6.5 z"
                fill="var(--color-border-strong)"
                fillOpacity="0.85"
              />
            </marker>
            <marker
              id="lh-plan-arrow-done"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path
                d="M0,0.5 L6.5,3.5 L0,6.5 z"
                fill="var(--color-success)"
                fillOpacity="0.8"
              />
            </marker>
          </defs>

          {layout.edges.map((edge, idx) => {
            const x1 = edge.from.x;
            const y1 = edge.from.y + edge.from.h / 2;
            const x2 = edge.to.x;
            const y2 = edge.to.y - edge.to.h / 2;
            const cy = (y1 + y2) / 2;
            const isCompletedEdge = edge.from.status === "done";
            return (
              <path
                key={`${edge.from.id}-${edge.to.id}-${idx}`}
                d={`M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}`}
                fill="none"
                stroke={isCompletedEdge ? "var(--color-success)" : "var(--color-border-strong)"}
                strokeOpacity={isCompletedEdge ? 0.55 : 0.65}
                strokeWidth="1.35"
                markerEnd={isCompletedEdge ? "url(#lh-plan-arrow-done)" : "url(#lh-plan-arrow)"}
              />
            );
          })}

          {layout.nodes.map((node) => {
            const x = node.x - node.w / 2;
            const y = node.y - node.h / 2;
            const isHovered = hovered?.id === node.id;
            const isFocused = focusedId === node.id;

            const stroke =
              node.status === "done"
                ? "var(--color-success)"
                : node.status === "current"
                  ? "var(--color-amber)"
                  : node.status === "next"
                    ? "var(--color-border-strong)"
                    : "var(--color-border-subtle)";

            const statusColor =
              node.status === "done"
                ? "var(--color-success)"
                : node.status === "current"
                  ? "var(--color-amber)"
                  : "var(--color-fg-muted)";

            const textColor =
              node.status === "upcoming" ? "var(--color-fg-muted)" : "var(--color-fg)";

            const maxChars = Math.max(10, Math.floor((node.w - 20) / 6.2));
            const label =
              node.title.length > maxChars
                ? `${node.title.slice(0, maxChars - 1)}…`
                : node.title;

            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.title} (${node.status})`}
                onClick={() => onSelectNode(node.id, node.title)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectNode(node.id, node.title);
                  }
                }}
                onMouseEnter={() => setHovered(node)}
                onMouseLeave={() => setHovered((cur) => (cur?.id === node.id ? null : cur))}
                onFocus={() => {
                  setFocusedId(node.id);
                  setHovered(node);
                }}
                onBlur={() => {
                  setFocusedId((cur) => (cur === node.id ? null : cur));
                  setHovered((cur) => (cur?.id === node.id ? null : cur));
                }}
                className="cursor-pointer outline-none"
              >
                {isFocused ? (
                  <rect
                    x={x - 3}
                    y={y - 3}
                    width={node.w + 6}
                    height={node.h + 6}
                    rx={12}
                    fill="none"
                    stroke="var(--color-amber)"
                    strokeWidth={2}
                  />
                ) : null}

                {/* Base card surface */}
                <rect
                  x={x}
                  y={y}
                  width={node.w}
                  height={node.h}
                  rx={10}
                  fill="var(--color-surface-2)"
                  stroke={isHovered && node.status !== "current" ? "var(--color-border-strong)" : stroke}
                  strokeWidth={node.status === "current" ? 1.5 : 1}
                />

                {/* Semantic status tint overlay */}
                {node.status === "done" || node.status === "current" ? (
                  <rect
                    x={x}
                    y={y}
                    width={node.w}
                    height={node.h}
                    rx={10}
                    fill={node.status === "done" ? "var(--color-success)" : "var(--color-amber)"}
                    fillOpacity={node.status === "current" ? 0.13 : 0.1}
                    pointerEvents="none"
                  />
                ) : null}

                {/* Status indicator */}
                {node.status === "current" ? (
                  <>
                    <circle
                      cx={x + 13}
                      cy={y + 15}
                      r={5.5}
                      fill="var(--color-amber)"
                      fillOpacity={0.22}
                    />
                    <circle cx={x + 13} cy={y + 15} r={3} fill="var(--color-amber)" />
                  </>
                ) : node.status === "done" ? (
                  <g>
                    <circle
                      cx={x + 13}
                      cy={y + 15}
                      r={5}
                      fill="var(--color-success)"
                      fillOpacity={0.18}
                    />
                    <path
                      d={`M ${x + 10.5} ${y + 15} L ${x + 12.3} ${y + 16.8} L ${x + 15.6} ${y + 13.3}`}
                      fill="none"
                      stroke="var(--color-success)"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                ) : node.status === "next" ? (
                  <circle
                    cx={x + 13}
                    cy={y + 15}
                    r={3.2}
                    fill="none"
                    stroke="var(--color-fg)"
                    strokeWidth={1.3}
                  />
                ) : (
                  <circle
                    cx={x + 13}
                    cy={y + 15}
                    r={3}
                    fill="var(--color-border-strong)"
                  />
                )}

                <text
                  x={x + 23}
                  y={y + 18}
                  fill={statusColor}
                  fontSize="9.5"
                  fontWeight="600"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {node.status}
                </text>
                <text
                  x={x + 10}
                  y={y + 35}
                  fill={textColor}
                  fontSize="11.5"
                  fontWeight="500"
                  style={{ fontFamily: "var(--font-sans)" }}
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Elevated hover full-title tooltip */}
      {hovered ? (
        <div className="lh-elevation-md mx-3 mb-2.5 rounded-xl border border-border-strong bg-surface-2 px-3 py-2.5 text-[12px] text-fg">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold leading-snug text-fg">{hovered.title}</span>
            <PlanStatusPill status={hovered.status} />
          </div>
          <div className="mt-1 font-mono text-[10.5px] text-fg-muted">
            {hovered.id} · click to focus in composer
          </div>
        </div>
      ) : null}

      {/* Balanced Legend Footer */}
      <div className="grid shrink-0 grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border-hairline px-4 py-3 text-[11px] text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <Check className="h-3 w-3 text-success" strokeWidth={2.5} aria-hidden="true" />
          <span>Done</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-amber" />
          <span>Current</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border border-fg/60" />
          <span>Next</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-border-strong" />
          <span>Upcoming</span>
        </span>
      </div>
    </aside>
  );
});

export function PlanStatusPill({ status }: Readonly<{ status: PlanNodeStatus }>) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium",
        status === "done" && "bg-success/15 text-success",
        status === "current" && "bg-amber/15 text-amber",
        status === "next" && "bg-surface-3 text-fg",
        status === "upcoming" && "bg-surface-1 text-fg-muted"
      )}
    >
      {status}
    </span>
  );
}
