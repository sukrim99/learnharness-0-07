import type {
  AgyModel,
  AgyUsageRow,
  AskQuestionVerdict,
  BootstrapPayload,
  ChatSession,
  CodeGraphExploreResponse,
  CodeGraphStatusResponse,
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
    payload: { title?: string; modelId?: string; effort?: string; repoPath?: string }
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
  getGraph: () => requestJson<GraphPayload>("/api/graph"),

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
