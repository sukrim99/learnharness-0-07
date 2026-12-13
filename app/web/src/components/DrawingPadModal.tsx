import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Download, Eraser, PenTool, Trash2, X } from "lucide-react";
import { cn } from "../lib/utils";
import { NativeDialog } from "./NativeDialog";

export interface DrawingPadModalProps {
  open: boolean;
  onClose: () => void;
}

interface SwatchOption {
  id: string;
  label: string;
  color: string;
}

function readCssToken(el: HTMLElement | null, token: string, fallback: string): string {
  const fromEl = el ? getComputedStyle(el).getPropertyValue(token).trim() : "";
  if (fromEl) return fromEl;
  const fromRoot = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return fromRoot || fallback;
}

function buildThemeSwatches(el: HTMLElement | null): SwatchOption[] {
  return [
    { id: "ink", label: "Ink", color: readCssToken(el, "--color-fg", "#e6e6e6") },
    { id: "amber", label: "Amber", color: readCssToken(el, "--color-amber", "#e8b84b") },
    { id: "emerald", label: "Emerald", color: readCssToken(el, "--color-success", "#5bb98c") },
    { id: "rose", label: "Rose", color: readCssToken(el, "--color-danger", "#e06c75") },
    { id: "cobalt", label: "Cobalt", color: "#6b93f8" },
  ];
}

export function DrawingPadModal({ open, onClose }: Readonly<DrawingPadModalProps>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const canvasBgRef = useRef("#141414");

  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [swatches, setSwatches] = useState<SwatchOption[]>(() => [
    { id: "ink", label: "Ink", color: "#e6e6e6" },
    { id: "amber", label: "Amber", color: "#e8b84b" },
    { id: "emerald", label: "Emerald", color: "#5bb98c" },
    { id: "rose", label: "Rose", color: "#e06c75" },
    { id: "cobalt", label: "Cobalt", color: "#6b93f8" },
  ]);
  const [activeSwatchId, setActiveSwatchId] = useState<string>("amber");
  const [lineWidth, setLineWidth] = useState(2.5);

  const activeColor =
    swatches.find((s) => s.id === activeSwatchId)?.color ?? swatches[1]?.color ?? "#e8b84b";

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const liveBg = readCssToken(canvas, "--color-surface-1", "#141414");
    canvasBgRef.current = liveBg;
    setSwatches(buildThemeSwatches(canvas));

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = liveBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, [open]);

  const getPoint = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const getStrokeStyle = (canvas: HTMLCanvasElement): string => {
    if (tool === "eraser") {
      const liveBg = readCssToken(canvas, "--color-surface-1", canvasBgRef.current);
      canvasBgRef.current = liveBg;
      return liveBg;
    }
    return activeColor;
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = getStrokeStyle(canvas);
    ctx.lineWidth = tool === "eraser" ? lineWidth * 5 : lineWidth;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
    ctx.stroke();
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = getStrokeStyle(canvas);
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
    const liveBg = readCssToken(canvas, "--color-surface-1", canvasBgRef.current);
    canvasBgRef.current = liveBg;
    ctx.fillStyle = liveBg;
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
    <NativeDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="drawing-pad-title"
      className="w-[min(880px,94vw)] overflow-hidden rounded-2xl"
    >
      <div className="flex flex-col bg-surface-2">
        {/* Grouped Studio Toolbar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-hairline px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-hairline bg-surface-0 text-amber">
              <PenTool className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <h2 id="drawing-pad-title" className="text-[14.5px] font-semibold tracking-[-0.01em] text-fg">
              Drawing Pad
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Pen | Eraser Segmented Control */}
            <div
              role="group"
              aria-label="Drawing tool"
              className="inline-flex items-center rounded-lg border border-border-hairline bg-surface-0 p-0.5"
            >
              <button
                type="button"
                aria-pressed={tool === "pen"}
                onClick={() => setTool("pen")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors",
                  tool === "pen"
                    ? "bg-amber text-surface-1 font-semibold"
                    : "text-fg-muted hover:text-fg"
                )}
              >
                <PenTool className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Pen</span>
              </button>
              <button
                type="button"
                aria-pressed={tool === "eraser"}
                onClick={() => setTool("eraser")}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors",
                  tool === "eraser"
                    ? "bg-amber text-surface-1 font-semibold"
                    : "text-fg-muted hover:text-fg"
                )}
              >
                <Eraser className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Eraser</span>
              </button>
            </div>

            <span aria-hidden="true" className="hidden h-5 w-px bg-border-hairline sm:block" />

            {/* Crisp Color Swatches */}
            <div role="group" aria-label="Ink colors" className="flex items-center gap-2">
              {swatches.map((swatch) => {
                const isActive = activeSwatchId === swatch.id && tool === "pen";
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    aria-label={`Select ${swatch.label} ink`}
                    aria-pressed={isActive}
                    title={swatch.label}
                    onClick={() => {
                      setActiveSwatchId(swatch.id);
                      setTool("pen");
                    }}
                    className={cn(
                      "h-6 w-6 rounded-full border border-border-strong transition-transform",
                      isActive && "ring-2 ring-amber ring-offset-2 ring-offset-surface-2"
                    )}
                    style={{ backgroundColor: swatch.color }}
                  />
                );
              })}
            </div>

            <span aria-hidden="true" className="hidden h-5 w-px bg-border-hairline sm:block" />

            {/* Stroke Width Slider + Readout */}
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={1}
                max={8}
                step={0.5}
                value={lineWidth}
                aria-label="Stroke width"
                onChange={(e) => setLineWidth(Number(e.target.value))}
                className="lh-slider w-24"
              />
              <span className="w-10 text-right font-mono text-[11.5px] text-fg-muted tabular-nums">
                {lineWidth.toFixed(1)}px
              </span>
            </div>

            <span aria-hidden="true" className="hidden h-5 w-px bg-border-hairline sm:block" />

            {/* Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={clearPad}
                aria-label="Clear canvas"
                title="Clear canvas"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-1 px-2.5 text-[12px] font-medium text-fg-muted transition-colors hover:border-border-strong hover:bg-surface-3 hover:text-fg"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Clear</span>
              </button>
              <button
                type="button"
                onClick={downloadPng}
                aria-label="Download PNG"
                title="Download PNG"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-hairline bg-surface-1 px-2.5 text-[12px] font-medium text-fg transition-colors hover:border-border-strong hover:bg-surface-3"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Download PNG</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawing pad"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Canvas Well */}
        <div className="bg-surface-0/50 p-4">
          <canvas
            ref={canvasRef}
            width={840}
            height={480}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="w-full cursor-crosshair touch-none rounded-xl border border-border-hairline bg-surface-1"
          />
        </div>
      </div>
    </NativeDialog>
  );
}
