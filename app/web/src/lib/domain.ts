import type {
  AgyModel,
  ChatMessage,
  MessagePart,
  Phase,
  PlanNodeStatus,
  PlanTree,
  QuizOption,
  QuizVerdict,
  ThinkingLevel,
} from "../types/api";

// ─── Cluster Halo Palette (app/ui/theme.py & DESIGN.md) ──────────────────────

export interface ClusterColor {
  name: string;
  rgb: [number, number, number];
  hex: string;
}

export const CLUSTER_PALETTE: ClusterColor[] = [
  { name: "Violet", rgb: [123, 94, 167], hex: "#7b5ea7" },
  { name: "Teal", rgb: [62, 142, 126], hex: "#3e8e7e" },
  { name: "Olive", rgb: [140, 138, 59], hex: "#8c8a3b" },
  { name: "Indigo", rgb: [80, 104, 169], hex: "#5068a9" },
  { name: "Rose", rgb: [158, 90, 111], hex: "#9e5a6f" },
  { name: "Copper", rgb: [166, 117, 75], hex: "#a6754b" },
];

export function clusterColorForIndex(index: number): ClusterColor {
  const safe = ((index % CLUSTER_PALETTE.length) + CLUSTER_PALETTE.length) % CLUSTER_PALETTE.length;
  return CLUSTER_PALETTE[safe];
}

// ─── Settings Ladders & Bounds (app/core/settings.py) ────────────────────────

export const THINKING_LEVELS: ThinkingLevel[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

const EMBEDDED_EFFORT_SUFFIX_RE = /-(low|medium|high|xhigh|max)$/i;

export function getModelEmbeddedEffort(modelId: string): ThinkingLevel | null {
  const m = EMBEDDED_EFFORT_SUFFIX_RE.exec(modelId.trim());
  return m ? (m[1].toLowerCase() as ThinkingLevel) : null;
}

function getModelBasePrefix(modelId: string): string | null {
  const trimmed = modelId.trim();
  const m = EMBEDDED_EFFORT_SUFFIX_RE.exec(trimmed);
  if (!m) return null;
  return trimmed.slice(0, trimmed.length - m[0].length);
}

export function modelSupportsEffort(modelId: string): boolean {
  return !modelId.toLowerCase().includes("orchestrator");
}

export function resolveModelEffortChange(
  nextModelId: string,
  currentEffort: ThinkingLevel
): ThinkingLevel {
  const embedded = getModelEmbeddedEffort(nextModelId);
  return embedded ?? currentEffort;
}

export function resolveEffortModelChange(
  currentModelId: string,
  nextEffort: ThinkingLevel,
  models: AgyModel[]
): { modelId: string; effort: ThinkingLevel } {
  const embedded = getModelEmbeddedEffort(currentModelId);
  if (!embedded) {
    return { modelId: currentModelId, effort: nextEffort };
  }
  const prefix = getModelBasePrefix(currentModelId);
  if (prefix) {
    const targetId = `${prefix}-${nextEffort}`.toLowerCase();
    const sibling = models.find((m) => m.id.trim().toLowerCase() === targetId);
    if (sibling) {
      return { modelId: sibling.id, effort: nextEffort };
    }
  }
  return { modelId: currentModelId, effort: embedded };
}

export function availableEffortsForModel(
  modelId: string,
  models: AgyModel[]
): ThinkingLevel[] {
  if (!modelSupportsEffort(modelId)) return [];
  const embedded = getModelEmbeddedEffort(modelId);
  if (!embedded) return THINKING_LEVELS;

  const prefix = getModelBasePrefix(modelId)?.toLowerCase() ?? "";
  const available = new Set<ThinkingLevel>([embedded]);
  for (const m of models) {
    const mEffort = getModelEmbeddedEffort(m.id);
    const mPrefix = getModelBasePrefix(m.id)?.toLowerCase() ?? "";
    if (mEffort && mPrefix === prefix) {
      available.add(mEffort);
    }
  }
  return THINKING_LEVELS.filter((lvl) => available.has(lvl));
}

export const EXTRACTION_CHUNK_TOKENS_FLOOR = 500;
export const COMPACTION_THRESHOLD_FLOOR = 32_000;
export const PROSE_FONT_MIN = 12;
export const PROSE_FONT_MAX = 24;

export const NODE_SIZE_LADDER = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0];
export const EDGE_WIDTH_LADDER = [0.1, 0.2, 0.4, 0.6, 0.8, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0];
export const ARROW_LENGTH_LADDER = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0];
export const LABEL_ZOOM_LADDER = [0.125, 0.175, 0.25, 0.35, 0.45, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0];
export const LABEL_SIZE_LADDER = [0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 16.0];
export const CLUSTER_LABEL_SIZE_LADDER = [7, 8, 9, 10, 12, 14, 16, 18, 20, 24, 28];

