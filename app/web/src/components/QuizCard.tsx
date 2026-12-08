import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, HelpCircle, Loader2, Send, X } from "lucide-react";
import {
  gradeQuiz,
  normalizeOptions,
  seededShuffle,
} from "../lib/domain";
import { cn } from "../lib/utils";
import type { AskQuestionVerdict, MessagePart, QuizVerdict } from "../types/api";
import { InlineMathMarkdown } from "./ProseMarkdown";

interface QuizCardProps {
  part: MessagePart;
  isQuiz: boolean;
  startCollapsed: boolean;
  keyboardActive: boolean;
  awaitingResponse?: boolean;
  onSubmit: (toolCallId: string, verdict: QuizVerdict | AskQuestionVerdict) => Promise<void>;
}

export function QuizCard({
  part,
  isQuiz,
  startCollapsed,
  keyboardActive,
  awaitingResponse = false,
  onSubmit,
}: QuizCardProps) {
  const input = part.input ?? {};
  const toolCallId = part.toolCallId ?? "call_default";
  const isAnswered = part.state === "output-available";
  const multiSelect = input.multiSelect === true;
  const question = String(input.question ?? "");
  const explanation = typeof input.explanation === "string" ? input.explanation : "";
  const kind = typeof input.kind === "string" ? input.kind : "";

  const shuffledOptions = useMemo(() => {
    const opts = normalizeOptions(input.options);
    return isQuiz ? seededShuffle(opts, toolCallId) : opts;
  }, [input.options, isQuiz, toolCallId]);

  const [expanded, setExpanded] = useState(!startCollapsed || isAnswered);
  const [selected, setSelected] = useState<string[]>([]);
  const [dontKnow, setDontKnow] = useState(false);
  const [confidence, setConfidence] = useState(65);
  const [thinking, setThinking] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const toggleOption = (val: string) => {
    if (isAnswered || submitting) return;
    setDontKnow(false);
    if (multiSelect) {
      setSelected((prev) =>
        prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
      );
    } else {
      setSelected([val]);
    }
  };

  // Bind [1]-[9] shortcuts when this is the active pending card and focus isn't inside an input
  useEffect(() => {
    if (!keyboardActive || isAnswered || !expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= 9 && num <= shuffledOptions.length) {
        e.preventDefault();
        toggleOption(shuffledOptions[num - 1].value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [keyboardActive, isAnswered, expanded, shuffledOptions, multiSelect, submitting]);

  if (!expanded && !isAnswered) {
    return (
      <div className="my-4 rounded-lg border border-border-hairline bg-surface-2">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-3/60"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <ChevronRight className="h-4 w-4 shrink-0 text-amber" strokeWidth={2} aria-hidden="true" />
            <span className="text-[13px] font-semibold text-fg">Check your understanding</span>
            <span className="truncate text-[12.5px] text-fg-muted">{question}</span>
          </span>
          <span className="shrink-0 rounded bg-amber/15 px-2 py-0.5 font-mono text-[10.5px] font-medium text-amber">
            {shuffledOptions.length} options
          </span>
        </button>
      </div>
    );
  }

  const out = (part.output ?? {}) as Record<string, unknown>;
  const outVerdict = typeof out.verdict === "string" ? out.verdict : "";
  const outSelected = Array.isArray(out.selected) ? out.selected.map(String) : [];
  const outThinking = typeof out.thinking === "string" ? out.thinking : "";
  const outConfidence =
    typeof out.confidence === "number" && Number.isFinite(out.confidence)
      ? out.confidence
      : undefined;

  const canSubmit = isQuiz
    ? dontKnow || selected.length > 0
    : selected.length > 0 || thinking.trim().length > 0;

  const handleSubmit = async () => {
    if (!canSubmit || submitting || isAnswered) return;
    setSubmitting(true);
    try {
      if (isQuiz) {
        const verdict = gradeQuiz(input, selected, dontKnow, dontKnow ? 0 : confidence, thinking);
        await onSubmit(toolCallId, verdict);
      } else {
        await onSubmit(toolCallId, {
          selected,
          thinking: thinking.trim(),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const labelForValue = (v: string) =>
    shuffledOptions.find((o) => o.value === v)?.label ?? v;

  return (
    <div className="my-4 rounded-lg border border-border-hairline bg-surface-2 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {isQuiz ? (
              <span className="font-mono text-[11px] font-medium text-amber">
                {kind || "CONCEPT CHECK"}
              </span>
            ) : (
              <span className="font-mono text-[11px] font-medium text-amber">
                PROBE QUESTION
              </span>
            )}
            {multiSelect && !isAnswered ? (
              <span className="rounded bg-surface-3 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted">
                Select all that apply
              </span>
            ) : null}
          </div>
          <div className="mt-1.5 text-[15.5px] leading-[1.55] font-medium text-fg">
            <InlineMathMarkdown content={question} />
          </div>
        </div>

        {isAnswered ? (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold",
              isQuiz && outVerdict === "correct" && "border-success/40 bg-success/15 text-success",
              isQuiz && outVerdict === "incorrect" && "border-danger/40 bg-danger/15 text-danger",
              isQuiz && outVerdict === "dont_know" && "border-amber/40 bg-amber/15 text-amber",
              !isQuiz && "border-success/40 bg-success/15 text-success"
            )}
          >
            {isQuiz && outVerdict === "correct" ? (
              <>
                <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                <span>CORRECT</span>
              </>
            ) : isQuiz && outVerdict === "incorrect" ? (
              <>
                <X className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                <span>INCORRECT</span>
              </>
            ) : isQuiz && outVerdict === "dont_know" ? (
              <>
                <HelpCircle className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                <span>DON&apos;T KNOW</span>
              </>
            ) : (
              <>
                <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                <span>ANSWERED</span>
              </>
            )}
          </span>
        ) : startCollapsed ? (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Collapse quiz"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-muted hover:bg-surface-3 hover:text-fg"
          >
            <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Options */}
      {!isAnswered ? (
        <div className="mt-3.5 space-y-2">
          {shuffledOptions.map((opt, idx) => {
            const isSel = selected.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleOption(opt.value)}
                aria-pressed={isSel}
                className={cn(
                  "flex w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left transition-colors",
                  isSel
                    ? "border-amber bg-amber/10 text-fg"
                    : "border-border-hairline bg-surface-1 text-fg hover:border-border-strong hover:bg-surface-3/60"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-medium tabular-nums",
                    isSel
                      ? "bg-amber text-surface-1"
                      : "border border-border-hairline bg-surface-2 text-fg-muted"
                  )}
                >
                  {idx < 9 ? idx + 1 : "•"}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] leading-[1.55]">
                    <InlineMathMarkdown content={opt.label} />
                  </div>
                  {opt.description ? (
                    <div className="mt-1 text-[12px] text-fg-muted">{opt.description}</div>
                  ) : null}
                </div>
              </button>
            );
          })}

          {isQuiz ? (
            <button
              type="button"
              onClick={() => {
                setDontKnow((v) => !v);
                setSelected([]);
              }}
              aria-pressed={dontKnow}
              className={cn(
                "flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left text-[13px] transition-colors",
                dontKnow
                  ? "border-amber bg-amber/10 text-fg"
                  : "border-border-hairline bg-surface-1 text-fg-muted hover:border-border-strong hover:text-fg"
              )}
            >
              <HelpCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>I don&apos;t know yet</span>
            </button>
          ) : null}

          {/* Confidence Slider & Thinking Rationale */}
          <div className="mt-3 space-y-3 border-t border-border-hairline pt-3">
            {isQuiz ? (
              <div className="flex items-center gap-3">
                <label
                  htmlFor={`conf-${toolCallId}`}
                  className="font-mono text-[11px] font-medium text-fg-muted"
                >
                  CONFIDENCE
                </label>
                <input
                  id={`conf-${toolCallId}`}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={dontKnow}
                  value={dontKnow ? 0 : confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                  className="lh-slider flex-1 disabled:opacity-40"
                />
                <span className="w-10 text-right font-mono text-[12px] font-semibold text-amber tabular-nums">
                  {dontKnow ? "—" : `${confidence}%`}
                </span>
              </div>
            ) : null}

            <div>
              <label
                htmlFor={`think-${toolCallId}`}
                className="mb-1.5 block font-mono text-[11px] font-medium text-fg-muted"
              >
                YOUR THINKING
              </label>
              <textarea
                id={`think-${toolCallId}`}
                rows={2}
                value={thinking}
                onChange={(e) => setThinking(e.target.value)}
                placeholder={
                  isQuiz
                    ? "Briefly explain your reasoning (optional)…"
                    : "Share your background or goal details…"
                }
                className="w-full resize-y rounded-md border border-border-hairline bg-surface-0 px-3 py-2 text-[13px] text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!canSubmit || submitting}
                onClick={handleSubmit}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3.5 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                )}
                <span>{submitting ? "Submitting…" : "Submit Answer"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Answered Summary */
        <div className="mt-3 space-y-2.5 border-t border-border-hairline pt-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
            <div>
              <span className="text-fg-muted">Selected: </span>
              <span className="font-medium text-fg">
                {outSelected.length > 0
                  ? outSelected.map(labelForValue).join(", ")
                  : outVerdict === "dont_know"
                    ? "I don't know"
                    : "—"}
              </span>
            </div>
            {outConfidence !== undefined ? (
              <div className="font-mono text-fg-muted tabular-nums">
                Confidence: <span className="text-fg">{outConfidence}%</span>
              </div>
            ) : null}
          </div>

          {outThinking ? (
            <div className="rounded-md border border-border-hairline bg-surface-0 px-3 py-2 text-[12.5px] text-fg-muted">
              <span className="font-mono text-[10.5px] text-fg-muted">THINKING: </span>
              <span className="text-fg">{outThinking}</span>
            </div>
          ) : null}

          {explanation ? (
            <div className="rounded-md border border-border-hairline bg-surface-1 px-3 py-2.5 text-[14px] leading-[1.6]">
              <div className="mb-1 font-mono text-[10.5px] font-medium text-fg-muted">
                EXPLANATION
              </div>
              <InlineMathMarkdown content={explanation} />
            </div>
          ) : null}

          {awaitingResponse ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 rounded-md border border-amber/30 bg-amber/10 px-3 py-2 text-[12.5px] text-fg"
            >
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber" strokeWidth={2} aria-hidden="true" />
              <span>Processing your answer &amp; generating follow-up…</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
