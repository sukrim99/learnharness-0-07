import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Eye, Layers, Pencil, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { ProseMarkdown } from "./ProseMarkdown";
import type { FlashcardItem } from "../types/api";

interface FlashcardsWorkspaceProps {
  cards: FlashcardItem[];
  onGenerateFromGraph: () => Promise<void>;
  onCreateCard: (payload: { front: string; back: string; deck?: string }) => Promise<void>;
  onReviewCard: (cardId: string, rating: 1 | 2 | 3 | 4) => Promise<void>;
  onUndoCard?: (cardId: string) => Promise<void>;
  onUpdateCard?: (cardId: string, payload: { front?: string; back?: string }) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
}

const RATINGS: Array<{ value: 1 | 2 | 3 | 4; label: string; colorClass: string }> = [
  { value: 1, label: "Again", colorClass: "border-danger/50 text-danger hover:bg-danger/15" },
  { value: 2, label: "Hard", colorClass: "border-amber/50 text-amber hover:bg-amber/15" },
  { value: 3, label: "Good", colorClass: "border-success/50 text-success hover:bg-success/15" },
  { value: 4, label: "Easy", colorClass: "border-border-strong text-fg hover:bg-surface-3" },
];

export function FlashcardsWorkspace({
  cards,
  onGenerateFromGraph,
  onCreateCard,
  onReviewCard,
  onUndoCard,
  onUpdateCard,
  onDeleteCard,
}: FlashcardsWorkspaceProps) {
  const [selectedDeck, setSelectedDeck] = useState<string>("ALL");
  const [showBack, setShowBack] = useState(false);
  const [busy, setBusy] = useState(false);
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
    setBusy(true);
    try {
      await onGenerateFromGraph();
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (rating: 1 | 2 | 3 | 4) => {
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
  };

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

  const handleSaveEdit = async (e: React.FormEvent) => {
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
  }, [currentCard, creating, editing, showBack, busy]);

  const handleCreate = async (e: React.FormEvent) => {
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
    <div className="flex h-full flex-col bg-surface-1">
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border-hairline bg-surface-0/85 px-5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Layers className="h-4 w-4 text-amber" strokeWidth={1.75} />
          <h1 className="text-[15px] font-semibold text-fg">Flashcards (FSRS-6)</h1>
          <span className="rounded-sm bg-surface-2 px-2 py-0.5 font-mono text-[11px] tabular-nums text-fg-muted">
            {dueCards.length} due · {filtered.length} total
          </span>
        </div>

        <div className="flex items-center gap-2">
          {lastReviewedId && onUndoCard ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleUndo()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg hover:bg-surface-3 disabled:opacity-45"
              title="Undo last rating"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              Undo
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
            className="h-8 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] text-fg"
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
            onClick={() => setCreating((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg hover:bg-surface-3"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
            New Card
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGenerate()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-fg px-3 text-[12px] font-medium text-surface-1 hover:bg-white disabled:opacity-45"
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
            Generate from Graph
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto max-w-[68ch] space-y-5">
          {creating && (
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="space-y-3 rounded-lg border border-border-strong bg-surface-2 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-fg">Create Flashcard</span>
                <input
                  type="text"
                  value={deckInput}
                  onChange={(e) => setDeckInput(e.target.value)}
                  placeholder="Deck name"
                  className="h-7 w-44 rounded-md border border-border-hairline bg-surface-0 px-2 text-[12px] text-fg"
                />
              </div>
              <textarea
                rows={2}
                value={frontInput}
                onChange={(e) => setFrontInput(e.target.value)}
                placeholder="Front (question or concept prompt)..."
                className="w-full rounded-md border border-border-hairline bg-surface-0 p-2.5 text-[13px] text-fg"
              />
              <textarea
                rows={3}
                value={backInput}
                onChange={(e) => setBackInput(e.target.value)}
                placeholder="Back (concise proposition or derivation)..."
                className="w-full rounded-md border border-border-hairline bg-surface-0 p-2.5 text-[13px] text-fg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="h-8 rounded-md border border-border-hairline px-3 text-[12px] text-fg-muted hover:text-fg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !frontInput.trim() || !backInput.trim()}
                  className="h-8 rounded-md bg-amber px-3 text-[12px] font-medium text-surface-1 disabled:opacity-45"
                >
                  Save Card
                </button>
              </div>
            </form>
          )}

          {currentCard ? (
            <div className="rounded-lg border border-border-hairline bg-surface-2 p-6">
              <div className="mb-4 flex items-center justify-between text-[12px] text-fg-muted">
                <span className="rounded-sm bg-surface-3 px-2 py-0.5 font-mono text-[11px] text-fg">
                  {currentCard.deck}
                </span>
                <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                  <span>state: {currentCard.state}</span>
                  <span>reps: {currentCard.reps}</span>
                  {onUpdateCard ? (
                    <button
                      type="button"
                      aria-label="Edit flashcard"
                      onClick={startEdit}
                      className="rounded p-1 text-fg-muted hover:bg-surface-3 hover:text-fg"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Delete flashcard"
                    onClick={() => void onDeleteCard(currentCard.id)}
                    className="rounded p-1 text-fg-muted hover:bg-danger/15 hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {editing ? (
                <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
                  <textarea
                    rows={2}
                    value={editFront}
                    onChange={(e) => setEditFront(e.target.value)}
                    className="w-full rounded-md border border-border-hairline bg-surface-0 p-2.5 text-[13px] text-fg"
                  />
                  <textarea
                    rows={3}
                    value={editBack}
                    onChange={(e) => setEditBack(e.target.value)}
                    className="w-full rounded-md border border-border-hairline bg-surface-0 p-2.5 text-[13px] text-fg"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="h-8 rounded-md border border-border-hairline px-3 text-[12px] text-fg-muted hover:text-fg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy || !editFront.trim() || !editBack.trim()}
                      className="h-8 rounded-md bg-amber px-3 text-[12px] font-medium text-surface-1 disabled:opacity-45"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="min-h-[84px] text-[15px] text-fg">
                    <ProseMarkdown content={currentCard.front} />
                  </div>

                  {showBack ? (
                    <div className="mt-5 border-t border-border-hairline pt-5">
                      <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-fg-muted">
                        Answer
                      </div>
                      <div className="text-[15px] text-fg">
                        <ProseMarkdown content={currentCard.back} />
                      </div>

                      <div className="mt-6 grid grid-cols-4 gap-2">
                        {RATINGS.map((r) => (
                          <button
                            key={r.value}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReview(r.value)}
                            className={`flex flex-col items-center rounded-md border bg-surface-1 px-2 py-2.5 text-[12px] font-medium transition-colors ${r.colorClass}`}
                          >
                            <span>
                              <span className="mr-1 font-mono text-[10px] opacity-65">[{r.value}]</span>
                              {r.label}
                            </span>
                            <span className="mt-0.5 font-mono text-[11px] tabular-nums opacity-80">
                              {currentCard.intervalPreviews?.[String(r.value)] ?? "—"}
                            </span>
                          </button>
                        ))}
                      </div>
                      <p className="mt-2.5 text-center font-mono text-[11px] text-fg-muted">
                        Keys [1]–[4] to rate
                      </p>
                    </div>
                  ) : (
                    <div className="mt-6 flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBack(true)}
                        className="inline-flex h-9 items-center gap-2 rounded-md bg-fg px-5 text-[13px] font-medium text-surface-1 hover:bg-white"
                      >
                        <Eye className="h-4 w-4" strokeWidth={1.75} />
                        Reveal Answer
                      </button>
                      <span className="font-mono text-[11px] text-fg-muted">Press Space to reveal</span>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-border-hairline bg-surface-2 p-8 text-center">
              <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-success" strokeWidth={1.75} />
              <p className="text-[14px] font-medium text-fg">
                {filtered.length === 0
                  ? "No flashcards yet. Generate cards from your Knowledge Graph or add one manually."
                  : "All due cards reviewed! Zero LLM calls were used during review."}
              </p>
              {filtered.length === 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerate()}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-md bg-amber px-4 text-[13px] font-medium text-surface-1"
                >
                  <Sparkles className="h-4 w-4" strokeWidth={1.75} />
                  Generate Starter Deck from Graph
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