export const REGION_DILATION_LADDER = [4, 5, 7.5, 10, 15, 20, 30, 40, 60, 80, 120];
export const REGION_BLUR_LADDER = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120];
export const REGION_EDGE_ALPHA_LADDER = [0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 0.8, 1.0];
export const REGION_BITMAP_OPTIONS = [128, 192, 256, 384, 512];

// ─── Phase Derivation (app/core/phases.py) ───────────────────────────────────

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function taggedNodeId(inp: unknown): boolean {
  return isRecord(inp) && typeof inp.nodeId === "string" && inp.nodeId.length > 0;
}

function advancePhase(phase: Phase, parts?: MessagePart[]): Phase {
  if (!parts || parts.length === 0) return phase;
  let next = phase;
  for (const part of parts) {
    const ptype = part.type;
    if (next === "probe" && ptype === "tool-probe_done" && part.state === "output-available") {
      const out = part.output;
      if (!(isRecord(out) && out.ok === false)) {
        next = "plan";
      }
    }
    if (next === "plan" && (ptype === "tool-quiz" || ptype === "tool-explain") && taggedNodeId(part.input)) {
      next = "teach";
    }
  }
  return next;
}

export function phaseAt3(messages: ChatMessage[], upToIndex?: number): Phase {
  let phase: Phase = "probe";
  if (!messages || messages.length === 0) return phase;
  const last =
    upToIndex === undefined ? messages.length - 1 : Math.min(upToIndex, messages.length - 1);
  for (let i = 0; i <= last; i++) {
    phase = advancePhase(phase, messages[i]?.parts);
  }
  return phase;
}

export function phaseTimeline(messages: ChatMessage[]): Phase[] {
  const out: Phase[] = [];
  let phase: Phase = "probe";
  for (const msg of messages) {
    phase = advancePhase(phase, msg.parts);
    out.push(phase);
  }
  return out;
}

// ─── Plan Tree DAG & Statuses (app/core/plan_tree.py) ────────────────────────

export function topologicalOrder(tree: PlanTree | undefined): string[] {
  if (!tree || !tree.nodes || tree.nodes.length === 0) return [];
  const nodes = tree.nodes.map((n) => n.id);
  const nodeSet = new Set(nodes);
  const indeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const nid of nodes) {
    indeg.set(nid, 0);
    adj.set(nid, []);
  }
  for (const e of tree.edges ?? []) {
    if (nodeSet.has(e.from) && nodeSet.has(e.to)) {
      adj.get(e.from)!.push(e.to);
      indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
    }
  }
  const queue = nodes.filter((nid) => indeg.get(nid) === 0);
  const order: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    order.push(cur);
    for (const nxt of adj.get(cur) ?? []) {
      const nextDeg = (indeg.get(nxt) ?? 0) - 1;
      indeg.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  for (const nid of nodes) {
    if (!order.includes(nid)) order.push(nid);
  }
  return order;
}

export function derivePlanStatuses(
  tree: PlanTree | undefined,
  messages: ChatMessage[]
): Record<string, PlanNodeStatus> {
  const order = topologicalOrder(tree);
  if (order.length === 0) return {};

  const touchedOrder: string[] = [];
  const answeredNodes = new Set<string>();
  const pendingNodes = new Set<string>();

  for (const msg of messages) {
    for (const part of msg.parts ?? []) {
      if (part.type !== "tool-quiz" && part.type !== "tool-explain") continue;
      if (!isRecord(part.input)) continue;
      const nid = part.input.nodeId;
      if (typeof nid !== "string" || !nid) continue;
      if (!touchedOrder.includes(nid)) touchedOrder.push(nid);
      if (part.state === "output-available") {
        answeredNodes.add(nid);
      } else {
        pendingNodes.add(nid);
      }
    }
  }

  let currentId: string | null = null;
  for (let i = touchedOrder.length - 1; i >= 0; i--) {
    const nid = touchedOrder[i];
    if (pendingNodes.has(nid)) {
      currentId = nid;
      break;
    }
  }
  if (currentId === null && touchedOrder.length > 0) {
    currentId = touchedOrder[touchedOrder.length - 1];
  }

  const preds = new Map<string, string[]>();
  for (const nid of order) preds.set(nid, []);
  for (const e of tree?.edges ?? []) {
    if (preds.has(e.to)) preds.get(e.to)!.push(e.from);
  }

  const statuses: Record<string, PlanNodeStatus> = {};
  for (const nid of order) {
    if (nid === currentId) {
      statuses[nid] = "current";
    } else if (answeredNodes.has(nid) || touchedOrder.includes(nid)) {
      statuses[nid] = "done";
    }
  }

  for (const nid of order) {
    if (statuses[nid]) continue;
    const nodePreds = preds.get(nid) ?? [];
    const predsReady = nodePreds.every((p) => statuses[p] === "done" || statuses[p] === "current");
    if (predsReady) {
      statuses[nid] = currentId !== null || touchedOrder.length === 0 ? "next" : "upcoming";
    } else {
      statuses[nid] = "upcoming";
    }
  }

  if (currentId === null && order.length > 0) {
    const hasNext = order.some((nid) => statuses[nid] === "next");
    if (!hasNext) {
      statuses[order[0]] = "next";
    }
  }

  return statuses;
}

