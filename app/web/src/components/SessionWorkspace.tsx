import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  GitBranch,
  MessageSquarePlus,
  PenTool,
  Loader2,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import {
  availableEffortsForModel,
  formatTokensExact,
  phaseAt3,
  resolveEffortModelChange,
  resolveModelEffortChange,
} from "../lib/domain";
import { cn } from "../lib/utils";
import type {
  AdaptivePreset,
  AgyModel,
  AskQuestionVerdict,
  ChatSession,
  LearnerProfile,
  MessagePart,
  MicroFeedbackType,
  Phase,
  QuizVerdict,
  ThinkingLevel,
} from "../types/api";
import { PlanTreeSvg } from "./PlanTreeSvg";
import { ProseMarkdown } from "./ProseMarkdown";
import { QuizCard } from "./QuizCard";

interface SessionWorkspaceProps {
  chat: ChatSession;
  isRunning: boolean;
  streamingText: string;
  streamingToolActive?: boolean;
  turnStage?: string;
  turnError: string | null;
  models: AgyModel[];
  compactionThreshold: number;
  sessionNameSerif: boolean;
  transcriptWidth?: "narrow" | "standard" | "wide";
  attachedRepoPath: string;
  codegraphContext: string;
  onDetachRepo: () => void;
  onDismissError: () => void;
  onRenameChat: (title: string) => Promise<void>;
  onUpdateChatSettings: (modelId: string, effort: ThinkingLevel) => Promise<void>;
  onSendMessage: (text: string) => Promise<void>;
  onSubmitAnswer: (toolCallId: string, verdict: QuizVerdict | AskQuestionVerdict) => Promise<void>;
  onRetryTurn: () => Promise<void>;
  onAbortTurn: () => Promise<void>;
  onExtractChat: () => Promise<void>;
  onOpenCodeGraph: () => void;
  onOpenDrawingPad?: () => void;
  onSendSideQuestion?: (question: string, citedText?: string) => Promise<void>;
  learnerProfile?: LearnerProfile | null;
  onPatchLearnerProfile?: (payload: {
    chatId?: string;
    preset?: AdaptivePreset;
    microFeedback?: MicroFeedbackType;
  }) => Promise<void>;
}

const PHASES: Array<{ id: Phase; label: string }> = [
  { id: "probe", label: "Probe" },
  { id: "plan", label: "Plan" },
  { id: "teach", label: "Teach" },
];

const TONE_PRESETS: Array<{ id: AdaptivePreset; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "casual", label: "Lebih santai" },
  { id: "formal", label: "Lebih formal" },
  { id: "concise", label: "Lebih ringkas" },
  { id: "slow", label: "Lebih pelan" },
  { id: "technical", label: "Lebih teknis" },
];

const MICRO_FEEDBACK_CHIPS: Array<{ id: MicroFeedbackType; label: string }> = [
  { id: "just_right", label: "Pas" },
  { id: "too_complex", label: "Terlalu rumit" },
  { id: "too_long", label: "Kepanjangan" },
  { id: "faster", label: "Lebih cepat" },
];

function CodeGraphToolDisclosure({ part }: { part: MessagePart }) {
  const [open, setOpen] = useState(false);
  const inp = part.input ?? {};
  const out = part.output ?? {};
  const query = typeof inp.query === "string" ? inp.query : "repository";
  const outputText = typeof out.output === "string" ? out.output : "";
  const files = Array.isArray(out.files) ? out.files.map(String) : [];

  return (
    <div className="my-2.5 rounded-lg border border-border-hairline bg-surface-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[12px] transition-colors hover:bg-surface-3/60"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Code2 className="h-3.5 w-3.5 shrink-0 text-amber" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-medium text-fg">CodeGraph explore</span>
          <span className="truncate font-mono text-[11.5px] text-fg-muted">{query}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {files.length > 0 ? (
            <span className="font-mono text-[11px] text-fg-muted tabular-nums">
              {files.length} files
            </span>
          ) : null}
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
          )}
        </span>
      </button>
      {open ? (
        <div className="border-t border-border-hairline bg-surface-0 p-3">
          {files.length > 0 ? (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {files.slice(0, 8).map((f) => (
                <span
                  key={f}
                  className="rounded border border-border-hairline bg-surface-2 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted"
                >
                  {f}
                </span>
              ))}
            </div>
          ) : null}
          <pre className="max-h-60 overflow-auto font-mono text-[11.5px] leading-relaxed text-fg whitespace-pre-wrap">
            {outputText || "No code snippet captured."}
          </pre>
        </div>
      ) : null}
    </div>
  );
}

