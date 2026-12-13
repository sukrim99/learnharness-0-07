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
  Code2,
  Download,
  FileUp,
  Maximize2,
  Minus,
  Network,
  Plus,
  RefreshCw,
  Send,
  Settings,
  X,
} from "lucide-react";
import {
  CLUSTER_PALETTE,
  availableEffortsForModel,
  clusterColorForIndex,
  resolveEffortModelChange,
  resolveModelEffortChange,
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
import { GraphInspectorPanel } from "./graph/GraphInspectorPanel";
import { GraphNodeSearch, type GraphNodeSearchItem } from "./graph/GraphNodeSearch";

export interface GraphWorkspaceProps {
  readonly view: GraphView;
  readonly positions: GraphPositions;
  readonly renderSettings: RenderSettings;
  readonly sourceTitles: Record<string, string>;
  readonly agyReady?: boolean;
  readonly models: AgyModel[];
  readonly defaultModelId: string;
  readonly defaultEffort: ThinkingLevel;
  readonly attachedRepoPath: string;
  readonly codegraphContext: string;
  readonly composerInputRef?: React.RefObject<HTMLTextAreaElement | null>;
  readonly onDetachRepo: () => void;
  readonly onSavePositions: (positions: GraphPositions) => void;
  readonly onRelayout: () => Promise<void>;
  readonly onDeleteTarget: (targetId: string) => Promise<void>;
  readonly onImportNotes: (title: string, text: string) => Promise<void>;
  readonly onCreateSession: (topic: string, modelId: string, effort: ThinkingLevel) => Promise<void>;
  readonly onPracticeFromNodes: (
    title: string,
    props: Array<{ id?: string; name: string; statement: string }>
  ) => Promise<void>;
  readonly onOpenChat: (chatId: string) => void;
  readonly onOpenCodeGraph?: () => void;
  readonly onOpenSettings?: () => void;
  readonly onExportObsidian?: () => Promise<void>;
  readonly onPickFileFallback: () => Promise<{ name: string; text: string } | null>;
}

interface Camera {
  tx: number;
  ty: number;
  scale: number;
}

interface CameraAnimation {
  startTx: number;
  startTy: number;
  startScale: number;
  targetTx: number;
  targetTy: number;
  targetScale: number;
  startTime: number;
  durationMs: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CanvasThemePalette {
  surface1: string;
  surface2Rgb: [number, number, number];
  fg: string;
  fgRgb: [number, number, number];
  fgMutedRgb: [number, number, number];
  amber: string;
  amberRgb: [number, number, number];
  fontSans: string;
  isLight: boolean;
}

const DEFAULT_FONT_SANS =
  '"Plus Jakarta Sans", "Segoe UI Variable Text", system-ui, -apple-system, sans-serif';

const DEFAULT_CANVAS_THEME: CanvasThemePalette = {
  surface1: "#111215",
  surface2Rgb: [24, 26, 31],
  fg: "#eceef2",
  fgRgb: [236, 238, 242],
  fgMutedRgb: [148, 154, 166],
  amber: "#e8b84b",
  amberRgb: [232, 184, 75],
  fontSans: DEFAULT_FONT_SANS,
  isLight: false,
};

function parseCssColorToRgb(
  raw: string,
  fallback: [number, number, number]
): [number, number, number] {
  const s = raw.trim();
  if (!s) return fallback;
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    } else if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    }
  }
  const rgbMatch = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (rgbMatch) {
    const r = Math.round(Number(rgbMatch[1]));
    const g = Math.round(Number(rgbMatch[2]));
    const b = Math.round(Number(rgbMatch[3]));
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return fallback;
}

function readCanvasTheme(el: HTMLElement | null): CanvasThemePalette {
  const target = el ?? document.documentElement;
  const cs = window.getComputedStyle(target);
  const surface1 = cs.getPropertyValue("--color-surface-1").trim() || DEFAULT_CANVAS_THEME.surface1;
  const surface2 = cs.getPropertyValue("--color-surface-2").trim() || "#181a1f";
  const fg = cs.getPropertyValue("--color-fg").trim() || DEFAULT_CANVAS_THEME.fg;
  const fgMuted = cs.getPropertyValue("--color-fg-muted").trim() || "#949aa6";
  const amber = cs.getPropertyValue("--color-amber").trim() || DEFAULT_CANVAS_THEME.amber;
  const fontSans = cs.getPropertyValue("--font-sans").trim() || DEFAULT_FONT_SANS;

  const surface1Rgb = parseCssColorToRgb(surface1, [17, 18, 21]);
  const surface2Rgb = parseCssColorToRgb(surface2, DEFAULT_CANVAS_THEME.surface2Rgb);
  const fgRgb = parseCssColorToRgb(fg, DEFAULT_CANVAS_THEME.fgRgb);
  const fgMutedRgb = parseCssColorToRgb(fgMuted, DEFAULT_CANVAS_THEME.fgMutedRgb);
  const amberRgb = parseCssColorToRgb(amber, DEFAULT_CANVAS_THEME.amberRgb);

  const luminance =
    (0.2126 * surface1Rgb[0] + 0.7152 * surface1Rgb[1] + 0.0722 * surface1Rgb[2]) / 255;
  const colorScheme = cs.colorScheme || "";
  const isLight = colorScheme.includes("light") || luminance > 0.55;

  return {
    surface1,
    surface2Rgb,
    fg,
    fgRgb,
    fgMutedRgb,
    amber,
    amberRgb,
    fontSans,
    isLight,
  };
}

