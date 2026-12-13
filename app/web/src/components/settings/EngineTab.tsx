import { useState } from "react";
import { RefreshCw, Terminal } from "lucide-react";
import { cn } from "../../lib/utils";
import type { AgyModel, AgyUsageRow } from "../../types/api";

export interface EngineTabProps {
  agyReady: boolean;
  models: AgyModel[];
  usage: AgyUsageRow[];
  onRefreshAgy: () => Promise<void>;
}

export function EngineTab({
  agyReady,
  models,
  usage,
  onRefreshAgy,
}: Readonly<EngineTabProps>) {
  const [refreshing, setRefreshing] = useState(false);

  return (
    <div role="tabpanel" id="panel-engine" aria-labelledby="tab-engine" className="space-y-5">
      {/* AGY Connection Panel */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-hairline bg-surface-1 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-hairline bg-surface-0 text-fg-muted">
            <Terminal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13.5px] font-semibold text-fg">Local Antigravity CLI (agy)</h3>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  agyReady
                    ? "border-success/35 bg-success/10 text-success"
                    : "border-amber/35 bg-amber/10 text-amber"
                )}
              >
                <span
                  className={cn("h-1.5 w-1.5 rounded-full", agyReady ? "bg-success" : "bg-amber")}
                  aria-hidden="true"
                />
                {agyReady ? "Connected" : "Fallback"}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-fg-muted tabular-nums">
              {agyReady
                ? `${models.length} models ready for local routing`
                : "Waiting for AGY probe or using fallback model list"}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={async () => {
            setRefreshing(true);
            try {
              await onRefreshAgy();
            } finally {
              setRefreshing(false);
            }
          }}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12.5px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>{refreshing ? "Refreshing…" : "Refresh Models & Quota"}</span>
        </button>
      </section>

      {/* Quota Pools Section */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-fg">Subscription Quota Pools</h3>
          {usage.length > 0 ? (
            <span className="font-mono text-[11.5px] text-fg-muted tabular-nums">
              {usage.length} {usage.length === 1 ? "pool" : "pools"}
            </span>
          ) : null}
        </div>

        {usage.length === 0 ? (
          <div className="rounded-xl border border-border-hairline bg-surface-1 px-4 py-5 text-[12.5px] text-fg-muted">
            No quota telemetry rows returned yet. Click &ldquo;Refresh Models &amp; Quota&rdquo; above to probe live pools.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-hairline bg-surface-1">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <caption className="visually-hidden">AGY subscription quota pools</caption>
                <thead>
                  <tr className="border-b border-border-hairline bg-surface-0 text-[11.5px] font-medium text-fg-muted">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Pool
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Window
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">
                      Remaining
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium">
                      Reset
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {usage.map((row, idx) => (
                    <tr
                      key={`${row.pool}-${idx}`}
                      className="transition-colors hover:bg-surface-2/60"
                    >
                      <td className="px-4 py-2.5 font-medium text-fg">{row.pool}</td>
                      <td className="px-4 py-2.5 text-fg-muted">{row.window}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-medium text-fg tabular-nums">
                        {row.remaining}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[11.5px] text-fg-muted tabular-nums">
                        {row.resetAt || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
