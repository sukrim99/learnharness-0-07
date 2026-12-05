export type Phase = "probe" | "plan" | "teach";
export type PlanNodeStatus = "done" | "current" | "next" | "upcoming";
export type ThinkingLevel = "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
export type DepthMode = "off" | "vertical" | "radial";

export interface PlanTreeNode {
  id: string;
  title: string;
}

export interface PlanTreeEdge {
  from: string;
  to: string;
}

export interface PlanTree {
  nodes: PlanTreeNode[];
  edges: PlanTreeEdge[];
  version: number;
}

export interface QuizOption {
  label: string;
  value: string;
  description?: string;
}

export interface QuizVerdict {
  verdict: "correct" | "incorrect" | "dont_know";
  correct: boolean;
  dontKnow: boolean;
  selected: string[];
  confidence?: number;
  thinking: string;
}

export interface AskQuestionVerdict {
  selected: string[];
  thinking: string;
  confidence?: number;
}

export interface MessagePart {
  type: string;
  text?: string;
  toolCallId?: string;
  state?: "input-available" | "output-available" | string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | string;
  createdAt?: string;
  parts: MessagePart[];
}

export interface ChatSession {
  id: string;
  title: string;
  kind?: "teach" | "practice" | string;
  createdAt: string;
  updatedAt: string;
  agyConversationId?: string | null;
  repoPath?: string;
  settings?: {
    model?: { provider?: string; id: string };
    thinkingLevel?: ThinkingLevel;
  };
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
  planTree?: PlanTree;
  messages: ChatMessage[];
}

export interface ProvenanceRef {
  chatId: string;
  messageId?: string;
}

export interface GraphProposition {
  id: string;
  name: string;
  statement: string;
  aliases?: string[];
  provenance: ProvenanceRef[];
  createdAt?: string;
}

export interface GraphChain {
  id: string;
  premises: string[];
  conclusion: string;
  provenance?: ProvenanceRef[];
  createdAt?: string;
}

export interface CanvasNodeItem {
  id: string;
  label: string;
  isImp: boolean;
  node?: GraphProposition;
  chain?: GraphChain;
}

export interface CanvasEdgeItem {
  from: string;
  to: string;
  arrow: boolean;
  chainId: string;
}

export interface GraphCluster {
  id: string;
  label: string;
  members: string[];
}

export interface GraphView {
  nodes: CanvasNodeItem[];
  edges: CanvasEdgeItem[];
  logicalEdges: Array<{ from: string; to: string }>;
  impLinks: Array<{ id: string; premises: string[]; conclusion: string }>;
  clusters: GraphCluster[];
  chains: GraphChain[];
}

export type GraphPositions = Record<string, { x: number; y: number }>;

export interface RegionTuning {
  dilation: number;
  blur: number;
  bitmap: number;
  edgeAlpha: number;
  enabled: boolean;
}

export interface PhysicsTuning {
  chargeStrength: number;
  linkStrength: number;
  linkDistance: number;
  gravity: number;
  clusterPull: number;
  velocityDecay: number;
  depthMode: DepthMode;
  depthStrength: number;
  depthSpacing: number;
  depthBaseRadius: number;
}

export interface RenderSettings {
  sizeUnits: "world";
  nodeSize: number;
  edgeWidth: number;
  arrowLength: number;
  labelZoom: number;
  labelSize: number;
  clusterLabels: boolean;
  clusterLabelSize: number;
  regions: RegionTuning;
  physics: PhysicsTuning;
}

export interface GraphPayload {
  view: GraphView;
  positions: GraphPositions;
  renderSettings: RenderSettings;
  sourceTitles: Record<string, string>;
}

export interface ModelSlotConfig {
  model: { provider: string; id: string };
  thinkingLevel: ThinkingLevel;
}

export interface UserSettings {
  version: number;
  general?: { autoUpdate?: boolean };
  dictation?: { language?: string };
  models: {
    strong: ModelSlotConfig;
    cheap: ModelSlotConfig;
    vision: ModelSlotConfig;
  };
  agent: {
    graphTools?: { enabled?: boolean };
    codegraph: { enabled: boolean; defaultRepo: string };
  };
  appearance: {
    mode?: string;
    background?: string | null;
    fontFamily?: string | null;
    proseFontSize: number;
    sessionNameSerif: boolean;
    mdRendering: {
      headingWeight: number;
      boldColor?: string | null;
      italicColor?: string | null;
    };
  };
  graph: {
    enabled: boolean;
    rendering: boolean;
    extractionChunkTokens: number;
  };
  compaction: {
    thresholdTokens: number;
  };
}

export interface AgyModel {
  id: string;
  label: string;
}

export interface AgyUsageRow {
  pool: string;
  window: string;
  remaining: string;
  resetAt?: string;
}

export interface JobItem {
  id: string;
  kind: string;
  title: string;
  status: "queued" | "running" | "done" | "error" | "aborted" | string;
  detail: string;
  elapsed: number;
}

export interface PracticeProblemGrade {
  score: number;
  maxScore: number;
  justification: string;
  modelSolution: string;
}

export interface PracticeProblem {
  id: string;
  prompt: string;
  hint?: string;
  answer: string;
  grade: PracticeProblemGrade | null;
}

export interface PracticeSet {
  id: string;
  title: string;
  createdAt: string;
  propositions: Array<{ id?: string; name: string; statement: string }>;
  problems: PracticeProblem[];
}

export interface BootstrapPayload {
  chats: ChatSession[];
  practiceSets: PracticeSet[];
  graph: GraphPayload;
  settings: UserSettings;
  renderSettings: RenderSettings;
  models: AgyModel[];
  usage: AgyUsageRow[];
  jobs: JobItem[];
  agyReady: boolean;
  runningChatIds: string[];
}

export interface CodeGraphStatusResponse {
  ok: boolean;
  indexed: boolean;
  summary: string;
}

export interface CodeGraphExploreResponse {
  ok: boolean;
  mode: string;
  repoPath: string;
  query: string;
  output: string;
  filesReferenced: string[];
  error: string;
}
