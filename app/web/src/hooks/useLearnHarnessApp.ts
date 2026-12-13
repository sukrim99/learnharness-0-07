import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";
import type { WorkspaceView } from "../components/Sidebar";
import type {
  AdaptivePreset,
  AgyModel,
  AgyUsageRow,
  AskQuestionVerdict,
  ChatSession,
  FlashcardItem,
  GraphPayload,
  GraphPositions,
  GraphProposition,
  JobItem,
  LearnerProfile,
  LearnerProfileDimensions,
  MicroFeedbackType,
  PracticeSet,
  PromptsPayload,
  QuizVerdict,
  RenderSettings,
  ThinkingLevel,
  UserSettings,
} from "../types/api";

export function stripStreamingToolFences(raw: string): { text: string; hasToolBlock: boolean } {
  let hasToolBlock = false;
  let cleaned = raw.replace(/```lh-tool[\s\S]*?```/g, () => {
    hasToolBlock = true;
    return "";
  });
  const openIdx = cleaned.lastIndexOf("```lh-tool");
  if (openIdx !== -1) {
    hasToolBlock = true;
    cleaned = cleaned.slice(0, openIdx);
  }
  return { text: cleaned.replace(/\n{3,}/g, "\n\n").trim(), hasToolBlock };
}

export function useLearnHarnessApp() {
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [chats, setChats] = useState<ChatSession[]>([]);
  const [practiceSets, setPracticeSets] = useState<PracticeSet[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [prompts, setPrompts] = useState<PromptsPayload | null>(null);
  const [learnerProfile, setLearnerProfile] = useState<LearnerProfile | null>(null);
  const [drawingPadOpen, setDrawingPadOpen] = useState(false);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [renderSettings, setRenderSettings] = useState<RenderSettings | null>(null);
  const [models, setModels] = useState<AgyModel[]>([]);
  const [usage, setUsage] = useState<AgyUsageRow[]>([]);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [agyReady, setAgyReady] = useState(false);

  const [runningChatIds, setRunningChatIds] = useState<string[]>([]);
  const [streamingMap, setStreamingMap] = useState<Record<string, string>>({});
  const [turnErrorMap, setTurnErrorMap] = useState<Record<string, string>>({});
  const [turnStageMap, setTurnStageMap] = useState<Record<string, string>>({});

  const [workspace, setWorkspace] = useState<WorkspaceView>("graph");
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activePracticeId, setActivePracticeId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [attachedRepoPath, setAttachedRepoPath] = useState("");
  const [codegraphContext, setCodegraphContext] = useState("");

  const [codegraphOpen, setCodegraphOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const graphComposerRef = useRef<HTMLTextAreaElement>(null);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setBootError(null);
    try {
      const data = await api.bootstrap();
      setChats(data.chats);
      setPracticeSets(data.practiceSets);
      setFlashcards(data.flashcards ?? []);
      setPrompts(data.prompts ?? null);
      setLearnerProfile(data.learnerProfile ?? null);
      setGraph(data.graph);
      setSettings(data.settings);
      setRenderSettings(data.renderSettings);
      setModels(data.models);
      setUsage(data.usage);
      setJobs(data.jobs);
      setAgyReady(data.agyReady);
      setRunningChatIds(data.runningChatIds);
      if (data.practiceSets.length > 0) {
        setActivePracticeId((cur) => cur ?? data.practiceSets[0].id);
      }
      const defRepo = data.settings.agent?.codegraph?.defaultRepo ?? "";
      if (defRepo) {
        setAttachedRepoPath((cur) => cur || defRepo);
      }
    } catch (err) {
      setBootError(err instanceof Error ? err.message : "Failed to connect to LearnHarness API");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    if (!settings) return;
    const root = document.documentElement;
    root.dataset.theme = settings.appearance.theme ?? "dark-editorial";
    root.style.setProperty("--lh-prose-size", `${settings.appearance.proseFontSize}px`);
    root.style.setProperty(
      "--lh-heading-weight",
      String(settings.appearance.mdRendering?.headingWeight ?? 900)
    );
    const ff = settings.appearance.fontFamily;
    const proseFont =
      ff === "serif"
        ? "var(--font-serif)"
        : ff === "system"
          ? 'system-ui, "Segoe UI", sans-serif'
          : ff && ff.trim()
            ? ff
            : "var(--font-sans)";
    root.style.setProperty("--lh-prose-font", proseFont);
  }, [settings]);

  useEffect(() => {
    const es = new EventSource("/api/events");
    const parseData = (e: MessageEvent): Record<string, unknown> => {
      try {
        return JSON.parse(e.data) as Record<string, unknown>;
      } catch {
        return {};
      }
    };

    es.addEventListener("stream_delta", (e) => {
      const data = parseData(e as MessageEvent);
      const cid = String(data.chatId ?? "");
      const delta = String(data.delta ?? "");
      if (!cid || !delta) return;
      setStreamingMap((prev) => ({
        ...prev,
        [cid]: (prev[cid] ?? "") + delta,
      }));
    });

    es.addEventListener("turn_started", (e) => {
      const data = parseData(e as MessageEvent);
      const cid = String(data.chatId ?? "");
      if (!cid) return;
      setRunningChatIds((prev) => (prev.includes(cid) ? prev : [...prev, cid]));
      setStreamingMap((prev) => ({ ...prev, [cid]: "" }));
      setTurnErrorMap((prev) => {
        const next = { ...prev };
        delete next[cid];
        return next;
      });
    });

    es.addEventListener("turn_finished", (e) => {
      const data = parseData(e as MessageEvent);
      const cid = String(data.chatId ?? "");
      if (!cid) return;
      setRunningChatIds((prev) => prev.filter((id) => id !== cid));
      setStreamingMap((prev) => {
        const next = { ...prev };
        delete next[cid];
        return next;
      });
      setTurnStageMap((prev) => {
        const next = { ...prev };
        delete next[cid];
        return next;
      });
      setLiveAnnouncement("Response complete.");
    });

    es.addEventListener("turn_error", (e) => {
      const data = parseData(e as MessageEvent);
      const cid = String(data.chatId ?? "");
      const err = String(data.error ?? "Turn failed.");
      if (!cid) return;
      setTurnErrorMap((prev) => ({ ...prev, [cid]: err }));
    });

    es.addEventListener("chat_updated", (e) => {
      const data = parseData(e as MessageEvent);
      const cid = String(data.chatId ?? "");
      if (!cid) return;
      if (data.deleted) {
        setChats((prev) => prev.filter((c) => c.id !== cid));
        setActiveChatId((cur) => {
          if (cur === cid) {
            setWorkspace("graph");
            return null;
          }
          return cur;
        });
        return;
      }
      void api.getChat(cid).then(({ chat, isRunning }) => {
        setChats((prev) => {
          const exists = prev.some((c) => c.id === chat.id);
          const next = exists
            ? prev.map((c) => (c.id === chat.id ? chat : c))
            : [chat, ...prev];
          return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        });
        setRunningChatIds((prev) =>
          isRunning
            ? prev.includes(cid)
              ? prev
              : [...prev, cid]
            : prev.filter((id) => id !== cid)
        );
      });
    });

    es.addEventListener("graph_updated", () => {
      void api.getGraph().then((g) => {
        setGraph(g);
        setRenderSettings(g.renderSettings);
        setLiveAnnouncement("Knowledge graph updated.");
      });
    });

    es.addEventListener("practice_updated", (e) => {
      const data = parseData(e as MessageEvent);
      const pset = data.practiceSet as PracticeSet | undefined;
      if (pset && pset.id) {
        setPracticeSets((prev) => {
          const exists = prev.some((p) => p.id === pset.id);
          return exists ? prev.map((p) => (p.id === pset.id ? pset : p)) : [pset, ...prev];
        });
        setActivePracticeId(pset.id);
        setLiveAnnouncement(`Practice set ${pset.title} ready.`);
      } else {
        void api.getPractice().then(({ practiceSets: sets }) => {
          setPracticeSets(sets);
        });
      }
    });

    es.addEventListener("jobs_changed", (e) => {
      const data = parseData(e as MessageEvent);
      if (Array.isArray(data.jobs)) {
        setJobs(data.jobs as JobItem[]);
      }
    });

    es.addEventListener("turn_status", (e) => {
      const data = parseData(e as MessageEvent);
      const cid = typeof data.chatId === "string" ? data.chatId : "";
      const stage = typeof data.stage === "string" ? data.stage : "";
      if (cid && stage) {
        setTurnStageMap((prev) => ({ ...prev, [cid]: stage }));
      }
    });

    es.addEventListener("agy_refreshed", (e) => {
      const data = parseData(e as MessageEvent);
      if (Array.isArray(data.models)) setModels(data.models as AgyModel[]);
      if (Array.isArray(data.usage)) setUsage(data.usage as AgyUsageRow[]);
      if (typeof data.ok === "boolean") setAgyReady(data.ok);
    });

    es.addEventListener("learner_profile_updated", (e) => {
      const data = parseData(e as MessageEvent);
      if (data.profile && typeof data.profile === "object") {
        setLearnerProfile(data.profile as LearnerProfile);
      } else {
        void api.getLearnerProfile().then(({ profile }) => {
          setLearnerProfile(profile);
        }).catch(() => {});
      }
    });

    let hadSseError = false;
    es.onerror = () => {
      hadSseError = true;
    };
    es.onopen = () => {
      if (hadSseError) {
        hadSseError = false;
        void api.bootstrap().then((b) => {
          setChats(b.chats);
          setGraph(b.graph);
          setJobs(b.jobs);
          setFlashcards(b.flashcards ?? []);
          setLearnerProfile(b.learnerProfile ?? null);
          setModels(b.models);
          setUsage(b.usage);
          setAgyReady(b.agyReady);
          setRunningChatIds(b.runningChatIds);
        }).catch(() => {});
      }
    };

    return () => {
      es.close();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId]
  );

  const allPropositions = useMemo<GraphProposition[]>(() => {
    if (!graph) return [];
    return graph.view.nodes
      .filter((n) => !n.isImp && n.node)
      .map((n) => n.node!);
  }, [graph]);

  const handleNewTeaching = useCallback(() => {
    setWorkspace("graph");
    window.setTimeout(() => {
      graphComposerRef.current?.focus();
    }, 30);
  }, []);

  const handleCreateSession = useCallback(
    async (topic: string, modelId?: string, effort?: ThinkingLevel) => {
      const { chat } = await api.createChat({
        topic,
        modelId,
        effort,
        repoPath: attachedRepoPath || undefined,
        codegraphContext: codegraphContext || undefined,
      });
      setChats((prev) => [chat, ...prev.filter((c) => c.id !== chat.id)]);
      setRunningChatIds((prev) => (prev.includes(chat.id) ? prev : [...prev, chat.id]));
      setTurnStageMap((prev) => ({ ...prev, [chat.id]: "probing" }));
      setActiveChatId(chat.id);
      setWorkspace("session");
    },
    [attachedRepoPath, codegraphContext]
  );

  const handleRenameChat = useCallback(async (chatId: string, title: string) => {
    const { chat } = await api.patchChat(chatId, { title });
    setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
  }, []);

  const handleDeleteChat = useCallback(async (chatId: string) => {
    await api.deleteChat(chatId);
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    setActiveChatId((cur) => {
      if (cur === chatId) {
        setWorkspace("graph");
        return null;
      }
      return cur;
    });
  }, []);

  const handleSavePositions = useCallback((positions: GraphPositions) => {
    setGraph((prev) => (prev ? { ...prev, positions } : prev));
    void api.saveGraphPositions(positions);
  }, []);

  const handleRelayout = useCallback(async () => {
    const res = await api.relayoutGraph();
    setGraph((prev) => (prev ? { ...prev, positions: res.positions, view: res.view } : prev));
  }, []);

  const handleDeleteGraphTarget = useCallback(async (targetId: string) => {
    await api.deleteGraphTarget(targetId);
    const next = await api.getGraph();
    setGraph(next);
  }, []);

  const handleImportNotes = useCallback(async (title: string, text: string) => {
    await api.importGraphText({ title, text, kind: "notes-import" });
    setLiveAnnouncement(`Started importing notes: ${title}`);
  }, []);

  const handlePracticeFromNodes = useCallback(
    async (title: string, propositions: Array<{ id?: string; name: string; statement: string }>) => {
      await api.generatePractice({ title, propositions });
      setWorkspace("practice");
    },
    []
  );

  const handleGradeProblem = useCallback(
    async (setId: string, problemId: string, answer: string) => {
      const { practiceSet } = await api.gradePractice(setId, { problemId, answer });
      setPracticeSets((prev) =>
        prev.map((ps) => (ps.id === practiceSet.id ? practiceSet : ps))
      );
      setActivePracticeId(practiceSet.id);
    },
    []
  );

  const handleSaveSettings = useCallback(
    async (nextSettings: UserSettings, nextRender: RenderSettings) => {
      const res = await api.putSettings({
        settings: nextSettings,
        renderSettings: nextRender,
      });
      setSettings(res.settings);
      setRenderSettings(res.renderSettings);
      setGraph((prev) => (prev ? { ...prev, renderSettings: res.renderSettings } : prev));
    },
    []
  );

  const handlePatchLearnerProfile = useCallback(
    async (payload: {
      chatId?: string;
      preset?: AdaptivePreset;
      microFeedback?: MicroFeedbackType;
      autoAdapt?: boolean;
      dimensions?: Partial<LearnerProfileDimensions>;
      explicitOverrides?: Record<string, unknown>;
    }) => {
      const res = await api.patchLearnerProfile(payload);
      setLearnerProfile(res.profile);
      if (res.chat) {
        setChats((prev) => prev.map((c) => (c.id === res.chat!.id ? res.chat! : c)));
      }
    },
    []
  );

  const handleResetLearnerProfile = useCallback(async () => {
    const res = await api.resetLearnerProfile();
    setLearnerProfile(res.profile);
  }, []);

  const handleUpdateChatSettings = useCallback(async (chatId: string, modelId: string, effort: ThinkingLevel) => {
    const { chat } = await api.patchChat(chatId, { modelId, effort });
    setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
  }, []);

  const handleSendMessage = useCallback(
    async (chatId: string, text: string, codegraphCtx?: string) => {
      setRunningChatIds((prev) => (prev.includes(chatId) ? prev : [...prev, chatId]));
      setTurnStageMap((prev) => ({ ...prev, [chatId]: "thinking" }));
      setTurnErrorMap((prev) => {
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
      setStreamingMap((prev) => ({ ...prev, [chatId]: "" }));
      try {
        await api.sendMessage(chatId, {
          text,
          codegraphContext: codegraphCtx || undefined,
        });
      } catch (err) {
        setRunningChatIds((prev) => prev.filter((id) => id !== chatId));
        setTurnStageMap((prev) => {
          const next = { ...prev };
          delete next[chatId];
          return next;
        });
        setTurnErrorMap((prev) => ({
          ...prev,
          [chatId]: err instanceof Error ? err.message : "Failed to send message.",
        }));
        throw err;
      }
    },
    []
  );

  const handleSubmitAnswer = useCallback(
    async (chatId: string, toolCallId: string, verdict: QuizVerdict | AskQuestionVerdict) => {
      setRunningChatIds((prev) => (prev.includes(chatId) ? prev : [...prev, chatId]));
      setTurnStageMap((prev) => ({ ...prev, [chatId]: "evaluating" }));
      setTurnErrorMap((prev) => {
        const next = { ...prev };
        delete next[chatId];
        return next;
      });
      setStreamingMap((prev) => ({ ...prev, [chatId]: "" }));
      try {
        const { chat } = await api.submitAnswer(chatId, { toolCallId, verdict });
        setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
      } catch (err) {
        setRunningChatIds((prev) => prev.filter((id) => id !== chatId));
        setTurnStageMap((prev) => {
          const next = { ...prev };
          delete next[chatId];
          return next;
        });
        setTurnErrorMap((prev) => ({
          ...prev,
          [chatId]: err instanceof Error ? err.message : "Failed to submit answer.",
        }));
        throw err;
      }
    },
    []
  );

  const handleSendSideQuestion = useCallback(
    async (chatId: string, question: string, citedText?: string) => {
      const { chat } = await api.sideChat(chatId, { question, citedText });
      setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
    },
    []
  );

  return {
    loading,
    bootError,
    loadBootstrap,
    chats,
    setChats,
    practiceSets,
    flashcards,
    setFlashcards,
    prompts,
    setPrompts,
    learnerProfile,
    drawingPadOpen,
    setDrawingPadOpen,
    graph,
    settings,
    renderSettings,
    models,
    setModels,
    usage,
    setUsage,
    jobs,
    agyReady,
    setAgyReady,
    runningChatIds,
    streamingMap,
    turnErrorMap,
    setTurnErrorMap,
    turnStageMap,
    workspace,
    setWorkspace,
    activeChatId,
    setActiveChatId,
    activePracticeId,
    setActivePracticeId,
    sidebarCollapsed,
    setSidebarCollapsed,
    attachedRepoPath,
    setAttachedRepoPath,
    codegraphContext,
    setCodegraphContext,
    codegraphOpen,
    setCodegraphOpen,
    settingsOpen,
    setSettingsOpen,
    paletteOpen,
    setPaletteOpen,
    liveAnnouncement,
    setLiveAnnouncement,
    graphComposerRef,
    activeChat,
    allPropositions,
    handleNewTeaching,
    handleCreateSession,
    handleRenameChat,
    handleDeleteChat,
    handleSavePositions,
    handleRelayout,
    handleDeleteGraphTarget,
    handleImportNotes,
    handlePracticeFromNodes,
    handleGradeProblem,
    handleSaveSettings,
    handlePatchLearnerProfile,
    handleResetLearnerProfile,
    handleUpdateChatSettings,
    handleSendMessage,
    handleSubmitAnswer,
    handleSendSideQuestion,
  };
}
