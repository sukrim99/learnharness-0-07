import { AlertCircle, RotateCcw } from "lucide-react";
import { CodeGraphModal } from "./components/CodeGraphModal";
import { CommandPalette } from "./components/CommandPalette";
import { DrawingPadModal } from "./components/DrawingPadModal";
import { FlashcardsWorkspace } from "./components/FlashcardsWorkspace";
import { GraphWorkspace } from "./components/GraphWorkspace";
import { PracticeWorkspace } from "./components/PracticeWorkspace";
import { SessionWorkspace } from "./components/SessionWorkspace";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { stripStreamingToolFences, useLearnHarnessApp } from "./hooks/useLearnHarnessApp";
import { api } from "./lib/api";

export function App() {
  const {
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
  } = useLearnHarnessApp();

  if (loading) {
    return (
      <div className="flex h-screen w-screen bg-surface-1 text-fg">
        <div className="w-[272px] shrink-0 space-y-3 border-r border-border-hairline bg-surface-0 p-4">
          <div className="lh-skeleton h-8 rounded-md" />
          <div className="lh-skeleton h-8 rounded-md" />
          <div className="lh-skeleton h-7 rounded-md" />
          <div className="mt-4 space-y-2">
            <div className="lh-skeleton h-8 rounded-md" />
            <div className="lh-skeleton h-8 rounded-md" />
            <div className="lh-skeleton h-8 rounded-md" />
          </div>
        </div>
        <div className="flex-1 space-y-4 p-6">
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
            transcriptWidth={settings.appearance.transcriptWidth ?? "standard"}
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
            onUpdateChatSettings={(mid, eff) => handleUpdateChatSettings(activeChat.id, mid, eff)}
            onSendMessage={(text) =>
              handleSendMessage(activeChat.id, text, codegraphContext || undefined)
            }
            onSubmitAnswer={(toolCallId, verdict) =>
              handleSubmitAnswer(activeChat.id, toolCallId, verdict)
            }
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
            onSendSideQuestion={(question, citedText) =>
              handleSendSideQuestion(activeChat.id, question, citedText)
            }
            learnerProfile={learnerProfile}
            onPatchLearnerProfile={handlePatchLearnerProfile}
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
        learnerProfile={learnerProfile}
        onPatchLearnerProfile={handlePatchLearnerProfile}
        onResetLearnerProfile={handleResetLearnerProfile}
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
