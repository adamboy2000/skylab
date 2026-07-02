import { DEFAULT_CUSTOM_COLORS } from "./themes";
import { paletteAt, resolvePalette } from "./gradient";
import { renderToCanvas } from "./render";
import type { MosaicConfig } from "./types";

/* -------------------------------------------------------------------------- */
/*  Mosaic Maker — image → palette-quantized tile grid.                       */
/*                                                                            */
/*  Pipeline:                                                                 */
/*    1. Sample the source image into a small cols×rows luminance grid.       */
/*    2. Apply gamma → clamp/remap → optional invert → quantize to N levels.  */
/*    3. Look up the corresponding palette color (interpolated across the     */
/*       4-stop sky palette) and paint one filled tile per cell.              */
/*    4. Optional sky gradient underneath, optional post-blur, optional       */
/*       per-cell sine shimmer for "animated" mode.                           */
/* -------------------------------------------------------------------------- */

export const DEFAULT_MOSAIC_CONFIG: MosaicConfig = {
  themeId: "daybreak",
  mode: "light",
  intensity: "medium",
  resolution: 36,
  levels: 5,
  gamma: 1.4,
  clampLo: 0.05,
  clampHi: 0.95,
  invert: false,
  baseSky: false,
  skyType: "radial",
  blur: 0,
  animated: false,
  animationSpeed: 22,
  customColors: DEFAULT_CUSTOM_COLORS,
};

/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */

export function gridDimensions(
  config: MosaicConfig,
  W: number,
  H: number,
): { cols: number; rows: number } {
  const longest = Math.max(2, Math.round(config.resolution));
  if (W >= H) {
    return { cols: longest, rows: Math.max(2, Math.round(longest * (H / W))) };
  }
  return { cols: Math.max(2, Math.round(longest * (W / H))), rows: longest };
}

/** Downsample an image (or canvas) into a flat luminance grid using
 * relative luminance (Rec. 709). The grid is cols × rows in row-major order. */
export function sampleImage(
  source: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
): Float32Array {
  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const ctx = off.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // Fit the source into the cols×rows grid using "cover" semantics so the
  // mosaic doesn't get letterboxed when the source aspect differs from output.
  const sW = source.width;
  const sH = source.height;
  const srcAspect = sW / sH;
  const dstAspect = cols / rows;
  let sx = 0,
    sy = 0,
    sw = sW,
    sh = sH;
  if (srcAspect > dstAspect) {
    sw = sH * dstAspect;
    sx = (sW - sw) / 2;
  } else {
    sh = sW / dstAspect;
    sy = (sH - sh) / 2;
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
  const data = ctx.getImageData(0, 0, cols, rows).data;
  const out = new Float32Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    out[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return out;
}

/* -------------------------------------------------------------------------- */

export type MosaicSource = HTMLImageElement | HTMLCanvasElement | null;

export function renderMosaicToCanvas(
  config: MosaicConfig,
  source: MosaicSource,
  W: number,
  H: number,
  /** Optional animation phase 0..1 — drives per-cell shimmer when non-zero. */
  phase: number = 0,
  /** Optional pre-sampled luminance grid (cols × rows, row-major). Pass to
   * avoid re-sampling on every frame during animation. */
  cachedGrid?: { cols: number; rows: number; data: Float32Array },
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Base layer
  if (config.baseSky) {
    const skyCanvas = renderToCanvas(
      {
        themeId: config.themeId,
        type: config.skyType,
        mode: config.mode,
        intensity: config.intensity,
        angle: 180,
        position: { x: 50, y: 90 },
        blur: 0,
        grain: false,
        animated: false,
        animationSpeed: 24,
        customColors: config.customColors,
      },
      W,
      H,
    );
    ctx.drawImage(skyCanvas, 0, 0);
  } else {
    ctx.fillStyle = config.mode === "light" ? "#F7F7F7" : "#151920";
    ctx.fillRect(0, 0, W, H);
  }

  if (!source) return canvas;

  const { cols, rows } =
    cachedGrid && cachedGrid.cols && cachedGrid.rows
      ? { cols: cachedGrid.cols, rows: cachedGrid.rows }
      : gridDimensions(config, W, H);
  const luminance = cachedGrid?.data ?? sampleImage(source, cols, rows);

  const palette = resolvePalette({
    themeId: config.themeId,
    mode: config.mode,
    customColors: config.customColors,
  });

  const cellW = W / cols;
  const cellH = H / rows;
  const lo = config.clampLo;
  const hi = Math.max(lo + 0.001, config.clampHi);
  const levels = Math.max(2, Math.round(config.levels));
  const useShimmer = phase !== 0;

  // When the base sky is on, blend tiles so the underlying gradient shows
  // through. Without sky, tiles are fully opaque.
  ctx.globalAlpha = config.baseSky ? 0.7 : 1.0;

  // Pre-compute integer cell edges so adjacent fills meet exactly on pixel
  // boundaries — eliminates anti-aliasing seams that read as visible grid
  // lines when the fractional cell size doesn't land on an integer.
  const xs = new Int32Array(cols + 1);
  const ys = new Int32Array(rows + 1);
  for (let i = 0; i <= cols; i++) xs[i] = Math.round(i * cellW);
  for (let i = 0; i <= rows; i++) ys[i] = Math.round(i * cellH);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let l = luminance[y * cols + x];
      if (useShimmer) {
        const p = x * 0.13 + y * 0.21;
        l += Math.sin(phase * Math.PI * 2 + p) * 0.04;
      }
      l = Math.pow(Math.max(0, l), config.gamma);
      l = (l - lo) / (hi - lo);
      l = Math.max(0, Math.min(1, l));
      if (config.invert) l = 1 - l;
      const bucket = Math.min(levels - 1, Math.floor(l * levels));
      const t = bucket / (levels - 1);
      ctx.fillStyle = paletteAt(palette, t);
      ctx.fillRect(xs[x], ys[y], xs[x + 1] - xs[x], ys[y + 1] - ys[y]);
    }
  }
  ctx.globalAlpha = 1;

  if (config.blur > 0) {
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const oc = out.getContext("2d")!;
    // Same base-fill trick used in the sky renderer — keeps blur edges crisp
    // instead of fading to transparent past the canvas bounds.
    oc.fillStyle = config.mode === "light" ? "#F7F7F7" : "#151920";
    oc.fillRect(0, 0, W, H);
    oc.filter = `blur(${config.blur}px)`;
    oc.drawImage(canvas, 0, 0);
    return out;
  }
  return canvas;
}

/* -------------------------------------------------------------------------- */
/*  File helpers                                                              */
/* -------------------------------------------------------------------------- */

/** Read a File into a fully-loaded HTMLImageElement. Caps the bitmap size to
 * keep memory + sampling fast for very large source files. */
export function loadImageFile(file: File, maxEdge = 1600): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Downscale on a canvas if needed.
      const longest = Math.max(img.naturalWidth, img.naturalHeight);
      if (longest <= maxEdge) {
        resolve(img);
        return;
      }
      const scale = maxEdge / longest;
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      const cx = c.getContext("2d")!;
      cx.imageSmoothingEnabled = true;
      cx.imageSmoothingQuality = "high";
      cx.drawImage(img, 0, 0, c.width, c.height);
      const out = new Image();
      out.onload = () => resolve(out);
      out.onerror = reject;
      out.src = c.toDataURL("image/png");
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}
