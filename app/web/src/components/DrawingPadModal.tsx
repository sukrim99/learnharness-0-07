import { useEffect, useRef, useState } from "react";
import { Download, Eraser, PenTool, Trash2, X } from "lucide-react";
import { NativeDialog } from "./NativeDialog";

interface DrawingPadModalProps {
  open: boolean;
  onClose: () => void;
}

const COLORS = ["#e6e6e6", "#e8b84b", "#5bb98c", "#e06c75", "#7aa2f7"];

export function DrawingPadModal({ open, onClose }: DrawingPadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [color, setColor] = useState("#e8b84b");
  const [lineWidth, setLineWidth] = useState(2.5);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#141414";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, [open]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = tool === "eraser" ? "#141414" : color;
    ctx.lineWidth = tool === "eraser" ? lineWidth * 5 : lineWidth;
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#141414";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `learnharness-sketch-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <NativeDialog open={open} onClose={onClose} ariaLabel="Scratchpad (Local Sketch)" className="w-[min(860px,94vw)]">
      <div className="flex flex-col bg-surface-2">
        <div className="flex items-center justify-between border-b border-border-hairline px-4 py-3">
          <div className="flex items-center gap-2">
            <PenTool className="h-4 w-4 text-amber" strokeWidth={1.75} />
            <h2 className="text-[14px] font-semibold text-fg">Drawing Pad</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTool("pen")}
              className={`h-7 rounded-md px-2.5 text-[12px] ${
                tool === "pen" ? "bg-amber text-surface-1 font-medium" : "bg-surface-3 text-fg-muted"
              }`}
            >
              Pen
            </button>
            <button
              type="button"
              onClick={() => setTool("eraser")}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[12px] ${
                tool === "eraser" ? "bg-amber text-surface-1 font-medium" : "bg-surface-3 text-fg-muted"
              }`}
            >
              <Eraser className="h-3.5 w-3.5" strokeWidth={1.75} />
              Eraser
            </button>
            <div className="mx-1 flex items-center gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Select color ${c}`}
                  onClick={() => {
                    setColor(c);
                    setTool("pen");
                  }}
                  className={`h-5 w-5 rounded-full border ${
                    color === c && tool === "pen" ? "border-white scale-110" : "border-border-strong"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <input
              type="range"
              min={1}
              max={8}
              step={0.5}
              value={lineWidth}
              aria-label="Stroke width"
              onChange={(e) => setLineWidth(Number(e.target.value))}
              className="w-20 accent-amber"
            />
            <button
              type="button"
              onClick={clearPad}
              aria-label="Clear canvas"
              className="rounded-md p-1.5 text-fg-muted hover:bg-surface-3 hover:text-fg"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={downloadPng}
              aria-label="Save sketch as PNG"
              className="rounded-md p-1.5 text-fg-muted hover:bg-surface-3 hover:text-fg"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawing pad"
              className="rounded-md p-1.5 text-fg-muted hover:bg-surface-3 hover:text-fg"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="p-3">
          <canvas
            ref={canvasRef}
            width={820}
            height={480}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="w-full cursor-crosshair touch-none rounded-lg border border-border-hairline bg-surface-1"
          />
        </div>
      </div>
    </NativeDialog>
  );
}
