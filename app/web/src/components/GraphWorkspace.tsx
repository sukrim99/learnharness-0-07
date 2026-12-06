import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowRight,
  Code2,
  FileUp,
  FlaskConical,
  Maximize2,
  MessageSquarePlus,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  X,
} from "lucide-react";
import {
  CLUSTER_PALETTE,
  THINKING_LEVELS,
  clusterColorForIndex,
} from "../lib/domain";
import { cn } from "../lib/utils";
import type {
  AgyModel,
  CanvasNodeItem,
  GraphPositions,
  GraphProposition,
  GraphView,
  RenderSettings,
  ThinkingLevel,
} from "../types/api";
import { ChainsTable } from "./ChainsTable";
import { InlineConfirmDelete } from "./InlineConfirmDelete";
import { InlineMathMarkdown } from "./ProseMarkdown";

interface GraphWorkspaceProps {
  view: GraphView;
  positions: GraphPositions;
  renderSettings: RenderSettings;
  sourceTitles: Record<string, string>;
  agyReady: boolean;
  models: AgyModel[];
  defaultModelId: string;
  defaultEffort: ThinkingLevel;
  attachedRepoPath: string;
  codegraphContext: string;
  composerInputRef?: React.RefObject<HTMLTextAreaElement | null>;
  onDetachRepo: () => void;
  onSavePositions: (positions: GraphPositions) => void;
  onRelayout: () => Promise<void>;
  onDeleteTarget: (targetId: string) => Promise<void>;
  onImportNotes: (title: string, text: string) => Promise<void>;
  onCreateSession: (topic: string, modelId: string, effort: ThinkingLevel) => Promise<void>;
  onPracticeFromNodes: (title: string, props: Array<{ id?: string; name: string; statement: string }>) => Promise<void>;
  onOpenChat: (chatId: string) => void;
  onOpenCodeGraph: () => void;
  onOpenSettings: () => void;
  onExportObsidian?: () => Promise<void>;
  onPickFileFallback: () => Promise<{ name: string; text: string } | null>;
}

