import * as React from "react";
import { ImagePlus, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  gridDimensions,
  renderMosaicToCanvas,
  sampleImage,
  type MosaicSource,
} from "@/lib/mosaic";
import type { MosaicConfig } from "@/lib/types";

const ASPECTS = [
  { id: "1/1", label: "1:1", value: 1 },
  { id: "16/9", label: "16:9", value: 16 / 9 },
  { id: "4/5", label: "4:5", value: 4 / 5 },
  { id: "9/16", label: "9:16", value: 9 / 16 },
  { id: "21/9", label: "21:9", value: 21 / 9 },
];

type Props = {
  config: MosaicConfig;
  source: MosaicSource;
  onUpload: (file: File) => void;
};

export function MosaicCanvas({ config, source, onUpload }: Props) {
  const [aspectId, setAspectId] = React.useState("1/1");
  const aspect = ASPECTS.find((a) => a.id === aspectId)!;
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const frameRef = React.useRef<HTMLDivElement>(null);
  const [dims, setDims] = React.useState({ w: 800, h: 800 });
  const [dragOver, setDragOver] = React.useState(false);

  // Recompute the on-screen canvas size whenever the available frame or
  // aspect ratio changes. We draw at this resolution for live preview;
  // exports re-render at chosen output size.
  React.useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const compute = () => {
      const cr = el.getBoundingClientRect();
      const pad = 48; // p-6 → 24px each side
      const aw = cr.width - pad;
      const ah = cr.height - pad;
      let w = aw;
      let h = ah;
      if (w / h > aspect.value) {
        w = h * aspect.value;
      } else {
        h = w / aspect.value;
      }
      setDims({ w: Math.max(64, Math.round(w)), h: Math.max(64, Math.round(h)) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect.value]);

  // Pre-sample the source into a luminance grid sized to the live preview
  // dimensions. Cached so animation frames don't re-process the image.
  const grid = React.useMemo(() => {
    if (!source) return null;
    const { cols, rows } = gridDimensions(config, dims.w, dims.h);
    return { cols, rows, data: sampleImage(source, cols, rows) };
  }, [source, config.resolution, dims.w, dims.h]);

  // Draw — animated mode keeps a RAF loop; otherwise a single paint.
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext("2d")!;

    const paint = (phase: number) => {
      const rendered = renderMosaicToCanvas(
        config,
        source,
        dims.w,
        dims.h,
        phase,
        grid ?? undefined,
      );
      ctx.clearRect(0, 0, dims.w, dims.h);
      ctx.drawImage(rendered, 0, 0);
    };

    if (config.animated && source) {
      const start = performance.now();
      const period = Math.max(2000, config.animationSpeed * 1000);
      let raf = 0;
      let last = 0;
      const tick = (now: number) => {
        if (now - last > 33) {
          paint(((now - start) % period) / period);
          last = now;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    paint(0);
  }, [config, source, dims.w, dims.h, grid]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith("image/")) onUpload(f);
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
                aspectId === a.id
                  ? "bg-background text-foreground shadow-sm"
                  : "hover:bg-background/40",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="font-mono">
          {`${aspect.label} • ${config.themeId} • ${config.mode}`}
        </div>
      </div>

      <div
        ref={frameRef}
        className={cn(
          "relative flex flex-1 items-center justify-center overflow-hidden rounded-xl border border-border/60 p-6 transition-colors",
          dragOver && "border-foreground/80",
        )}
        style={{ backgroundColor: config.mode === "light" ? "#F7F7F7" : "#151920" }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragOver) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
      >
        {source ? (
          <div className="relative">
            <canvas
              ref={canvasRef}
              className="block rounded-lg shadow-2xl shadow-black/20 ring-1 ring-black/10"
              style={{ width: dims.w, height: dims.h }}
            />
            <button
              onClick={(e) => {
                e.preventDefault();
                const input = document.createElement("input");
                input.type = "file";
                input.accept = "image/*";
                input.onchange = () => {
                  const f = input.files?.[0];
                  if (f) onUpload(f);
                };
                input.click();
              }}
              className="absolute right-3 top-3 flex items-center gap-1.5 rounded-md bg-background/85 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm ring-1 ring-border backdrop-blur hover:bg-background"
            >
              <Upload className="h-3 w-3" /> Replace
            </button>
          </div>
        ) : (
          <UploadDrop onUpload={onUpload} highlighted={dragOver} />
        )}
      </div>
    </div>
  );
}

function UploadDrop({
  onUpload,
  highlighted,
}: {
  onUpload: (file: File) => void;
  highlighted: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-14 py-16 transition-colors",
        highlighted
          ? "border-foreground/60 bg-foreground/[0.06]"
          : "border-border/70 bg-foreground/[0.025] hover:bg-foreground/[0.04]",
      )}
    >
      <ImagePlus className="h-10 w-10 text-muted-foreground" />
      <div className="text-center">
        <div className="text-sm font-medium text-foreground">Upload an image</div>
        <div className="mt-1 text-xs text-muted-foreground">
          Drop a file here, or click to select
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUpload(f);
        }}
      />
      <button
        onClick={() => inputRef.current?.click()}
        className="mt-1 rounded-md bg-foreground px-4 py-2 text-xs font-medium text-background hover:opacity-90"
      >
        Choose file
      </button>
    </div>
  );
}
