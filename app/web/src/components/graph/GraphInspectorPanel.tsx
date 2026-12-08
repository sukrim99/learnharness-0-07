import { memo } from "react";
import { ArrowRight, FlaskConical, MessageSquarePlus, X } from "lucide-react";
import { clusterColorForIndex } from "../../lib/domain";
import type { CanvasNodeItem, GraphChain, GraphProposition, ThinkingLevel } from "../../types/api";
import { InlineConfirmDelete } from "../InlineConfirmDelete";
import { InlineMathMarkdown } from "../ProseMarkdown";

interface GraphInspectorPanelProps {
  selectedProposition: GraphProposition;
  selectedCluster?: { id: string; label: string; colorIdx: number };
  connectedChains: { incoming: GraphChain[]; outgoing: GraphChain[] };
  nodeById: Map<string, CanvasNodeItem>;
  sourceTitles: Record<string, string>;
  modelId: string;
  effort: ThinkingLevel;
  onSelectNode: (nodeId: string | null) => void;
  onOpenChat: (chatId: string) => void;
  onCreateSession: (topic: string, modelId: string, effort: ThinkingLevel) => Promise<void>;
  onPracticeFromNodes: (
    title: string,
    props: Array<{ id?: string; name: string; statement: string }>
  ) => Promise<void>;
  onDeleteTarget: (targetId: string) => Promise<void>;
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
  return (
    <aside
      aria-label="Node inspector"
      className="absolute top-0 right-0 bottom-0 z-30 flex w-[360px] flex-col border-l border-border-hairline bg-surface-2 shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border-hairline px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-snug text-fg">
            {selectedProposition.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-surface-0 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted">
              {selectedProposition.id}
            </span>
            {selectedCluster ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-fg"
                style={{
                  backgroundColor: `rgba(${clusterColorForIndex(selectedCluster.colorIdx).rgb.join(",")}, 0.14)`,
                  border: `1px solid rgba(${clusterColorForIndex(selectedCluster.colorIdx).rgb.join(",")}, 0.35)`,
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: clusterColorForIndex(selectedCluster.colorIdx).hex }}
                />
                <span className="max-w-[160px] truncate">{selectedCluster.label}</span>
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelectNode(null)}
          aria-label="Close node inspector"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b border-border-hairline px-4 py-3.5">
          <div className="mb-1.5 font-mono text-[11px] font-medium text-fg-muted">STATEMENT</div>
          <InlineMathMarkdown content={selectedProposition.statement} />
          {selectedProposition.aliases && selectedProposition.aliases.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {selectedProposition.aliases.map((al) => (
                <span
                  key={al}
                  className="rounded border border-border-hairline bg-surface-0 px-2 py-0.5 text-[11px] text-fg-muted"
                >
                  {al}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {connectedChains.incoming.length > 0 || connectedChains.outgoing.length > 0 ? (
          <div className="border-b border-border-hairline px-4 py-3.5">
            <div className="mb-2 font-mono text-[11px] font-medium text-fg-muted">IMPLICATIONS</div>
            {connectedChains.incoming.length > 0 ? (
              <div className="mb-2.5 space-y-1.5">
                <div className="text-[11.5px] text-fg-muted">Follows from</div>
                {connectedChains.incoming.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-center gap-1 rounded-md bg-surface-0 p-2 text-[12px]"
                  >
                    {ch.premises.map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onSelectNode(pid)}
                        className="rounded bg-surface-2 px-1.5 py-0.5 text-fg hover:bg-surface-3"
                      >
                        {nodeById.get(pid)?.label ?? pid}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
            {connectedChains.outgoing.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[11.5px] text-fg-muted">Supports</div>
                {connectedChains.outgoing.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectNode(ch.conclusion)}
                    className="flex w-full items-center justify-between rounded-md bg-surface-0 px-2.5 py-1.5 text-left text-[12px] text-fg transition-colors hover:bg-surface-3"
                  >
                    <span className="truncate">
                      {nodeById.get(ch.conclusion)?.label ?? ch.conclusion}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="px-4 py-3.5">
          <div className="mb-2 font-mono text-[11px] font-medium text-fg-muted">PROVENANCE</div>
          {selectedProposition.provenance.length === 0 ? (
            <p className="text-[12px] text-fg-muted">No recorded provenance.</p>
          ) : (
            <div className="space-y-1.5">
              {Array.from(new Set(selectedProposition.provenance.map((p) => p.chatId))).map(
                (cid) => {
                  const label = sourceTitles[cid] ?? cid;
                  const isSession = cid.startsWith("chat_");
                  return isSession ? (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onOpenChat(cid)}
                      className="flex w-full items-center justify-between rounded-md border border-border-hairline bg-surface-0 px-2.5 py-1.5 text-left text-[12.5px] text-fg transition-colors hover:bg-surface-3"
                    >
                      <span className="truncate">{label}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                    </button>
                  ) : (
                    <div
                      key={cid}
                      className="rounded-md border border-border-hairline bg-surface-0 px-2.5 py-1.5 text-[12px] text-fg-muted"
                    >
                      {label}
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-border-hairline bg-surface-0/60 p-3.5">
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
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-fg px-2.5 text-[12px] font-semibold text-surface-1 transition-colors hover:bg-white"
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
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3"
          >
            <FlaskConical className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
            <span>Practice Topic</span>
          </button>
        </div>
        <div className="flex justify-end">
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