interface Camera {
  tx: number;
  ty: number;
  scale: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

export function GraphWorkspace({
  view,
  positions,
  renderSettings,
  sourceTitles,
  agyReady,
  models,
  defaultModelId,
  defaultEffort,
  attachedRepoPath,
  codegraphContext,
  composerInputRef,
  onDetachRepo,
  onSavePositions,
  onRelayout,
  onDeleteTarget,
  onImportNotes,
  onCreateSession,
  onPracticeFromNodes,
  onOpenChat,
  onOpenCodeGraph,
  onOpenSettings,
  onExportObsidian,
  onPickFileFallback,
}: GraphWorkspaceProps) {
  const [mode, setMode] = useState<"graph" | "chains">("graph");
  const [search, setSearch] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoomPct, setZoomPct] = useState(100);
  const [relayouting, setRelayouting] = useState(false);
  const [dragOverFile, setDragOverFile] = useState(false);
  const [composerMode, setComposerMode] = useState<"teach" | "practice">("teach");
  const [topicText, setTopicText] = useState("");
  const [modelId, setModelId] = useState(defaultModelId);
  const [effort, setEffort] = useState<ThinkingLevel>(defaultEffort);
  const [submitting, setSubmitting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localPositionsRef = useRef<GraphPositions>({});
  const cameraRef = useRef<Camera>({ tx: 0, ty: 0, scale: 1 });
  const hasFittedOnceRef = useRef(false);
  const dragStateRef = useRef<{
    kind: "none" | "pan" | "node";
    nodeId?: string;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    moved: boolean;
  }>({ kind: "none", startX: 0, startY: 0, startTx: 0, startTy: 0, moved: false });
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setModelId(defaultModelId);
  }, [defaultModelId]);

  useEffect(() => {
    setEffort(defaultEffort);
  }, [defaultEffort]);

  // Sync positions from backend without snapping while user drags
  useEffect(() => {
    if (dragStateRef.current.kind === "node") return;
    const next: GraphPositions = {};
    for (const n of view.nodes) {
      const p = positions[n.id];
      if (p) {
        next[n.id] = { x: p.x, y: p.y };
      } else {
        // Fallback deterministic spiral position if missing
        const idx = view.nodes.indexOf(n);
        const angle = idx * 0.65;
        const r = 40 + idx * 8;
        next[n.id] = { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
      }
    }
    localPositionsRef.current = next;
  }, [positions, view.nodes]);

  const nodeById = useMemo(() => {
    const m = new Map<string, CanvasNodeItem>();
    for (const item of view.nodes) m.set(item.id, item);
    return m;
  }, [view.nodes]);

  const clusterByNodeId = useMemo(() => {
    const m = new Map<string, { id: string; label: string; colorIdx: number }>();
    view.clusters.forEach((c, idx) => {
      for (const nid of c.members) {
        m.set(nid, { id: c.id, label: c.label, colorIdx: idx });
      }
    });
    return m;
  }, [view.clusters]);

  const matchedNodeIds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return new Set<string>();
    const set = new Set<string>();
    for (const item of view.nodes) {
      if (item.isImp || !item.node) continue;
      const n = item.node;
      if (
        n.name.toLowerCase().includes(q) ||
        n.statement.toLowerCase().includes(q) ||
        (n.aliases ?? []).some((a) => a.toLowerCase().includes(q))
      ) {
        set.add(item.id);
      }
    }
    return set;
  }, [view.nodes, search]);

  const neighborSet = useMemo(() => {
    const target = hoveredNodeId ?? selectedNodeId;
    if (!target) return null;
    const set = new Set<string>([target]);
    for (const e of view.edges) {
      if (e.from === target) set.add(e.to);
      if (e.to === target) set.add(e.from);
    }
    for (const ch of view.chains) {
      if (ch.conclusion === target || ch.premises.includes(target)) {
        set.add(ch.id);
        set.add(ch.conclusion);
        for (const p of ch.premises) set.add(p);
      }
    }
    return set;
  }, [hoveredNodeId, selectedNodeId, view.edges, view.chains]);

  const fitView = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    const pts = Object.values(localPositionsRef.current);
    if (pts.length === 0) {
      cameraRef.current = { tx: w / 2, ty: h / 2, scale: 1 };
      setZoomPct(100);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(120, maxY - minY);
    const padW = Math.max(240, w - 160);
    const padH = Math.max(200, h - 220);
    const scale = Math.max(0.2, Math.min(3.5, Math.min(padW / spanX, padH / spanY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    cameraRef.current = {
      tx: w / 2 - cx * scale,
      ty: h / 2 - cy * scale - 16,
      scale,
    };
    setZoomPct(Math.round(scale * 100));
  }, []);

  useEffect(() => {
    if (!hasFittedOnceRef.current && Object.keys(localPositionsRef.current).length > 0) {
      hasFittedOnceRef.current = true;
      fitView();
    }
  }, [fitView, view.nodes.length, positions]);

  const zoomAt = useCallback((factor: number, sx?: number, sy?: number) => {
    const container = containerRef.current;
    if (!container) return;
    const cx = sx ?? container.clientWidth / 2;
    const cy = sy ?? container.clientHeight / 2;
    const cam = cameraRef.current;
    const nextScale = Math.max(0.15, Math.min(6, cam.scale * factor));
    const wx = (cx - cam.tx) / cam.scale;
    const wy = (cy - cam.ty) / cam.scale;
    cameraRef.current = {
      scale: nextScale,
      tx: cx - wx * nextScale,
      ty: cy - wy * nextScale,
    };
    setZoomPct(Math.round(nextScale * 100));
  }, []);

  // Main 60fps Canvas Render Loop
  useEffect(() => {
    if (mode !== "graph") return;
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = window.devicePixelRatio || 1;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w > 0 && h > 0) {
          const targetW = Math.floor(w * dpr);
          const targetH = Math.floor(h * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            ctx.fillStyle = "#141414";
            ctx.fillRect(0, 0, w, h);

            const cam = cameraRef.current;
            const pos = localPositionsRef.current;
            const worldToScreen = (wx: number, wy: number) => ({
              x: wx * cam.scale + cam.tx,
              y: wy * cam.scale + cam.ty,
            });

            // 1. Blurred cluster aura halos
            if (renderSettings.regions?.enabled !== false && view.clusters.length > 0) {
              const reg = renderSettings.regions;
              const blurPx = Math.min(80, Math.max(10, reg.blur * cam.scale * 0.75));
              const dilationPx = Math.max(12, reg.dilation * cam.scale);
              const edgeAlpha = reg.edgeAlpha ?? 0.2;

              view.clusters.forEach((cluster, idx) => {
                const color = CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length];
                const memberPts = cluster.members
                  .map((id) => pos[id])
                  .filter((p): p is { x: number; y: number } => Boolean(p));
                if (memberPts.length === 0) return;

                ctx.save();
                ctx.filter = `blur(${blurPx}px)`;
                ctx.fillStyle = `rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, ${Math.min(0.45, edgeAlpha * 1.4)})`;
                for (const mp of memberPts) {
                  const sp = worldToScreen(mp.x, mp.y);
                  ctx.beginPath();
                  ctx.arc(sp.x, sp.y, dilationPx + 14 * cam.scale, 0, Math.PI * 2);
                  ctx.fill();
                }
                ctx.restore();
              });
            }

            // 2. Edges & Arrowheads
            const baseEdgeW = Math.max(0.75, renderSettings.edgeWidth * Math.min(1.5, Math.max(0.7, cam.scale * 0.85)));
            const arrowLen = Math.max(4, renderSettings.arrowLength * cam.scale * 1.9);
            const nodeR = Math.max(3.5, renderSettings.nodeSize * cam.scale * 2.1);

            for (const edge of view.edges) {
              const p1 = pos[edge.from];
              const p2 = pos[edge.to];
              if (!p1 || !p2) continue;
              const s1 = worldToScreen(p1.x, p1.y);
              const s2 = worldToScreen(p2.x, p2.y);

              const dx = s2.x - s1.x;
              const dy = s2.y - s1.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 1) continue;

              const isHighlighted =
                neighborSet !== null && neighborSet.has(edge.from) && neighborSet.has(edge.to);
              const isDimmed = neighborSet !== null && !isHighlighted;

              ctx.strokeStyle = isHighlighted
                ? "rgba(232, 184, 75, 0.72)"
                : isDimmed
                  ? "rgba(255, 255, 255, 0.05)"
                  : "rgba(255, 255, 255, 0.19)";
              ctx.lineWidth = isHighlighted ? baseEdgeW * 1.5 : baseEdgeW;

              const ux = dx / dist;
              const uy = dy / dist;
              const targetItem = nodeById.get(edge.to);
              const targetOffset = targetItem?.isImp ? 3 : nodeR + 2;
              const ex = s2.x - ux * targetOffset;
              const ey = s2.y - uy * targetOffset;

              ctx.beginPath();
              ctx.moveTo(s1.x, s1.y);
              ctx.lineTo(ex, ey);
              ctx.stroke();

              if (edge.arrow && dist > targetOffset + arrowLen) {
                const angle = Math.atan2(dy, dx);
                ctx.fillStyle = isHighlighted
                  ? "rgba(232, 184, 75, 0.85)"
                  : isDimmed
                    ? "rgba(255, 255, 255, 0.08)"
                    : "rgba(255, 255, 255, 0.34)";
                ctx.beginPath();
                ctx.moveTo(ex, ey);
                ctx.lineTo(
                  ex - arrowLen * Math.cos(angle - Math.PI / 7),
                  ey - arrowLen * Math.sin(angle - Math.PI / 7)
                );
                ctx.lineTo(
                  ex - arrowLen * Math.cos(angle + Math.PI / 7),
                  ey - arrowLen * Math.sin(angle + Math.PI / 7)
                );
                ctx.closePath();
                ctx.fill();
              }
            }

            // 3. Nodes (arg_ junctions + n_ propositions)
            for (const item of view.nodes) {
              const wp = pos[item.id];
              if (!wp) continue;
              const sp = worldToScreen(wp.x, wp.y);
              if (sp.x < -60 || sp.x > w + 60 || sp.y < -60 || sp.y > h + 60) continue;

              if (item.isImp) {
                const dimmed = neighborSet !== null && !neighborSet.has(item.id);
                ctx.fillStyle = dimmed ? "rgba(255,255,255,0.08)" : "rgba(230, 230, 230, 0.45)";
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, Math.max(2, nodeR * 0.42), 0, Math.PI * 2);
                ctx.fill();
                continue;
              }

              const cluster = clusterByNodeId.get(item.id);
              const cColor = cluster ? clusterColorForIndex(cluster.colorIdx) : CLUSTER_PALETTE[0];
              const isSelected = selectedNodeId === item.id;
              const isHovered = hoveredNodeId === item.id;
              const isMatch = matchedNodeIds.has(item.id);
              const isDimmed =
                (neighborSet !== null && !neighborSet.has(item.id)) ||
                (matchedNodeIds.size > 0 && !isMatch && !isSelected && !isHovered);

              const r = isSelected || isHovered ? nodeR * 1.32 : nodeR;

              if (isSelected || isMatch) {
                ctx.strokeStyle = "#e8b84b";
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, r + 3.5, 0, Math.PI * 2);
                ctx.stroke();
              }

              ctx.fillStyle = isDimmed
                ? `rgba(${cColor.rgb[0]}, ${cColor.rgb[1]}, ${cColor.rgb[2]}, 0.25)`
                : cColor.hex;
              ctx.beginPath();
              ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = isDimmed
                ? "rgba(255, 255, 255, 0.12)"
                : isHovered || isSelected
                  ? "#e8b84b"
                  : "rgba(255, 255, 255, 0.45)";
              ctx.lineWidth = isHovered || isSelected ? 1.5 : 1;
              ctx.stroke();
            }

            // 4. Cluster headers
            if (renderSettings.clusterLabels !== false) {
              const clSize = Math.max(11, Math.min(18, renderSettings.clusterLabelSize));
              ctx.font = `600 ${clSize}px Inter, "Segoe UI", sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";

              view.clusters.forEach((cluster, idx) => {
                const pts = cluster.members
                  .map((id) => pos[id])
                  .filter((p): p is { x: number; y: number } => Boolean(p));
                if (pts.length === 0) return;
                let cx = 0;
                let minY = Infinity;
                for (const p of pts) {
                  cx += p.x;
                  if (p.y < minY) minY = p.y;
                }
                cx /= pts.length;
                const sp = worldToScreen(cx, minY);
                const yPos = sp.y - nodeR - 22;
                const color = CLUSTER_PALETTE[idx % CLUSTER_PALETTE.length];
                const text = cluster.label.length > 32 ? `${cluster.label.slice(0, 30)}…` : cluster.label;

                ctx.fillStyle = "rgba(20, 20, 20, 0.72)";
                const tw = ctx.measureText(text).width + 14;
                ctx.beginPath();
                ctx.roundRect(sp.x - tw / 2, yPos - 10, tw, 20, 10);
                ctx.fill();

                ctx.strokeStyle = `rgba(${color.rgb[0]}, ${color.rgb[1]}, ${color.rgb[2]}, 0.45)`;
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.fillStyle = "rgba(230, 230, 230, 0.88)";
                ctx.fillText(text, sp.x, yPos);
              });
            }

            // 5. 4-anchor collision-avoidant node labels
            const showAllLabels = cam.scale >= (renderSettings.labelZoom ?? 0.5);
            const labelPx = Math.max(10.5, Math.min(15, renderSettings.labelSize * 3.8));
            ctx.font = `500 ${labelPx}px Inter, "Segoe UI", sans-serif`;
            const placedLabels: Rect[] = [];

            // Prioritize selected/hovered/matched nodes first for label placement
            const labelCandidates = view.nodes
              .filter((n) => !n.isImp)
              .sort((a, b) => {
                const pa =
                  (a.id === selectedNodeId ? 4 : 0) +
                  (a.id === hoveredNodeId ? 3 : 0) +
                  (matchedNodeIds.has(a.id) ? 2 : 0);
                const pb =
                  (b.id === selectedNodeId ? 4 : 0) +
                  (b.id === hoveredNodeId ? 3 : 0) +
                  (matchedNodeIds.has(b.id) ? 2 : 0);
                return pb - pa;
              });

            for (const item of labelCandidates) {
              const forceShow =
                item.id === selectedNodeId ||
                item.id === hoveredNodeId ||
                matchedNodeIds.has(item.id) ||
                (neighborSet !== null && neighborSet.has(item.id));
              if (!showAllLabels && !forceShow) continue;

              const wp = pos[item.id];
              if (!wp) continue;
              const sp = worldToScreen(wp.x, wp.y);
              if (sp.x < 10 || sp.x > w - 10 || sp.y < 10 || sp.y > h - 10) continue;

              const text = item.label;
              const tw = ctx.measureText(text).width + 8;
              const th = labelPx + 4;
              const gap = nodeR + 5;

              const anchors: Array<{ rect: Rect; tx: number; ty: number; align: CanvasTextAlign }> = [
                {
                  rect: { x: sp.x + gap, y: sp.y - th / 2, w: tw, h: th },
                  tx: sp.x + gap + 4,
                  ty: sp.y,
                  align: "left",
                },
                {
                  rect: { x: sp.x - tw / 2, y: sp.y + gap, w: tw, h: th },
                  tx: sp.x,
                  ty: sp.y + gap + th / 2,
                  align: "center",
                },
                {
                  rect: { x: sp.x - gap - tw, y: sp.y - th / 2, w: tw, h: th },
                  tx: sp.x - gap - 4,
                  ty: sp.y,
                  align: "right",
                },
                {
                  rect: { x: sp.x - tw / 2, y: sp.y - gap - th, w: tw, h: th },
                  tx: sp.x,
                  ty: sp.y - gap - th / 2,
                  align: "center",
                },
              ];

              let chosen = forceShow ? anchors[0] : null;
              for (const cand of anchors) {
                if (!placedLabels.some((r) => rectsOverlap(r, cand.rect))) {
                  chosen = cand;
                  break;
                }
              }
              if (!chosen) continue;
              placedLabels.push(chosen.rect);

              const isDimmed = neighborSet !== null && !neighborSet.has(item.id);
              ctx.fillStyle = "rgba(20, 20, 20, 0.78)";
              ctx.beginPath();
              ctx.roundRect(chosen.rect.x, chosen.rect.y, chosen.rect.w, chosen.rect.h, 4);
              ctx.fill();

              ctx.fillStyle = isDimmed
                ? "rgba(141, 141, 141, 0.5)"
                : item.id === selectedNodeId || item.id === hoveredNodeId
                  ? "#e8b84b"
                  : "#e6e6e6";
              ctx.textAlign = chosen.align;
              ctx.textBaseline = "middle";
              ctx.fillText(text, chosen.tx, chosen.ty);
            }

            ctx.restore();
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    mode,
    view,
    renderSettings,
    selectedNodeId,
    hoveredNodeId,
    matchedNodeIds,
    neighborSet,
    nodeById,
    clusterByNodeId,
  ]);

  // Hit testing on canvas
  const pickNodeAt = useCallback(
    (clientX: number, clientY: number): string | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cam = cameraRef.current;
      const hitRadius = Math.max(10, renderSettings.nodeSize * cam.scale * 2.5);

      let bestId: string | null = null;
      let bestDist = Infinity;
      for (const item of view.nodes) {
        if (item.isImp) continue;
        const wp = localPositionsRef.current[item.id];
        if (!wp) continue;
        const nx = wp.x * cam.scale + cam.tx;
        const ny = wp.y * cam.scale + cam.ty;
        const d = Math.hypot(nx - sx, ny - sy);
        if (d <= hitRadius && d < bestDist) {
          bestDist = d;
          bestId = item.id;
        }
      }
      return bestId;
    },
    [view.nodes, renderSettings.nodeSize]
  );

  const schedulePositionsSave = useCallback(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onSavePositions({ ...localPositionsRef.current });
    }, 350);
  }, [onSavePositions]);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape" && selectedNodeId) {
        setSelectedNodeId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedNodeId]);

  const selectedProposition: GraphProposition | null = useMemo(() => {
    if (!selectedNodeId) return null;
    const item = nodeById.get(selectedNodeId);
    return item?.node ?? null;
  }, [selectedNodeId, nodeById]);

  const selectedCluster = selectedNodeId ? clusterByNodeId.get(selectedNodeId) : undefined;

  const connectedChains = useMemo(() => {
    if (!selectedNodeId) return { incoming: [], outgoing: [] };
    return {
      incoming: view.chains.filter((c) => c.conclusion === selectedNodeId),
      outgoing: view.chains.filter((c) => c.premises.includes(selectedNodeId)),
    };
  }, [selectedNodeId, view.chains]);

  const handleImportClick = async () => {
    const res = await onPickFileFallback();
    if (res) {
      await onImportNotes(res.name, res.text);
      return;
    }
    fileInputRef.current?.click();
  };

  const handleDropFile = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const text = await file.text();
    if (text.trim()) {
      await onImportNotes(file.name, text);
    }
  };

  const handleComposerSubmit = async () => {
    const clean = topicText.trim();
    if (!clean || submitting) return;
    setSubmitting(true);
    try {
      if (composerMode === "teach") {
        await onCreateSession(clean, modelId, effort);
      } else {
        const matchingProps = view.nodes
          .filter((n) => !n.isImp && n.node)
          .map((n) => n.node!)
          .filter(
            (p) =>
              p.name.toLowerCase().includes(clean.toLowerCase()) ||
              p.statement.toLowerCase().includes(clean.toLowerCase())
          )
          .slice(0, 8);
        const propsToUse: Array<{ id?: string; name: string; statement: string }> =
          matchingProps.length > 0
            ? matchingProps
            : [{ name: clean, statement: clean }];
        await onPracticeFromNodes(
          clean.slice(0, 54),
          propsToUse.map((p) => ({ id: p.id, name: p.name, statement: p.statement }))
        );
      }
      setTopicText("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleComposerSubmit();
    }
  };

  const propCount = useMemo(() => view.nodes.filter((n) => !n.isImp).length, [view.nodes]);

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverFile(true);
      }}
      onDragLeave={() => setDragOverFile(false)}
      onDrop={handleDropFile}
      className="relative h-full w-full overflow-hidden bg-surface-1"
    >
      {/* Hidden browser file input fallback for Import Notes */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.txt,.org,text/plain,text/markdown"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const text = await f.text();
          if (text.trim()) {
            await onImportNotes(f.name, text);
          }
        }}
      />

      {/* Floating Glass Topbar */}
      <header className="lh-glass absolute top-3 right-3 left-3 z-20 flex h-11 items-center justify-between gap-2 rounded-xl border border-border-hairline px-3 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
              agyReady
                ? "border-success/35 bg-success/10 text-success"
                : "border-amber/35 bg-amber/10 text-amber"
            )}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", agyReady ? "bg-success" : "bg-amber")} />
            <span>{agyReady ? "AGY ready" : "AGY offline"}</span>
          </span>

          <div
            role="group"
            aria-label="Graph view mode"
            className="flex rounded-md border border-border-hairline bg-surface-0 p-0.5 text-[12px]"
          >
            <button
              type="button"
              onClick={() => setMode("graph")}
              aria-pressed={mode === "graph"}
              className={cn(
                "rounded-[5px] px-2.5 py-0.5 font-medium transition-colors",
                mode === "graph" ? "bg-accent text-fg" : "text-fg-muted hover:text-fg"
              )}
            >
              Graph
            </button>
            <button
              type="button"
              onClick={() => setMode("chains")}
              aria-pressed={mode === "chains"}
              className={cn(
                "rounded-[5px] px-2.5 py-0.5 font-medium transition-colors",
                mode === "chains" ? "bg-accent text-fg" : "text-fg-muted hover:text-fg"
              )}
            >
              Chains
            </button>
          </div>

          <span className="hidden font-mono text-[11.5px] text-fg-muted tabular-nums md:inline">
            {propCount} nodes · {view.chains.length} chains
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {mode === "graph" ? (
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search knowledge graph nodes"
                placeholder="Search nodes…"
                className="h-7 w-40 rounded-md border border-border-hairline bg-surface-0 pl-8 pr-6 text-[12px] text-fg placeholder:text-fg-muted focus:w-52 focus:border-border-strong focus:outline-none sm:w-48"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear node search"
                  className="absolute right-1 inline-flex h-5 w-5 items-center justify-center rounded text-fg-muted hover:text-fg"
                >
                  <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          {search && matchedNodeIds.size > 0 ? (
            <span className="rounded bg-amber/15 px-2 py-0.5 font-mono text-[11px] font-medium text-amber tabular-nums">
              {matchedNodeIds.size} match{matchedNodeIds.size === 1 ? "" : "es"}
            </span>
          ) : null}

          <button
            type="button"
            onClick={onOpenCodeGraph}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3"
          >
            <Code2 className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">CodeGraph</span>
          </button>

          <button
            type="button"
            onClick={handleImportClick}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3"
          >
            <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">Import Notes</span>
          </button>

          {onExportObsidian && (
            <button
              type="button"
              onClick={() => void onExportObsidian()}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[11.5px] font-medium text-fg-muted hover:bg-surface-3 hover:text-fg"
              title="Export Knowledge Graph to Obsidian Markdown (.md)"
            >
              Export .md
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border-hairline bg-surface-2 text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Content Area: Graph Canvas vs Chains Table */}
      {mode === "chains" ? (
        <ChainsTable
          view={view}
          onSelectNode={(nid) => {
            setMode("graph");
            setSelectedNodeId(nid);
          }}
          onDeleteChain={(cid) => void onDeleteTarget(cid)}
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Interactive knowledge graph canvas"
          className="block h-full w-full cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            const hit = pickNodeAt(e.clientX, e.clientY);
            e.currentTarget.setPointerCapture(e.pointerId);
            if (hit) {
              dragStateRef.current = {
                kind: "node",
                nodeId: hit,
                startX: e.clientX,
                startY: e.clientY,
                startTx: localPositionsRef.current[hit]?.x ?? 0,
                startTy: localPositionsRef.current[hit]?.y ?? 0,
                moved: false,
              };
            } else {
              dragStateRef.current = {
                kind: "pan",
                startX: e.clientX,
                startY: e.clientY,
                startTx: cameraRef.current.tx,
                startTy: cameraRef.current.ty,
                moved: false,
              };
            }
          }}
          onPointerMove={(e) => {
            const st = dragStateRef.current;
            if (st.kind === "none") {
              const hit = pickNodeAt(e.clientX, e.clientY);
              if (hit !== hoveredNodeId) setHoveredNodeId(hit);
              return;
            }
            const dx = e.clientX - st.startX;
            const dy = e.clientY - st.startY;
            if (Math.hypot(dx, dy) > 3) st.moved = true;

            if (st.kind === "pan") {
              cameraRef.current.tx = st.startTx + dx;
              cameraRef.current.ty = st.startTy + dy;
            } else if (st.kind === "node" && st.nodeId) {
              const scale = cameraRef.current.scale;
              localPositionsRef.current[st.nodeId] = {
                x: st.startTx + dx / scale,
                y: st.startTy + dy / scale,
              };
            }
          }}
          onPointerUp={(e) => {
            const st = dragStateRef.current;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            if (st.kind === "node") {
              if (!st.moved && st.nodeId) {
                setSelectedNodeId(st.nodeId);
              } else if (st.moved) {
                schedulePositionsSave();
              }
            } else if (st.kind === "pan" && !st.moved) {
              setSelectedNodeId(null);
            }
            dragStateRef.current = {
              kind: "none",
              startX: 0,
              startY: 0,
              startTx: 0,
              startTy: 0,
              moved: false,
            };
          }}
          onPointerLeave={() => {
            if (dragStateRef.current.kind === "none") setHoveredNodeId(null);
          }}
          onWheel={(e) => {
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
            zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
          }}
        />
      )}

      {/* Drag & Drop Notes Overlay */}
      {dragOverFile ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center border-2 border-dashed border-amber bg-surface-0/80">
          <div className="rounded-xl border border-border-strong bg-surface-2 px-6 py-4 text-center">
            <FileUp className="mx-auto h-6 w-6 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <p className="mt-2 text-[14px] font-medium text-fg">
              Drop markdown or text notes to extract into Knowledge Graph
            </p>
          </div>
        </div>
      ) : null}

      {/* Floating Bottom-Right Zoom Controls */}
      {mode === "graph" ? (
        <div
          aria-label="Canvas zoom controls"
          className={cn(
            "lh-glass absolute bottom-4 z-20 flex items-center gap-1 rounded-lg border border-border-hairline p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-all",
            selectedProposition ? "right-[376px]" : "right-4"
          )}
        >
          <span className="px-2 font-mono text-[11px] text-fg-muted tabular-nums">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => zoomAt(1.2)}
            aria-label="Zoom in"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomAt(1 / 1.2)}
            aria-label="Zoom out"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitView}
            aria-label="Fit graph to view"
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11.5px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Maximize2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            <span>Fit</span>
          </button>
          <button
            type="button"
            disabled={relayouting}
            onClick={async () => {
              setRelayouting(true);
              try {
                await onRelayout();
                window.setTimeout(() => fitView(), 60);
              } finally {
                setRelayouting(false);
              }
            }}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11.5px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-45"
          >
            <RefreshCw
              className={cn("h-3 w-3", relayouting && "animate-spin")}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Re-layout</span>
          </button>
        </div>
      ) : null}

      {/* Floating Bottom Command Composer */}
      {mode === "graph" ? (
        <div
          className={cn(
            "pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex justify-center",
            selectedProposition ? "pr-[360px]" : ""
          )}
        >
          <div className="lh-glass pointer-events-auto w-full max-w-[680px] rounded-xl border border-border-strong p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.55)]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Composer mode"
                  className="flex rounded-md border border-border-hairline bg-surface-0 p-0.5 text-[11.5px]"
                >
                  <button
                    type="button"
                    onClick={() => setComposerMode("teach")}
                    aria-pressed={composerMode === "teach"}
                    className={cn(
                      "rounded-[5px] px-2.5 py-0.5 font-medium transition-colors",
                      composerMode === "teach" ? "bg-accent text-fg" : "text-fg-muted hover:text-fg"
                    )}
                  >
                    Teach
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerMode("practice")}
                    aria-pressed={composerMode === "practice"}
                    className={cn(
                      "rounded-[5px] px-2.5 py-0.5 font-medium transition-colors",
                      composerMode === "practice" ? "bg-accent text-fg" : "text-fg-muted hover:text-fg"
                    )}
                  >
                    Practice
                  </button>
                </div>

                {attachedRepoPath ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-border-hairline bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-fg">
                    <Code2 className="h-3 w-3 text-amber" strokeWidth={1.75} aria-hidden="true" />
                    <span className="max-w-[160px] truncate">{attachedRepoPath}</span>
                    {codegraphContext ? (
                      <span className="text-success">+ctx</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={onDetachRepo}
                      aria-label="Detach attached CodeGraph repository"
                      className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded text-fg-muted hover:text-fg"
                    >
                      <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </span>
                ) : null}
              </div>

              {composerMode === "teach" ? (
                <div className="flex items-center gap-1.5 text-[11.5px]">
                  <label className="visually-hidden" htmlFor="graph-model-select">
                    Model
                  </label>
                  <select
                    id="graph-model-select"
                    value={modelId}
                    onChange={(e) => setModelId(e.target.value)}
                    className="h-6 rounded border border-border-hairline bg-surface-0 px-1.5 font-mono text-[11px] text-fg focus:border-border-strong focus:outline-none"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <span className="text-fg-muted">Effort:</span>
                  <label className="visually-hidden" htmlFor="graph-effort-select">
                    Thinking effort
                  </label>
                  <select
                    id="graph-effort-select"
                    value={effort}
                    onChange={(e) => setEffort(e.target.value as ThinkingLevel)}
                    className="h-6 rounded border border-border-hairline bg-surface-0 px-1.5 font-mono text-[11px] text-fg focus:border-border-strong focus:outline-none"
                  >
                    {THINKING_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            <div className="flex items-end gap-2">
              <textarea
                ref={composerInputRef}
                rows={1}
                value={topicText}
                onChange={(e) => setTopicText(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                aria-label={
                  composerMode === "teach"
                    ? "Start a new teaching session"
                    : "Generate practice set for topic"
                }
                placeholder={
                  composerMode === "teach"
                    ? "Start a new learning session or ask about a concept…"
                    : "Enter a topic or concept name to generate practice problems…"
                }
                className="max-h-32 min-h-[36px] flex-1 resize-none rounded-lg border border-border-hairline bg-surface-0 px-3 py-2 text-[13.5px] text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
              />
              <button
                type="button"
                disabled={!topicText.trim() || submitting}
                onClick={handleComposerSubmit}
                aria-label={composerMode === "teach" ? "Start teaching session" : "Generate practice"}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-[13px] font-semibold text-surface-1 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>{composerMode === "teach" ? "Learn" : "Practice"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Slide-In Node Inspector Drawer (360px) */}
      {selectedProposition ? (
        <aside
          aria-label="Node inspector"
          className="absolute top-0 right-0 bottom-0 z-30 flex w-[360px] flex-col border-l border-border-hairline bg-surface-2 shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border-hairline px-4 py-3.5">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold leading-snug text-fg">
                {selectedProposition.name}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-surface-0 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted">
                  {selectedProposition.id}
                </span>
                {selectedCluster ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-fg"
                    style={{
                      backgroundColor: `rgba(${clusterColorForIndex(selectedCluster.colorIdx).rgb.join(",")}, 0.14)`,
                      border: `1px solid rgba(${clusterColorForIndex(selectedCluster.colorIdx).rgb.join(",")}, 0.35)`,
                    }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: clusterColorForIndex(selectedCluster.colorIdx).hex }}
                    />
                    <span className="max-w-[160px] truncate">{selectedCluster.label}</span>
                  </span>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedNodeId(null)}
              aria-label="Close node inspector"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {/* Statement */}
            <div className="border-b border-border-hairline px-4 py-3.5">
              <div className="mb-1.5 font-mono text-[11px] font-medium text-fg-muted">
                STATEMENT
              </div>
              <InlineMathMarkdown content={selectedProposition.statement} />
              {selectedProposition.aliases && selectedProposition.aliases.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {selectedProposition.aliases.map((al) => (
                    <span
                      key={al}
                      className="rounded border border-border-hairline bg-surface-0 px-2 py-0.5 text-[11px] text-fg-muted"
                    >
                      {al}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Implication Chains */}
            {(connectedChains.incoming.length > 0 || connectedChains.outgoing.length > 0) ? (
              <div className="border-b border-border-hairline px-4 py-3.5">
                <div className="mb-2 font-mono text-[11px] font-medium text-fg-muted">
                  IMPLICATIONS
                </div>
                {connectedChains.incoming.length > 0 ? (
                  <div className="mb-2.5 space-y-1.5">
                    <div className="text-[11.5px] text-fg-muted">Follows from</div>
                    {connectedChains.incoming.map((ch) => (
                      <div
                        key={ch.id}
                        className="flex flex-wrap items-center gap-1 rounded-md bg-surface-0 p-2 text-[12px]"
                      >
                        {ch.premises.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setSelectedNodeId(pid)}
                            className="rounded bg-surface-2 px-1.5 py-0.5 text-fg hover:bg-surface-3"
                          >
                            {nodeById.get(pid)?.label ?? pid}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : null}
                {connectedChains.outgoing.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[11.5px] text-fg-muted">Supports</div>
                    {connectedChains.outgoing.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setSelectedNodeId(ch.conclusion)}
                        className="flex w-full items-center justify-between rounded-md bg-surface-0 px-2.5 py-1.5 text-left text-[12px] text-fg transition-colors hover:bg-surface-3"
                      >
                        <span className="truncate">
                          {nodeById.get(ch.conclusion)?.label ?? ch.conclusion}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Provenance Sessions */}
            <div className="px-4 py-3.5">
              <div className="mb-2 font-mono text-[11px] font-medium text-fg-muted">
                PROVENANCE
              </div>
              {selectedProposition.provenance.length === 0 ? (
                <p className="text-[12px] text-fg-muted">No recorded provenance.</p>
              ) : (
                <div className="space-y-1.5">
                  {Array.from(new Set(selectedProposition.provenance.map((p) => p.chatId))).map(
                    (cid) => {
                      const label = sourceTitles[cid] ?? cid;
                      const isSession = cid.startsWith("chat_");
                      return isSession ? (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => onOpenChat(cid)}
                          className="flex w-full items-center justify-between rounded-md border border-border-hairline bg-surface-0 px-2.5 py-1.5 text-left text-[12.5px] text-fg transition-colors hover:bg-surface-3"
                        >
                          <span className="truncate">{label}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                        </button>
                      ) : (
                        <div
                          key={cid}
                          className="rounded-md border border-border-hairline bg-surface-0 px-2.5 py-1.5 text-[12px] text-fg-muted"
                        >
                          {label}
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border-hairline bg-surface-0/60 p-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  void onCreateSession(
                    `Explore ${selectedProposition.name}: ${selectedProposition.statement}`,
                    modelId,
                    effort
                  )
                }
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-fg px-2.5 text-[12px] font-semibold text-surface-1 transition-colors hover:bg-white"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Explore</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void onPracticeFromNodes(selectedProposition.name, [
                    {
                      id: selectedProposition.id,
                      name: selectedProposition.name,
                      statement: selectedProposition.statement,
                    },
                  ])
                }
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3"
              >
                <FlaskConical className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
                <span>Practice Topic</span>
              </button>
            </div>
            <div className="flex justify-end">
              <InlineConfirmDelete
                label={selectedProposition.name}
                buttonLabel="Delete Node"
                compact={false}
                onConfirm={() => {
                  const idToDelete = selectedProposition.id;
                  setSelectedNodeId(null);
                  void onDeleteTarget(idToDelete);
                }}
              />
            </div>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
