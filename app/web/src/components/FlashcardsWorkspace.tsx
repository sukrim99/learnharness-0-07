import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Eye,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { cn } from "../lib/utils";
import type { FlashcardItem } from "../types/api";
import { InlineConfirmDelete } from "./InlineConfirmDelete";
import { ProseMarkdown } from "./ProseMarkdown";

export interface FlashcardsWorkspaceProps {
  cards: FlashcardItem[];
  onGenerateFromGraph: () => Promise<void>;
  onCreateCard: (payload: { front: string; back: string; deck?: string }) => Promise<void>;
  onReviewCard: (cardId: string, rating: 1 | 2 | 3 | 4) => Promise<void>;
  onUndoCard?: (cardId: string) => Promise<void>;
  onUpdateCard?: (cardId: string, payload: { front?: string; back?: string }) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
}

const RATINGS: Array<{ value: 1 | 2 | 3 | 4; label: string; colorClass: string }> = [
  {
    value: 1,
    label: "Again",
    colorClass: "border-danger/40 text-danger hover:border-danger/70 hover:bg-danger/12",
  },
  {
    value: 2,
    label: "Hard",
    colorClass: "border-amber/40 text-amber hover:border-amber/70 hover:bg-amber/12",
  },
  {
    value: 3,
    label: "Good",
    colorClass: "border-success/40 text-success hover:border-success/70 hover:bg-success/12",
  },
  {
    value: 4,
    label: "Easy",
    colorClass: "border-border-strong text-fg hover:border-fg/50 hover:bg-surface-3",
  },
];

