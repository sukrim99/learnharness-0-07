import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { cn } from "../../lib/utils";
import type { AgyModel, AgyUsageRow } from "../../types/api";

interface EngineTabProps {
  agyReady: boolean;
  models: AgyModel[];
  usage: AgyUsageRow[];
  onRefreshAgy: () => Promise<void>;
}

export function EngineTab({ agyReady, models, usage, onRefreshAgy }: EngineTabProps) {
  const [refreshing, setRefreshing] = useState(false);

  return (
    <div role="tabpanel" id="panel-engine" aria-labelledby="tab-engine" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-hairline bg-surface-1 p-4">
        <div>
          <div className="text-[13.5px] font-semibold text-fg">Local Antigravity CLI (agy)</div>
          <div className="mt-0.5 flex items-center gap-2 text-[12px] text-fg-muted">
            <span className={cn("h-2 w-2 rounded-full", agyReady ? "bg-success" : "bg-amber")} />
            <span>
              {agyReady
                ? `Connected · ${models.length} models available`
                : "Waiting for AGY probe or using fallback model list"}
            </span>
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
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-hairline bg-surface-2 px-3 text-[12px] font-medium text-fg transition-colors hover:bg-surface-3 disabled:opacity-45"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Refresh Models &amp; Quota</span>
        </button>
      </div>

      <div>
        <h2 className="mb-2.5 text-[13px] font-semibold text-fg">Subscription Quota Pools</h2>
        {usage.length === 0 ? (
          <div className="rounded-lg border border-border-hairline bg-surface-1 p-4 text-[12.5px] text-fg-muted">
            No quota telemetry rows returned yet. Click &ldquo;Refresh Models &amp; Quota&rdquo; above.
          </div>
        ) : (
          <table className="w-full border-collapse rounded-lg border border-border-hairline text-left text-[12.5px]">
            <caption className="visually-hidden">AGY subscription quota pools</caption>
            <thead>
              <tr className="border-b border-border-hairline bg-surface-0 text-[11.5px] text-fg-muted">
                <th scope="col" className="px-3 py-2">Pool</th>
                <th scope="col" className="px-3 py-2">Window</th>
                <th scope="col" className="px-3 py-2">Remaining</th>
                <th scope="col" className="px-3 py-2">Reset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline bg-surface-1">
              {usage.map((row, idx) => (
                <tr key={`${row.pool}-${idx}`}>
                  <td className="px-3 py-2 font-medium text-fg">{row.pool}</td>
                  <td className="px-3 py-2 text-fg-muted">{row.window}</td>
                  <td className="px-3 py-2 font-mono text-fg tabular-nums">{row.remaining}</td>
                  <td className="px-3 py-2 font-mono text-[11.5px] text-fg-muted tabular-nums">
                    {row.resetAt || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
