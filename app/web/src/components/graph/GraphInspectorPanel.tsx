import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Copy, FlaskConical, MessageSquarePlus, X } from "lucide-react";
import { clusterColorForIndex } from "../../lib/domain";
import type { CanvasNodeItem, GraphChain, GraphProposition, ThinkingLevel } from "../../types/api";
import { InlineConfirmDelete } from "../InlineConfirmDelete";
import { InlineMathMarkdown } from "../ProseMarkdown";

export interface GraphInspectorPanelProps {
  readonly selectedProposition: GraphProposition;
  readonly selectedCluster?: { id: string; label: string; colorIdx: number };
  readonly connectedChains: { incoming: GraphChain[]; outgoing: GraphChain[] };
  readonly nodeById: Map<string, CanvasNodeItem>;
  readonly sourceTitles: Record<string, string>;
  readonly modelId: string;
  readonly effort: ThinkingLevel;
  readonly onSelectNode: (nodeId: string | null) => void;
  readonly onOpenChat: (chatId: string) => void;
  readonly onCreateSession: (topic: string, modelId: string, effort: ThinkingLevel) => Promise<void>;
  readonly onPracticeFromNodes: (
    title: string,
    props: Array<{ id?: string; name: string; statement: string }>
  ) => Promise<void>;
  readonly onDeleteTarget: (targetId: string) => Promise<void>;
}