export function FlashcardsWorkspace({
  cards,
  onGenerateFromGraph,
  onCreateCard,
  onReviewCard,
  onUndoCard,
  onUpdateCard,
  onDeleteCard,
}: Readonly<FlashcardsWorkspaceProps>) {
  const [selectedDeck, setSelectedDeck] = useState<string>("ALL");
  const [showBack, setShowBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [lastReviewedId, setLastReviewedId] = useState<string | null>(null);
  const [frontInput, setFrontInput] = useState("");
  const [backInput, setBackInput] = useState("");
  const [deckInput, setDeckInput] = useState("General");

  const decks = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) {
      if (c.deck) set.add(c.deck);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cards]);

  const filtered = useMemo(
    () => (selectedDeck === "ALL" ? cards : cards.filter((c) => c.deck === selectedDeck)),
    [cards, selectedDeck]
  );

  const dueCards = useMemo(() => filtered.filter((c) => c.isDue), [filtered]);
  const currentCard = dueCards[0] ?? null;

  const handleGenerate = async () => {
    if (busy) return;
    setBusy(true);
    setGenerating(true);
    try {
      await onGenerateFromGraph();
    } finally {
      setGenerating(false);
      setBusy(false);
    }
  };

  const handleReview = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!currentCard || busy) return;
      const reviewedId = currentCard.id;
      setBusy(true);
      try {
        await onReviewCard(reviewedId, rating);
        setLastReviewedId(reviewedId);
        setShowBack(false);
        setEditing(false);
      } finally {
        setBusy(false);
      }
    },
    [busy, currentCard, onReviewCard]
  );

  const handleUndo = async () => {
    if (!lastReviewedId || !onUndoCard || busy) return;
    setBusy(true);
    try {
      await onUndoCard(lastReviewedId);
      setLastReviewedId(null);
      setShowBack(false);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = () => {
    if (!currentCard) return;
    setEditFront(currentCard.front);
    setEditBack(currentCard.back);
    setEditing(true);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentCard || !onUpdateCard || !editFront.trim() || !editBack.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdateCard(currentCard.id, { front: editFront.trim(), back: editBack.trim() });
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  // UX8: Keyboard shortcuts — Space to reveal, 1-4 to rate (Again/Hard/Good/Easy)
  useEffect(() => {
    if (!currentCard || creating || editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || busy) return;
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
      if (e.code === "Space" && !showBack) {
        e.preventDefault();
        setShowBack(true);
      } else if (showBack && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
        e.preventDefault();
        void handleReview(Number(e.key) as 1 | 2 | 3 | 4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, creating, editing, showBack, busy, handleReview]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!frontInput.trim() || !backInput.trim() || busy) return;
    setBusy(true);
    try {
      await onCreateCard({
        front: frontInput.trim(),
        back: backInput.trim(),
        deck: deckInput.trim() || "General",
      });
      setFrontInput("");
      setBackInput("");
      setCreating(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-surface-1">
      {/* Sticky Glass Header */}
      <header className="lh-glass flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border-hairline px-5 py-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <h1 className="text-[15.5px] font-bold tracking-tight text-fg">Flashcards</h1>
          </div>
          <span className="rounded-full border border-amber/25 bg-amber/10 px-2 py-0.5 font-mono text-[10.5px] font-medium text-amber">
            FSRS-6
          </span>
          <span className="rounded-full border border-border-hairline bg-surface-2 px-2.5 py-0.5 font-mono text-[11px] text-fg-muted tabular-nums">
            {dueCards.length} due · {filtered.length} total
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastReviewedId && onUndoCard ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleUndo()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3 disabled:opacity-45"
              title="Undo last rating"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Undo</span>
            </button>
          ) : null}

          <select
            aria-label="Filter deck"
            value={selectedDeck}
            onChange={(e) => {
              setSelectedDeck(e.target.value);
              setShowBack(false);
              setEditing(false);
            }}
            className="h-8 rounded-lg border border-border-hairline bg-surface-0 px-2.5 text-[12px] text-fg transition-colors hover:border-border-strong focus:border-amber/60 focus:outline-none"
          >
            <option value="ALL">All decks</option>
            {decks.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={creating}
            onClick={() => setCreating((v) => !v)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium transition-colors",
              creating
                ? "border-amber/50 bg-amber/12 text-fg"
                : "border-border-hairline bg-surface-2 text-fg hover:border-border-strong hover:bg-surface-3"
            )}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>New Card</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerate()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-[12px] font-semibold text-surface-1 transition-colors hover:bg-fg/90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{generating ? "Generating…" : "Generate from Graph"}</span>
          </button>
        </div>
      </header>

      {/* Main Study Canvas */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-[68ch] space-y-6 pb-10">
          {creating ? (
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="lh-elevation-sm space-y-4 rounded-2xl border border-border-strong/75 bg-surface-2 p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[14px] font-semibold text-fg">Create Flashcard</h2>
                <div className="flex items-center gap-2">
                  <label htmlFor="fc-deck-input" className="font-mono text-[11px] text-fg-muted">
                    DECK
                  </label>
                  <input
                    id="fc-deck-input"
                    type="text"
                    value={deckInput}
                    onChange={(e) => setDeckInput(e.target.value)}
                    placeholder="Deck name"
                    className="h-8 w-44 rounded-lg border border-border-hairline bg-surface-0 px-2.5 text-[12px] text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="fc-front-input"
                  className="mb-1.5 block font-mono text-[11px] font-medium text-fg-muted"
                >
                  FRONT PROMPT
                </label>
                <textarea
                  id="fc-front-input"
                  rows={2}
                  value={frontInput}
                  onChange={(e) => setFrontInput(e.target.value)}
                  placeholder="Question or concept prompt…"
                  className="w-full resize-y rounded-xl border border-border-hairline bg-surface-0 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="fc-back-input"
                  className="mb-1.5 block font-mono text-[11px] font-medium text-fg-muted"
                >
                  BACK ANSWER
                </label>
                <textarea
                  id="fc-back-input"
                  rows={3}
                  value={backInput}
                  onChange={(e) => setBackInput(e.target.value)}
                  placeholder="Concise proposition, intuition, or derivation…"
                  className="w-full resize-y rounded-xl border border-border-hairline bg-surface-0 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-fg placeholder:text-fg-muted transition-colors focus:border-amber/60 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="inline-flex h-8 items-center rounded-lg border border-border-hairline px-3.5 text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !frontInput.trim() || !backInput.trim()}
                  className="inline-flex h-8 items-center rounded-lg bg-amber px-4 text-[12px] font-semibold text-surface-1 transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Save Card
                </button>
              </div>
            </form>
          ) : null}

          {currentCard ? (
            <div className="lh-elevation-sm rounded-2xl border border-border-hairline bg-surface-2 p-7">
              {/* Card Meta Header */}
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline pb-4 text-[12px] text-fg-muted">
                <span className="rounded-full border border-border-hairline bg-surface-3 px-2.5 py-0.5 font-mono text-[11px] font-medium text-fg">
                  {currentCard.deck}
                </span>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="rounded-md bg-surface-1 px-2 py-0.5 text-fg-muted">
                    {currentCard.state}
                  </span>
                  <span className="rounded-md bg-surface-1 px-2 py-0.5 text-fg-muted">
                    {currentCard.reps} reps
                  </span>
                  {onUpdateCard ? (
                    <button
                      type="button"
                      aria-label="Edit flashcard"
                      onClick={startEdit}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  ) : null}
                  <InlineConfirmDelete
                    label="flashcard"
                    onConfirm={() => void onDeleteCard(currentCard.id)}
                  />
                </div>
              </div>

              {editing ? (
                <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
                  <div>
                    <label
                      htmlFor="fc-edit-front"
                      className="mb-1.5 block font-mono text-[11px] font-medium text-fg-muted"
                    >
                      FRONT PROMPT
                    </label>
                    <textarea
                      id="fc-edit-front"
                      rows={2}
                      value={editFront}
                      onChange={(e) => setEditFront(e.target.value)}
                      className="w-full resize-y rounded-xl border border-border-hairline bg-surface-0 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-fg transition-colors focus:border-amber/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fc-edit-back"
                      className="mb-1.5 block font-mono text-[11px] font-medium text-fg-muted"
                    >
                      BACK ANSWER
                    </label>
                    <textarea
                      id="fc-edit-back"
                      rows={3}
                      value={editBack}
                      onChange={(e) => setEditBack(e.target.value)}
                      className="w-full resize-y rounded-xl border border-border-hairline bg-surface-0 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-fg transition-colors focus:border-amber/60 focus:outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="inline-flex h-8 items-center rounded-lg border border-border-hairline px-3.5 text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy || !editFront.trim() || !editBack.trim()}
                      className="inline-flex h-8 items-center rounded-lg bg-amber px-4 text-[12px] font-semibold text-surface-1 transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {/* Generous Prompt Presentation */}
                  <div className="flex min-h-[110px] flex-col justify-center py-2 text-fg">
                    <ProseMarkdown content={currentCard.front} />
                  </div>

                  {showBack ? (
                    <div className="mt-6 border-t border-border-hairline pt-6">
                      <div className="mb-2.5 font-mono text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                        Answer
                      </div>
                      <div className="text-fg">
                        <ProseMarkdown content={currentCard.back} />
                      </div>

                      {/* 4-Button FSRS Rating Dock */}
                      <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {RATINGS.map((r) => (
                          <button
                            key={r.value}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReview(r.value)}
                            className={cn(
                              "flex flex-col items-center justify-center gap-1 rounded-xl border bg-surface-1 px-3 py-3 text-[12.5px] font-semibold transition-all duration-150 hover:-translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-45",
                              r.colorClass
                            )}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-current/25 bg-current/10 px-1 font-mono text-[10px] font-semibold tabular-nums">
                                {r.value}
                              </kbd>
                              <span>{r.label}</span>
                            </span>
                            <span className="font-mono text-[11.5px] font-medium tabular-nums opacity-85">
                              {currentCard.intervalPreviews?.[String(r.value)] ?? "—"}
                            </span>
                          </button>
                        ))}
                      </div>
                      <p className="mt-3 text-center font-mono text-[11px] text-fg-muted">
                        Press 1–4 to rate recall
                      </p>
                    </div>
                  ) : (
                    <div className="mt-6 flex flex-col items-center gap-2.5 border-t border-border-hairline pt-6">
                      <button
                        type="button"
                        onClick={() => setShowBack(true)}
                        className="inline-flex h-10 items-center gap-2.5 rounded-xl bg-fg px-5 text-[13px] font-semibold text-surface-1 transition-colors hover:bg-fg/90"
                      >
                        <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>Reveal Answer</span>
                        <kbd className="rounded border border-surface-1/25 bg-surface-1/15 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-surface-1/90">
                          Space
                        </kbd>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-border-hairline bg-surface-2 p-10 text-center">
              <div
                className={cn(
                  "mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border",
                  filtered.length === 0
                    ? "border-amber/25 bg-amber/10"
                    : "border-success/25 bg-success/10"
                )}
              >
                {filtered.length === 0 ? (
                  <Layers className="h-6 w-6 text-amber" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-6 w-6 text-success" strokeWidth={1.75} aria-hidden="true" />
                )}
              </div>
              <h2 className="text-[16px] font-semibold tracking-tight text-fg">
                {filtered.length === 0 ? "No flashcards in this deck yet" : "All caught up for now"}
              </h2>
              <p className="mx-auto mt-1.5 max-w-[46ch] text-[13.5px] leading-relaxed text-fg-muted">
                {filtered.length === 0
                  ? "Generate active-recall cards directly from your Knowledge Graph or create a custom card above."
                  : "All due cards have been reviewed using local FSRS-6 scheduling with zero LLM calls."}
              </p>
              {filtered.length === 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerate()}
                  className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-amber px-4 text-[13px] font-semibold text-surface-1 transition-colors hover:bg-amber/90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{generating ? "Generating…" : "Generate Starter Deck from Graph"}</span>
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
