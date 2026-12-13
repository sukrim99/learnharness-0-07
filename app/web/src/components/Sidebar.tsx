import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  FlaskConical,
  Layers,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Pencil,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { isChatAwaitingAnswer } from "../lib/domain";
import { cn } from "../lib/utils";
import type { AgyUsageRow, ChatSession, JobItem, PracticeSet } from "../types/api";
import { BrandMark } from "./BrandMark";
import { InlineConfirmDelete } from "./InlineConfirmDelete";

export type WorkspaceView = "graph" | "session" | "practice" | "flashcards";
type FilterMode = "all" | "teach" | "practice";

export interface SidebarProps {
  readonly collapsed: boolean;
  readonly onToggleCollapse: () => void;
  readonly workspace: WorkspaceView;
  readonly activeChatId: string | null;
  readonly activePracticeId: string | null;
  readonly chats: ChatSession[];
  readonly practiceSets: PracticeSet[];
  readonly runningChatIds: string[];
  readonly jobs: JobItem[];
  readonly agyReady: boolean;
  readonly usage: AgyUsageRow[];
  readonly onSelectGraph: () => void;
  readonly onNewTeaching: () => void;
  readonly onSelectChat: (chatId: string) => void;
  readonly onRenameChat: (chatId: string, title: string) => void;
  readonly onDeleteChat: (chatId: string) => void;
  readonly dueFlashcardsCount?: number;
  readonly onSelectPractice: (setId?: string) => void;
  readonly onSelectFlashcards?: () => void;
  readonly onOpenDrawingPad?: () => void;
  readonly onOpenCodeGraph: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenPalette: () => void;
  readonly onAbortJob: (jobId: string) => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  workspace,
  activeChatId,
  activePracticeId,
  chats,
  practiceSets,
  runningChatIds,
  jobs,
  agyReady,
  usage,
  onSelectGraph,
  onNewTeaching,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  dueFlashcardsCount = 0,
  onSelectPractice,
  onSelectFlashcards,
  onOpenDrawingPad,
  onOpenCodeGraph,
  onOpenSettings,
  onOpenPalette,
  onAbortJob,
}: Readonly<SidebarProps>) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [dockExpanded, setDockExpanded] = useState(true);
  const [, setTick] = useState(0);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const activeJobs = jobs.filter((j) => j.status === "running" || j.status === "queued");
  const recentJobs = jobs.slice(0, 6);

  useEffect(() => {
    if (activeJobs.length === 0) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeJobs.length]);

  useEffect(() => {
    if (editingChatId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingChatId]);

  const query = search.trim().toLowerCase();
  const filteredChats = chats.filter((c) => {
    if (filter === "practice") return false;
    if (!query) return true;
    return c.title.toLowerCase().includes(query);
  });

  const filteredPractice = practiceSets.filter((ps) => {
    if (filter === "teach") return false;
    if (!query) return true;
    return ps.title.toLowerCase().includes(query);
  });

  const primaryUsage = usage[0];

  if (collapsed) {
    return (
      <aside
        aria-label="Workspace sidebar collapsed"
        className="flex h-full w-14 shrink-0 flex-col items-center border-r border-border-hairline bg-surface-0 py-2.5"
      >
        {/* Brand Home + Expand */}
        <button
          type="button"
          onClick={onSelectGraph}
          aria-label="LearnHarness — Knowledge Graph Home"
          title="LearnHarness — Knowledge Graph Home"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-surface-2"
        >
          <BrandMark size={24} />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand sidebar (Ctrl+B)"
          title="Expand sidebar (Ctrl+B)"
          className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
        >
          <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div className="my-2 h-px w-7 bg-border-hairline" />

        {/* Quick Actions */}
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onNewTeaching}
            aria-label="New Session"
            title="New Session"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-fg text-surface-1 transition-opacity duration-150 hover:opacity-90 active:translate-y-[0.5px]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Command Palette (Ctrl+K)"
            title="Command Palette (Ctrl+K)"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-hairline bg-surface-1 text-fg-muted transition-colors duration-150 hover:border-border-strong hover:bg-surface-2 hover:text-fg"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="my-2 h-px w-7 bg-border-hairline" />

        {/* Workspace Rail */}
        <nav aria-label="Primary workspaces" className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onSelectGraph}
            aria-label="Knowledge Graph"
            title="Knowledge Graph"
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150",
              workspace === "graph"
                ? "lh-elevation-sm border-border-hairline bg-surface-3 text-amber"
                : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onSelectPractice()}
            aria-label="Practice"
            title="Practice"
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150",
              workspace === "practice"
                ? "lh-elevation-sm border-border-hairline bg-surface-3 text-amber"
                : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            <FlaskConical className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {onSelectFlashcards ? (
            <button
              type="button"
              onClick={onSelectFlashcards}
              aria-label={
                dueFlashcardsCount > 0 ? `Flashcards (${dueFlashcardsCount} due)` : "Flashcards"
              }
              title={
                dueFlashcardsCount > 0 ? `Flashcards (${dueFlashcardsCount} due)` : "Flashcards"
              }
              className={cn(
                "relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150",
                workspace === "flashcards"
                  ? "lh-elevation-sm border-border-hairline bg-surface-3 text-amber"
                  : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
              )}
            >
              <Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {dueFlashcardsCount > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-amber px-1 font-mono text-[9px] font-bold leading-none text-surface-0 tabular-nums">
                  {dueFlashcardsCount > 99 ? "99+" : dueFlashcardsCount}
                </span>
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            onClick={onOpenCodeGraph}
            aria-label="CodeGraph Explorer"
            title="CodeGraph Explorer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
          >
            <Code2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {onOpenDrawingPad ? (
            <button
              type="button"
              onClick={onOpenDrawingPad}
              aria-label="Drawing Pad"
              title="Drawing Pad"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-transparent text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
            >
              <PenTool className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </nav>

        {/* Pinned Bottom Status & Settings */}
        <div className="mt-auto flex flex-col items-center gap-2 pt-2">
          {activeJobs.length > 0 ? (
            <span
              title={`${activeJobs.length} background job(s) running`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber/25 bg-amber/12 text-amber"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            </span>
          ) : null}

          <span
            title={agyReady ? "AGY CLI ready" : "AGY CLI probing"}
            className={cn(
              "h-2 w-2 rounded-full",
              agyReady ? "bg-success" : "bg-amber"
            )}
          />

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
          >
            <Settings className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Workspace navigation"
      className="flex h-full w-[268px] shrink-0 flex-col border-r border-border-hairline bg-surface-0"
    >
      {/* Header: BrandMark + Collapse */}
      <div className="flex h-13 shrink-0 items-center justify-between border-b border-border-hairline px-3">
        <button
          type="button"
          onClick={onSelectGraph}
          aria-label="LearnHarness — Knowledge Graph Home"
          className="inline-flex min-w-0 items-center rounded-lg px-1.5 py-1 text-left transition-colors duration-150 hover:bg-surface-2"
        >
          <BrandMark size={24} showWordmark />
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar (Ctrl+B)"
          title="Collapse sidebar (Ctrl+B)"
          className="inline-flex h-7 min-h-[24px] w-7 min-w-[24px] shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
        >
          <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Primary Action Block: New Session + Raycast-style Quick Jump */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-border-hairline p-3">
        <button
          type="button"
          onClick={onNewTeaching}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-fg px-3 text-[13px] font-semibold text-surface-1 transition-[opacity,transform] duration-150 hover:opacity-92 active:translate-y-[0.5px]"
        >
          <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          <span>New Session</span>
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Open Command Palette (Ctrl+K)"
          className="flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-border-hairline bg-surface-1 px-2.5 text-[12.5px] text-fg-muted transition-colors duration-150 hover:border-border-strong hover:bg-surface-2 hover:text-fg"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">Search or jump…</span>
          </span>
          <kbd className="shrink-0 rounded border border-border-hairline bg-surface-0 px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Single-Column Vertical Workspace Navigation */}
      <nav
        aria-label="Primary workspaces"
        className="flex shrink-0 flex-col gap-0.5 border-b border-border-hairline px-2.5 py-2"
      >
        <button
          type="button"
          onClick={onSelectGraph}
          aria-current={workspace === "graph" ? "page" : undefined}
          className={cn(
            "flex h-8.5 w-full items-center gap-2.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors duration-150",
            workspace === "graph"
              ? "lh-elevation-sm border-border-hairline bg-surface-3 text-fg"
              : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
          )}
        >
          <Compass
            className={cn("h-4 w-4 shrink-0", workspace === "graph" ? "text-amber" : "")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="truncate">Knowledge Graph</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPractice()}
          aria-current={workspace === "practice" ? "page" : undefined}
          className={cn(
            "flex h-8.5 w-full items-center gap-2.5 rounded-lg border px-2.5 text-[13px] font-medium transition-colors duration-150",
            workspace === "practice"
              ? "lh-elevation-sm border-border-hairline bg-surface-3 text-fg"
              : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
          )}
        >
          <FlaskConical
            className={cn("h-4 w-4 shrink-0", workspace === "practice" ? "text-amber" : "")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="truncate">Practice</span>
        </button>

        {onSelectFlashcards ? (
          <button
            type="button"
            onClick={onSelectFlashcards}
            aria-current={workspace === "flashcards" ? "page" : undefined}
            className={cn(
              "flex h-8.5 w-full items-center justify-between gap-2 rounded-lg border px-2.5 text-[13px] font-medium transition-colors duration-150",
              workspace === "flashcards"
                ? "lh-elevation-sm border-border-hairline bg-surface-3 text-fg"
                : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Layers
                className={cn("h-4 w-4 shrink-0", workspace === "flashcards" ? "text-amber" : "")}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate">Flashcards</span>
            </span>
            {dueFlashcardsCount > 0 ? (
              <span className="shrink-0 rounded-full border border-amber/30 bg-amber/15 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold leading-none text-amber tabular-nums">
                {dueFlashcardsCount}
              </span>
            ) : null}
          </button>
        ) : null}

        <button
          type="button"
          onClick={onOpenCodeGraph}
          className="flex h-8.5 w-full items-center gap-2.5 rounded-lg border border-transparent px-2.5 text-[13px] font-medium text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
        >
          <Code2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">CodeGraph</span>
        </button>

        {onOpenDrawingPad ? (
          <button
            type="button"
            onClick={onOpenDrawingPad}
            className="flex h-8.5 w-full items-center gap-2.5 rounded-lg border border-transparent px-2.5 text-[13px] font-medium text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
          >
            <PenTool className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">Drawing Pad</span>
          </button>
        ) : null}
      </nav>

      {/* Sessions Section: Filter + Segmented Switch */}
      <div className="flex shrink-0 flex-col gap-2 px-3 pt-2.5 pb-2">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter sessions and practice sets"
            placeholder="Filter sessions…"
            className="h-8 w-full rounded-lg border border-border-hairline bg-surface-1 pl-8 pr-7 text-[12.5px] text-fg placeholder:text-fg-muted transition-colors duration-150 focus:border-border-strong focus:outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear session filter"
              className="absolute right-1 inline-flex h-6 min-h-[24px] w-6 min-w-[24px] items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="Filter session type"
          className="grid grid-cols-3 rounded-lg border border-border-hairline bg-surface-1 p-0.5 text-[11.5px]"
        >
          {(
            [
              { id: "all", label: "All", count: chats.length + practiceSets.length },
              { id: "teach", label: "Teaching", count: chats.length },
              { id: "practice", label: "Practice", count: practiceSets.length },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              aria-pressed={filter === item.id}
              className={cn(
                "inline-flex h-6 items-center justify-center gap-1 rounded-[6px] font-medium transition-colors duration-150 tabular-nums",
                filter === item.id
                  ? "bg-accent text-fg"
                  : "text-fg-muted hover:text-fg"
              )}
            >
              <span>{item.label}</span>
              <span className="font-mono text-[10px] opacity-75">{item.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Sessions + Practice Sets List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {filteredChats.length === 0 && filteredPractice.length === 0 ? (
          <div className="px-3 py-8 text-center text-[12px] text-fg-muted">
            {query ? "No matching sessions or practice sets." : "No sessions yet."}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {filteredChats.map((chat) => {
              const isSelected = workspace === "session" && activeChatId === chat.id;
              const isRunning = runningChatIds.includes(chat.id);
              const awaiting = !isRunning && isChatAwaitingAnswer(chat);
              const isEditing = editingChatId === chat.id;

              return (
                <div
                  key={chat.id}
                  className={cn(
                    "group relative flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 transition-colors duration-150",
                    isSelected
                      ? "border-border-hairline bg-surface-3 text-fg"
                      : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  {isEditing ? (
                    <input
                      ref={renameInputRef}
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label={`Rename ${chat.title}`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const trimmed = editTitle.trim();
                          if (trimmed) onRenameChat(chat.id, trimmed);
                          setEditingChatId(null);
                        } else if (e.key === "Escape") {
                          setEditingChatId(null);
                        }
                      }}
                      onBlur={() => {
                        const trimmed = editTitle.trim();
                        if (trimmed && trimmed !== chat.title) {
                          onRenameChat(chat.id, trimmed);
                        }
                        setEditingChatId(null);
                      }}
                      className="h-6 w-full rounded-md border border-amber bg-surface-0 px-2 text-[12.5px] text-fg focus:outline-none"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectChat(chat.id)}
                        title={chat.title}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "h-1.5 w-1.5 shrink-0 rounded-full transition-colors",
                            isRunning
                              ? "animate-pulse bg-amber"
                              : awaiting
                                ? "bg-amber"
                                : isSelected
                                  ? "bg-fg"
                                  : "bg-fg-muted/40"
                          )}
                        />
                        <span
                          className={cn(
                            "truncate text-[13px]",
                            isSelected ? "font-medium text-fg" : "font-normal"
                          )}
                        >
                          {chat.title}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
                        <button
                          type="button"
                          aria-label={`Rename session ${chat.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingChatId(chat.id);
                            setEditTitle(chat.title);
                          }}
                          className="inline-flex h-6 min-h-[24px] w-6 min-w-[24px] items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
                        >
                          <Pencil className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <InlineConfirmDelete
                          label={chat.title}
                          onConfirm={() => onDeleteChat(chat.id)}
                        />
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {filteredPractice.length > 0 && filter === "all" && filteredChats.length > 0 ? (
              <div className="my-1.5 border-t border-border-hairline" />
            ) : null}

            {filteredPractice.map((ps) => {
              const isSelected = workspace === "practice" && activePracticeId === ps.id;
              const gradedCount = ps.problems.filter((p) => p.grade !== null).length;
              return (
                <button
                  key={ps.id}
                  type="button"
                  onClick={() => onSelectPractice(ps.id)}
                  title={ps.title}
                  className={cn(
                    "flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-left transition-colors duration-150",
                    isSelected
                      ? "border-border-hairline bg-surface-3 text-fg"
                      : "border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FlaskConical
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        isSelected ? "text-amber" : "text-amber/75"
                      )}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span
                      className={cn(
                        "truncate text-[12.5px]",
                        isSelected ? "font-medium text-fg" : "font-normal"
                      )}
                    >
                      {ps.title}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-md border border-border-hairline bg-surface-1 px-1.5 py-0.5 font-mono text-[10px] leading-none text-fg-muted tabular-nums">
                    {gradedCount}/{ps.problems.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pinned Footer: Background Agents Drawer + Utility Bar */}
      <div className="shrink-0 border-t border-border-hairline bg-surface-0">
        {recentJobs.length > 0 ? (
          <div className="border-b border-border-hairline">
            <button
              type="button"
              onClick={() => setDockExpanded((v) => !v)}
              aria-expanded={dockExpanded}
              className="flex h-8 w-full items-center justify-between px-3 text-[11.5px] font-medium text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
            >
              <span className="inline-flex items-center gap-1.5">
                {activeJobs.length > 0 ? (
                  <Loader2
                    className="h-3 w-3 animate-spin text-amber"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <Activity
                    className="h-3 w-3 text-fg-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>Background Agents</span>
                <span className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10px] leading-none text-fg-muted tabular-nums">
                  {activeJobs.length > 0 ? `${activeJobs.length} active` : "idle"}
                </span>
              </span>
              {dockExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {dockExpanded ? (
              <div className="max-h-32 space-y-1 overflow-y-auto px-2 pb-2">
                {recentJobs.map((job) => {
                  const isActive = job.status === "running" || job.status === "queued";
                  return (
                    <div
                      key={job.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border-hairline bg-surface-1 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full",
                              isActive
                                ? "animate-pulse bg-amber"
                                : job.status === "error"
                                  ? "bg-danger"
                                  : "bg-success"
                            )}
                          />
                          <span className="truncate font-medium text-fg">{job.title}</span>
                        </div>
                        <div className="truncate pl-3 font-mono text-[10px] text-fg-muted tabular-nums">
                          {job.detail || job.status} · {job.elapsed}s
                        </div>
                      </div>
                      {isActive ? (
                        <button
                          type="button"
                          onClick={() => onAbortJob(job.id)}
                          aria-label={`Cancel job ${job.title}`}
                          className="inline-flex h-6 min-h-[24px] w-6 min-w-[24px] shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-danger/15 hover:text-danger"
                        >
                          <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Bottom Utility Bar: AGY Status + Settings */}
        <div className="flex h-11 items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn(
                "h-2 w-2 shrink-0 rounded-full",
                agyReady ? "bg-success" : "bg-amber"
              )}
            />
            <span className="truncate font-mono text-[11px] text-fg-muted tabular-nums">
              {agyReady
                ? primaryUsage
                  ? `AGY · ${primaryUsage.remaining}`
                  : "AGY CLI ready"
                : "AGY probing…"}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-7.5 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