export const GraphInspectorPanel = memo(function GraphInspectorPanel({
  selectedProposition,
  selectedCluster,
  connectedChains,
  nodeById,
  sourceTitles,
  modelId,
  effort,
  onSelectNode,
  onOpenChat,
  onCreateSession,
  onPracticeFromNodes,
  onDeleteTarget,
}: GraphInspectorPanelProps) {
  const [copiedId, setCopiedId] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopiedId(false);
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, [selectedProposition.id]);

  const handleCopyId = useCallback(async () => {
    const idText = selectedProposition.id;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(idText);
      } else {
        const ta = document.createElement("textarea");
        ta.value = idText;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedId(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // Clipboard write unavailable in restricted context
    }
  }, [selectedProposition.id]);

  const clusterColor = selectedCluster ? clusterColorForIndex(selectedCluster.colorIdx) : null;
  const totalImplications = connectedChains.incoming.length + connectedChains.outgoing.length;
  const uniqueSources = Array.from(new Set(selectedProposition.provenance.map((p) => p.chatId)));

  return (
    <aside
      aria-label="Node inspector"
      className="absolute top-[72px] right-3 bottom-3 z-30 flex w-[360px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-border-hairline bg-surface-2/95 backdrop-blur-xl shadow-[0_20px_50px_-12px_rgba(0,0,0,0.55)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-border-hairline px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15.5px] font-semibold leading-snug tracking-tight text-fg">
            {selectedProposition.name}
          </h2>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-0.5 rounded-md border border-border-hairline bg-surface-0 pl-2 pr-0.5 py-0.5">
              <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                {selectedProposition.id}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyId()}
                aria-label={copiedId ? "Node ID copied" : "Copy node ID"}
                title={copiedId ? "Copied" : "Copy node ID"}
                className="inline-flex h-6 w-6 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
              >
                {copiedId ? (
                  <Check className="h-3 w-3 text-success" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>

            {selectedCluster && clusterColor ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium text-fg"
                style={{
                  backgroundColor: `rgba(${clusterColor.rgb[0]}, ${clusterColor.rgb[1]}, ${clusterColor.rgb[2]}, 0.14)`,
                  border: `1px solid rgba(${clusterColor.rgb[0]}, ${clusterColor.rgb[1]}, ${clusterColor.rgb[2]}, 0.35)`,
                }}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: clusterColor.hex }}
                  aria-hidden="true"
                />
                <span className="max-w-[155px] truncate">{selectedCluster.label}</span>
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectNode(null)}
          aria-label="Close node inspector"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Sections */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Statement */}
        <section className="border-b border-border-hairline px-4 py-4">
          <h3 className="mb-2 text-[12px] font-semibold text-fg-muted">Statement</h3>
          <div className="text-[13.5px] leading-relaxed text-fg">
            <InlineMathMarkdown content={selectedProposition.statement} />
          </div>
          {selectedProposition.aliases && selectedProposition.aliases.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedProposition.aliases.map((al) => (
                <span
                  key={al}
                  className="rounded-md bg-surface-0 px-2 py-0.5 text-[11px] text-fg-muted"
                >
                  {al}
                </span>
              ))}
            </div>
          ) : null}
        </section>

        {/* Implications */}
        {totalImplications > 0 ? (
          <section className="border-b border-border-hairline px-4 py-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-[12px] font-semibold text-fg-muted">Implications</h3>
              <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                {totalImplications}
              </span>
            </div>

            {connectedChains.incoming.length > 0 ? (
              <div className="mb-3 space-y-1.5">
                <div className="text-[11.5px] font-medium text-fg-muted">Follows from</div>
                <div className="space-y-1.5">
                  {connectedChains.incoming.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex flex-wrap items-center gap-1.5 rounded-xl bg-surface-0 p-2 text-[12px]"
                    >
                      {ch.premises.map((pid) => (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => onSelectNode(pid)}
                          className="inline-flex min-h-[24px] items-center rounded-md bg-surface-2 px-2 py-0.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3 hover:text-amber"
                        >
                          {nodeById.get(pid)?.label ?? pid}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {connectedChains.outgoing.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11.5px] font-medium text-fg-muted">Supports</div>
                <div className="space-y-1">
                  {connectedChains.outgoing.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectNode(ch.conclusion)}
                      className="flex min-h-[32px] w-full items-center justify-between gap-2 rounded-xl bg-surface-0 px-3 py-1.5 text-left text-[12.5px] font-medium text-fg transition-colors hover:bg-surface-3"
                    >
                      <span className="truncate">
                        {nodeById.get(ch.conclusion)?.label ?? ch.conclusion}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-fg-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Provenance */}
        <section className="px-4 py-4">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-[12px] font-semibold text-fg-muted">Provenance</h3>
            {uniqueSources.length > 0 ? (
              <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                {uniqueSources.length}
              </span>
            ) : null}
          </div>

          {uniqueSources.length === 0 ? (
            <p className="text-[12.5px] text-fg-muted">No recorded provenance.</p>
          ) : (
            <div className="space-y-1.5">
              {uniqueSources.map((cid) => {
                const label = sourceTitles[cid] ?? cid;
                const isSession = cid.startsWith("chat_");
                return isSession ? (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => onOpenChat(cid)}
                    className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-xl bg-surface-0 px-3 py-1.5 text-left text-[12.5px] font-medium text-fg transition-colors hover:bg-surface-3"
                  >
                    <span className="truncate">{label}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-fg-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <div
                    key={cid}
                    className="rounded-xl bg-surface-0 px-3 py-2 text-[12px] text-fg-muted"
                  >
                    {label}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Action Footer */}
      <div className="flex flex-col gap-2.5 border-t border-border-hairline bg-surface-0/70 p-3.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              void onCreateSession(
                `Explore ${selectedProposition.name}: ${selectedProposition.statement}`,
                modelId,
                effort
              )
            }
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-fg px-3 text-[12.5px] font-semibold text-surface-1 transition-opacity hover:opacity-90 active:translate-y-[0.5px]"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Explore</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void onPracticeFromNodes(selectedProposition.name, [
                {
                  id: selectedProposition.id,
                  name: selectedProposition.name,
                  statement: selectedProposition.statement,
                },
              ])
            }
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border-hairline bg-surface-2 px-3 text-[12.5px] font-medium text-fg transition-colors hover:bg-surface-3 active:translate-y-[0.5px]"
          >
            <FlaskConical className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span>Practice</span>
          </button>
        </div>

        <div className="flex items-center justify-end">
          <InlineConfirmDelete
            label={selectedProposition.name}
            buttonLabel="Delete Node"
            compact={false}
            onConfirm={() => {
              const idToDelete = selectedProposition.id;
              onSelectNode(null);
              void onDeleteTarget(idToDelete);
            }}
          />
        </div>
      </div>
    </aside>
  );
});
