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

export interface PracticeWorkspaceProps {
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
}: Readonly<{
  problem: PracticeProblem;
  index: number;
  onGrade: (problemId: string, answer: string) => Promise<void>;
}>) {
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
    <section className="rounded-2xl border border-border-hairline bg-surface-2 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full border border-amber/25 bg-amber/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber tabular-nums">
            Problem {index + 1}
          </span>
          <span className="font-mono text-[11px] text-fg-muted">{problem.id}</span>
        </div>

        {grade ? (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11.5px] font-semibold tabular-nums",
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

      <div className="mt-4">
        <ProseMarkdown content={problem.prompt} />
      </div>

      {problem.hint ? (
        <div className="mt-4 border-t border-border-hairline pt-3.5">
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            aria-expanded={showHint}
            className="-ml-2 inline-flex min-h-[28px] items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-medium text-fg-muted transition-colors hover:bg-surface-3/60 hover:text-fg"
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
            <div className="mt-2 rounded-xl border border-border-hairline bg-surface-0 px-4 py-3 text-fg-muted">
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
          className="min-h-[120px] w-full resize-y rounded-xl border border-border-hairline bg-surface-0 px-4 py-3 text-[14px] leading-relaxed text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:outline-none"
        />
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-[12.5px] text-danger"
        >
          {error}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[12px] text-fg-muted">
          Graded on reasoning clarity and logical soundness
        </span>
        <button
          type="button"
          disabled={!answer.trim() || grading}
          onClick={() => void handleGrade()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-fg/90 disabled:cursor-not-allowed disabled:opacity-45"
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
        <div className="mt-5 space-y-3.5 border-t border-border-hairline pt-4">
          <div className="rounded-xl border border-border-hairline bg-surface-0 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-semibold tracking-wide text-fg-muted">
                ASSESSMENT
              </span>
              <span
                className={cn(
                  "font-mono text-[11px] font-semibold tabular-nums",
                  ratio >= 0.7 ? "text-success" : ratio >= 0.4 ? "text-amber" : "text-danger"
                )}
              >
                {Math.round(ratio * 100)}%
              </span>
            </div>
            <ProseMarkdown content={grade.justification} />
          </div>

          {grade.modelSolution ? (
            <div>
              <button
                type="button"
                onClick={() => setShowSolution((v) => !v)}
                aria-expanded={showSolution}
                className="-ml-2 inline-flex min-h-[28px] items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-medium text-fg-muted transition-colors hover:bg-surface-3/60 hover:text-fg"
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
                <div className="mt-2 rounded-xl border border-border-hairline bg-surface-0 p-4">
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
}: Readonly<PracticeWorkspaceProps>) {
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

  const totalProblems = activeSet?.problems.length ?? 0;
  const gradedCount = activeSet
    ? activeSet.problems.filter((p) => p.grade !== null).length
    : 0;
  const masteryPct = totalProblems > 0 ? Math.round((gradedCount / totalProblems) * 100) : 0;

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-surface-1">
      {/* Sticky Glass Header */}
      <header className="lh-glass flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-hairline px-5 py-2">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <h1 className="text-[15.5px] font-bold tracking-tight text-fg">
              Practice Strengthening
            </h1>
          </div>

          {practiceSets.length > 0 ? (
            <div className="flex items-center">
              <label htmlFor="practice-set-select" className="visually-hidden">
                Saved practice set
              </label>
              <select
                id="practice-set-select"
                value={activeSet?.id ?? ""}
                onChange={(e) => onSelectSet(e.target.value)}
                className="h-8 max-w-[220px] rounded-lg border border-border-hairline bg-surface-0 px-2.5 text-[12px] text-fg transition-colors hover:border-border-strong focus:border-amber/60 focus:outline-none"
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
            <div className="flex items-center gap-2 rounded-full border border-border-hairline bg-surface-2/80 px-3 py-1">
              <div
                aria-hidden="true"
                className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-0"
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    masteryPct === 100 ? "bg-success" : "bg-amber"
                  )}
                  style={{ width: `${masteryPct}%` }}
                />
              </div>
              <span className="font-mono text-[11px] font-medium text-fg-muted tabular-nums">
                {gradedCount} / {totalProblems} graded
              </span>
            </div>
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
            className="h-8 max-w-[220px] rounded-lg border border-border-hairline bg-surface-0 px-2.5 text-[12px] text-fg transition-colors hover:border-border-strong focus:border-amber/60 focus:outline-none"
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
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-fg/90 disabled:cursor-not-allowed disabled:opacity-45"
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
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-7">
        <div className="mx-auto w-full max-w-[70ch] space-y-6 pb-12">
          {!activeSet ? (
            <div className="rounded-2xl border border-border-hairline bg-surface-2 p-9 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber/25 bg-amber/10">
                <FlaskConical className="h-5 w-5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-[16px] font-semibold tracking-tight text-fg">
                No practice sets generated yet
              </h2>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-[13.5px] leading-relaxed text-fg-muted">
                Choose a knowledge cluster above and generate open-ended reasoning problems to stress-test your understanding.
              </p>
              <button
                type="button"
                disabled={generating || allPropositions.length === 0}
                onClick={() => void handleGenerate()}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-colors hover:bg-fg/90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                )}
                <span>{generating ? "Generating…" : "Generate Problem Set"}</span>
              </button>
            </div>
          ) : (
            <>
              {activeSet.propositions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border-hairline bg-surface-0 px-4 py-3">
                  <span className="mr-1 font-mono text-[10.5px] font-semibold tracking-wide text-fg-muted">
                    TARGET CONCEPTS
                  </span>
                  {activeSet.propositions.map((p, idx) => (
                    <span
                      key={p.id ?? `${p.name}-${idx}`}
                      className="rounded-full border border-border-hairline bg-surface-2 px-2.5 py-0.5 text-[11.5px] font-medium text-fg"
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
