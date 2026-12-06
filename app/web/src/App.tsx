import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { CodeGraphModal } from "./components/CodeGraphModal";
import { CommandPalette } from "./components/CommandPalette";
import { DrawingPadModal } from "./components/DrawingPadModal";
import { FlashcardsWorkspace } from "./components/FlashcardsWorkspace";
import { GraphWorkspace } from "./components/GraphWorkspace";
import { PracticeWorkspace } from "./components/PracticeWorkspace";
import { SessionWorkspace } from "./components/SessionWorkspace";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar, type WorkspaceView } from "./components/Sidebar";
import { api } from "./lib/api";
import type {
  AgyModel,
  AgyUsageRow,
  AskQuestionVerdict,
  ChatSession,
  FlashcardItem,
  PromptsPayload,
  GraphPayload,
  GraphPositions,
  GraphProposition,
  JobItem,
  PracticeSet,
  QuizVerdict,
  RenderSettings,
  ThinkingLevel,
  UserSettings,
} from "./types/api";

function stripStreamingToolFences(raw: string): { text: string; hasToolBlock: boolean } {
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

export function App() {
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);

  const [chats, setChats] = useState<ChatSession[]>([]);
  const [practiceSets, setPracticeSets] = useState<PracticeSet[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [prompts, setPrompts] = useState<PromptsPayload | null>(null);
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

  // Apply live CSS variables when appearance settings change
  useEffect(() => {
    if (!settings) return;
    const root = document.documentElement;
    root.dataset.theme = settings.appearance.theme ?? "dark-editorial";
    root.style.setProperty("--lh-prose-size", `${settings.appearance.proseFontSize}px`);
    root.style.setProperty(
      "--lh-heading-weight",
      String(settings.appearance.mdRendering?.headingWeight ?? 900)
    );
  }, [settings]);

  // Subscribe to SSE /api/events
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
        }).catch(() => {});
      }
    };

    return () => {
      es.close();
    };
  }, []);

  // Global keyboard shortcuts: Ctrl+K (Palette), Ctrl+B (Sidebar)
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

  if (loading) {
    return (
      <div className="flex h-screen w-screen bg-surface-1 text-fg">
        <div className="w-[272px] shrink-0 border-r border-border-hairline bg-surface-0 p-4 space-y-3">
          <div className="lh-skeleton h-8 rounded-md" />
          <div className="lh-skeleton h-8 rounded-md" />
          <div className="lh-skeleton h-7 rounded-md" />
          <div className="mt-4 space-y-2">
            <div className="lh-skeleton h-8 rounded-md" />
            <div className="lh-skeleton h-8 rounded-md" />
            <div className="lh-skeleton h-8 rounded-md" />
          </div>
        </div>
        <div className="flex-1 p-6 space-y-4">
          <div className="lh-skeleton h-11 rounded-xl" />
          <div className="lh-skeleton h-[70vh] rounded-xl" />
        </div>
      </div>
    );
  }

  if (bootError || !graph || !settings || !renderSettings) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface-1 p-6 text-fg">
        <div className="max-w-md rounded-xl border border-danger/40 bg-surface-2 p-6">
          <div className="flex items-center gap-2.5 text-danger">
            <AlertCircle className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            <h1 className="text-[16px] font-semibold text-fg">
              Unable to load LearnHarness workspace
            </h1>
          </div>
          <p className="mt-2 text-[13px] text-fg-muted">
            {bootError ?? "Unexpected empty bootstrap response from local API server."}
          </p>
          <button
            type="button"
            onClick={() => void loadBootstrap()}
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3.5 text-[12.5px] font-semibold text-surface-1 hover:bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  const defaultStrong = settings.models.strong;
  const defaultModelId = defaultStrong?.model?.id || models[0]?.id || "gemini-4-neon-high";
  const defaultEffort = defaultStrong?.thinkingLevel || "medium";

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface-1 text-fg">
      <div aria-live="polite" className="visually-hidden">
        {liveAnnouncement}
      </div>

      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        workspace={workspace}
        activeChatId={activeChatId}
        activePracticeId={activePracticeId}
        chats={chats}
        practiceSets={practiceSets}
        runningChatIds={runningChatIds}
        jobs={jobs}
        agyReady={agyReady}
        usage={usage}
        onSelectGraph={() => setWorkspace("graph")}
        onNewTeaching={handleNewTeaching}
        onSelectChat={(cid) => {
          setActiveChatId(cid);
          setWorkspace("session");
        }}
        onRenameChat={(cid, title) => void handleRenameChat(cid, title)}
        onDeleteChat={(cid) => void handleDeleteChat(cid)}
        onSelectPractice={(setId) => {
          if (setId) setActivePracticeId(setId);
          setWorkspace("practice");
        }}
        dueFlashcardsCount={flashcards.filter((c) => c.isDue).length}
        onSelectFlashcards={() => setWorkspace("flashcards")}
        onOpenDrawingPad={() => setDrawingPadOpen(true)}
        onOpenCodeGraph={() => setCodegraphOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenPalette={() => setPaletteOpen(true)}
        onAbortJob={(jid) => void api.abortJob(jid)}
      />

      <main className="relative min-w-0 flex-1 overflow-hidden">
        {workspace === "session" && activeChat ? (
          <SessionWorkspace
            chat={activeChat}
            isRunning={runningChatIds.includes(activeChat.id)}
            streamingText={stripStreamingToolFences(streamingMap[activeChat.id] ?? "").text}
            streamingToolActive={stripStreamingToolFences(streamingMap[activeChat.id] ?? "").hasToolBlock}
            turnStage={turnStageMap[activeChat.id] ?? ""}
            turnError={turnErrorMap[activeChat.id] ?? null}
            models={models}
            compactionThreshold={settings.compaction.thresholdTokens}
            sessionNameSerif={settings.appearance.sessionNameSerif}
            attachedRepoPath={attachedRepoPath}
            codegraphContext={codegraphContext}
            onDetachRepo={() => {
              setAttachedRepoPath("");
              setCodegraphContext("");
            }}
            onDismissError={() =>
              setTurnErrorMap((prev) => {
                const next = { ...prev };
                delete next[activeChat.id];
                return next;
              })
            }
            onRenameChat={(title) => handleRenameChat(activeChat.id, title)}
            onUpdateChatSettings={async (mid, eff) => {
              const { chat } = await api.patchChat(activeChat.id, {
                modelId: mid,
                effort: eff,
              });
              setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
            }}
            onSendMessage={async (text) => {
              await api.sendMessage(activeChat.id, {
                text,
                codegraphContext: codegraphContext || undefined,
              });
            }}
            onSubmitAnswer={async (toolCallId: string, verdict: QuizVerdict | AskQuestionVerdict) => {
              const { chat } = await api.submitAnswer(activeChat.id, {
                toolCallId,
                verdict,
              });
              setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
            }}
            onRetryTurn={async () => {
              setTurnErrorMap((prev) => {
                const next = { ...prev };
                delete next[activeChat.id];
                return next;
              });
              await api.retryTurn(activeChat.id);
            }}
            onAbortTurn={async () => {
              await api.abortTurn(activeChat.id);
            }}
            onExtractChat={async () => {
              await api.extractChat(activeChat.id);
            }}
            onOpenCodeGraph={() => setCodegraphOpen(true)}
            onOpenDrawingPad={() => setDrawingPadOpen(true)}
            onSendSideQuestion={async (question, citedText) => {
              const { chat } = await api.sideChat(activeChat.id, { question, citedText });
              setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
            }}
          />
        ) : workspace === "flashcards" ? (
          <FlashcardsWorkspace
            cards={flashcards}
            onGenerateFromGraph={async () => {
              const res = await api.generateFlashcards(12);
              setFlashcards(res.cards);
            }}
            onCreateCard={async (payload) => {
              const { card } = await api.createFlashcard(payload);
              setFlashcards((prev) => [card, ...prev]);
            }}
            onReviewCard={async (cardId, rating) => {
              const { card } = await api.reviewFlashcard(cardId, rating);
              setFlashcards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
            }}
            onUndoCard={async (cardId) => {
              const res = await api.undoFlashcardReview(cardId);
              setFlashcards((prev) => prev.map((c) => (c.id === cardId ? res.card : c)));
            }}
            onUpdateCard={async (cardId, payload) => {
              const res = await api.updateFlashcard(cardId, payload);
              setFlashcards((prev) => prev.map((c) => (c.id === cardId ? res.card : c)));
            }}
            onDeleteCard={async (cardId) => {
              await api.deleteFlashcard(cardId);
              setFlashcards((prev) => prev.filter((c) => c.id !== cardId));
            }}
          />
        ) : workspace === "practice" ? (
          <PracticeWorkspace
            practiceSets={practiceSets}
            activeSetId={activePracticeId}
            clusters={graph.view.clusters}
            allPropositions={allPropositions}
            onSelectSet={(id) => setActivePracticeId(id)}
            onGenerateSet={handlePracticeFromNodes}
            onGradeProblem={handleGradeProblem}
          />
        ) : (
          <GraphWorkspace
            view={graph.view}
            positions={graph.positions}
            renderSettings={renderSettings}
            sourceTitles={graph.sourceTitles}
            agyReady={agyReady}
            models={models}
            defaultModelId={defaultModelId}
            defaultEffort={defaultEffort}
            attachedRepoPath={attachedRepoPath}
            codegraphContext={codegraphContext}
            composerInputRef={graphComposerRef}
            onDetachRepo={() => {
              setAttachedRepoPath("");
              setCodegraphContext("");
            }}
            onSavePositions={handleSavePositions}
            onRelayout={handleRelayout}
            onDeleteTarget={handleDeleteGraphTarget}
            onImportNotes={handleImportNotes}
            onCreateSession={handleCreateSession}
            onPracticeFromNodes={handlePracticeFromNodes}
            onOpenChat={(cid) => {
              setActiveChatId(cid);
              setWorkspace("session");
            }}
            onOpenCodeGraph={() => setCodegraphOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onExportObsidian={async () => {
              const bundle = await api.exportGraphMarkdown();
              const blob = new Blob([bundle.moc], { type: "text/markdown;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "_MOC_LearnHarness.md";
              a.click();
              URL.revokeObjectURL(url);
              setLiveAnnouncement(`Exported ${bundle.nodeCount} nodes to Obsidian Markdown.`);
            }}
            onPickFileFallback={async () => {
              try {
                const res = await api.pickFile();
                if (!res.unsupported && !res.error && !res.cancelled) {
                  if (res.path && /\.(pdf|tex|rst|adoc)$/i.test(res.path)) {
                    const ex = await api.extractNotesFile(res.path, true);
                    setLiveAnnouncement(`Extracted ${ex.count} file(s) into Knowledge Graph.`);
                    return { name: res.name || res.path, text: "" };
                  }
                  if (res.text && res.name) {
                    return { name: res.name, text: res.text };
                  }
                }
              } catch {
                // fall back to browser <input type="file">
              }
              return null;
            }}
          />
        )}
      </main>

      <CodeGraphModal
        open={codegraphOpen}
        initialRepoPath={attachedRepoPath || settings.agent.codegraph.defaultRepo || ""}
        onClose={() => setCodegraphOpen(false)}
        onAttachForTeaching={(repo, ctx) => {
          setAttachedRepoPath(repo);
          setCodegraphContext(ctx);
          if (workspace === "session" && activeChat) {
            void api.patchChat(activeChat.id, { repoPath: repo }).then(({ chat }) => {
              setChats((prev) => prev.map((c) => (c.id === chat.id ? chat : c)));
            });
          } else {
            handleNewTeaching();
          }
        }}
        onExtractToGraph={async (title, text) => {
          await api.importGraphText({ title, text, kind: "codegraph-import" });
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        renderSettings={renderSettings}
        models={models}
        usage={usage}
        agyReady={agyReady}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        prompts={prompts}
        onSavePrompts={async (overrides) => {
          const next = await api.putPrompts(overrides);
          setPrompts(next);
        }}
        onResetPrompts={async () => {
          const next = await api.resetPrompts();
          setPrompts(next);
        }}
        onRefreshAgy={async () => {
          const res = await api.refreshAgy();
          setModels(res.models);
          setUsage(res.usage);
          setAgyReady(res.ok);
        }}
      />

      <DrawingPadModal open={drawingPadOpen} onClose={() => setDrawingPadOpen(false)} />

      <CommandPalette
        open={paletteOpen}
        chats={chats}
        nodes={allPropositions}
        onClose={() => setPaletteOpen(false)}
        onSelectGraph={() => setWorkspace("graph")}
        onNewTeaching={handleNewTeaching}
        onSelectPractice={() => setWorkspace("practice")}
        onOpenCodeGraph={() => setCodegraphOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onSelectChat={(cid) => {
          setActiveChatId(cid);
          setWorkspace("session");
        }}
        onExploreNode={(prop) => {
          void handleCreateSession(
            `Explore ${prop.name}: ${prop.statement}`,
            defaultModelId,
            defaultEffort
          );
        }}
      />
    </div>
  );
}

export default App;
