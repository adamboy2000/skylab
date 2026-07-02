import * as React from "react";
import { cn } from "@/lib/utils";
import { buildGradient } from "@/lib/gradient";
import type { SkyConfig } from "@/lib/types";

type Props = {
  config: SkyConfig;
  onPositionChange: (pos: { x: number; y: number }) => void;
  showHandle?: boolean;
};

const ASPECTS = [
  { id: "16/9", label: "16:9", value: 16 / 9 },
  { id: "1/1", label: "1:1", value: 1 },
  { id: "4/5", label: "4:5", value: 4 / 5 },
  { id: "9/16", label: "9:16", value: 9 / 16 },
  { id: "21/9", label: "21:9", value: 21 / 9 },
];

export function SkyCanvas({ config, onPositionChange, showHandle = true }: Props) {
  const [aspectId, setAspectId] = React.useState("16/9");
  const aspect = ASPECTS.find((a) => a.id === aspectId)!;
  const surfaceRef = React.useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const g = buildGradient(config);
  const supportsPosition = config.type !== "linear";

  const startDrag = (e: React.PointerEvent) => {
    if (!supportsPosition || !showHandle) return;
    setDragging(true);
    (e.target as Element).setPointerCapture(e.pointerId);
    updateFromEvent(e);
  };

  const updateFromEvent = (e: React.PointerEvent) => {
    const el = surfaceRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    onPositionChange({ x: Math.round(x), y: Math.round(y) });
  };

  const onMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    updateFromEvent(e);
  };

  const stop = (e: React.PointerEvent) => {
    if (!dragging) return;
    setDragging(false);
    (e.target as Element).releasePointerCapture(e.pointerId);
  };

  return (
    <div className="flex h-full w-full flex-col gap-4">
      {/* Aspect picker */}
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5 rounded-md bg-secondary p-1">
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              onClick={() => setAspectId(a.id)}
              className={cn(
                "rounded-sm px-2.5 py-1 font-medium transition-colors",
                aspectId === a.id ? "bg-background text-foreground shadow-sm" : "hover:bg-background/40",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="font-mono">{`${aspect.label} • ${config.themeId} • ${config.mode}`}</div>
      </div>

      {/* Canvas frame — matches the mode anchor so the frame around the preview
          reads as continuous with the gradient's base color (no checkerboard). */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-border/60 p-6"
        style={{ backgroundColor: config.mode === "light" ? "#F7F7F7" : "#151920" }}
      >
        <div
          className="relative max-h-full max-w-full overflow-hidden rounded-lg shadow-2xl shadow-black/20 ring-1 ring-black/10"
          style={{
            aspectRatio: aspect.value,
            width: aspect.value >= 1 ? "100%" : "auto",
            height: aspect.value < 1 ? "100%" : "auto",
            // Solid base behind the blurred surface so CSS blur's edge fade
            // (kernel samples outside the element as transparent) reveals the
            // mode anchor color instead of the page background — no vignette.
            backgroundColor: g.backgroundColor,
          }}
        >
          <div
            ref={surfaceRef}
            onPointerDown={startDrag}
            onPointerMove={onMove}
            onPointerUp={stop}
            onPointerCancel={stop}
            className={cn(
              "relative h-full w-full",
              config.grain && "sky-grain",
              g.animationClass,
              supportsPosition && showHandle && "cursor-crosshair",
            )}
            style={{
              background: g.background,
              backgroundColor: g.backgroundColor,
              filter: config.blur > 0 ? `blur(${config.blur}px)` : undefined,
              ["--sky-duration" as never]: `${config.animationSpeed}s`,
            }}
          />

          {/* Position handle */}
          {supportsPosition && showHandle && (
            <div
              className={cn(
                "pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2",
                "transition-opacity",
                dragging ? "opacity-100" : "opacity-70 hover:opacity-100",
              )}
              style={{
                left: `${config.position.x}%`,
                top: `${config.position.y}%`,
              }}
            >
              <div className="relative">
                <div className="absolute inset-0 -m-3 rounded-full border border-white/40 shadow-[0_0_0_1px_rgba(0,0,0,0.4)]" />
                <div className="h-2 w-2 rounded-full bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
