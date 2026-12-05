import { useEffect, useRef, useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { cn } from "../lib/utils";

interface InlineConfirmDeleteProps {
  label: string;
  buttonLabel?: string;
  onConfirm: () => void;
  className?: string;
  compact?: boolean;
}

export function InlineConfirmDelete({
  label,
  buttonLabel,
  onConfirm,
  className,
  compact = true,
}: InlineConfirmDeleteProps) {
  const [confirming, setConfirming] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!confirming) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setConfirming(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setConfirming(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [confirming]);

  if (confirming) {
    return (
      <div
        ref={containerRef}
        className={cn("inline-flex items-center gap-1 rounded-md bg-surface-3 px-1.5 py-0.5", className)}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[11px] font-medium text-danger select-none">Delete?</span>
        <button
          type="button"
          aria-label={`Confirm delete ${label}`}
          onClick={(e) => {
            e.stopPropagation();
            setConfirming(false);
            onConfirm();
          }}
          className="inline-flex h-6 w-6 items-center justify-center rounded text-danger transition-colors hover:bg-danger/20"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Cancel delete ${label}`}
          onClick={(e) => {
            e.stopPropagation();
            setConfirming(false);
          }}
          className="inline-flex h-6 w-6 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label={`Delete ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        setConfirming(true);
      }}
      className={cn(
        "inline-flex min-h-[24px] min-w-[24px] items-center justify-center gap-1.5 rounded-md text-fg-muted transition-colors hover:bg-danger/15 hover:text-danger",
        compact ? "h-7 w-7" : "h-8 px-2.5 text-[12px] font-medium border border-border-hairline bg-surface-2",
        className
      )}
    >
      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      {buttonLabel ? <span>{buttonLabel}</span> : null}
    </button>
  );
}
