import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "../lib/utils";

interface NativeDialogProps {
  open: boolean;
  onClose: () => void;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}

export function NativeDialog({
  open,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  className,
  children,
}: NativeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (open) {
      if (!dlg.open) {
        dlg.showModal();
      }
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    const handleClose = () => {
      dlg.returnValue = "";
      onCloseRef.current();
    };

    dlg.addEventListener("close", handleClose);

    // Mandatory fallback for browsers without <dialog closedby="any">
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dlg.close();
      }
      pressedOutside = false;
    };

    const needsPolyfill = !("closedBy" in HTMLDialogElement.prototype);
    if (needsPolyfill) {
      dlg.addEventListener("pointerdown", handlePointerDown);
      dlg.addEventListener("pointerup", handlePointerUp);
    }

    return () => {
      dlg.removeEventListener("close", handleClose);
      if (needsPolyfill) {
        dlg.removeEventListener("pointerdown", handlePointerDown);
        dlg.removeEventListener("pointerup", handlePointerUp);
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={ariaLabelledBy}
      aria-label={ariaLabel}
      className={cn(
        "m-auto rounded-xl border border-border-strong bg-surface-2 text-fg shadow-[0_12px_32px_rgba(0,0,0,0.55)]",
        className
      )}
    >
      {open ? children : null}
    </dialog>
  );
}
