import { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  FileCode2,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { cn } from "../lib/utils";
import type { CodeGraphStatusResponse } from "../types/api";
import { NativeDialog } from "./NativeDialog";

export interface CodeGraphModalProps {
  open: boolean;
  initialRepoPath: string;
  onClose: () => void;
  onAttachForTeaching: (repoPath: string, contextText: string) => void;
  onExtractToGraph: (title: string, text: string) => Promise<void>;
}

export function CodeGraphModal({
  open,
  initialRepoPath,
  onClose,
  onAttachForTeaching,
  onExtractToGraph,
}: Readonly<CodeGraphModalProps>) {
  const [repoPath, setRepoPath] = useState(initialRepoPath);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<CodeGraphStatusResponse | null>(null);
  const [output, setOutput] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [lastMode, setLastMode] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open && initialRepoPath && !repoPath) {
      setRepoPath(initialRepoPath);
    }
  }, [open, initialRepoPath, repoPath]);

  const checkStatus = async (path: string) => {
    if (!path.trim()) return;
    setError(null);
    try {
      const res = await api.codegraphStatus(path.trim());
      setStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status check failed");
    }
  };

  useEffect(() => {
    if (open && repoPath.trim()) {
      void checkStatus(repoPath);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleBrowse = async () => {
    setHint(null);
    setError(null);
    try {
      const res = await api.pickFolder();
      if (res.unsupported) {
        setHint("Browser mode: paste the full local folder path in the field above.");
        return;
      }
      if (res.error) {
        setError(res.error);
        return;
      }
      if (res.path) {
        setRepoPath(res.path);
        void checkStatus(res.path);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Folder picker failed");
    }
  };

  const handleSync = async () => {
    if (!repoPath.trim() || syncing) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await api.codegraphSync(repoPath.trim());
      setOutput(res.output || res.error || "Sync complete.");
      setFiles(res.filesReferenced ?? []);
      setLastMode(res.mode);
      await checkStatus(repoPath.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleRun = async (mode: "explore" | "query") => {
    if (!repoPath.trim() || !query.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.codegraphExplore(repoPath.trim(), query.trim(), mode);
      setOutput(res.output || res.error || "No output returned.");
      setFiles(res.filesReferenced ?? []);
      setLastMode(res.mode);
      if (!res.ok && res.error) setError(res.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : "CodeGraph request failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard?.writeText(output).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="cg-dialog-title"
      className="h-[min(690px,88vh)] w-[min(900px,94vw)] overflow-hidden rounded-2xl"
    >
      <div className="flex h-full flex-col bg-surface-2">
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-border-hairline px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border-hairline bg-surface-0 text-amber">
              <Code2 className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1
                  id="cg-dialog-title"
                  className="text-[15px] font-semibold tracking-[-0.01em] text-fg"
                >
                  CodeGraph Explorer
                </h1>
                {status ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                      status.indexed
                        ? "border-success/35 bg-success/10 text-success"
                        : "border-amber/35 bg-amber/10 text-amber"
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        status.indexed ? "bg-success" : "bg-amber"
                      )}
                      aria-hidden="true"
                    />
                    {status.indexed ? "CodeGraph Indexed" : "Read-only fallback scan"}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-[12px] text-fg-muted">
                Inspect local repository symbols, call paths, and source lines to teach from real code or extract concepts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CodeGraph Explorer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </header>

        {/* Repo + Query Control Strip */}
        <div className="space-y-2.5 border-b border-border-hairline bg-surface-0/60 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="cg-repo-input" className="visually-hidden">
              Local repository folder path
            </label>
            <input
              id="cg-repo-input"
              type="text"
              value={repoPath}
              onChange={(e) => setRepoPath(e.target.value)}
              placeholder="D:\CODE-REPO\my-project"
              className="h-9 min-w-[240px] flex-1 rounded-lg border border-border-hairline bg-surface-0 px-3 font-mono text-[12.5px] text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleBrowse()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3"
            >
              <FolderOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Browse</span>
            </button>
            <button
              type="button"
              disabled={!repoPath.trim() || syncing}
              onClick={() => void handleSync()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", syncing && "animate-spin")}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{syncing ? "Syncing…" : "Index / Sync"}</span>
            </button>
          </div>

          {hint ? <p className="text-[12px] text-amber">{hint}</p> : null}
          {status?.summary ? (
            <p className="truncate font-mono text-[11px] text-fg-muted">{status.summary}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex min-w-[240px] flex-1 items-center">
              <Search
                className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-fg-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <label htmlFor="cg-query-input" className="visually-hidden">
                Symbol name or architecture question
              </label>
              <input
                id="cg-query-input"
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleRun("explore");
                }}
                placeholder="Ask an architecture question or enter a symbol name…"
                className="h-9 w-full rounded-lg border border-border-hairline bg-surface-0 pl-9 pr-3 text-[13px] text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong focus:border-border-strong focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={!repoPath.trim() || !query.trim() || loading}
              onClick={() => void handleRun("explore")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : null}
              <span>Explore</span>
            </button>
            <button
              type="button"
              disabled={!repoPath.trim() || !query.trim() || loading}
              onClick={() => void handleRun("query")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-2 px-3.5 text-[12.5px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Query Symbols</span>
            </button>
          </div>
        </div>

        {/* Split Output Body (248px / 1fr) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[248px_1fr]">
          {/* Referenced Files */}
          <aside className="flex min-h-0 flex-col border-b border-border-hairline bg-surface-0/50 md:border-r md:border-b-0">
            <div className="flex shrink-0 items-center justify-between border-b border-border-hairline px-4 py-2.5">
              <span className="font-mono text-[11px] font-medium tracking-wide text-fg-muted">
                REFERENCED FILES
              </span>
              <span className="rounded-md border border-border-hairline bg-surface-1 px-1.5 py-0.5 font-mono text-[10.5px] text-fg-muted tabular-nums">
                {files.length}
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
              {files.length === 0 ? (
                <p className="px-1.5 py-2 text-[12px] leading-relaxed text-fg-muted">
                  Run Explore or Query Symbols to inspect matched files and call paths.
                </p>
              ) : (
                <div className="space-y-1">
                  {files.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setQuery(f)}
                      title={f}
                      className="group flex w-full items-center gap-2 rounded-lg border border-transparent px-2.5 py-1.5 text-left font-mono text-[11.5px] text-fg-muted transition-colors hover:border-border-hairline hover:bg-surface-2 hover:text-fg"
                    >
                      <FileCode2
                        className="h-3.5 w-3.5 shrink-0 text-fg-muted group-hover:text-amber"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate">{f}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Code Output */}
          <div className="flex min-h-0 flex-col bg-surface-0">
            <div className="flex shrink-0 items-center justify-between border-b border-border-hairline px-4 py-2">
              <span className="font-mono text-[11.5px] text-fg-muted">
                {lastMode ? `Mode: ${lastMode}` : "Output preview"}
              </span>
              <button
                type="button"
                disabled={!output}
                onClick={handleCopy}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-transparent px-2.5 text-[11.5px] font-medium text-fg-muted transition-colors hover:border-border-hairline hover:bg-surface-2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-success" strokeWidth={2.25} aria-hidden="true" />
                    <span className="text-success">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              {error ? (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-[12.5px] text-danger">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              ) : null}

              {loading && !output ? (
                <div className="space-y-2.5" aria-busy="true" aria-label="Loading CodeGraph output">
                  <div className="lh-skeleton h-4 w-2/3 rounded" />
                  <div className="lh-skeleton h-4 w-full rounded" />
                  <div className="lh-skeleton h-4 w-5/6 rounded" />
                  <div className="lh-skeleton h-4 w-3/4 rounded" />
                </div>
              ) : (
                <pre className="whitespace-pre-wrap font-mono text-[12px] leading-[1.6] text-fg">
                  {output || "No CodeGraph output yet. Enter a repository path and query above."}
                </pre>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-hairline bg-surface-2 px-5 py-3">
          <span className="text-[12px] text-fg-muted">
            Attach context to teach from real code or extract propositions into your graph.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!output.trim() || extracting}
              onClick={async () => {
                setExtracting(true);
                try {
                  const title = query.trim()
                    ? `CodeGraph: ${query.trim()}`
                    : repoPath.trim() || "CodeGraph Import";
                  await onExtractToGraph(title, output);
                  onClose();
                } finally {
                  setExtracting(false);
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-3 px-3.5 text-[12.5px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-accent disabled:cursor-not-allowed disabled:opacity-45"
            >
              {extracting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{extracting ? "Extracting…" : "Extract to Knowledge Graph"}</span>
            </button>
            <button
              type="button"
              disabled={!repoPath.trim()}
              onClick={() => {
                onAttachForTeaching(repoPath.trim(), output.slice(0, 6000));
                onClose();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-fg px-4 text-[12.5px] font-semibold text-surface-1 transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Attach for Teaching</span>
            </button>
          </div>
        </footer>
      </div>
    </NativeDialog>
  );
}