function rgba(rgb: readonly [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

export function GraphWorkspace({
  view,
  positions,
  renderSettings,
  sourceTitles,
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
  onOpenSettings,
  onExportObsidian,
  onPickFileFallback,
}: GraphWorkspaceProps) {
  const [mode, setMode] = useState<"graph" | "chains">("graph");
  const [search, setSearch] = useState("");
  const [activeClusterId, setActiveClusterId] = useState<string | null>(null);
  const [cycleIndex, setCycleIndex] = useState(-1);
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
  const cameraAnimRef = useRef<CameraAnimation | null>(null);
  const canvasThemeRef = useRef<CanvasThemePalette>(DEFAULT_CANVAS_THEME);
  const hasFittedOnceRef = useRef(false);
  const pendingFocusNodeIdRef = useRef<string | null>(null);
  const selectedNodeIdRef = useRef<string | null>(null);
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

  selectedNodeIdRef.current = selectedNodeId;

  // Keep canvas palette synchronized with active data-theme (all 11 dark + light themes)
  useEffect(() => {
    const refreshTheme = () => {
      canvasThemeRef.current = readCanvasTheme(containerRef.current);
    };
    refreshTheme();
    const observer = new MutationObserver(refreshTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class", "style"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setModelId(defaultModelId);
    setEffort(resolveModelEffortChange(defaultModelId, defaultEffort));
  }, [defaultModelId, defaultEffort]);

  const availableEfforts = useMemo(
    () => availableEffortsForModel(modelId, models),
    [modelId, models]
  );
  const displayedEffort =
    availableEfforts.length === 0
      ? "auto"
      : availableEfforts.includes(effort)
        ? effort
        : availableEfforts[0];

  // Clear activeClusterId if that cluster no longer exists after graph updates
  const effectiveActiveClusterId = useMemo(() => {
    if (!activeClusterId) return null;
    return view.clusters.some((c) => c.id === activeClusterId) ? activeClusterId : null;
  }, [activeClusterId, view.clusters]);

  // Reset match cycling index when query or active cluster changes
  useEffect(() => {
    setCycleIndex(-1);
  }, [search, effectiveActiveClusterId]);

  // Sync positions from backend without snapping while user drags
  useEffect(() => {
    if (dragStateRef.current.kind === "node") return;
    const next: GraphPositions = {};
    view.nodes.forEach((n, idx) => {
      const p = positions[n.id];
      if (p) {
        next[n.id] = { x: p.x, y: p.y };
      } else {
        const angle = idx * 0.65;
        const r = 40 + idx * 8;
        next[n.id] = { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
      }
    });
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

  const activeClusterMemberSet = useMemo(() => {
    if (!effectiveActiveClusterId) return null;
    const cluster = view.clusters.find((c) => c.id === effectiveActiveClusterId);
    if (!cluster) return null;
    return new Set(cluster.members);
  }, [effectiveActiveClusterId, view.clusters]);

  const activeClusterSubgraphSet = useMemo(() => {
    if (!activeClusterMemberSet) return null;
    const set = new Set<string>(activeClusterMemberSet);
    for (const ch of view.chains) {
      if (
        activeClusterMemberSet.has(ch.conclusion) ||
        ch.premises.some((p) => activeClusterMemberSet.has(p))
      ) {
        set.add(ch.id);
      }
    }
    return set;
  }, [activeClusterMemberSet, view.chains]);

  const matchedNodesList = useMemo<GraphNodeSearchItem[]>(() => {
    const q = search.trim().toLowerCase();
    const scored: Array<{ score: number; item: GraphNodeSearchItem }> = [];

    for (const item of view.nodes) {
      if (item.isImp || !item.node) continue;
      if (activeClusterMemberSet && !activeClusterMemberSet.has(item.id)) continue;

      const prop = item.node;
      let score = 1;
      if (q) {
        const nameLower = prop.name.toLowerCase();
        const stmtLower = prop.statement.toLowerCase();
        const aliasMatch = (prop.aliases ?? []).some((a) => a.toLowerCase().includes(q));
        if (nameLower === q) score = 5;
        else if (nameLower.startsWith(q)) score = 4;
        else if (nameLower.includes(q)) score = 3;
        else if (aliasMatch) score = 2;
        else if (stmtLower.includes(q)) score = 1;
        else score = 0;
      }

      if (score <= 0) continue;
      const cluster = clusterByNodeId.get(item.id);
      const color = cluster ? clusterColorForIndex(cluster.colorIdx) : CLUSTER_PALETTE[0];
      scored.push({
        score,
        item: {
          id: item.id,
          name: prop.name,
          statement: prop.statement,
          clusterLabel: cluster?.label,
          colorHex: color.hex,
          colorRgb: color.rgb,
        },
      });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.name.localeCompare(b.item.name);
    });
    return scored.map((entry) => entry.item);
  }, [view.nodes, search, activeClusterMemberSet, clusterByNodeId]);

  const hasSearchQuery = search.trim().length > 0;

  const matchedNodeIds = useMemo(() => {
    if (!hasSearchQuery && !effectiveActiveClusterId) return new Set<string>();
    return new Set(matchedNodesList.map((n) => n.id));
  }, [hasSearchQuery, effectiveActiveClusterId, matchedNodesList]);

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
    cameraAnimRef.current = null;
    const container = containerRef.current;
    if (!container) return;
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    const topInset = 104;
    const bottomInset = 152;
    const inspectorOffset = selectedNodeIdRef.current && w > 640 ? 372 : 0;
    const visibleW = Math.max(240, w - inspectorOffset);
    const padW = Math.max(220, visibleW - 160);
    const padH = Math.max(160, h - topInset - bottomInset);
    const safeCenterY = topInset + padH / 2;

    const pts = Object.values(localPositionsRef.current);
    if (pts.length === 0) {
      cameraRef.current = { tx: visibleW / 2, ty: safeCenterY, scale: 1 };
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
    const scale = Math.max(0.2, Math.min(2.2, Math.min(padW / spanX, padH / spanY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    cameraRef.current = {
      tx: visibleW / 2 - cx * scale,
      ty: safeCenterY - cy * scale,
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
    cameraAnimRef.current = null;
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

  const focusNodeOnCanvas = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    const container = containerRef.current;
    const wp = localPositionsRef.current[nodeId];
    if (!container || !wp) return;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    // Account for 360px right inspector + 12px margin and top/bottom floating chrome insets
    const topInset = 104;
    const bottomInset = 152;
    const visibleW = w > 640 ? Math.max(240, w - 372) : w;
    const centerX = visibleW / 2;
    const centerY = topInset + Math.max(160, h - topInset - bottomInset) / 2;

    const cam = cameraRef.current;
    const targetScale = Math.min(2.2, Math.max(cam.scale, 1.15));
    const targetTx = centerX - wp.x * targetScale;
    const targetTy = centerY - wp.y * targetScale;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      cameraAnimRef.current = null;
      cameraRef.current = { tx: targetTx, ty: targetTy, scale: targetScale };
      setZoomPct(Math.round(targetScale * 100));
      return;
    }

    cameraAnimRef.current = {
      startTx: cam.tx,
      startTy: cam.ty,
      startScale: cam.scale,
      targetTx,
      targetTy,
      targetScale,
      startTime: performance.now(),
      durationMs: 220,
    };
  }, []);

  // Consume deferred node focus when jumping from ChainsTable back to Graph canvas
  useEffect(() => {
    if (mode !== "graph" || !pendingFocusNodeIdRef.current) return;
    const targetId = pendingFocusNodeIdRef.current;
    pendingFocusNodeIdRef.current = null;
    const id = window.requestAnimationFrame(() => focusNodeOnCanvas(targetId));
    return () => window.cancelAnimationFrame(id);
  }, [mode, focusNodeOnCanvas]);

  const handleCycleMatch = useCallback(
    (direction: "prev" | "next") => {
      const len = matchedNodesList.length;
      if (len === 0) return;
      const selectedIdx = selectedNodeId
        ? matchedNodesList.findIndex((item) => item.id === selectedNodeId)
        : -1;
      const baseIdx = selectedIdx >= 0 ? selectedIdx : cycleIndex;
      const nextIdx =
        direction === "next"
          ? baseIdx < 0
            ? 0
            : (baseIdx + 1) % len
          : baseIdx <= 0
            ? len - 1
            : baseIdx - 1;
      setCycleIndex(nextIdx);
      focusNodeOnCanvas(matchedNodesList[nextIdx].id);
    },
    [matchedNodesList, selectedNodeId, cycleIndex, focusNodeOnCanvas]
  );

  // Main 60fps Canvas Render Loop (K4 invariants + 100% theme-aware + architectural dot-grid)
  useEffect(() => {
    if (mode !== "graph") return;
    let rafId = 0;

    const draw = () => {
      // Advance smooth focus camera animation if active
      const anim = cameraAnimRef.current;
      if (anim) {
        const rawT = Math.min(1, (performance.now() - anim.startTime) / anim.durationMs);
        const ease = 1 - Math.pow(1 - rawT, 3);
        cameraRef.current = {
          tx: anim.startTx + (anim.targetTx - anim.startTx) * ease,
          ty: anim.startTy + (anim.targetTy - anim.startTy) * ease,
          scale: anim.startScale + (anim.targetScale - anim.startScale) * ease,
        };
        if (rawT >= 1) {
          cameraAnimRef.current = null;
          setZoomPct(Math.round(anim.targetScale * 100));
        }
      }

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
            const theme = canvasThemeRef.current;
            const cam = cameraRef.current;
            const pos = localPositionsRef.current;
            const worldToScreen = (wx: number, wy: number) => ({
              x: wx * cam.scale + cam.tx,
              y: wy * cam.scale + cam.ty,
            });

            ctx.save();
            ctx.scale(dpr, dpr);

            // 0. Theme-aware canvas background
            ctx.fillStyle = theme.surface1;
            ctx.fillRect(0, 0, w, h);

            // 0b. Subtle scale-aware architectural dot-grid
            let worldStep = 28;
            while (worldStep * cam.scale < 18) worldStep *= 2;
            while (worldStep * cam.scale > 48) worldStep /= 2;
            const screenStep = worldStep * cam.scale;
            const dotStartX = ((cam.tx % screenStep) + screenStep) % screenStep;
            const dotStartY = ((cam.ty % screenStep) + screenStep) % screenStep;
            ctx.fillStyle = rgba(theme.fgRgb, theme.isLight ? 0.085 : 0.06);
            for (let gx = dotStartX; gx < w; gx += screenStep) {
              for (let gy = dotStartY; gy < h; gy += screenStep) {
                ctx.fillRect(gx - 0.65, gy - 0.65, 1.3, 1.3);
              }
            }

            // 1. Blurred birth-session cluster aura halos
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

                const isClusterDimmed =
                  effectiveActiveClusterId !== null && cluster.id !== effectiveActiveClusterId;
                const baseAlpha = Math.min(0.45, edgeAlpha * (theme.isLight ? 1.05 : 1.4));
                const finalAlpha = isClusterDimmed ? baseAlpha * 0.22 : baseAlpha;

                ctx.save();
                ctx.filter = `blur(${blurPx}px)`;
                ctx.fillStyle = rgba(color.rgb, finalAlpha);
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
            const baseEdgeW = Math.max(
              0.75,
              renderSettings.edgeWidth * Math.min(1.5, Math.max(0.7, cam.scale * 0.85))
            );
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
              const isClusterDimmed =
                activeClusterSubgraphSet !== null &&
                !(activeClusterSubgraphSet.has(edge.from) && activeClusterSubgraphSet.has(edge.to));
              const isSearchDimmed = hasSearchQuery && !isHighlighted;
              const isDimmed =
                (neighborSet !== null && !isHighlighted) || isClusterDimmed || isSearchDimmed;

              ctx.strokeStyle = isHighlighted
                ? rgba(theme.amberRgb, 0.78)
                : isDimmed
                  ? rgba(theme.fgRgb, theme.isLight ? 0.06 : 0.05)
                  : rgba(theme.fgRgb, theme.isLight ? 0.22 : 0.2);
              ctx.lineWidth = isHighlighted ? baseEdgeW * 1.55 : baseEdgeW;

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
                  ? rgba(theme.amberRgb, 0.9)
                  : isDimmed
                    ? rgba(theme.fgRgb, theme.isLight ? 0.09 : 0.08)
                    : rgba(theme.fgRgb, theme.isLight ? 0.38 : 0.36);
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
                const dimmed =
                  (neighborSet !== null && !neighborSet.has(item.id)) ||
                  (activeClusterSubgraphSet !== null && !activeClusterSubgraphSet.has(item.id)) ||
                  (hasSearchQuery && !(neighborSet !== null && neighborSet.has(item.id)));
                ctx.fillStyle = dimmed
                  ? rgba(theme.fgRgb, 0.08)
                  : rgba(theme.fgRgb, theme.isLight ? 0.42 : 0.45);
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, Math.max(2, nodeR * 0.42), 0, Math.PI * 2);
                ctx.fill();
                continue;
              }

              const cluster = clusterByNodeId.get(item.id);
              const cColor = cluster ? clusterColorForIndex(cluster.colorIdx) : CLUSTER_PALETTE[0];
              const isSelected = selectedNodeId === item.id;
              const isHovered = hoveredNodeId === item.id;
              const isSearchMatch = hasSearchQuery && matchedNodeIds.has(item.id);
              const isClusterExcluded =
                activeClusterMemberSet !== null && !activeClusterMemberSet.has(item.id);
              const isSearchExcluded = hasSearchQuery && !matchedNodeIds.has(item.id);
              const isDimmed =
                ((neighborSet !== null && !neighborSet.has(item.id)) ||
                  isClusterExcluded ||
                  isSearchExcluded) &&
                !isSelected &&
                !isHovered;

              const r = isSelected || isHovered ? nodeR * 1.32 : nodeR;

              if (isSelected || isSearchMatch) {
                ctx.strokeStyle = theme.amber;
                ctx.lineWidth = isSelected ? 2.25 : 1.75;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, r + 3.5, 0, Math.PI * 2);
                ctx.stroke();
              }

              ctx.fillStyle = isDimmed
                ? rgba(cColor.rgb, theme.isLight ? 0.22 : 0.24)
                : cColor.hex;
              ctx.beginPath();
              ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = isDimmed
                ? rgba(theme.fgRgb, 0.12)
                : isHovered || isSelected
                  ? theme.amber
                  : rgba(theme.fgRgb, theme.isLight ? 0.35 : 0.48);
              ctx.lineWidth = isHovered || isSelected ? 1.5 : 1;
              ctx.stroke();
            }

            // 4. Cluster headers
            if (renderSettings.clusterLabels !== false) {
              const clSize = Math.max(11, Math.min(18, renderSettings.clusterLabelSize));
              ctx.font = `600 ${clSize}px ${theme.fontSans}`;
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
                const isClusterDimmed =
                  effectiveActiveClusterId !== null && cluster.id !== effectiveActiveClusterId;
                const text =
                  cluster.label.length > 32 ? `${cluster.label.slice(0, 30)}…` : cluster.label;

                ctx.fillStyle = rgba(
                  theme.surface2Rgb,
                  isClusterDimmed ? 0.45 : theme.isLight ? 0.88 : 0.78
                );
                const tw = ctx.measureText(text).width + 16;
                ctx.beginPath();
                ctx.roundRect(sp.x - tw / 2, yPos - 10.5, tw, 21, 10.5);
                ctx.fill();

                ctx.strokeStyle = rgba(color.rgb, isClusterDimmed ? 0.16 : 0.48);
                ctx.lineWidth = effectiveActiveClusterId === cluster.id ? 1.5 : 1;
                ctx.stroke();

                ctx.fillStyle = isClusterDimmed
                  ? rgba(theme.fgMutedRgb, 0.5)
                  : rgba(theme.fgRgb, 0.92);
                ctx.fillText(text, sp.x, yPos);
              });
            }

            // 5. 4-anchor collision-avoidant node labels
            const showAllLabels = cam.scale >= (renderSettings.labelZoom ?? 0.5);
            const labelPx = Math.max(10.5, Math.min(15, renderSettings.labelSize * 3.8));
            ctx.font = `500 ${labelPx}px ${theme.fontSans}`;
            const placedLabels: Rect[] = [];

            const labelCandidates = view.nodes
              .filter((n) => !n.isImp)
              .sort((a, b) => {
                const pa =
                  (a.id === selectedNodeId ? 8 : 0) +
                  (a.id === hoveredNodeId ? 6 : 0) +
                  (hasSearchQuery && matchedNodeIds.has(a.id) ? 4 : 0) +
                  (activeClusterMemberSet?.has(a.id) ? 2 : 0);
                const pb =
                  (b.id === selectedNodeId ? 8 : 0) +
                  (b.id === hoveredNodeId ? 6 : 0) +
                  (hasSearchQuery && matchedNodeIds.has(b.id) ? 4 : 0) +
                  (activeClusterMemberSet?.has(b.id) ? 2 : 0);
                return pb - pa;
              });

            for (const item of labelCandidates) {
              const isSearchMatch = hasSearchQuery && matchedNodeIds.has(item.id);
              const forceShow =
                item.id === selectedNodeId ||
                item.id === hoveredNodeId ||
                (isSearchMatch && matchedNodeIds.size <= 16) ||
                (neighborSet !== null && neighborSet.has(item.id));
              if (!showAllLabels && !forceShow) continue;

              const wp = pos[item.id];
              if (!wp) continue;
              const sp = worldToScreen(wp.x, wp.y);
              if (sp.x < 10 || sp.x > w - 10 || sp.y < 10 || sp.y > h - 10) continue;

              const text = item.label;
              const tw = ctx.measureText(text).width + 10;
              const th = labelPx + 5;
              const gap = nodeR + 5;

              const anchors: Array<{
                rect: Rect;
                tx: number;
                ty: number;
                align: CanvasTextAlign;
              }> = [
                {
                  rect: { x: sp.x + gap, y: sp.y - th / 2, w: tw, h: th },
                  tx: sp.x + gap + 5,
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
                  tx: sp.x - gap - 5,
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

              const isClusterExcluded =
                activeClusterMemberSet !== null && !activeClusterMemberSet.has(item.id);
              const isSearchExcluded = hasSearchQuery && !matchedNodeIds.has(item.id);
              const isDimmed =
                ((neighborSet !== null && !neighborSet.has(item.id)) ||
                  isClusterExcluded ||
                  isSearchExcluded) &&
                item.id !== selectedNodeId &&
                item.id !== hoveredNodeId;

              ctx.fillStyle = rgba(
                theme.surface2Rgb,
                isDimmed ? (theme.isLight ? 0.55 : 0.45) : theme.isLight ? 0.88 : 0.82
              );
              ctx.beginPath();
              ctx.roundRect(chosen.rect.x, chosen.rect.y, chosen.rect.w, chosen.rect.h, 5);
              ctx.fill();

              if (item.id === selectedNodeId || item.id === hoveredNodeId || isSearchMatch) {
                ctx.strokeStyle = rgba(theme.amberRgb, 0.45);
                ctx.lineWidth = 1;
                ctx.stroke();
              }

              ctx.fillStyle = isDimmed
                ? rgba(theme.fgMutedRgb, 0.5)
                : item.id === selectedNodeId || item.id === hoveredNodeId
                  ? theme.amber
                  : theme.fg;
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
    hasSearchQuery,
    effectiveActiveClusterId,
    activeClusterMemberSet,
    activeClusterSubgraphSet,
    neighborSet,
    nodeById,
    clusterByNodeId,
  ]);

  // Hit testing on canvas (proposition nodes only; arg_* junctions remain unpickable)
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
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !selectedNodeId) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      setSelectedNodeId(null);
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

  const handleInspectorSelectNode = useCallback(
    (nid: string | null) => {
      if (nid === null) {
        setSelectedNodeId(null);
        return;
      }
      focusNodeOnCanvas(nid);
    },
    [focusNodeOnCanvas]
  );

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
          matchingProps.length > 0 ? matchingProps : [{ name: clean, statement: clean }];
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
      void handleComposerSubmit();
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
      className="@container relative h-full w-full overflow-hidden bg-surface-1"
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

      {/* Floating 3-Zone Glass Topbar */}
      <header className="lh-glass absolute top-3 right-3 left-3 z-20 flex h-12 items-center justify-between gap-3 rounded-2xl border border-border-hairline px-3 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.42)]">
        {/* Left Zone: Segmented Mode Switch + Tabular Counter Pill */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div
            role="group"
            aria-label="Graph view mode"
            className="flex rounded-lg border border-border-hairline bg-surface-0/90 p-0.5 text-[12px]"
          >
            <button
              type="button"
              onClick={() => setMode("graph")}
              aria-pressed={mode === "graph"}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                mode === "graph"
                  ? "bg-surface-3 text-fg"
                  : "text-fg-muted hover:text-fg"
              )}
            >
              Graph
            </button>
            <button
              type="button"
              onClick={() => setMode("chains")}
              aria-pressed={mode === "chains"}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium transition-colors",
                mode === "chains"
                  ? "bg-surface-3 text-fg"
                  : "text-fg-muted hover:text-fg"
              )}
            >
              Chains
            </button>
          </div>

          <span className="hidden items-center gap-1.5 rounded-full border border-border-hairline bg-surface-0/70 px-2.5 py-1 font-mono text-[11px] text-fg-muted tabular-nums @[980px]:inline-flex">
            <span>{propCount} nodes</span>
            <span aria-hidden="true">·</span>
            <span>{view.chains.length} chains</span>
          </span>
        </div>

        {/* Center Zone: Modern Precision Node Search Combobox */}
        <div className="flex min-w-0 flex-1 items-center justify-center">
          {mode === "graph" ? (
            <GraphNodeSearch
              query={search}
              onQueryChange={setSearch}
              activeClusterId={effectiveActiveClusterId}
              onClusterChange={setActiveClusterId}
              clusters={view.clusters}
              matchedNodes={matchedNodesList}
              totalNodeCount={propCount}
              onFocusNode={focusNodeOnCanvas}
              onCycleMatch={handleCycleMatch}
            />
          ) : null}
        </div>

        {/* Right Zone: Secondary Actions + Settings */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleImportClick()}
            aria-label="Import notes into Knowledge Graph"
            title="Import markdown or text notes"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2/85 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3"
          >
            <FileUp className="h-3.5 w-3.5 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden @[860px]:inline">Import Notes</span>
          </button>

          {onExportObsidian ? (
            <button
              type="button"
              onClick={() => void onExportObsidian()}
              aria-label="Export Knowledge Graph to Obsidian Markdown"
              title="Export Knowledge Graph to Obsidian Markdown (.md)"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2/85 px-2.5 text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden @[860px]:inline">Export .md</span>
            </button>
          ) : null}

          {onOpenSettings ? (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open Settings"
              title="Settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-hairline bg-surface-2/85 text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </header>

      {/* Main Content Area: Graph Canvas vs Chains Table */}
      {mode === "chains" ? (
        <ChainsTable
          view={view}
          onSelectNode={(nid) => {
            pendingFocusNodeIdRef.current = nid;
            setSelectedNodeId(nid);
            setMode("graph");
          }}
          onDeleteChain={(cid) => void onDeleteTarget(cid)}
        />
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Interactive knowledge graph canvas"
          className="block h-full w-full cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            cameraAnimRef.current = null;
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

      {/* Non-Blocking Empty Graph Welcoming Hint */}
      {mode === "graph" && propCount === 0 ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 pb-36">
          <div className="max-w-md rounded-2xl border border-border-hairline bg-surface-2/85 px-6 py-5 text-center backdrop-blur-md">
            <Network
              className="mx-auto h-5 w-5 text-amber"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2 className="mt-2.5 text-[15px] font-semibold tracking-tight text-fg">
              Your Knowledge Graph is ready
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
              Type a topic below to start a teaching session, or drag and drop{" "}
              <span className="font-mono text-[11.5px] text-fg">.md</span> /{" "}
              <span className="font-mono text-[11.5px] text-fg">.txt</span> notes onto the canvas.
            </p>
          </div>
        </div>
      ) : null}

      {/* Drag & Drop Notes Overlay */}
      {dragOverFile ? (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center border-2 border-dashed border-amber bg-surface-0/80 backdrop-blur-xs">
          <div className="rounded-2xl border border-border-strong bg-surface-2 px-6 py-4 text-center shadow-[0_20px_50px_-12px_rgba(0,0,0,0.5)]">
            <FileUp className="mx-auto h-6 w-6 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <p className="mt-2 text-[14px] font-medium text-fg">
              Drop markdown or text notes to extract into Knowledge Graph
            </p>
          </div>
        </div>
      ) : null}

      {/* Floating Top-Right Zoom Controls (aligned cleanly at top-[72px] below header) */}
      {mode === "graph" ? (
        <div
          aria-label="Canvas zoom controls"
          className={cn(
            "lh-glass absolute top-[72px] z-20 flex items-center gap-0.5 rounded-xl border border-border-hairline p-1 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.45)] transition-[right] duration-200",
            selectedProposition ? "right-[384px]" : "right-3"
          )}
        >
          <span className="px-2 font-mono text-[11px] text-fg-muted tabular-nums">
            {zoomPct}%
          </span>
          <span className="mx-0.5 h-4 w-px bg-border-hairline" aria-hidden="true" />
          <button
            type="button"
            onClick={() => zoomAt(1.2)}
            aria-label="Zoom in"
            title="Zoom in"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomAt(1 / 1.2)}
            aria-label="Zoom out"
            title="Zoom out"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitView}
            aria-label="Fit graph to view"
            title="Fit graph to view"
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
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
            aria-label="Re-layout knowledge graph"
            title="Re-settle graph layout"
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11.5px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg disabled:cursor-not-allowed disabled:opacity-45"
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
            "pointer-events-none absolute right-4 bottom-4 left-4 z-20 flex justify-center transition-[padding] duration-200",
            selectedProposition ? "pr-[376px]" : ""
          )}
        >
          <div className="lh-glass pointer-events-auto w-full max-w-[660px] rounded-2xl border border-border-strong/75 p-2.5 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.52)] transition-[border-color,box-shadow] focus-within:border-amber/65 focus-within:shadow-[0_22px_54px_-12px_rgba(0,0,0,0.6)]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Composer mode"
                  className="flex rounded-lg border border-border-hairline bg-surface-0/90 p-0.5 text-[11.5px]"
                >
                  <button
                    type="button"
                    onClick={() => setComposerMode("teach")}
                    aria-pressed={composerMode === "teach"}
                    className={cn(
                      "rounded-md px-2.5 py-0.5 font-medium transition-colors",
                      composerMode === "teach"
                        ? "bg-surface-3 text-fg"
                        : "text-fg-muted hover:text-fg"
                    )}
                  >
                    Teach
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerMode("practice")}
                    aria-pressed={composerMode === "practice"}
                    className={cn(
                      "rounded-md px-2.5 py-0.5 font-medium transition-colors",
                      composerMode === "practice"
                        ? "bg-surface-3 text-fg"
                        : "text-fg-muted hover:text-fg"
                    )}
                  >
                    Practice
                  </button>
                </div>

                {attachedRepoPath ? (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-border-hairline bg-surface-2/90 pl-2 pr-1 py-0.5 font-mono text-[11px] text-fg">
                    <Code2 className="h-3 w-3 shrink-0 text-amber" strokeWidth={1.75} aria-hidden="true" />
                    <span className="max-w-[160px] truncate">{attachedRepoPath}</span>
                    {codegraphContext ? (
                      <span className="text-success">+ctx</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={onDetachRepo}
                      aria-label="Detach attached CodeGraph repository"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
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
                    onChange={(e) => {
                      const nextModelId = e.target.value;
                      setModelId(nextModelId);
                      setEffort((cur) => resolveModelEffortChange(nextModelId, cur));
                    }}
                    className="h-7 rounded-lg border border-border-hairline bg-surface-0/90 px-2 font-mono text-[11px] text-fg transition-colors hover:border-border-strong focus:border-amber/70 focus:outline-none"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>

                  <label className="visually-hidden" htmlFor="graph-effort-select">
                    Thinking effort
                  </label>
                  <select
                    id="graph-effort-select"
                    disabled={availableEfforts.length === 0}
                    value={displayedEffort}
                    title={
                      availableEfforts.length === 0
                        ? "This model manages reasoning effort automatically"
                        : "Select reasoning effort"
                    }
                    onChange={(e) => {
                      const resolved = resolveEffortModelChange(
                        modelId,
                        e.target.value as ThinkingLevel,
                        models
                      );
                      setModelId(resolved.modelId);
                      setEffort(resolved.effort);
                    }}
                    className="h-7 rounded-lg border border-border-hairline bg-surface-0/90 px-2 font-mono text-[11px] text-fg transition-colors hover:border-border-strong focus:border-amber/70 focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {availableEfforts.length === 0 ? (
                      <option value="auto">Effort: Auto</option>
                    ) : (
                      availableEfforts.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          Effort: {lvl}
                        </option>
                      ))
                    )}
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
                className="max-h-32 min-h-[38px] flex-1 resize-none rounded-xl border border-border-hairline bg-surface-0/90 px-3.5 py-2 text-[13.5px] leading-snug text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:bg-surface-0 focus:outline-none"
              />
              <button
                type="button"
                disabled={!topicText.trim() || submitting}
                onClick={() => void handleComposerSubmit()}
                aria-label={composerMode === "teach" ? "Start teaching session" : "Generate practice"}
                className="inline-flex h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-fg px-4 text-[13px] font-semibold text-surface-1 transition-opacity hover:opacity-90 active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>{composerMode === "teach" ? "Learn" : "Practice"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Modern Precision Node Inspector (360px) */}
      {selectedProposition ? (
        <GraphInspectorPanel
          selectedProposition={selectedProposition}
          selectedCluster={selectedCluster}
          connectedChains={connectedChains}
          nodeById={nodeById}
          sourceTitles={sourceTitles}
          modelId={modelId}
          effort={effort}
          onSelectNode={handleInspectorSelectNode}
          onOpenChat={onOpenChat}
          onCreateSession={onCreateSession}
          onPracticeFromNodes={onPracticeFromNodes}
          onDeleteTarget={onDeleteTarget}
        />
      ) : null}
    </div>
  );
}