// ─── Synchronous SHA-256 + Deterministic Shuffle (app/core/question_core.py) ─

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256First8BytesLE(input: string): bigint {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(8);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, h0, false);
  outDv.setUint32(4, h1, false);
  return outDv.getBigUint64(0, true);
}

export function seededShuffle<T>(items: readonly T[], seedStr: string): T[] {
  const result = [...items];
  if (result.length <= 1) return result;
  let state = sha256First8BytesLE(seedStr);
  const mask = (1n << 64n) - 1n;
  const mul = 6364136223846793005n;
  const inc = 1442695040888963407n;
  for (let i = result.length - 1; i > 0; i--) {
    state = (state * mul + inc) & mask;
    const j = Number((state >> 16n) % BigInt(i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

export function normalizeOptions(rawOptions: unknown): QuizOption[] {
  let opts = rawOptions;
  if (typeof opts === "string") {
    try {
      const parsed = JSON.parse(opts);
      if (Array.isArray(parsed)) opts = parsed;
      else return [];
    } catch {
      return [];
    }
  }
  if (!Array.isArray(opts)) return [];
  const out: QuizOption[] = [];
  for (const item of opts) {
    if (!isRecord(item)) continue;
    const label = String(item.label ?? "").trim();
    if (!label) continue;
    const value = String(item.value ?? "").trim() || label;
    const opt: QuizOption = { label, value };
    if (typeof item.description === "string" && item.description.trim()) {
      opt.description = item.description.trim();
    }
    out.push(opt);
  }
  return out;
}

export function coerceCorrectAnswer(correctAnswer: unknown, optionKeys: string[]): string[] {
  if (Array.isArray(correctAnswer)) {
    return correctAnswer.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof correctAnswer === "string") {
    const s = correctAnswer.trim();
    if (optionKeys.includes(s)) return [s];
    if (s.startsWith("[")) {
      try {
        const parsed = JSON.parse(s);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v).trim()).filter(Boolean);
        }
      } catch {
        // fall through
      }
    }
    return s ? [s] : [];
  }
  return [];
}

export function gradeQuiz(
  quizInput: Record<string, unknown>,
  selectedValues: string[],
  dontKnow = false,
  confidence = 50,
  thinking = ""
): QuizVerdict {
  const conf = Math.max(0, Math.min(100, Math.round(Number(confidence) || 0)));
  const note = thinking.trim();

  if (dontKnow) {
    return {
      verdict: "dont_know",
      correct: false,
      dontKnow: true,
      selected: [],
      confidence: conf,
      thinking: note,
    };
  }

  const opts = normalizeOptions(quizInput.options);
  const keys = opts.map((o) => o.value);
  const expected = new Set(coerceCorrectAnswer(quizInput.correctAnswer, keys));
  const chosen = new Set(selectedValues.map((v) => String(v).trim()).filter(Boolean));
  let isCorrect = expected.size > 0 && chosen.size === expected.size;
  if (isCorrect) {
    for (const v of expected) {
      if (!chosen.has(v)) {
        isCorrect = false;
        break;
      }
    }
  }

  return {
    verdict: isCorrect ? "correct" : "incorrect",
    correct: isCorrect,
    dontKnow: false,
    selected: selectedValues.map((v) => String(v)),
    confidence: conf,
    thinking: note,
  };
}

// ─── Formatting Helpers ──────────────────────────────────────────────────────

export function formatTokens(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 1 : 1)}k`;
  }
  return String(Math.round(count));
}

export function formatTokensExact(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "0";
  return Math.round(count).toLocaleString("en-US");
}

export function isChatAwaitingAnswer(chat: { messages?: ChatMessage[] }): boolean {
  const msgs = chat.messages ?? [];
  for (let i = msgs.length - 1; i >= 0; i--) {
    const parts = msgs[i]?.parts ?? [];
    for (const p of parts) {
      if (
        (p.type === "tool-quiz" || p.type === "tool-ask_user_question") &&
        p.state !== "output-available"
      ) {
        return true;
      }
    }
  }
  return false;
}
