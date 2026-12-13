import { AlertCircle, RotateCcw } from "lucide-react";
import { BrandMark } from "./components/BrandMark";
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
      <div
        aria-busy="true"
        aria-label="Loading LearnHarness workspace"
        className="flex h-screen w-screen overflow-hidden bg-surface-1 text-fg"
      >
        {/* Layout-matched Sidebar Skeleton */}
        <aside className="flex w-[268px] shrink-0 flex-col border-r border-border-hairline bg-surface-0">
          <div className="flex h-13 items-center justify-between border-b border-border-hairline px-3.5">
            <BrandMark size={22} showWordmark />
            <div className="lh-skeleton h-6 w-6 rounded-md" />
          </div>
          <div className="space-y-2 border-b border-border-hairline p-3">
            <div className="lh-skeleton h-9 rounded-lg" />
            <div className="lh-skeleton h-8 rounded-lg" />
          </div>
          <div className="space-y-1 border-b border-border-hairline px-2.5 py-2.5">
            <div className="lh-skeleton h-8 rounded-lg" />
            <div className="lh-skeleton h-8 rounded-lg" />
            <div className="lh-skeleton h-8 rounded-lg" />
            <div className="lh-skeleton h-8 rounded-lg" />
          </div>
          <div className="flex-1 space-y-2 p-3">
            <div className="lh-skeleton h-8 rounded-lg" />
            <div className="lh-skeleton h-7 rounded-lg" />
            <div className="pt-1 space-y-1.5">
              <div className="lh-skeleton h-8 rounded-lg" />
              <div className="lh-skeleton h-8 rounded-lg" />
              <div className="lh-skeleton h-8 rounded-lg" />
              <div className="lh-skeleton h-8 w-4/5 rounded-lg" />
            </div>
          </div>
          <div className="flex h-11 items-center justify-between border-t border-border-hairline px-3">
            <div className="lh-skeleton h-4 w-24 rounded" />
            <div className="lh-skeleton h-6 w-16 rounded-md" />
          </div>
        </aside>

        {/* Layout-matched Workspace Skeleton */}
        <div className="flex min-w-0 flex-1 flex-col justify-between p-4">
          <div className="lh-skeleton h-12 rounded-xl" />
          <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center gap-3">
            <div className="lh-skeleton h-3 w-48 rounded-full" />
            <div className="lh-skeleton h-2.5 w-32 rounded-full" />
          </div>
          <div className="mx-auto w-full max-w-[680px]">
            <div className="lh-skeleton h-14 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (bootError || !graph || !settings || !renderSettings) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface-1 p-6 text-fg">
        <div className="lh-elevation-md w-full max-w-md rounded-2xl border border-danger/35 bg-surface-2 p-6">
          <BrandMark size={26} showWordmark subtitle="Adaptive Knowledge Studio" />

          <div className="my-4 border-t border-border-hairline" />

          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-danger"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-[15px] font-semibold text-fg">
                Unable to load LearnHarness workspace
              </h1>
              <p className="mt-1.5 rounded-lg border border-border-hairline bg-surface-0 px-3 py-2 font-mono text-[12px] leading-relaxed text-fg-muted">
                {bootError ?? "Unexpected empty bootstrap response from local API server."}
              </p>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => void loadBootstrap()}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-fg px-4 text-[13px] font-semibold text-surface-1 transition-[opacity,transform] duration-150 hover:opacity-92 active:translate-y-[0.5px]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Retry Connection</span>
            </button>
          </div>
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
        onSelectFlashcards={() => setWorkspace("flashcards")}
        onOpenDrawingPad={() => setDrawingPadOpen(true)}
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
