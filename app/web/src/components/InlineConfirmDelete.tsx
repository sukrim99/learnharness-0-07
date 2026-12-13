import { useEffect, useRef, useState } from "react";
import { Check, Trash2, X } from "lucide-react";
import { cn } from "../lib/utils";

export interface InlineConfirmDeleteProps {
  readonly label: string;
  readonly buttonLabel?: string;
  readonly onConfirm: () => void;
  readonly className?: string;
  readonly compact?: boolean;
}

export function InlineConfirmDelete({
  label,
  buttonLabel,
  onConfirm,
  className,
  compact = true,
}: Readonly<InlineConfirmDeleteProps>) {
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
        className={cn(
          "inline-flex items-center gap-1 rounded-md border border-danger/35 bg-danger/10 px-1.5 py-0.5 transition-colors duration-150",
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="select-none text-[11px] font-semibold text-danger">Delete?</span>
        <button
          type="button"
          aria-label={`Confirm delete ${label}`}
          onClick={(e) => {
            e.stopPropagation();
            setConfirming(false);
            onConfirm();
          }}
          className="inline-flex h-6 min-h-[24px] w-6 min-w-[24px] items-center justify-center rounded text-danger transition-colors duration-150 hover:bg-danger/20 active:translate-y-[0.5px]"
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
          className="inline-flex h-6 min-h-[24px] w-6 min-w-[24px] items-center justify-center rounded text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg active:translate-y-[0.5px]"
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
        "inline-flex min-h-[24px] min-w-[24px] items-center justify-center gap-1.5 rounded-md text-fg-muted transition-colors duration-150 hover:bg-danger/12 hover:text-danger active:translate-y-[0.5px]",
        compact
          ? "h-7 w-7"
          : "h-8 border border-border-hairline bg-surface-2 px-2.5 text-[12px] font-medium",
        className
      )}
    >
      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      {buttonLabel ? <span>{buttonLabel}</span> : null}
    </button>
  );
}
