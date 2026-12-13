import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "../lib/utils";

export interface NativeDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly ariaLabelledBy?: string;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

export function NativeDialog({
  open,
  onClose,
  ariaLabelledBy,
  ariaLabel,
  className,
  children,
}: Readonly<NativeDialogProps>) {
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
        "lh-elevation-lg m-auto rounded-2xl border border-border-strong/80 bg-surface-2 text-fg outline-none",
        className
      )}
    >
      {open ? children : null}
    </dialog>
  );
}
