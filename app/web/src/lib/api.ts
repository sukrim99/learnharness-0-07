import type {
  AdaptivePreset,
  AgyModel,
  AgyUsageRow,
  AskQuestionVerdict,
  BootstrapPayload,
  ChatSession,
  CodeGraphExploreResponse,
  CodeGraphStatusResponse,
  FlashcardItem,
  LearnerProfile,
  LearnerProfileDimensions,
  MicroFeedbackType,
  ObsidianExportBundle,
  PromptsPayload,
  SideThreadEntry,
  GraphPayload,
  GraphPositions,
  JobItem,
  PracticeSet,
  QuizVerdict,
  RenderSettings,
  UserSettings,
} from "../types/api";

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) throw new ApiError(res.status, text);
    }
  }
  if (!res.ok) {
    const msg = typeof data.error === "string" ? data.error : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const api = {
  bootstrap: () => requestJson<BootstrapPayload>("/api/bootstrap"),

  // Chats
  createChat: (payload: {
    topic: string;
    modelId?: string;
    effort?: string;
    repoPath?: string;
    codegraphContext?: string;
  }) =>
    requestJson<{ chat: ChatSession }>("/api/chats", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getChat: (chatId: string) =>
    requestJson<{ chat: ChatSession; isRunning: boolean }>(`/api/chats/${encodeURIComponent(chatId)}`),

  patchChat: (
    chatId: string,
    payload: { title?: string; folder?: string | null; modelId?: string; effort?: string; repoPath?: string }
  ) =>
    requestJson<{ chat: ChatSession }>(`/api/chats/${encodeURIComponent(chatId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteChat: (chatId: string) =>
    requestJson<{ ok: boolean }>(`/api/chats/${encodeURIComponent(chatId)}`, {
      method: "DELETE",
    }),

  sendMessage: (chatId: string, payload: { text: string; codegraphContext?: string }) =>
    requestJson<{ ok: boolean }>(`/api/chats/${encodeURIComponent(chatId)}/messages`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  submitAnswer: (
    chatId: string,
    payload: { toolCallId: string; verdict: QuizVerdict | AskQuestionVerdict }
  ) =>
    requestJson<{ chat: ChatSession }>(`/api/chats/${encodeURIComponent(chatId)}/answer`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  retryTurn: (chatId: string) =>
    requestJson<{ ok: boolean }>(`/api/chats/${encodeURIComponent(chatId)}/retry`, {
      method: "POST",
    }),

  abortTurn: (chatId: string) =>
    requestJson<{ ok: boolean }>(`/api/chats/${encodeURIComponent(chatId)}/abort`, {
      method: "POST",
    }),

  extractChat: (chatId: string) =>
    requestJson<{ jobId: string }>(`/api/chats/${encodeURIComponent(chatId)}/extract`, {
      method: "POST",
    }),

  // Graph
  getGraph: (folder?: string) =>
    requestJson<GraphPayload>(folder ? `/api/graph?folder=${encodeURIComponent(folder)}` : "/api/graph"),

  saveGraphPositions: (positions: GraphPositions) =>
    requestJson<{ ok: boolean }>("/api/graph/positions", {
      method: "PUT",
      body: JSON.stringify({ positions }),
    }),

  relayoutGraph: () =>
    requestJson<{ positions: GraphPositions; view: GraphPayload["view"] }>("/api/graph/relayout", {
      method: "POST",
    }),

  deleteGraphTarget: (targetId: string) =>
    requestJson<{ ok: boolean }>(`/api/graph/targets/${encodeURIComponent(targetId)}`, {
      method: "DELETE",
    }),

  importGraphText: (payload: {
    title: string;
    text: string;
    kind?: "notes-import" | "codegraph-import";
  }) =>
    requestJson<{ jobId: string }>("/api/graph/import", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Practice
  getPractice: () => requestJson<{ practiceSets: PracticeSet[] }>("/api/practice"),

  generatePractice: (payload: {
    title: string;
    propositions: Array<{ id?: string; name: string; statement: string }>;
  }) =>
    requestJson<{ jobId: string }>("/api/practice/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  gradePractice: (setId: string, payload: { problemId: string; answer: string }) =>
    requestJson<{ practiceSet: PracticeSet }>(`/api/practice/${encodeURIComponent(setId)}/grade`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // CodeGraph
  codegraphStatus: (repoPath: string) =>
    requestJson<CodeGraphStatusResponse>("/api/codegraph/status", {
      method: "POST",
      body: JSON.stringify({ repoPath }),
    }),

  codegraphSync: (repoPath: string) =>
    requestJson<CodeGraphExploreResponse>("/api/codegraph/sync", {
      method: "POST",
      body: JSON.stringify({ repoPath }),
    }),

  codegraphExplore: (repoPath: string, query: string, mode: "explore" | "query" = "explore") =>
    requestJson<CodeGraphExploreResponse>("/api/codegraph/explore", {
      method: "POST",
      body: JSON.stringify({ repoPath, query, mode }),
    }),

  // Settings & AGY
  getSettings: () =>
    requestJson<{ settings: UserSettings; renderSettings: RenderSettings }>("/api/settings"),

  putSettings: (payload: { settings?: UserSettings; renderSettings?: RenderSettings }) =>
    requestJson<{ settings: UserSettings; renderSettings: RenderSettings }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  refreshAgy: () =>
    requestJson<{ models: AgyModel[]; usage: AgyUsageRow[]; ok: boolean }>("/api/agy/refresh", {
      method: "POST",
    }),

  // Jobs
  getJobs: () => requestJson<{ jobs: JobItem[] }>("/api/jobs"),

  abortJob: (jobId: string) =>
    requestJson<{ ok: boolean }>(`/api/jobs/${encodeURIComponent(jobId)}/abort`, {
      method: "POST",
    }),


  // Side Conversations + Cite (v0.7.0)
  sideChat: (chatId: string, payload: { question: string; citedText?: string }) =>
    requestJson<{ entry: SideThreadEntry; chat: ChatSession }>(
      `/api/chats/${encodeURIComponent(chatId)}/side`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  // Flashcards FSRS-6 (v0.7.0)
  getFlashcards: () => requestJson<{ cards: FlashcardItem[] }>("/api/flashcards"),

  createFlashcard: (payload: { front: string; back: string; deck?: string; sourceNodeId?: string }) =>
    requestJson<{ card: FlashcardItem }>("/api/flashcards", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateFlashcards: (limit = 12) =>
    requestJson<{ added: number; cards: FlashcardItem[] }>("/api/flashcards/generate", {
      method: "POST",
      body: JSON.stringify({ limit }),
    }),

  reviewFlashcard: (cardId: string, rating: 1 | 2 | 3 | 4) =>
    requestJson<{ card: FlashcardItem }>(`/api/flashcards/${encodeURIComponent(cardId)}/review`, {
      method: "POST",
      body: JSON.stringify({ rating }),
    }),

  undoFlashcardReview: (cardId: string) =>
    requestJson<{ card: FlashcardItem }>(`/api/flashcards/${encodeURIComponent(cardId)}/undo`, {
      method: "POST",
      body: JSON.stringify({}),
    }),

  updateFlashcard: (cardId: string, payload: { front?: string; back?: string; sourceTitle?: string }) =>
    requestJson<{ card: FlashcardItem }>(`/api/flashcards/${encodeURIComponent(cardId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteFlashcard: (cardId: string) =>
    requestJson<{ ok: boolean }>(`/api/flashcards/${encodeURIComponent(cardId)}`, {
      method: "DELETE",
    }),

  extractNotesFile: (path: string, importToGraph = true) =>
    requestJson<{ files: Array<{ name: string; path: string; kind?: string; pages?: number; chars?: number; error?: string }>; count: number }>(
      "/api/notes/extract-file",
      {
        method: "POST",
        body: JSON.stringify({ path, importToGraph }),
      }
    ),

  // Editable Prompts (v0.7.0)
  getPrompts: () => requestJson<PromptsPayload>("/api/prompts"),

  putPrompts: (prompts: Record<string, string | null>) =>
    requestJson<PromptsPayload>("/api/prompts", {
      method: "PUT",
      body: JSON.stringify({ prompts }),
    }),

  resetPrompts: () =>
    requestJson<PromptsPayload>("/api/prompts/reset", {
      method: "POST",
      body: JSON.stringify({}),
    }),

  // Obsidian Export & Folders (v0.7.0)
  exportGraphMarkdown: () => requestJson<ObsidianExportBundle>("/api/graph/export-markdown"),
  getFolders: () => requestJson<{ folders: string[] }>("/api/folders"),

  // Learner Profile & Adaptive Tone (v0.7.0)
  getLearnerProfile: () => requestJson<{ profile: LearnerProfile }>("/api/learner-profile"),

  patchLearnerProfile: (payload: {
    chatId?: string;
    preset?: AdaptivePreset;
    microFeedback?: MicroFeedbackType;
    autoAdapt?: boolean;
    dimensions?: Partial<LearnerProfileDimensions>;
    explicitOverrides?: Record<string, unknown>;
  }) =>
    requestJson<{ profile: LearnerProfile; chat?: ChatSession }>("/api/learner-profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  resetLearnerProfile: () =>
    requestJson<{ profile: LearnerProfile }>("/api/learner-profile/reset", {
      method: "POST",
      body: JSON.stringify({}),
    }),

  // Native pickers (with browser fallback handling in UI)
  pickFolder: () =>
    requestJson<{ path?: string | null; cancelled?: boolean; unsupported?: boolean; error?: string }>(
      "/api/pick-folder",
      { method: "POST" }
    ),

  pickFile: () =>
    requestJson<{
      path?: string | null;
      name?: string;
      text?: string;
      cancelled?: boolean;
      unsupported?: boolean;
      error?: string;
    }>("/api/pick-file", { method: "POST" }),
};
