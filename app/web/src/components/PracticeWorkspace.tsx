import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FlaskConical,
  Lightbulb,
  Loader2,
  Sparkles,
} from "lucide-react";
import { cn } from "../lib/utils";
import type {
  GraphCluster,
  GraphProposition,
  PracticeProblem,
  PracticeSet,
} from "../types/api";
import { ProseMarkdown } from "./ProseMarkdown";

interface PracticeWorkspaceProps {
  practiceSets: PracticeSet[];
  activeSetId: string | null;
  clusters: GraphCluster[];
  allPropositions: GraphProposition[];
  onSelectSet: (setId: string) => void;
  onGenerateSet: (
    title: string,
    propositions: Array<{ id?: string; name: string; statement: string }>
  ) => Promise<void>;
  onGradeProblem: (setId: string, problemId: string, answer: string) => Promise<void>;
}

function PracticeProblemCard({
  problem,
  index,
  onGrade,
}: {
  problem: PracticeProblem;
  index: number;
  onGrade: (problemId: string, answer: string) => Promise<void>;
}) {
  const [answer, setAnswer] = useState(problem.answer || "");
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAnswer(problem.answer || "");
  }, [problem.id, problem.answer]);

  const grade = problem.grade;
  const ratio = grade && grade.maxScore > 0 ? grade.score / grade.maxScore : 0;

  const handleGrade = async () => {
    if (!answer.trim() || grading) return;
    setGrading(true);
    setError(null);
    try {
      await onGrade(problem.id, answer.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to grade reasoning");
    } finally {
      setGrading(false);
    }
  };

  return (
    <section className="rounded-lg border border-border-hairline bg-surface-2 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 font-mono text-[11.5px] font-medium text-fg-muted">
          <span className="text-amber">Problem {index + 1}</span>
          <span>·</span>
          <span>{problem.id}</span>
        </div>

        {grade ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums",
              ratio >= 0.7
                ? "border-success/40 bg-success/15 text-success"
                : ratio >= 0.4
                  ? "border-amber/40 bg-amber/15 text-amber"
                  : "border-danger/40 bg-danger/15 text-danger"
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            <span>
              {grade.score} / {grade.maxScore}
            </span>
          </span>
        ) : null}
      </div>

      <div className="mt-3">
        <ProseMarkdown content={problem.prompt} />
      </div>

      {problem.hint ? (
        <div className="mt-3.5 border-t border-border-hairline pt-3">
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            aria-expanded={showHint}
            className="inline-flex min-h-[24px] items-center gap-1.5 text-[12px] font-medium text-fg-muted transition-colors hover:text-fg"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span>{showHint ? "Hide Hint" : "Show Hint"}</span>
            {showHint ? (
              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
          {showHint ? (
            <div className="mt-2 rounded-md border border-border-hairline bg-surface-0 px-3.5 py-2.5 text-[13px] text-fg-muted">
              <ProseMarkdown content={problem.hint} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4">
        <label
          htmlFor={`ans-${problem.id}`}
          className="mb-1.5 block font-mono text-[11px] font-medium text-fg-muted"
        >
          YOUR REASONING
        </label>
        <textarea
          id={`ans-${problem.id}`}
          rows={4}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Write out your step-by-step derivation or justification…"
          className="min-h-[112px] w-full resize-y rounded-md border border-border-hairline bg-surface-0 px-3.5 py-2.5 text-[14px] leading-relaxed text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[12.5px] text-danger"
        >
          {error}
        </div>
      ) : null}

      <div className="mt-3.5 flex items-center justify-between gap-3">
        <span className="text-[11.5px] text-fg-muted">
          Graded on reasoning clarity and logical soundness
        </span>
        <button
          type="button"
          disabled={!answer.trim() || grading}
          onClick={() => void handleGrade()}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3.5 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
        >
          {grading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          )}
          <span>{grading ? "Grading…" : grade ? "Re-grade Reasoning" : "Grade Reasoning"}</span>
        </button>
      </div>

      {grade ? (
        <div className="mt-4 space-y-3 border-t border-border-hairline pt-4">
          <div className="rounded-md border border-border-hairline bg-surface-0 p-3.5">
            <div className="mb-1.5 font-mono text-[11px] font-medium text-fg-muted">
              ASSESSMENT
            </div>
            <ProseMarkdown content={grade.justification} />
          </div>

          {grade.modelSolution ? (
            <div>
              <button
                type="button"
                onClick={() => setShowSolution((v) => !v)}
                aria-expanded={showSolution}
                className="inline-flex min-h-[24px] items-center gap-1.5 text-[12px] font-medium text-fg-muted transition-colors hover:text-fg"
              >
                <Eye className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
                <span>{showSolution ? "Hide Model Solution" : "Show Model Solution"}</span>
                {showSolution ? (
                  <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
              {showSolution ? (
                <div className="mt-2 rounded-md border border-border-hairline bg-surface-0 p-3.5">
                  <ProseMarkdown content={grade.modelSolution} />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function PracticeWorkspace({
  practiceSets,
  activeSetId,
  clusters,
  allPropositions,
  onSelectSet,
  onGenerateSet,
  onGradeProblem,
}: PracticeWorkspaceProps) {
  const [selectedClusterId, setSelectedClusterId] = useState<string>(
    clusters[0]?.id ?? "all"
  );
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (selectedClusterId === "all" && clusters.length > 0) {
      setSelectedClusterId(clusters[0].id);
    }
  }, [clusters, selectedClusterId]);

  const activeSet = useMemo(
    () =>
      practiceSets.find((ps) => ps.id === activeSetId) ?? practiceSets[0] ?? null,
    [practiceSets, activeSetId]
  );

  const propMap = useMemo(() => {
    const m = new Map<string, GraphProposition>();
    for (const p of allPropositions) m.set(p.id, p);
    return m;
  }, [allPropositions]);

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const chosenCluster = clusters.find((c) => c.id === selectedClusterId);
      const props = chosenCluster
        ? chosenCluster.members
            .map((id) => propMap.get(id))
            .filter((p): p is GraphProposition => Boolean(p))
        : allPropositions.slice(0, 10);

      if (props.length === 0) return;
      const title = chosenCluster ? chosenCluster.label : "Core Knowledge Practice";
      await onGenerateSet(
        title,
        props.map((p) => ({ id: p.id, name: p.name, statement: p.statement }))
      );
    } finally {
      setGenerating(false);
    }
  };

  const gradedCount = activeSet
    ? activeSet.problems.filter((p) => p.grade !== null).length
    : 0;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-surface-1">
      {/* Top Domain & Saved-Set Bar */}
      <header className="lh-glass flex min-h-[52px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-hairline px-5 py-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <h1 className="text-[16px] font-bold tracking-tight text-fg">
              Practice Strengthening
            </h1>
          </div>

          {practiceSets.length > 0 ? (
            <div className="flex items-center gap-1.5">
              <label htmlFor="practice-set-select" className="visually-hidden">
                Saved practice set
              </label>
              <select
                id="practice-set-select"
                value={activeSet?.id ?? ""}
                onChange={(e) => onSelectSet(e.target.value)}
                className="h-7 max-w-[220px] rounded-md border border-border-hairline bg-surface-0 px-2 text-[12px] text-fg focus:border-border-strong focus:outline-none"
              >
                {practiceSets.map((ps) => (
                  <option key={ps.id} value={ps.id}>
                    {ps.title}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {activeSet ? (
            <span className="font-mono text-[11.5px] text-fg-muted tabular-nums">
              {gradedCount} / {activeSet.problems.length} graded
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="practice-cluster-select" className="visually-hidden">
            Knowledge cluster domain
          </label>
          <select
            id="practice-cluster-select"
            value={selectedClusterId}
            onChange={(e) => setSelectedClusterId(e.target.value)}
            className="h-8 max-w-[220px] rounded-md border border-border-hairline bg-surface-0 px-2.5 text-[12px] text-fg focus:border-border-strong focus:outline-none"
          >
            {clusters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.members.length})
              </option>
            ))}
            <option value="all">All Graph Propositions ({allPropositions.length})</option>
          </select>

          <button
            type="button"
            disabled={generating || allPropositions.length === 0}
            onClick={() => void handleGenerate()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            )}
            <span>{generating ? "Generating…" : "Generate Problem Set"}</span>
          </button>
        </div>
      </header>

      {/* Main Centered Practice Stream */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto w-full max-w-[70ch] space-y-5 pb-12">
          {!activeSet ? (
            <div className="rounded-lg border border-border-hairline bg-surface-2 p-6 text-center">
              <FlaskConical className="mx-auto h-6 w-6 text-amber" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="mt-3 text-[15px] font-semibold text-fg">
                No practice sets generated yet
              </h2>
              <p className="mt-1.5 text-[13px] text-fg-muted">
                Choose a knowledge cluster above and generate open-ended reasoning problems to stress-test your understanding.
              </p>
              <button
                type="button"
                disabled={generating || allPropositions.length === 0}
                onClick={() => void handleGenerate()}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3.5 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-white disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Generate Problem Set</span>
              </button>
            </div>
          ) : (
            <>
              {activeSet.propositions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-0 px-3.5 py-2.5">
                  <span className="mr-1 font-mono text-[11px] font-medium text-fg-muted">
                    TARGET CONCEPTS:
                  </span>
                  {activeSet.propositions.map((p, idx) => (
                    <span
                      key={p.id ?? `${p.name}-${idx}`}
                      className="rounded border border-border-hairline bg-surface-2 px-2 py-0.5 text-[11.5px] text-fg"
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
              ) : null}

              {activeSet.problems.map((prob, idx) => (
                <PracticeProblemCard
                  key={prob.id}
                  problem={prob}
                  index={idx}
                  onGrade={(pid, ans) => onGradeProblem(activeSet.id, pid, ans)}
                />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
