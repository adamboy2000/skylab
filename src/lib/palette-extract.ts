import { LIGHT_BASE, DARK_BASE } from "./themes";

/* -------------------------------------------------------------------------- */
/*  Palette extraction — k-means on a downsampled image.                      */
/*                                                                            */
/*  Pipeline:                                                                 */
/*    1. Downsample to ~10k pixels for speed.                                 */
/*    2. Skip near-white / near-black / near-grey pixels so background and    */
/*       shadow noise don't dominate clusters.                                */
/*    3. Run k-means (k = N+1) until convergence or a small iteration cap.    */
/*    4. Sort the resulting centroids by luminance — that gives a natural     */
/*       accent → … → base ordering for the gradient.                        */
/*    5. Append the mode anchor (#F7F7F7 / #151920) as the final stop so the  */
/*       gradient still closes into the canvas background cleanly.           */
/* -------------------------------------------------------------------------- */

const SAMPLE_TARGET = 10_000;
const MAX_ITER = 20;

type RGB = [number, number, number];

export type ExtractMode = "light" | "dark";

export function extractPaletteFromImage(
  source: HTMLImageElement | HTMLCanvasElement,
  count: number,
  mode: ExtractMode,
): string[] {
  const pixels = samplePixels(source);
  const filtered = pixels.filter(isInteresting);
  const data = filtered.length >= count ? filtered : pixels;

  // Cluster into one more bucket than we need — we'll drop the centroid that's
  // closest to the mode anchor since we re-append it explicitly at the end.
  const k = Math.max(2, Math.min(count - 1, 8));
  const centroids = kmeans(data, k);

  const sorted = centroids.slice().sort((a, b) => luminance(a) - luminance(b));
  const ordered = mode === "light" ? sorted : sorted.slice().reverse();
  const hexes = ordered.map(rgbToHex);
  const anchor = mode === "light" ? LIGHT_BASE : DARK_BASE;
  return [...hexes, anchor];
}

/* -------------------------------------------------------------------------- */

function samplePixels(source: HTMLImageElement | HTMLCanvasElement): RGB[] {
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const ratio = Math.sqrt(SAMPLE_TARGET / (sw * sh));
  const w = Math.max(16, Math.floor(sw * Math.min(1, ratio)));
  const h = Math.max(16, Math.floor(sh * Math.min(1, ratio)));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const out: RGB[] = new Array(w * h);
  for (let i = 0; i < w * h; i++) {
    out[i] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
  }
  return out;
}

/** Drop near-white / near-black / desaturated pixels so they don't dominate. */
function isInteresting([r, g, b]: RGB): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max === 0 ? 0 : (max - min) / max;
  // Reject very dark/very light pixels (background, shadow) and very desaturated ones.
  if (max < 24) return false;
  if (min > 232) return false;
  if (sat < 0.08 && max > 180) return false;
  return true;
}

function luminance([r, g, b]: RGB): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function rgbToHex([r, g, b]: RGB): string {
  const h = (n: number) => Math.round(n).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

/* -------------------------------------------------------------------------- */
/*  k-means                                                                    */
/* -------------------------------------------------------------------------- */

function kmeans(points: RGB[], k: number): RGB[] {
  if (points.length === 0) return Array.from({ length: k }, (): RGB => [128, 128, 128]);
  if (points.length <= k) {
    // Pad with duplicates of the last point.
    const last = points[points.length - 1];
    return Array.from({ length: k }, (_, i) => points[i] ?? last);
  }

  // k-means++ init: pick first centroid at random, each subsequent one weighted
  // by squared distance from the nearest existing centroid.
  const centroids: RGB[] = [];
  centroids.push(points[(Math.random() * points.length) | 0]);
  while (centroids.length < k) {
    const dists = points.map((p) => {
      let m = Infinity;
      for (const c of centroids) {
        const d = sqDist(p, c);
        if (d < m) m = d;
      }
      return m;
    });
    const sum = dists.reduce((a, b) => a + b, 0);
    if (sum === 0) {
      centroids.push(points[(Math.random() * points.length) | 0]);
      continue;
    }
    let pick = Math.random() * sum;
    let chosen = 0;
    for (let i = 0; i < dists.length; i++) {
      pick -= dists[i];
      if (pick <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push(points[chosen]);
  }

  const assignments = new Int32Array(points.length);
  for (let iter = 0; iter < MAX_ITER; iter++) {
    let changed = false;
    // Assignment step.
    for (let i = 0; i < points.length; i++) {
      let bestK = 0;
      let bestD = Infinity;
      for (let j = 0; j < k; j++) {
        const d = sqDist(points[i], centroids[j]);
        if (d < bestD) {
          bestD = d;
          bestK = j;
        }
      }
      if (assignments[i] !== bestK) {
        assignments[i] = bestK;
        changed = true;
      }
    }
    if (!changed) break;
    // Update step.
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]); // r,g,b,count
    for (let i = 0; i < points.length; i++) {
      const a = assignments[i];
      const p = points[i];
      sums[a][0] += p[0];
      sums[a][1] += p[1];
      sums[a][2] += p[2];
      sums[a][3] += 1;
    }
    for (let j = 0; j < k; j++) {
      const s = sums[j];
      if (s[3] > 0) {
        centroids[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
      }
    }
  }
  return centroids;
}

function sqDist(a: RGB, b: RGB): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}