export function SessionWorkspace({
  chat,
  isRunning,
  streamingText,
  streamingToolActive = false,
  turnStage = "",
  turnError,
  models,
  compactionThreshold,
  sessionNameSerif,
  transcriptWidth = "standard",
  attachedRepoPath,
  codegraphContext,
  onDetachRepo,
  onDismissError,
  onRenameChat,
  onUpdateChatSettings,
  onSendMessage,
  onSubmitAnswer,
  onRetryTurn,
  onAbortTurn,
  onExtractChat,
  onOpenCodeGraph,
  onOpenDrawingPad,
  onSendSideQuestion,
  learnerProfile,
  onPatchLearnerProfile,
}: SessionWorkspaceProps) {
  const [planOpen, setPlanOpen] = useState(true);
  const [sideOpen, setSideOpen] = useState(false);
  const [sideInput, setSideInput] = useState("");
  const [sideCite, setSideCite] = useState("");
  const [sideBusy, setSideBusy] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(chat.title);
  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [toneOpen, setToneOpen] = useState(false);
  const [toneBusy, setToneBusy] = useState(false);

  const streamEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const tonePopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toneOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (tonePopoverRef.current && !tonePopoverRef.current.contains(e.target as Node)) {
        setToneOpen(false);
      }
    };
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setToneOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [toneOpen]);

  useEffect(() => {
    setTitleDraft(chat.title);
    setEditingTitle(false);
  }, [chat.id, chat.title]);

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    streamEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.messages.length, streamingText, isRunning]);

  const currentPhase = useMemo(
    () => chat.derivedPhase ?? phaseAt3(chat.messages),
    [chat.derivedPhase, chat.messages]
  );
  const phaseIdx = PHASES.findIndex((p) => p.id === currentPhase);

  const latestAssistantMsgId = useMemo(() => {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      if (chat.messages[i]?.role === "assistant") {
        return chat.messages[i].id;
      }
    }
    return null;
  }, [chat.messages]);

  const activeModelId = chat.settings?.model?.id || models[0]?.id || "gemini-4-neon-high";
  const activeEffort: ThinkingLevel = chat.settings?.thinkingLevel || "medium";
  const availableEfforts = useMemo(
    () => availableEffortsForModel(activeModelId, models),
    [activeModelId, models]
  );
  const displayedEffort =
    availableEfforts.length === 0
      ? "auto"
      : availableEfforts.includes(activeEffort)
        ? activeEffort
        : availableEfforts[0];
  const widthClass =
    transcriptWidth === "narrow"
      ? "max-w-[60ch]"
      : transcriptWidth === "wide"
        ? "max-w-[78ch]"
        : "max-w-[68ch]";
  const effectiveRepo = attachedRepoPath || chat.repoPath || "";

  const totalTokens =
    (chat.usage?.inputTokens ?? 0) + (chat.usage?.outputTokens ?? 0);
  const contextTokens = chat.usage?.contextTokens ?? totalTokens;
  const bgTokens = chat.usage?.backgroundTokens ?? 0;
  const tokenBreakdownTitle = `Context window: ${formatTokensExact(contextTokens)} / ${formatTokensExact(compactionThreshold)} tok | Cumulative in: ${formatTokensExact(chat.usage?.inputTokens ?? 0)}, out: ${formatTokensExact(chat.usage?.outputTokens ?? 0)}${bgTokens > 0 ? `, background: ${formatTokensExact(bgTokens)}` : ""}`;

  // Determine the latest pending quiz/question toolCallId for [1]-[9] shortcuts
  const latestPendingToolId = useMemo(() => {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const parts = chat.messages[i]?.parts ?? [];
      for (let j = parts.length - 1; j >= 0; j--) {
        const p = parts[j];
        if (
          (p.type === "tool-quiz" || p.type === "tool-ask_user_question") &&
          p.state !== "output-available" &&
          p.toolCallId
        ) {
          return p.toolCallId;
        }
      }
    }
    return null;
  }, [chat.messages]);

  const latestAnsweredToolId = useMemo(() => {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      const parts = chat.messages[i]?.parts ?? [];
      for (let j = parts.length - 1; j >= 0; j--) {
        const p = parts[j];
        if (
          (p.type === "tool-quiz" || p.type === "tool-ask_user_question") &&
          p.state === "output-available" &&
          p.toolCallId
        ) {
          return p.toolCallId;
        }
      }
    }
    return null;
  }, [chat.messages]);

  const handleSend = async () => {
    const clean = composerText.trim();
    if (!clean || isRunning || sending) return;
    setSending(true);
    setComposerText("");
    try {
      await onSendMessage(clean);
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const placeholderText = isRunning
    ? "Teacher is responding…"
    : currentPhase === "probe"
      ? "Reply to the Prober…"
      : currentPhase === "plan"
        ? "Confirm the plan or ask to adjust…"
        : "Ask a follow-up question or request the next step…";

  return (
    <div className="flex h-full min-w-0 flex-1 overflow-hidden bg-surface-1">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Sticky Glass Header */}
        <header className="lh-glass z-10 flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border-hairline px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {editingTitle ? (
              <input
                ref={titleInputRef}
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                aria-label="Edit session title"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const trimmed = titleDraft.trim();
                    if (trimmed && trimmed !== chat.title) {
                      void onRenameChat(trimmed);
                    }
                    setEditingTitle(false);
                  } else if (e.key === "Escape") {
                    setTitleDraft(chat.title);
                    setEditingTitle(false);
                  }
                }}
                onBlur={() => {
                  const trimmed = titleDraft.trim();
                  if (trimmed && trimmed !== chat.title) {
                    void onRenameChat(trimmed);
                  }
                  setEditingTitle(false);
                }}
                className="h-8 w-64 max-w-full rounded border border-amber bg-surface-0 px-2 text-[16px] font-bold text-fg focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Click to rename session"
                className="group flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left transition-colors hover:bg-surface-2"
              >
                <h1
                  className={cn(
                    "truncate text-[18px] font-bold tracking-[-0.015em] text-fg",
                    sessionNameSerif ? "font-serif" : "font-sans"
                  )}
                >
                  {chat.title}
                </h1>
                <Pencil
                  className="h-3.5 w-3.5 shrink-0 text-fg-muted opacity-0 transition-opacity group-hover:opacity-100"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            )}

            {effectiveRepo ? (
              <span className="hidden items-center gap-1 rounded-md border border-border-hairline bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-fg-muted lg:inline-flex">
                <Code2 className="h-3 w-3 text-amber" strokeWidth={1.75} aria-hidden="true" />
                <span className="max-w-[140px] truncate">{effectiveRepo}</span>
                {attachedRepoPath ? (
                  <button
                    type="button"
                    onClick={onDetachRepo}
                    aria-label="Detach CodeGraph repository"
                    className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded hover:text-fg"
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            ) : null}
          </div>

          {/* 3-Step Visual Stepper: Probe > Plan > Teach */}
          <nav aria-label="Session phase" className="hidden items-center gap-1.5 md:flex">
            {PHASES.map((step, idx) => {
              const isDone = idx < phaseIdx;
              const isActive = idx === phaseIdx;
              return (
                <div key={step.id} className="flex items-center gap-1.5">
                  {idx > 0 ? (
                    <ChevronRight className="h-3.5 w-3.5 text-fg-muted/50" strokeWidth={1.75} aria-hidden="true" />
                  ) : null}
                  <span
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium",
                      isActive && "border border-amber/40 bg-amber/12 text-fg",
                      isDone && "text-fg-muted",
                      !isDone && !isActive && "text-fg-muted/65"
                    )}
                  >
                    {isDone ? (
                      <Check className="h-3.5 w-3.5 text-success" strokeWidth={2.25} aria-hidden="true" />
                    ) : (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive ? "bg-amber" : "bg-fg-muted/40"
                        )}
                      />
                    )}
                    <span>{step.label}</span>
                  </span>
                </div>
              );
            })}
          </nav>

          {/* Header Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenCodeGraph}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3"
            >
              <Code2 className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">CodeGraph</span>
            </button>
          {onSendSideQuestion && (
            <button
              type="button"
              onClick={() => setSideOpen((v) => !v)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11.5px] font-medium transition-colors",
                sideOpen
                  ? "border-amber/60 bg-amber/15 text-amber"
                  : "border-border-hairline bg-surface-2 text-fg-muted hover:bg-surface-3 hover:text-fg"
              )}
              title="Open Side Conversation (doesn't advance main lesson)"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
              Side{(chat.sideThreads?.length ?? 0) > 0 ? ` (${chat.sideThreads?.length})` : ""}
            </button>
          )}
          {onOpenDrawingPad && (
            <button
              type="button"
              onClick={onOpenDrawingPad}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-border-hairline bg-surface-2 px-2 text-[11.5px] font-medium text-fg-muted hover:bg-surface-3 hover:text-fg"
              title="Open Drawing Pad"
            >
              <PenTool className="h-3.5 w-3.5" strokeWidth={1.75} />
              Draw
            </button>
          )}

            <button
              type="button"
              disabled={extracting}
              onClick={async () => {
                setExtracting(true);
                try {
                  await onExtractChat();
                } finally {
                  setExtracting(false);
                }
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3 disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Extract</span>
            </button>

            <button
              type="button"
              onClick={() => setPlanOpen((v) => !v)}
              aria-pressed={planOpen}
              aria-label="Toggle Plan DAG panel"
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors",
                planOpen
                  ? "border-amber/40 bg-amber/12 text-fg"
                  : "border-border-hairline bg-surface-2 text-fg-muted hover:bg-surface-3 hover:text-fg"
              )}
            >
              <GitBranch className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Plan</span>
            </button>
          </div>
        </header>

        {/* Centered Editorial Reading Stream */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-7">
          <div className={cn("mx-auto w-full space-y-7 pb-8", widthClass)}>
            {chat.messages.length === 0 && !isRunning ? (
              <div className="rounded-lg border border-border-hairline bg-surface-2 p-5 text-[13.5px] text-fg-muted">
                Start the conversation below. The Prober will bracket what you already know before building a lesson plan.
              </div>
            ) : null}

            {chat.messages.map((msg) => {
              if (msg.role === "user") {
                const visibleTexts = (msg.parts ?? [])
                  .filter((p) => p.type === "text" && typeof p.text === "string")
                  .map((p) => p.text!.trim())
                  .filter(
                    (t) =>
                      t.length > 0 &&
                      !t.startsWith("Learner answered toolCallId=")
                  );
                if (visibleTexts.length === 0) return null;

                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-lg border border-border-hairline bg-surface-2 px-4 py-2.5 text-[14.5px] leading-relaxed text-fg">
                      <ProseMarkdown content={visibleTexts.join("\n\n")} />
                    </div>
                  </div>
                );
              }

              // Assistant turn
              return (
                <article key={msg.id} className="space-y-3">
                  {(msg.parts ?? []).map((part, idx) => {
                    if (part.type === "text" && part.text) {
                      return <ProseMarkdown key={`${msg.id}-txt-${idx}`} content={part.text} />;
                    }
                    if (part.type === "tool-codegraph") {
                      return <CodeGraphToolDisclosure key={part.toolCallId ?? idx} part={part} />;
                    }
                    if (part.type === "tool-probe_done") {
                      const inp = part.input ?? {};
                      const goal = typeof inp.goal === "string" ? inp.goal : "Probe complete";
                      return (
                        <div
                          key={part.toolCallId ?? idx}
                          className="inline-flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-1.5 text-[12px] text-fg"
                        >
                          <Check className="h-3.5 w-3.5 text-success" strokeWidth={2.25} aria-hidden="true" />
                          <span className="font-medium">Probe complete:</span>
                          <span className="text-fg-muted">{goal}</span>
                        </div>
                      );
                    }
                    if (part.type === "tool-plan_init") {
                      const out = part.output ?? {};
                      const ok = out.ok !== false;
                      const nodeCount = typeof out.nodeCount === "number" ? out.nodeCount : 0;
                      return (
                        <div
                          key={part.toolCallId ?? idx}
                          className={cn(
                            "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-[12px]",
                            ok
                              ? "border-border-hairline bg-surface-2 text-fg-muted"
                              : "border-danger/40 bg-danger/10 text-danger"
                          )}
                        >
                          <GitBranch className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {ok
                              ? `Lesson plan updated (${nodeCount} concepts)`
                              : `Plan update error: ${String(out.error ?? "invalid DAG")}`}
                          </span>
                        </div>
                      );
                    }
                    if (part.type === "tool-quiz" || part.type === "tool-ask_user_question") {
                      const isQuiz = part.type === "tool-quiz";
                      const collapseDefault =
                        isQuiz && currentPhase === "teach" && chat.messages.length > 3;
                      return (
                        <QuizCard
                          key={part.toolCallId ?? `${msg.id}-q-${idx}`}
                          part={part}
                          isQuiz={isQuiz}
                          startCollapsed={collapseDefault}
                          keyboardActive={part.toolCallId === latestPendingToolId}
                          awaitingResponse={
                            isRunning && !streamingText && part.toolCallId === latestAnsweredToolId
                          }
                          onSubmit={onSubmitAnswer}
                        />
                      );
                    }
                    return null;
                  })}
                  {!isRunning &&
                  currentPhase === "teach" &&
                  onPatchLearnerProfile &&
                  msg.id === latestAssistantMsgId ? (
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1"
                      role="group"
                      aria-label="Response pace and clarity feedback"
                    >
                      {MICRO_FEEDBACK_CHIPS.map((chip) => {
                        const active = chat.learnerState?.lastMicroFeedback === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            disabled={toneBusy}
                            aria-pressed={active}
                            onClick={async () => {
                              setToneBusy(true);
                              try {
                                await onPatchLearnerProfile({
                                  chatId: chat.id,
                                  microFeedback: chip.id,
                                });
                              } finally {
                                setToneBusy(false);
                              }
                            }}
                            className={cn(
                              "inline-flex h-6 items-center rounded-full border px-2.5 text-[11px] font-medium transition-colors disabled:opacity-45",
                              active
                                ? "border-amber/50 bg-amber/15 text-fg"
                                : "border-border-hairline bg-transparent text-fg-muted hover:border-border-strong hover:bg-surface-2 hover:text-fg"
                            )}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </article>
              );
            })}

            {/* Live Streaming Preview */}
            {isRunning ? (
              <div className="space-y-3" aria-live="polite">
                <div className="flex items-center justify-between rounded-md border border-border-hairline bg-surface-2 px-3 py-2 text-[12px]">
                  <span className="inline-flex items-center gap-2 text-fg-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber" strokeWidth={2} aria-hidden="true" />
                    <span>
                      {streamingToolActive
                        ? "Preparing interactive quiz / roadmap…"
                        : turnStage === "evaluating"
                          ? "Evaluating your answer & generating response…"
                          : turnStage === "thinking"
                            ? "Sending & generating response…"
                            : turnStage === "probing"
                              ? "Probing understanding…"
                              : turnStage === "codegraph"
                                ? "Exploring CodeGraph…"
                                : turnStage === "planning"
                                  ? "Building lesson plan…"
                                  : turnStage === "compacting"
                                    ? "Compacting session context…"
                                    : turnStage === "teaching"
                                      ? "Teaching & streaming…"
                                      : "Thinking and streaming…"}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void onAbortTurn()}
                    className="inline-flex h-6 items-center gap-1 rounded border border-border-hairline bg-surface-0 px-2 text-[11.5px] font-medium text-fg transition-colors hover:border-danger/50 hover:text-danger"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                </div>
                {streamingText ? (
                  <ProseMarkdown content={streamingText} />
                ) : (
                  <div className="space-y-2.5 pt-1" aria-hidden="true">
                    <div className="lh-skeleton h-3.5 w-11/12 rounded" />
                    <div className="lh-skeleton h-3.5 w-4/5 rounded" />
                    <div className="lh-skeleton h-3.5 w-3/5 rounded" />
                  </div>
                )}
              </div>
            ) : null}

            {/* Inline Dismissible Error Banner */}
            {turnError ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-lg border border-danger/40 bg-danger/10 p-3.5 text-[13px]"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={2} aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold text-fg">Turn failed</div>
                    <div className="mt-0.5 text-fg-muted break-words">{turnError}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onRetryTurn()}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-danger/40 bg-surface-1 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-2"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Dismiss error"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}

            <div ref={streamEndRef} />
          </div>
        </div>

        {/* Sticky Bottom Composer */}
        <div className="shrink-0 border-t border-border-hairline bg-surface-1 px-6 py-3">
          <div className={cn("mx-auto w-full", widthClass)}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex items-center gap-2">
                <label className="visually-hidden" htmlFor="session-model-select">
                  Session model
                </label>
                <select
                  id="session-model-select"
                  value={activeModelId}
                  onChange={(e) => {
                    const nextModelId = e.target.value;
                    const nextEffort = resolveModelEffortChange(nextModelId, activeEffort);
                    void onUpdateChatSettings(nextModelId, nextEffort);
                  }}
                  className="h-6 rounded border border-border-hairline bg-surface-0 px-1.5 font-mono text-[11px] text-fg focus:border-border-strong focus:outline-none"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <span className="text-fg-muted">Effort:</span>
                <label className="visually-hidden" htmlFor="session-effort-select">
                  Session thinking effort
                </label>
                <select
                  id="session-effort-select"
                  disabled={availableEfforts.length === 0}
                  value={displayedEffort}
                  title={
                    availableEfforts.length === 0
                      ? "This model manages reasoning effort automatically"
                      : "Select reasoning effort"
                  }
                  onChange={(e) => {
                    const resolved = resolveEffortModelChange(
                      activeModelId,
                      e.target.value as ThinkingLevel,
                      models
                    );
                    void onUpdateChatSettings(resolved.modelId, resolved.effort);
                  }}
                  className="h-6 rounded border border-border-hairline bg-surface-0 px-1.5 font-mono text-[11px] text-fg focus:border-border-strong focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {availableEfforts.length === 0 ? (
                    <option value="auto">Auto</option>
                  ) : (
                    availableEfforts.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))
                  )}
                </select>

                {onPatchLearnerProfile ? (
                  <div ref={tonePopoverRef} className="relative">
                    <button
                      type="button"
                      disabled={toneBusy}
                      aria-expanded={toneOpen}
                      aria-haspopup="true"
                      onClick={() => setToneOpen((v) => !v)}
                      className={cn(
                        "inline-flex h-6 items-center gap-1 rounded border px-2 font-mono text-[11px] transition-colors disabled:opacity-45",
                        toneOpen
                          ? "border-amber/50 bg-amber/15 text-fg"
                          : "border-border-hairline bg-surface-0 text-fg-muted hover:border-border-strong hover:text-fg"
                      )}
                      title={
                        learnerProfile?.autoAdapt === false
                          ? "Adaptive tone (auto-adapt paused)"
                          : "Adaptive tone presets"
                      }
                    >
                      <span>{chat.learnerState?.detectedLabel || "Auto · Balanced"}</span>
                      <ChevronDown className="h-3 w-3 opacity-70" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    {toneOpen ? (
                      <div
                        role="dialog"
                        aria-label="Adaptive tone presets"
                        className="absolute bottom-full left-0 z-30 mb-1.5 w-48 rounded-lg border border-border-strong bg-surface-2 p-1.5 shadow-lg"
                      >
                        <div className="px-2 py-1 text-[10.5px] font-medium text-fg-muted">
                          {learnerProfile?.autoAdapt === false
                            ? "Tone Preset (Auto-adapt off)"
                            : "Tone Preset"}
                        </div>
                        <div className="space-y-0.5">
                          {TONE_PRESETS.map((preset) => {
                            const activePreset =
                              (chat.learnerState?.sessionOverrides?.preset as string | undefined) ??
                              (learnerProfile?.explicitOverrides?.preset as string | undefined);
                            const isActive = activePreset === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                disabled={toneBusy}
                                onClick={async () => {
                                  setToneBusy(true);
                                  try {
                                    await onPatchLearnerProfile({
                                      chatId: chat.id,
                                      preset: preset.id,
                                    });
                                    setToneOpen(false);
                                  } finally {
                                    setToneBusy(false);
                                  }
                                }}
                                className={cn(
                                  "flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[12px] transition-colors",
                                  isActive
                                    ? "bg-amber/15 font-medium text-fg"
                                    : "text-fg-muted hover:bg-surface-3 hover:text-fg"
                                )}
                              >
                                <span>{preset.label}</span>
                                {isActive ? (
                                  <Check className="h-3 w-3 text-amber" strokeWidth={2.25} aria-hidden="true" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {codegraphContext ? (
                  <span className="rounded border border-success/35 bg-success/10 px-1.5 py-0.5 font-mono text-[10.5px] text-success">
                    CodeGraph context attached
                  </span>
                ) : null}
              </div>

              <div
                title={tokenBreakdownTitle}
                className="font-mono text-[11px] text-fg-muted tabular-nums"
              >
                {formatTokensExact(contextTokens)} / {formatTokensExact(compactionThreshold)} ctx
                {bgTokens > 0 ? ` · +${formatTokensExact(bgTokens)} bg` : ""}
              </div>
            </div>

            <div className="flex items-end gap-2 rounded-xl border border-border-strong bg-surface-2 p-2">
              <textarea
                ref={composerRef}
                rows={2}
                value={composerText}
                disabled={isRunning}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                aria-label="Message input"
                placeholder={placeholderText}
                className="max-h-36 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-1 text-[14px] text-fg placeholder:text-fg-muted focus:outline-none disabled:opacity-50"
              />
              {isRunning ? (
                <button
                  type="button"
                  onClick={() => void onAbortTurn()}
                  aria-label="Stop response"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-danger/50 bg-danger/15 px-3 text-[12.5px] font-medium text-danger transition-colors hover:bg-danger/25"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!composerText.trim() || sending}
                  onClick={() => void handleSend()}
                  aria-label="Send message"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Right SVG DAG Plan Tree */}
      {planOpen ? (
        <PlanTreeSvg
          tree={chat.planTree}
          messages={chat.messages}
          statusesOverride={chat.derivedPlanStatuses}
          orderOverride={chat.derivedPlanOrder}
          onSelectNode={(nodeId, title) => {
            setComposerText((prev) =>
              prev.trim()
                ? `${prev.trim()} (focus on \`${nodeId}\`: ${title})`
                : `Let's focus on "${title}" (\`${nodeId}\`).`
            );
            composerRef.current?.focus();
          }}
        />
      ) : null}

      {sideOpen && onSendSideQuestion ? (
        <aside className="flex w-[320px] shrink-0 flex-col border-l border-border-hairline bg-surface-0">
          <div className="flex items-center justify-between border-b border-border-hairline px-3 py-2.5">
            <span className="text-[12px] font-semibold text-fg">Side Conversation (Local AGY)</span>
            <button
              type="button"
              onClick={() => setSideOpen(false)}
              className="text-[11px] text-fg-muted hover:text-fg"
            >
              Close
            </button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-3 text-[12.5px]">
            {(chat.sideThreads ?? []).length === 0 ? (
              <p className="text-fg-muted">
                Ask a quick tangent or paste an excerpt to cite without advancing your main lesson plan.
              </p>
            ) : (
              (chat.sideThreads ?? []).map((st) => (
                <div key={st.id} className="space-y-1.5 rounded-lg border border-border-hairline bg-surface-2 p-2.5">
                  {st.citedText ? (
                    <div className="border-l-2 border-amber/60 pl-2 text-[11px] italic text-fg-muted">
                      {st.citedText.slice(0, 180)}
                    </div>
                  ) : null}
                  <div className="font-medium text-fg">{st.question}</div>
                  <div className="text-fg/90">
                    <ProseMarkdown content={st.answer} />
                  </div>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!sideInput.trim() || sideBusy) return;
              setSideBusy(true);
              try {
                await onSendSideQuestion(sideInput.trim(), sideCite.trim());
                setSideInput("");
                setSideCite("");
              } finally {
                setSideBusy(false);
              }
            }}
            className="space-y-2 border-t border-border-hairline p-3"
          >
            <input
              type="text"
              value={sideCite}
              onChange={(e) => setSideCite(e.target.value)}
              placeholder="Optional cited excerpt..."
              className="h-7 w-full rounded-md border border-border-hairline bg-surface-1 px-2 text-[11.5px] text-fg"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                value={sideInput}
                onChange={(e) => setSideInput(e.target.value)}
                placeholder="Ask a side question..."
                className="h-8 flex-1 rounded-md border border-border-hairline bg-surface-1 px-2.5 text-[12px] text-fg"
              />
              <button
                type="submit"
                disabled={sideBusy || !sideInput.trim()}
                className="h-8 rounded-md bg-amber px-3 text-[12px] font-medium text-surface-1 disabled:opacity-45"
              >
                {sideBusy ? "..." : "Ask"}
              </button>
            </div>
          </form>
        </aside>
      ) : null}
    </div>
  );
}
