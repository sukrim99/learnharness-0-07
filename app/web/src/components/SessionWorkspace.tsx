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
  Loader2,
  MessageSquarePlus,
  PenTool,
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

export interface SessionWorkspaceProps {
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

function CodeGraphToolDisclosure({ part }: Readonly<{ part: MessagePart }>) {
  const [open, setOpen] = useState(false);
  const inp = part.input ?? {};
  const out = part.output ?? {};
  const query = typeof inp.query === "string" ? inp.query : "repository";
  const outputText = typeof out.output === "string" ? out.output : "";
  const files = Array.isArray(out.files) ? out.files.map(String) : [];

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-border-hairline bg-surface-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[38px] w-full items-center justify-between gap-2.5 px-3.5 py-2 text-left text-[12.5px] transition-colors hover:bg-surface-3/60"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Code2 className="h-3.5 w-3.5 shrink-0 text-amber" strokeWidth={1.75} aria-hidden="true" />
          <span className="shrink-0 font-medium text-fg">CodeGraph explore</span>
          <span className="truncate font-mono text-[11.5px] text-fg-muted">{query}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {files.length > 0 ? (
            <span className="rounded-full border border-border-hairline bg-surface-1 px-2 py-0.5 font-mono text-[10.5px] text-fg-muted tabular-nums">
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
        <div className="border-t border-border-hairline bg-surface-0 p-3.5">
          {files.length > 0 ? (
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {files.slice(0, 8).map((f) => (
                <span
                  key={f}
                  className="rounded-md border border-border-hairline bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] text-fg-muted"
                >
                  {f}
                </span>
              ))}
            </div>
          ) : null}
          <pre className="max-h-60 overflow-auto font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-fg">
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
}: Readonly<SessionWorkspaceProps>) {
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
  const contextRatio = compactionThreshold > 0 ? Math.min(1, contextTokens / compactionThreshold) : 0;
  const contextPct = Math.round(contextRatio * 100);
  const contextSeverity =
    contextRatio > 0.9 ? "danger" : contextRatio > 0.75 ? "amber" : "normal";
  const tokenBreakdownTitle = `Context window: ${formatTokensExact(contextTokens)} / ${formatTokensExact(compactionThreshold)} tok (${contextPct}%) | Cumulative in: ${formatTokensExact(chat.usage?.inputTokens ?? 0)}, out: ${formatTokensExact(chat.usage?.outputTokens ?? 0)}${bgTokens > 0 ? `, background: ${formatTokensExact(bgTokens)}` : ""}`;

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

  const sideCount = chat.sideThreads?.length ?? 0;

  return (
    <div className="flex h-full min-w-0 flex-1 overflow-hidden bg-surface-1">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Sticky Glass Header */}
        <header className="lh-glass z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-hairline px-5">
          {/* Left: Editable Title + Attached Repo */}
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
                className="h-8 w-64 max-w-full rounded-lg border border-amber bg-surface-0 px-2.5 text-[16px] font-bold text-fg focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Click to rename session"
                className="group flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-surface-2"
              >
                <h1
                  className={cn(
                    "truncate text-[17px] font-bold tracking-[-0.015em] text-fg",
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
              <span className="hidden items-center gap-1.5 rounded-full border border-border-hairline bg-surface-2/90 py-0.5 pr-1 pl-2.5 font-mono text-[11px] text-fg-muted xl:inline-flex">
                <Code2 className="h-3 w-3 shrink-0 text-amber" strokeWidth={1.75} aria-hidden="true" />
                <span className="max-w-[140px] truncate">{effectiveRepo}</span>
                {attachedRepoPath ? (
                  <button
                    type="button"
                    onClick={onDetachRepo}
                    aria-label="Detach CodeGraph repository"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="w-1.5" aria-hidden="true" />
                )}
              </span>
            ) : null}
          </div>

          {/* Center: Connected 3-Step Phase Stepper (Probe — Plan — Teach) */}
          <nav aria-label="Session phase" className="hidden items-center md:flex">
            {PHASES.map((step, idx) => {
              const isDone = idx < phaseIdx;
              const isActive = idx === phaseIdx;
              const connectorDone = idx <= phaseIdx;
              return (
                <div key={step.id} className="flex items-center">
                  {idx > 0 ? (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mx-1.5 h-px w-5 transition-colors",
                        connectorDone ? "bg-success/55" : "bg-border-strong/60"
                      )}
                    />
                  ) : null}
                  <span
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] transition-colors",
                      isActive && "border border-amber/35 bg-amber/12 font-semibold text-fg",
                      isDone && "font-medium text-fg-muted",
                      !isDone && !isActive && "font-medium text-fg-muted/60"
                    )}
                  >
                    {isDone ? (
                      <Check className="h-3.5 w-3.5 text-success" strokeWidth={2.25} aria-hidden="true" />
                    ) : (
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          isActive ? "bg-amber" : "bg-border-strong"
                        )}
                      />
                    )}
                    <span>{step.label}</span>
                  </span>
                </div>
              );
            })}
          </nav>

          {/* Right: Cohesive Grouped Toolbar */}
          <div className="flex shrink-0 items-center gap-1.5">
            {onSendSideQuestion ? (
              <button
                type="button"
                onClick={() => setSideOpen((v) => !v)}
                aria-pressed={sideOpen}
                aria-label="Toggle Side Conversation"
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors",
                  sideOpen
                    ? "border-amber/50 bg-amber/12 text-fg"
                    : "border-border-hairline bg-surface-2 text-fg-muted hover:border-border-strong hover:bg-surface-3 hover:text-fg"
                )}
                title="Open Side Conversation (doesn't advance main lesson)"
              >
                <MessageSquarePlus
                  className={cn("h-3.5 w-3.5", sideOpen ? "text-amber" : "")}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Side</span>
                {sideCount > 0 ? (
                  <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-amber/20 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-amber tabular-nums">
                    {sideCount}
                  </span>
                ) : null}
              </button>
            ) : null}

            {onOpenDrawingPad ? (
              <button
                type="button"
                onClick={onOpenDrawingPad}
                aria-label="Open Drawing Pad"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg-muted transition-colors hover:border-border-strong hover:bg-surface-3 hover:text-fg"
                title="Open Drawing Pad"
              >
                <PenTool className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Draw</span>
              </button>
            ) : null}

            <button
              type="button"
              disabled={extracting}
              aria-label="Extract concepts to Knowledge Graph"
              onClick={async () => {
                setExtracting(true);
                try {
                  await onExtractChat();
                } finally {
                  setExtracting(false);
                }
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3 disabled:opacity-45"
            >
              {extracting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Extract</span>
            </button>

            <button
              type="button"
              onClick={() => setPlanOpen((v) => !v)}
              aria-pressed={planOpen}
              aria-label="Toggle Plan DAG panel"
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors",
                planOpen
                  ? "border-amber/50 bg-amber/12 text-fg"
                  : "border-border-hairline bg-surface-2 text-fg-muted hover:border-border-strong hover:bg-surface-3 hover:text-fg"
              )}
            >
              <GitBranch
                className={cn("h-3.5 w-3.5", planOpen ? "text-amber" : "")}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Plan</span>
            </button>

            <button
              type="button"
              onClick={onOpenCodeGraph}
              aria-label="Attach or inspect CodeGraph repository"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3"
              title="Attach or inspect CodeGraph repository"
            >
              <Code2 className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden lg:inline">CodeGraph</span>
            </button>
          </div>
        </header>

        {/* Editorial Reading Stream */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
          <div className={cn("mx-auto w-full space-y-8 pb-10", widthClass)}>
            {chat.messages.length === 0 && !isRunning ? (
              <div className="rounded-2xl border border-border-hairline bg-surface-2 p-6">
                <h2 className="text-[15.5px] font-semibold tracking-tight text-fg">
                  Ready to start probing
                </h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-fg-muted">
                  Share the concept, problem, or repository question below. The Prober will calibrate what you already know before mapping a focused lesson plan.
                </p>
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
                    <div className="max-w-[85%] rounded-2xl border border-border-hairline bg-surface-2 px-4 py-3 text-[14.5px] leading-relaxed text-fg">
                      <ProseMarkdown content={visibleTexts.join("\n\n")} />
                    </div>
                  </div>
                );
              }

              // Assistant turn — unboxed editorial prose directly on surface-1
              return (
                <article key={msg.id} className="space-y-4">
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
                          className="inline-flex max-w-full items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3.5 py-1.5 text-[12px] text-fg"
                        >
                          <Check className="h-3.5 w-3.5 shrink-0 text-success" strokeWidth={2.25} aria-hidden="true" />
                          <span className="shrink-0 font-semibold">Probe complete</span>
                          <span className="truncate text-fg-muted">· {goal}</span>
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
                            "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px]",
                            ok
                              ? "border-border-hairline bg-surface-2 text-fg-muted"
                              : "border-danger/40 bg-danger/10 text-danger"
                          )}
                        >
                          <GitBranch className="h-3.5 w-3.5 shrink-0 text-amber" strokeWidth={1.75} aria-hidden="true" />
                          <span className="tabular-nums">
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
                      className="flex flex-wrap items-center gap-2 pt-1.5"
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
                              "inline-flex h-7 items-center rounded-full border px-3 text-[11.5px] font-medium transition-colors disabled:opacity-45",
                              active
                                ? "border-amber/60 bg-amber/12 text-fg ring-1 ring-amber/25"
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

            {/* Live Streaming Preview (UX2 + UX6) */}
            {isRunning ? (
              <div className="space-y-4" aria-live="polite">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border-hairline bg-surface-2 px-3.5 py-2.5 text-[12.5px]">
                  <span className="inline-flex min-w-0 items-center gap-2.5 text-fg-muted">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber" strokeWidth={2} aria-hidden="true" />
                    <span className="truncate font-medium text-fg">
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
                    className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-0 px-2.5 text-[11.5px] font-medium text-fg transition-colors hover:border-danger/50 hover:bg-danger/10 hover:text-danger"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                </div>
                {streamingText ? (
                  <ProseMarkdown content={streamingText} />
                ) : (
                  <div className="space-y-3 pt-1" aria-hidden="true">
                    <div className="lh-skeleton h-3.5 w-11/12 rounded-md" />
                    <div className="lh-skeleton h-3.5 w-4/5 rounded-md" />
                    <div className="lh-skeleton h-3.5 w-3/5 rounded-md" />
                  </div>
                )}
              </div>
            ) : null}

            {/* Inline Dismissible Error Banner */}
            {turnError ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 p-4 text-[13px]"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={2} aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-semibold text-fg">Turn failed</div>
                    <div className="mt-0.5 break-words text-fg-muted">{turnError}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onRetryTurn()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger/40 bg-surface-1 px-3 text-[12px] font-medium text-fg transition-colors hover:bg-surface-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Dismiss error"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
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
        <div className="shrink-0 border-t border-border-hairline bg-surface-1/95 px-6 py-3.5 backdrop-blur-md">
          <div className={cn("mx-auto w-full", widthClass)}>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2">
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
                  className="h-7 rounded-lg border border-border-hairline bg-surface-0 px-2 font-mono text-[11px] text-fg transition-colors hover:border-border-strong focus:border-amber/60 focus:outline-none"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>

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
                  className="h-7 rounded-lg border border-border-hairline bg-surface-0 px-2 font-mono text-[11px] text-fg transition-colors hover:border-border-strong focus:border-amber/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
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

                {onPatchLearnerProfile ? (
                  <div ref={tonePopoverRef} className="relative">
                    <button
                      type="button"
                      disabled={toneBusy}
                      aria-expanded={toneOpen}
                      aria-haspopup="true"
                      onClick={() => setToneOpen((v) => !v)}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-[11px] transition-colors disabled:opacity-45",
                        toneOpen
                          ? "border-amber/50 bg-amber/12 text-fg"
                          : "border-border-hairline bg-surface-0 text-fg-muted hover:border-border-strong hover:text-fg"
                      )}
                      title={
                        learnerProfile?.autoAdapt === false
                          ? "Adaptive tone (auto-adapt paused)"
                          : "Adaptive tone presets"
                      }
                    >
                      <span>{chat.learnerState?.detectedLabel || "Auto · Balanced"}</span>
                      <ChevronDown className="h-3 w-3 opacity-75" strokeWidth={1.75} aria-hidden="true" />
                    </button>

                    {toneOpen ? (
                      <div
                        role="dialog"
                        aria-label="Adaptive tone presets"
                        className="lh-elevation-md absolute bottom-full left-0 z-30 mb-2 w-52 rounded-xl border border-border-strong bg-surface-2 p-1.5"
                      >
                        <div className="px-2.5 py-1.5 font-mono text-[10.5px] font-medium text-fg-muted">
                          {learnerProfile?.autoAdapt === false
                            ? "Tone Preset (Auto-adapt off)"
                            : "Adaptive Tone Preset"}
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
                                  "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors",
                                  isActive
                                    ? "bg-amber/15 font-medium text-fg"
                                    : "text-fg-muted hover:bg-surface-3 hover:text-fg"
                                )}
                              >
                                <span>{preset.label}</span>
                                {isActive ? (
                                  <Check className="h-3.5 w-3.5 text-amber" strokeWidth={2.25} aria-hidden="true" />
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
                  <span className="inline-flex items-center rounded-full border border-success/35 bg-success/10 px-2.5 py-0.5 font-mono text-[10.5px] text-success">
                    CodeGraph attached
                  </span>
                ) : null}
              </div>

              {/* Context Token Usage Meter */}
              <div
                title={tokenBreakdownTitle}
                className="flex items-center gap-2 font-mono text-[11px] tabular-nums"
              >
                <div
                  aria-hidden="true"
                  className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2"
                >
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      contextSeverity === "danger"
                        ? "bg-danger"
                        : contextSeverity === "amber"
                          ? "bg-amber"
                          : "bg-fg-muted/65"
                    )}
                    style={{ width: `${Math.max(contextTokens > 0 ? 4 : 0, contextPct)}%` }}
                  />
                </div>
                <span
                  className={cn(
                    contextSeverity === "danger"
                      ? "text-danger"
                      : contextSeverity === "amber"
                        ? "text-amber"
                        : "text-fg-muted"
                  )}
                >
                  {formatTokensExact(contextTokens)} / {formatTokensExact(compactionThreshold)} ctx
                  {bgTokens > 0 ? ` · +${formatTokensExact(bgTokens)} bg` : ""}
                </span>
              </div>
            </div>

            <div className="flex items-end gap-2 rounded-2xl border border-border-strong/75 bg-surface-2 p-2 transition-colors focus-within:border-amber/60">
              <textarea
                ref={composerRef}
                rows={2}
                value={composerText}
                disabled={isRunning}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                aria-label="Message input"
                placeholder={placeholderText}
                className="max-h-40 min-h-[46px] flex-1 resize-none bg-transparent px-2.5 py-1.5 text-[14px] leading-relaxed text-fg placeholder:text-fg-muted focus:outline-none disabled:opacity-50"
              />
              {isRunning ? (
                <button
                  type="button"
                  onClick={() => void onAbortTurn()}
                  aria-label="Stop response"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-danger/50 bg-danger/15 px-3.5 text-[12.5px] font-semibold text-danger transition-colors hover:bg-danger/25"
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
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-fg/90 disabled:cursor-not-allowed disabled:opacity-45"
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

      {/* Side Conversation Drawer */}
      {sideOpen && onSendSideQuestion ? (
        <aside
          aria-label="Side conversation"
          className="flex w-[336px] shrink-0 flex-col border-l border-border-hairline bg-surface-0"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border-hairline px-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-fg">
              <MessageSquarePlus className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
              <span>Side Conversation</span>
            </div>
            <button
              type="button"
              onClick={() => setSideOpen(false)}
              aria-label="Close side conversation"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5 text-[12.5px]">
            {(chat.sideThreads ?? []).length === 0 ? (
              <div className="rounded-xl border border-border-hairline bg-surface-1 p-4 leading-relaxed text-fg-muted">
                Ask a quick tangent or paste an excerpt to cite without advancing your main lesson plan.
              </div>
            ) : (
              (chat.sideThreads ?? []).map((st) => (
                <div
                  key={st.id}
                  className="space-y-2 rounded-xl border border-border-hairline bg-surface-2 p-3"
                >
                  {st.citedText ? (
                    <div className="rounded-md border border-amber/25 bg-amber/8 px-2.5 py-1.5 text-[11.5px] text-fg-muted">
                      {st.citedText.slice(0, 180)}
                    </div>
                  ) : null}
                  <div className="font-medium leading-snug text-fg">{st.question}</div>
                  <div className="border-t border-border-hairline pt-2 text-fg/90">
                    <ProseMarkdown content={st.answer} className="text-[13px]" />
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
            className="shrink-0 space-y-2 border-t border-border-hairline p-3.5"
          >
            <input
              type="text"
              aria-label="Optional cited excerpt"
              value={sideCite}
              onChange={(e) => setSideCite(e.target.value)}
              placeholder="Optional cited excerpt…"
              className="h-8 w-full rounded-lg border border-border-hairline bg-surface-1 px-2.5 text-[11.5px] text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:outline-none"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                aria-label="Side question"
                value={sideInput}
                onChange={(e) => setSideInput(e.target.value)}
                placeholder="Ask a side question…"
                className="h-8 flex-1 rounded-lg border border-border-hairline bg-surface-1 px-2.5 text-[12px] text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={sideBusy || !sideInput.trim()}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-amber px-3.5 text-[12px] font-semibold text-surface-1 transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {sideBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  "Ask"
                )}
              </button>
            </div>
          </form>
        </aside>
      ) : null}
    </div>
  );
}
