import { paletteAt, resolvePalette } from "./gradient";
import type { Intensity, SkyConfig } from "./types";

/* -------------------------------------------------------------------------- */
/*  Canvas-based renderer.                                                    */
/*                                                                            */
/*  We re-implement each gradient type directly on the Canvas 2D API instead  */
/*  of trying to rasterize a CSS-backed DOM node through html-to-image. The   */
/*  third-party path silently drops complex multi-layer radial gradients when */
/*  serializing through SVG foreignObject (browser rendering limitation), so  */
/*  exports went blank. Drawing to canvas gives us exact, reproducible output */
/*  for PNG / JPG / SVG.                                                      */
/* -------------------------------------------------------------------------- */

const LINEAR_RANGE: Record<Intensity, number> = { subtle: 55, medium: 78, strong: 100 };
const RADIAL_RANGE: Record<Intensity, number> = { subtle: 58, medium: 72, strong: 92 };
const MESH_REACH: Record<Intensity, number> = { subtle: 38, medium: 55, strong: 75 };
const MESH_ALPHA: Record<Intensity, number> = { subtle: 0.55, medium: 0.8, strong: 1 };
const CONIC_SPREAD: Record<Intensity, number> = { subtle: 18, medium: 28, strong: 42 };

function distributeStops(n: number, range: number): number[] {
  if (n <= 1) return [0];
  if (n === 2) return [0, 1];
  return Array.from({ length: n }, (_, i) => {
    if (i === 0) return 0;
    if (i === n - 1) return 1;
    return (i / (n - 2)) * (range / 100);
  });
}
const AURORA_INTENSITY: Record<Intensity, { alpha: number; amp: number; ryMul: number }> = {
  subtle: { alpha: 0.6, amp: 0.7, ryMul: 0.85 },
  medium: { alpha: 0.85, amp: 1.0, ryMul: 1.0 },
  strong: { alpha: 1.0, amp: 1.3, ryMul: 1.2 },
};

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a))})`;
}

/** Seamless-loop oscillation. Returns `lo` at t=0/1, `hi` at t=0.5, with a
 * smooth cosine curve between — same shape as the CSS ease-in-out keyframes
 * used by `skyPulse*` animations, encoded directly so we can rasterize any
 * frame of the animation cycle. */
function osc(t: number, lo: number, hi: number): number {
  const mid = (lo + hi) / 2;
  const amp = (hi - lo) / 2;
  return mid - amp * Math.cos(2 * Math.PI * t);
}

export function renderToCanvas(
  config: SkyConfig,
  width: number,
  height: number,
  /** Animation phase 0..1. When `config.animated` is false, ignored. */
  phase: number = 0,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const palette = resolvePalette(config);
  const base = palette[palette.length - 1];
  const p = config.animated ? phase : 0;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  switch (config.type) {
    case "linear":
      drawLinear(ctx, width, height, config, palette, p);
      break;
    case "radial":
      drawRadial(ctx, width, height, config, palette, p);
      break;
    case "mesh":
      drawMesh(ctx, width, height, config, palette, p);
      break;
    case "conic":
      drawConic(ctx, width, height, config, palette, p);
      break;
    case "aurora":
      drawAurora(ctx, width, height, config, palette, p);
      break;
  }

  if (config.grain) drawGrain(ctx, width, height);
  if (config.blur > 0) return applyBlur(canvas, config.blur, base);
  return canvas;
}

/* -------------------------------------------------------------------------- */

function drawLinear(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: SkyConfig,
  palette: string[],
  phase: number,
) {
  const baseStops = distributeStops(palette.length, LINEAR_RANGE[config.intensity]);
  // Animation: skyPulseLinear — da: -8°↔+8°, ds: -8%↔+10% (ease-in-out).
  const da = osc(phase, -8, 8);
  const dsFrac = osc(phase, -8, 10) / 100;
  const stops = baseStops.map((s, i) => {
    if (i === 0 || i === baseStops.length - 1) return s;
    return Math.max(0, Math.min(1, s + dsFrac));
  });
  const angle = config.angle + da;
  const θ = (angle * Math.PI) / 180;
  const dx = Math.sin(θ);
  const dy = -Math.cos(θ);
  const len = Math.abs(W * dx) + Math.abs(H * dy);
  const cx = W / 2;
  const cy = H / 2;
  const x0 = cx - (dx * len) / 2;
  const y0 = cy - (dy * len) / 2;
  const x1 = cx + (dx * len) / 2;
  const y1 = cy + (dy * len) / 2;

  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  palette.forEach((c, i) => g.addColorStop(stops[i], c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/* -------------------------------------------------------------------------- */

function drawRadial(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: SkyConfig,
  palette: string[],
  phase: number,
) {
  const baseStops = distributeStops(palette.length, RADIAL_RANGE[config.intensity]);
  // Animation: skyPulseRadial — dx: -10%↔+10%, dy: +3%↔-3%, ds: -6%↔+6%.
  const dxPct = osc(phase, -10, 10);
  const dyPct = osc(phase, 3, -3);
  const dsFrac = osc(phase, -6, 6) / 100;
  const stops = baseStops.map((s, i) => {
    if (i === 0 || i === baseStops.length - 1) return s;
    return Math.max(0, Math.min(1, s + dsFrac));
  });
  const cx = ((config.position.x + dxPct) / 100) * W;
  const cy = ((config.position.y + dyPct) / 100) * H;
  // CSS: radial-gradient(ellipse 90% 70% at x y) — rx is 90% of width, ry is 70% of height.
  const rx = W * 0.9;
  const ry = H * 0.7;
  fillEllipseGradient(
    ctx,
    cx,
    cy,
    rx,
    ry,
    palette.map((c, i): [number, string] => [stops[i], c]),
  );
}

/* -------------------------------------------------------------------------- */

function drawMesh(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: SkyConfig,
  palette: string[],
  phase: number,
) {
  const reach = MESH_REACH[config.intensity];
  const alpha = MESH_ALPHA[config.intensity];
  const { x: px, y: py } = config.position;
  const max = Math.max(W, H);
  // Animation: skyPulseMesh — dx: -8%↔+8%, dy: -6%↔+6%, with alternating signs
  // per blob so adjacent ones drift apart/together rather than in lockstep.
  const dxPct = osc(phase, -8, 8);
  const dyPct = osc(phase, -6, 6);
  // Mesh draws colored blobs across the canvas — uses all palette colors
  // except base (which fills behind via the initial canvas wash).
  const colors = palette.slice(0, Math.max(1, palette.length - 1));
  const blobs = colors.map((color, i) => {
    const opX = i % 2 === 0 ? 1 : -1;
    const opY = i < 2 ? 1 : -1;
    if (i === 0) return { color, x: px + opX * dxPct, y: py + opY * dyPct, r: reach };
    const angle = (i / colors.length) * Math.PI * 2;
    const offX = Math.cos(angle) * 30;
    const offY = Math.sin(angle) * 30;
    return {
      color,
      x: Math.max(0, Math.min(100, 100 - px + offX + opX * dxPct)),
      y: Math.max(0, Math.min(100, 100 - py + offY + opY * dyPct)),
      r: reach * (1 - i * 0.06),
    };
  });
  for (const b of blobs) {
    const cx = (b.x / 100) * W;
    const cy = (b.y / 100) * H;
    const radius = (b.r / 100) * max;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, rgba(b.color, alpha));
    g.addColorStop(1, rgba(b.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

/* -------------------------------------------------------------------------- */

function drawConic(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: SkyConfig,
  palette: string[],
  phase: number,
) {
  const spread = CONIC_SPREAD[config.intensity];
  const base = palette[palette.length - 1];
  const cx = (config.position.x / 100) * W;
  const cy = (config.position.y / 100) * H;
  // Animation: skyPulseConic — da rotates 0°→360° linearly over the cycle.
  const da = phase * 360;
  const start = ((config.angle + da - 90) * Math.PI) / 180;
  const api = (ctx as unknown as {
    createConicGradient?: (a: number, x: number, y: number) => CanvasGradient;
  }).createConicGradient;
  if (!api) {
    ctx.fillStyle = palette[Math.floor(palette.length / 2)];
    ctx.fillRect(0, 0, W, H);
    return;
  }
  const g = api.call(ctx, start, cx, cy);
  g.addColorStop(0, base);
  // Climb from base toward accent (palette[N-1] → palette[0]).
  for (let i = 1; i < palette.length; i++) {
    g.addColorStop(((spread * i) / 360) % 1, palette[palette.length - 1 - i]);
  }
  // Descend back from accent to base.
  for (let i = 1; i < palette.length; i++) {
    g.addColorStop(((spread * (palette.length - 1 + i)) / 360) % 1, palette[i]);
  }
  g.addColorStop(1, base);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/* -------------------------------------------------------------------------- */

function drawAurora(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: SkyConfig,
  palette: string[],
  phase: number,
) {
  const { alpha, amp, ryMul } = AURORA_INTENSITY[config.intensity];
  const { y: py } = config.position;
  const tilt = Math.tan(((config.angle - 180) * Math.PI) / 180) * 0.35;
  // Animation: skyPulseAurora — dx: -6%↔+6%, dy: -4%↔+4%, ds: -4%↔+4% (rx/ry).
  const dxPct = osc(phase, -6, 6);
  const dyPct = osc(phase, -4, 4);
  const dsPct = osc(phase, -4, 4);

  // 3 ridge colors sampled evenly across the palette (excluding base).
  const ramp = palette.slice(0, -1);
  const ridgeColor = (t: number) => paletteAt(ramp, t);
  const ridges = [
    { yBase: py, amp: 11 * amp, phase: 0.0, rx: 28, ry: 18 * ryMul, a: 1.0, color: ridgeColor(0) },
    { yBase: py - 24, amp: 8 * amp, phase: 0.9, rx: 34, ry: 13 * ryMul, a: 0.7, color: ridgeColor(0.5) },
    { yBase: py - 46, amp: 5 * amp, phase: 1.7, rx: 42, ry: 9 * ryMul, a: 0.42, color: ridgeColor(1) },
  ];

  for (let ri = 0; ri < ridges.length; ri++) {
    const r = ridges[ri];
    const count = 6;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const xPos = -10 + t * 120;
      const wave = Math.sin(t * Math.PI * 2.4 + r.phase) * r.amp;
      const yTilt = (t - 0.5) * tilt * 100;
      const yPos = r.yBase + wave + yTilt;
      const aMod = 0.78 + Math.sin(t * Math.PI * 3 + r.phase + ri) * 0.22;
      const rx = r.rx * (0.85 + ((i + ri) % 3) * 0.1);
      const ry = r.ry;
      const a0 = alpha * r.a * aMod;
      // Per-node sign flip matches the CSS layer's alternating opX/opY so the
      // ensemble breathes outward/inward rather than translating uniformly.
      const opX = i % 2 === 0 ? 1 : -1;
      const opY = ri % 2 === 0 ? 1 : -1;

      const cx = ((xPos + opX * dxPct) / 100) * W;
      const cy = ((yPos + opY * dyPct) / 100) * H;
      const radX = ((rx + dsPct) / 100) * W;
      const radY = ((ry + dsPct) / 100) * H;
      fillEllipseGradient(ctx, cx, cy, radX, radY, [
        [0, rgba(r.color, a0)],
        [0.45, rgba(r.color, a0 * 0.45)],
        [1, rgba(r.color, 0)],
      ]);
    }
  }
}

/* -------------------------------------------------------------------------- */

/** Paint a radial-gradient with elliptical reach (rx, ry) by scaling the context. */
function fillEllipseGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: Array<[number, string]>,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [pos, color] of stops) g.addColorStop(pos, color);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

/* -------------------------------------------------------------------------- */

function drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number) {
  // Build a small noise tile, then tile it across the canvas with "overlay"
  // blending — matches the CSS .sky-grain look (opacity 0.18, mix-blend overlay).
  const SIZE = 160;
  const tile = document.createElement("canvas");
  tile.width = SIZE;
  tile.height = SIZE;
  const t = tile.getContext("2d")!;
  const img = t.createImageData(SIZE, SIZE);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (Math.random() * 255) | 0;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  t.putImageData(img, 0, 0);

  const pattern = ctx.createPattern(tile, "repeat")!;
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/* -------------------------------------------------------------------------- */

function applyBlur(src: HTMLCanvasElement, blurPx: number, baseColor: string): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d")!;
  // Pre-fill the destination with the mode anchor so the blur's edge fade
  // (kernel samples beyond src as transparent → semi-transparent border)
  // reveals identical color instead of black, eliminating the vignette look.
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.filter = `blur(${blurPx}px)`;
  ctx.drawImage(src, 0, 0);
  return out;
}
