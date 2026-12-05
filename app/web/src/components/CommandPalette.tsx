import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import {
  Code2,
  Compass,
  FlaskConical,
  MessageSquare,
  Network,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { cn } from "../lib/utils";
import type { ChatSession, GraphProposition } from "../types/api";
import { NativeDialog } from "./NativeDialog";

interface CommandItem {
  id: string;
  group: "Actions" | "Sessions" | "Knowledge Nodes";
  title: string;
  subtitle?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  chats: ChatSession[];
  nodes: GraphProposition[];
  onClose: () => void;
  onSelectGraph: () => void;
  onNewTeaching: () => void;
  onSelectPractice: () => void;
  onOpenCodeGraph: () => void;
  onOpenSettings: () => void;
  onSelectChat: (chatId: string) => void;
  onExploreNode: (prop: GraphProposition) => void;
}

export function CommandPalette({
  open,
  chats,
  nodes,
  onClose,
  onSelectGraph,
  onNewTeaching,
  onSelectPractice,
  onOpenCodeGraph,
  onOpenSettings,
  onSelectChat,
  onExploreNode,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
    }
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
      {
        id: "act-codegraph",
        group: "Actions",
        title: "Open CodeGraph Explorer",
        subtitle: "Index and query local repositories",
        run: onOpenCodeGraph,
      },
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
    onOpenCodeGraph,
    onOpenSettings,
    onSelectChat,
    onExploreNode,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 24);
    return allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.subtitle ?? "").toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[activeIdx]) {
      e.preventDefault();
      const target = filtered[activeIdx];
      onClose();
      target.run();
    }
  };

  const renderIcon = (item: CommandItem) => {
    if (item.id === "act-new") return <Plus className="h-3.5 w-3.5 text-amber" aria-hidden="true" />;
    if (item.id === "act-graph") return <Compass className="h-3.5 w-3.5" aria-hidden="true" />;
    if (item.id === "act-practice") return <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />;
    if (item.id === "act-codegraph") return <Code2 className="h-3.5 w-3.5" aria-hidden="true" />;
    if (item.id === "act-settings") return <Settings className="h-3.5 w-3.5" aria-hidden="true" />;
    if (item.group === "Sessions") return <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />;
    return <Network className="h-3.5 w-3.5 text-amber" aria-hidden="true" />;
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabel="Command Palette"
      className="w-[min(580px,92vw)] overflow-hidden"
    >
      <div onKeyDown={handleKeyDown} className="flex flex-col">
        <div className="flex items-center gap-2.5 border-b border-border-hairline px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search commands, sessions, and knowledge nodes"
            placeholder="Jump to session, knowledge node, or action…"
            className="w-full bg-transparent text-[14px] text-fg placeholder:text-fg-muted focus:outline-none"
          />
          <kbd className="rounded border border-border-hairline bg-surface-0 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted">
            Esc
          </kbd>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-fg-muted">
              No matching commands, sessions, or nodes.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIdx;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <div key={item.id}>
                  {item.group !== prevGroup ? (
                    <div className="px-2.5 pt-2 pb-1 font-mono text-[10.5px] font-medium text-fg-muted">
                      {item.group}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onClose();
                      item.run();
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left transition-colors",
                      active ? "bg-surface-3 text-fg" : "text-fg-muted hover:bg-surface-3/60"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {renderIcon(item)}
                      <span className="truncate text-[13px] font-medium text-fg">
                        {item.title}
                      </span>
                    </span>
                    {item.subtitle ? (
                      <span className="max-w-[220px] truncate text-[11.5px] text-fg-muted">
                        {item.subtitle}
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border-hairline bg-surface-0/60 px-4 py-2 font-mono text-[11px] text-fg-muted">
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </NativeDialog>
  );
}
