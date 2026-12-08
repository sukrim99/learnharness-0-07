import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Code2,
  Compass,
  FlaskConical,
  Layers,
  PenTool,
  Loader2,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { isChatAwaitingAnswer } from "../lib/domain";
import { cn } from "../lib/utils";
import type { AgyUsageRow, ChatSession, JobItem, PracticeSet } from "../types/api";
import { InlineConfirmDelete } from "./InlineConfirmDelete";

export type WorkspaceView = "graph" | "session" | "practice" | "flashcards";
type FilterMode = "all" | "teach" | "practice";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  workspace: WorkspaceView;
  activeChatId: string | null;
  activePracticeId: string | null;
  chats: ChatSession[];
  practiceSets: PracticeSet[];
  runningChatIds: string[];
  jobs: JobItem[];
  agyReady: boolean;
  usage: AgyUsageRow[];
  onSelectGraph: () => void;
  onNewTeaching: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => void;
  onDeleteChat: (chatId: string) => void;
  dueFlashcardsCount?: number;
  onSelectPractice: (setId?: string) => void;
  onSelectFlashcards?: () => void;
  onOpenDrawingPad?: () => void;
  onOpenCodeGraph: () => void;
  onOpenSettings: () => void;
  onOpenPalette: () => void;
  onAbortJob: (jobId: string) => void;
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
}: SidebarProps) {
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
        className="flex h-full w-12 shrink-0 flex-col items-center border-r border-border-hairline bg-surface-0 py-2.5"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand sidebar (Ctrl+B)"
          title="Expand sidebar (Ctrl+B)"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <div className="my-2 h-px w-6 bg-border-hairline" />

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onSelectGraph}
            aria-label="Knowledge Graph"
            title="Knowledge Graph"
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
              workspace === "graph"
                ? "bg-surface-3 text-fg border border-border-hairline"
                : "text-fg-muted hover:bg-surface-3 hover:text-fg"
            )}
          >
            <Network className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNewTeaching}
            aria-label="New Teaching session"
            title="New Teaching session"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSelectPractice()}
            aria-label="Practice Strengthening"
            title="Practice Strengthening"
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
              workspace === "practice"
                ? "bg-surface-3 text-fg border border-border-hairline"
                : "text-fg-muted hover:bg-surface-3 hover:text-fg"
            )}
          >
            <FlaskConical className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          {onSelectFlashcards && (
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
                "relative inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                workspace === "flashcards"
                  ? "border border-border-hairline bg-surface-3 text-fg"
                  : "text-fg-muted hover:bg-surface-3 hover:text-fg"
              )}
            >
              <Layers className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {dueFlashcardsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-amber px-0.5 font-mono text-[9px] font-bold leading-none text-surface-0 tabular-nums">
                  {dueFlashcardsCount > 99 ? "99+" : dueFlashcardsCount}
                </span>
              )}
            </button>
          )}
          {onOpenDrawingPad && (
            <button
              type="button"
              onClick={onOpenDrawingPad}
              aria-label="Drawing Pad"
              title="Drawing Pad"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
            >
              <PenTool className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCodeGraph}
            aria-label="CodeGraph Explorer"
            title="CodeGraph Explorer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Code2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Command Palette (Ctrl+K)"
            title="Command Palette (Ctrl+K)"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-auto flex flex-col items-center gap-2">
          {activeJobs.length > 0 ? (
            <span
              title={`${activeJobs.length} background job(s) running`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-amber/15 text-amber"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
            </span>
          ) : null}
          <span
            title={agyReady ? "AGY CLI ready" : "AGY CLI offline"}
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
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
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
      className="flex h-full w-[272px] shrink-0 flex-col border-r border-border-hairline bg-surface-0"
    >
      {/* Header: Geometric Knowledge Graph Brand + Collapse */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border-hairline px-3">
        <button
          type="button"
          onClick={onSelectGraph}
          className="flex items-center gap-2.5 rounded-md px-1 py-1 text-left transition-colors hover:bg-surface-2"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5 shrink-0 text-amber"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="6" cy="7" r="2.2" />
            <circle cx="18" cy="7" r="2.2" />
            <circle cx="12" cy="17.5" r="2.2" />
            <path d="M8.1 7.6 15.9 7.6" />
            <path d="M7.1 9 10.9 15.6" />
            <path d="M16.9 9 13.1 15.6" />
          </svg>
          <span className="text-[13.5px] font-semibold tracking-tight text-fg">LearnHarness</span>
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar (Ctrl+B)"
          title="Collapse sidebar (Ctrl+B)"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Primary Actions & Workspace Nav */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-border-hairline p-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onNewTeaching}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[13px] font-medium text-fg transition-colors hover:bg-surface-3"
          >
            <Plus className="h-3.5 w-3.5 text-amber" strokeWidth={2} aria-hidden="true" />
            <span>New Teaching</span>
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette (Ctrl+K)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-1 px-2 text-[11.5px] text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <kbd className="font-mono text-[10.5px]">Ctrl+K</kbd>
          </button>
        </div>

        <nav aria-label="Primary workspaces" className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={onSelectGraph}
            className={cn(
              "inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-colors",
              workspace === "graph"
                ? "border border-border-hairline bg-surface-3 text-fg"
                : "text-fg-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            <Compass className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Graph</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectPractice()}
            className={cn(
              "inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium transition-colors",
              workspace === "practice"
                ? "border border-border-hairline bg-surface-3 text-fg"
                : "text-fg-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            <FlaskConical className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Practice</span>
          </button>
          <button
            type="button"
            onClick={onOpenCodeGraph}
            className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <Code2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Code</span>
          </button>
        </nav>

        {(onSelectFlashcards || onOpenDrawingPad) && (
          <div className="grid grid-cols-2 gap-1">
            {onSelectFlashcards && (
              <button
                type="button"
                onClick={onSelectFlashcards}
                className={cn(
                  "inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-medium transition-colors",
                  workspace === "flashcards"
                    ? "border border-border-hairline bg-surface-3 text-fg"
                    : "text-fg-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Flashcards</span>
                {dueFlashcardsCount > 0 && (
                  <span className="rounded-sm bg-amber/20 px-1 py-0.5 font-mono text-[10px] leading-none text-amber tabular-nums">
                    {dueFlashcardsCount}
                  </span>
                )}
              </button>
            )}
            {onOpenDrawingPad && (
              <button
                type="button"
                onClick={onOpenDrawingPad}
                className="inline-flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <PenTool className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Drawing Pad</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Instant Search + Segmented Filter */}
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
            className="h-8 w-full rounded-md border border-border-hairline bg-surface-1 pl-8 pr-7 text-[12.5px] text-fg placeholder:text-fg-muted focus:border-border-strong focus:outline-none"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear session filter"
              className="absolute right-1 inline-flex h-6 w-6 items-center justify-center rounded text-fg-muted hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div
          role="group"
          aria-label="Filter session type"
          className="grid grid-cols-3 rounded-md border border-border-hairline bg-surface-1 p-0.5 text-[11.5px]"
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
                "inline-flex h-6 items-center justify-center gap-1 rounded-[5px] font-medium transition-colors tabular-nums",
                filter === item.id
                  ? "bg-accent text-fg"
                  : "text-fg-muted hover:text-fg"
              )}
            >
              <span>{item.label}</span>
              <span className="text-[10.5px] opacity-75">{item.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Sessions + Practice Sets List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
        {filteredChats.length === 0 && filteredPractice.length === 0 ? (
          <div className="px-2 py-6 text-center text-[12px] text-fg-muted">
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
                    "group relative flex min-h-[34px] items-center gap-1.5 rounded-md px-2 py-1 transition-colors",
                    isSelected
                      ? "border border-border-hairline bg-surface-3 text-fg"
                      : "border border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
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
                      className="h-6 w-full rounded border border-amber bg-surface-0 px-1.5 text-[12.5px] text-fg focus:outline-none"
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
                            "h-1.5 w-1.5 shrink-0 rounded-full",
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

                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                        <button
                          type="button"
                          aria-label={`Rename session ${chat.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingChatId(chat.id);
                            setEditTitle(chat.title);
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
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
                    "flex min-h-[34px] w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left transition-colors",
                    isSelected
                      ? "border border-border-hairline bg-surface-3 text-fg"
                      : "border border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber/85" strokeWidth={1.75} aria-hidden="true" />
                    <span className="truncate text-[12.5px]">{ps.title}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10.5px] text-fg-muted tabular-nums">
                    {gradedCount}/{ps.problems.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Background Agents Dock + AGY Status + Settings */}
      <div className="shrink-0 border-t border-border-hairline bg-surface-0">
        {recentJobs.length > 0 ? (
          <div className="border-b border-border-hairline">
            <button
              type="button"
              onClick={() => setDockExpanded((v) => !v)}
              aria-expanded={dockExpanded}
              className="flex h-7 w-full items-center justify-between px-3 text-[11.5px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <span className="inline-flex items-center gap-1.5">
                {activeJobs.length > 0 ? (
                  <Loader2 className="h-3 w-3 animate-spin text-amber" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Activity className="h-3 w-3 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  Background Agents{" "}
                  <span className="font-mono tabular-nums">
                    ({activeJobs.length > 0 ? `${activeJobs.length} active` : "idle"})
                  </span>
                </span>
              </span>
              {dockExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {dockExpanded ? (
              <div className="max-h-28 space-y-1 overflow-y-auto px-2 pb-2">
                {recentJobs.map((job) => {
                  const isActive = job.status === "running" || job.status === "queued";
                  return (
                    <div
                      key={job.id}
                      className="flex items-center justify-between gap-2 rounded bg-surface-1 px-2 py-1 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full",
                              isActive
                                ? "bg-amber"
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
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-muted hover:bg-danger/15 hover:text-danger"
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

        <div className="flex h-10 items-center justify-between px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "h-2 w-2 shrink-0 rounded-full",
                agyReady ? "bg-success" : "bg-amber"
              )}
            />
            <span className="truncate text-[11.5px] text-fg-muted tabular-nums">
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
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
