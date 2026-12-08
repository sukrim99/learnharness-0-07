import { memo, useMemo, useState } from "react";
import { Check, GitBranch } from "lucide-react";
import { derivePlanStatuses, topologicalOrder } from "../lib/domain";
import { cn } from "../lib/utils";
import type { ChatMessage, PlanNodeStatus, PlanTree } from "../types/api";

interface PlanTreeSvgProps {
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
  status: PlanNodeStatus;
}

export const PlanTreeSvg = memo(function PlanTreeSvg({
  tree,
  messages,
  statusesOverride,
  orderOverride,
  onSelectNode,
}: PlanTreeSvgProps) {
  const [hovered, setHovered] = useState<PositionedNode | null>(null);

  const statuses = useMemo(
    () =>
      statusesOverride && Object.keys(statusesOverride).length > 0
        ? statusesOverride
        : derivePlanStatuses(tree, messages),
    [statusesOverride, tree, messages]
  );

  const layout = useMemo(() => {
    if (!tree || !tree.nodes || tree.nodes.length === 0) {
      return { nodes: [] as PositionedNode[], edges: [] as Array<{ from: PositionedNode; to: PositionedNode }>, width: 280, height: 120 };
    }
    const order = orderOverride && orderOverride.length > 0 ? orderOverride : topologicalOrder(tree);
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

    const width = 276;
    const nodeW = 112;
    const nodeH = 44;
    const rowGap = 72;
    const topPad = 24;

    const posMap = new Map<string, PositionedNode>();
    const positioned: PositionedNode[] = [];

    for (let layer = 0; layer <= maxLayer; layer++) {
      const ids = layers.get(layer) ?? [];
      const count = ids.length;
      const spacing = count > 1 ? Math.min(126, (width - 24) / count) : 0;
      const startX = width / 2 - ((count - 1) * spacing) / 2;
      ids.forEach((id, idx) => {
        const p: PositionedNode = {
          id,
          title: titleMap.get(id) ?? id,
          x: startX + idx * spacing,
          y: topPad + layer * rowGap + nodeH / 2,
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

    const height = Math.max(160, topPad * 2 + (maxLayer + 1) * rowGap);
    return { nodes: positioned, edges, width, height, nodeW, nodeH };
  }, [tree, statuses]);

  const doneCount = useMemo(
    () => Object.values(statuses).filter((s) => s === "done").length,
    [statuses]
  );
  const totalCount = tree?.nodes.length ?? 0;

  if (!tree || totalCount === 0) {
    return (
      <aside
        aria-label="Lesson plan tree"
        className="flex h-full w-[300px] shrink-0 flex-col border-l border-border-hairline bg-surface-0 p-4"
      >
        <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
          <GitBranch className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
          <span>Lesson Plan DAG</span>
        </div>
        <div className="mt-6 rounded-lg border border-border-hairline bg-surface-1 p-4 text-[12.5px] leading-relaxed text-fg-muted">
          The Teacher constructs an acyclic roadmap here once probing finishes and planning begins.
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Lesson plan tree"
      className="relative flex h-full w-[300px] shrink-0 flex-col border-l border-border-hairline bg-surface-0"
    >
      <div className="border-b border-border-hairline px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
            <GitBranch className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span>Lesson Plan DAG</span>
          </div>
          <span className="font-mono text-[11.5px] text-fg-muted tabular-nums">
            {doneCount}/{totalCount}
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-success transition-all duration-200"
            style={{ width: `${totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0}%` }}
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
              <path d="M0,0.5 L6.5,3.5 L0,6.5 z" fill="rgba(255,255,255,0.28)" />
            </marker>
          </defs>

          {layout.edges.map((edge, idx) => {
            const x1 = edge.from.x;
            const y1 = edge.from.y + 22;
            const x2 = edge.to.x;
            const y2 = edge.to.y - 22;
            const cy = (y1 + y2) / 2;
            return (
              <path
                key={`${edge.from.id}-${edge.to.id}-${idx}`}
                d={`M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}`}
                fill="none"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="1.25"
                markerEnd="url(#lh-plan-arrow)"
              />
            );
          })}

          {layout.nodes.map((node) => {
            const w = 112;
            const h = 44;
            const x = node.x - w / 2;
            const y = node.y - h / 2;
            const fill =
              node.status === "done"
                ? "rgba(91, 185, 140, 0.10)"
                : node.status === "current"
                  ? "rgba(232, 184, 75, 0.12)"
                  : "#1b1b1d";
            const stroke =
              node.status === "done"
                ? "#5bb98c"
                : node.status === "current"
                  ? "#e8b84b"
                  : node.status === "next"
                    ? "rgba(255,255,255,0.28)"
                    : "rgba(255,255,255,0.08)";
            const textColor = node.status === "upcoming" ? "#8d8d8d" : "#e6e6e6";
            const label =
              node.title.length > 24 ? `${node.title.slice(0, 22)}…` : node.title;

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
                className="cursor-pointer focus-visible:outline-none"
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={8}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={node.status === "current" ? 1.5 : 1}
                />
                <circle
                  cx={x + 12}
                  cy={y + 13}
                  r={3.2}
                  fill={
                    node.status === "done"
                      ? "#5bb98c"
                      : node.status === "current"
                        ? "#e8b84b"
                        : node.status === "next"
                          ? "#e6e6e6"
                          : "#434343"
                  }
                />
                <text
                  x={x + 20}
                  y={y + 16}
                  fill="#8d8d8d"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {node.status}
                </text>
                <text
                  x={x + 10}
                  y={y + 32}
                  fill={textColor}
                  fontSize="11"
                  fontWeight="500"
                  fontFamily="Inter, Segoe UI, sans-serif"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hover full-title tooltip */}
      {hovered ? (
        <div className="mx-3 mb-2 rounded-md border border-border-strong bg-surface-2 px-3 py-2 text-[12px] text-fg shadow-lg">
          <div className="font-medium">{hovered.title}</div>
          <div className="mt-0.5 font-mono text-[10.5px] text-fg-muted">
            {hovered.id} · click to focus in composer
          </div>
        </div>
      ) : null}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-hairline px-4 py-2.5 text-[11px] text-fg-muted">
        <span className="inline-flex items-center gap-1">
          <Check className="h-3 w-3 text-success" strokeWidth={2.5} aria-hidden="true" />
          Done
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber" />
          Current
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full border border-fg/50" />
          Next
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-border-strong" />
          Upcoming
        </span>
      </div>
    </aside>
  );
});

export function PlanStatusPill({ status }: { status: PlanNodeStatus }) {
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 font-mono text-[10.5px]",
        status === "done" && "bg-success/15 text-success",
        status === "current" && "bg-amber/15 text-amber",
        status === "next" && "bg-surface-3 text-fg",
        status === "upcoming" && "bg-surface-2 text-fg-muted"
      )}
    >
      {status}
    </span>
  );
}
