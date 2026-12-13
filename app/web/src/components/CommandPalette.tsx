import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  Code2,
  Compass,
  CornerDownLeft,
  FlaskConical,
  Layers,
  MessageSquare,
  Network,
  PenTool,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { cn } from "../lib/utils";
import type { ChatSession, GraphProposition } from "../types/api";
import { NativeDialog } from "./NativeDialog";

type CommandGroup = "Actions" | "Sessions" | "Knowledge Nodes";

interface CommandItem {
  readonly id: string;
  readonly group: CommandGroup;
  readonly title: string;
  readonly subtitle?: string;
  readonly run: () => void;
}

export interface CommandPaletteProps {
  readonly open: boolean;
  readonly chats: ChatSession[];
  readonly nodes: GraphProposition[];
  readonly onClose: () => void;
  readonly onSelectGraph: () => void;
  readonly onNewTeaching: () => void;
  readonly onSelectPractice: () => void;
  readonly onSelectFlashcards?: () => void;
  readonly onOpenDrawingPad?: () => void;
  readonly onOpenCodeGraph: () => void;
  readonly onOpenSettings: () => void;
  readonly onSelectChat: (chatId: string) => void;
  readonly onExploreNode: (prop: GraphProposition) => void;
}

export function CommandPalette({
  open,
  chats,
  nodes,
  onClose,
  onSelectGraph,
  onNewTeaching,
  onSelectPractice,
  onSelectFlashcards,
  onOpenDrawingPad,
  onOpenCodeGraph,
  onOpenSettings,
  onSelectChat,
  onExploreNode,
}: Readonly<CommandPaletteProps>) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIdx(0);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: "act-new",
        group: "Actions",
        title: "New Teaching Session",
        subtitle: "Start probing a new topic",
        run: onNewTeaching,
      },
      {
        id: "act-graph",
        group: "Actions",
        title: "Knowledge Graph Home",
        subtitle: "Interactive canvas & implication chains",
        run: onSelectGraph,
      },
      {
        id: "act-practice",
        group: "Actions",
        title: "Practice Strengthening",
        subtitle: "Open-ended reasoning drills",
        run: onSelectPractice,
      },
      ...(onSelectFlashcards
        ? [
            {
              id: "act-flashcards",
              group: "Actions" as const,
              title: "Flashcards",
              subtitle: "FSRS-6 spaced repetition review",
              run: onSelectFlashcards,
            },
          ]
        : []),
      {
        id: "act-codegraph",
        group: "Actions",
        title: "Open CodeGraph Explorer",
        subtitle: "Index and query local repositories",
        run: onOpenCodeGraph,
      },
      ...(onOpenDrawingPad
        ? [
            {
              id: "act-drawing",
              group: "Actions" as const,
              title: "Open Drawing Pad",
              subtitle: "Sketch diagrams and visual notes",
              run: onOpenDrawingPad,
            },
          ]
        : []),
      {
        id: "act-settings",
        group: "Actions",
        title: "Open Settings",
        subtitle: "Models, quota, graph tuning, appearance",
        run: onOpenSettings,
      },
    ];

    const sessionItems: CommandItem[] = chats.map((c) => ({
      id: `chat-${c.id}`,
      group: "Sessions",
      title: c.title,
      subtitle: `${c.messages.length} turns`,
      run: () => onSelectChat(c.id),
    }));

    const nodeItems: CommandItem[] = nodes.map((n) => ({
      id: `node-${n.id}`,
      group: "Knowledge Nodes",
      title: n.name,
      subtitle: n.statement,
      run: () => onExploreNode(n),
    }));

    return [...actions, ...sessionItems, ...nodeItems];
  }, [
    chats,
    nodes,
    onNewTeaching,
    onSelectGraph,
    onSelectPractice,
    onSelectFlashcards,
    onOpenDrawingPad,
    onOpenCodeGraph,
    onOpenSettings,
    onSelectChat,
    onExploreNode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 26);
    return allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.subtitle ?? "").toLowerCase().includes(q)
      )
      .slice(0, 32);
  }, [allItems, query]);

  const groupCounts = useMemo(() => {
    const counts: Record<CommandGroup, number> = {
      Actions: 0,
      Sessions: 0,
      "Knowledge Nodes": 0,
    };
    for (const item of filtered) {
      counts[item.group] += 1;
    }
    return counts;
  }, [filtered]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const safeActiveIdx =
    filtered.length > 0 ? Math.min(activeIdx, filtered.length - 1) : 0;

  useEffect(() => {
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-palette-idx="${safeActiveIdx}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [safeActiveIdx]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[safeActiveIdx]) {
      e.preventDefault();
      const target = filtered[safeActiveIdx];
      onClose();
      target.run();
    }
  };

  const renderIcon = (item: CommandItem, active: boolean) => {
    const accentCls = active ? "text-amber" : "text-fg-muted";
    if (item.id === "act-new") {
      return <Plus className="h-3.5 w-3.5 text-amber" strokeWidth={2} aria-hidden="true" />;
    }
    if (item.id === "act-graph") {
      return <Compass className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (item.id === "act-practice") {
      return <FlaskConical className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (item.id === "act-flashcards") {
      return <Layers className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (item.id === "act-codegraph") {
      return <Code2 className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (item.id === "act-drawing") {
      return <PenTool className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (item.id === "act-settings") {
      return <Settings className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (item.group === "Sessions") {
      return <MessageSquare className={cn("h-3.5 w-3.5", accentCls)} strokeWidth={1.75} aria-hidden="true" />;
    }
    return <Network className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />;
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabel="Command Palette"
      className="w-[min(600px,92vw)] overflow-hidden"
    >
      <div onKeyDown={handleKeyDown} className="flex flex-col">
        {/* Search Header */}
        <div className="flex items-center gap-3 border-b border-border-hairline px-4 py-3.5">
          <Search
            className={cn(
              "h-4 w-4 shrink-0 transition-colors duration-150",
              query ? "text-amber" : "text-fg-muted"
            )}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search commands, sessions, and knowledge nodes"
            placeholder="Jump to workspace, session, knowledge node, or action…"
            className="min-w-0 flex-1 bg-transparent text-[14.5px] text-fg placeholder:text-fg-muted focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="inline-flex h-6 min-h-[24px] w-6 min-w-[24px] shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
          <kbd className="shrink-0 rounded-md border border-border-hairline bg-surface-0 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted">
            Esc
          </kbd>
        </div>

        {/* Grouped Results */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[13.5px] font-medium text-fg">No matching results</p>
              <p className="mt-1 text-[12px] text-fg-muted">
                Try a different keyword for an action, session, or knowledge node.
              </p>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === safeActiveIdx;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              const isGroupStart = item.group !== prevGroup;

              return (
                <div key={item.id}>
                  {isGroupStart ? (
                    <div
                      className={cn(
                        "flex items-center justify-between px-2.5 pb-1.5 font-mono text-[11px] font-medium text-fg-muted",
                        idx === 0 ? "pt-1" : "mt-2 border-t border-border-hairline pt-2.5"
                      )}
                    >
                      <span>{item.group}</span>
                      <span className="tabular-nums opacity-75">{groupCounts[item.group]}</span>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    data-palette-idx={idx}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onClose();
                      item.run();
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-150",
                      active
                        ? "bg-surface-3 text-fg"
                        : "text-fg-muted hover:bg-surface-3/60 hover:text-fg"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors duration-150",
                          active
                            ? "border-border-strong bg-surface-2"
                            : "border-border-hairline bg-surface-1"
                        )}
                      >
                        {renderIcon(item, active)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-fg">
                          {item.title}
                        </span>
                        {item.subtitle ? (
                          <span className="block truncate text-[11.5px] text-fg-muted">
                            {item.subtitle}
                          </span>
                        ) : null}
                      </span>
                    </span>

                    {active ? (
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10.5px] text-fg-muted">
                        <CornerDownLeft className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Keycap Strip */}
        <div className="flex items-center justify-between border-t border-border-hairline bg-surface-0/70 px-4 py-2 text-[11px] text-fg-muted">
          <div className="flex items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border-hairline bg-surface-2 px-1 py-0.5 font-mono text-[10px] text-fg">
                ↑↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border-hairline bg-surface-2 px-1 py-0.5 font-mono text-[10px] text-fg">
                ↵
              </kbd>
              <span>Open</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="rounded border border-border-hairline bg-surface-2 px-1 py-0.5 font-mono text-[10px] text-fg">
                Esc
              </kbd>
              <span>Close</span>
            </span>
          </div>
          <span className="font-mono text-[10.5px] tabular-nums">
            {filtered.length} {filtered.length === 1 ? "result" : "results"}
          </span>
        </div>
      </div>
    </NativeDialog>
  );
}
