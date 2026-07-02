import { toCSSSnippet, toHTMLSnippet, toReactSnippet, resolvePalette } from "./gradient";
import { renderToCanvas } from "./render";
import { renderMosaicToCanvas, type MosaicSource } from "./mosaic";
import type { MosaicConfig, SkyConfig } from "./types";

/* -------------------------------------------------------------------------- */
/*  Video export (animated WebM)                                              */
/*                                                                            */
/*  Encodes a seamless loop by sampling N frames across one animation cycle   */
/*  and feeding them to MediaRecorder via canvas.captureStream(). The         */
/*  per-frame renderer (renderToCanvas / renderMosaicToCanvas) accepts a      */
/*  `phase` in [0,1) and applies the same keyframe oscillations that the CSS  */
/*  animation uses — so phase=0 and phase=1 produce identical output and the  */
/*  loop joins cleanly.                                                       */
/* -------------------------------------------------------------------------- */

const VIDEO_FPS = 30;
const VIDEO_BITRATE = 8_000_000;

function pickVideoMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4;codecs=avc1",
  ];
  const Rec = (
    window as unknown as { MediaRecorder?: { isTypeSupported?: (t: string) => boolean } }
  ).MediaRecorder;
  if (!Rec?.isTypeSupported) return "video/webm";
  return candidates.find((t) => Rec.isTypeSupported!(t)) ?? "video/webm";
}

function fileExtensionFor(mime: string): string {
  return mime.startsWith("video/mp4") ? "mp4" : "webm";
}

/** Render a sequence of frames into a target canvas and capture them as a
 * video Blob. `renderFrame(phase)` draws into the supplied canvas; `durationSec`
 * sets the loop length. */
async function encodeLoop(
  width: number,
  height: number,
  durationSec: number,
  renderFrame: (phase: number, canvas: HTMLCanvasElement) => void,
): Promise<{ blob: Blob; ext: string }> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Video export not supported in this browser");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const stream = (canvas as HTMLCanvasElement & {
    captureStream: (fps?: number) => MediaStream;
  }).captureStream(VIDEO_FPS);
  const mimeType = pickVideoMimeType();
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: VIDEO_BITRATE });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const totalFrames = Math.max(2, Math.round(durationSec * VIDEO_FPS));
  const frameMs = 1000 / VIDEO_FPS;

  // Paint the first frame before starting the recorder so the stream has
  // something to capture immediately.
  renderFrame(0, canvas);
  recorder.start();

  return new Promise((resolve, reject) => {
    recorder.onerror = (e) => reject(e);
    recorder.onstop = () => resolve({ blob: new Blob(chunks, { type: mimeType }), ext: fileExtensionFor(mimeType) });

    let frame = 1;
    const startedAt = performance.now();
    const tick = () => {
      const elapsed = performance.now() - startedAt;
      const targetFrame = Math.floor(elapsed / frameMs) + 1;
      while (frame < targetFrame && frame < totalFrames) {
        renderFrame(frame / totalFrames, canvas);
        frame++;
      }
      if (frame >= totalFrames) {
        // Hold the closing frame for one tick so the recorder captures it,
        // then stop. The closing frame uses phase ≈ 1 which equals phase 0.
        renderFrame(0, canvas);
        setTimeout(() => recorder.stop(), frameMs);
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export async function downloadSkyVideo(
  config: SkyConfig,
  width: number,
  height: number,
  basename: string,
) {
  const { blob, ext } = await encodeLoop(width, height, config.animationSpeed, (phase, canvas) => {
    const frame = renderToCanvas(config, width, height, phase);
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(frame, 0, 0);
  });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${basename}.${ext}`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadMosaicVideo(
  config: MosaicConfig,
  source: MosaicSource,
  width: number,
  height: number,
  basename: string,
) {
  const { blob, ext } = await encodeLoop(width, height, config.animationSpeed, (phase, canvas) => {
    const frame = renderMosaicToCanvas(config, source, width, height, phase);
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(frame, 0, 0);
  });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${basename}.${ext}`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* -------------------------------------------------------------------------- */
/*  Raster export (PNG / JPG) — rendered directly to <canvas>.                */
/* -------------------------------------------------------------------------- */

function renderRaster(
  config: SkyConfig,
  width: number,
  height: number,
  format: "png" | "jpg",
): string {
  const canvas = renderToCanvas(config, width, height);
  return format === "png"
    ? canvas.toDataURL("image/png")
    : canvas.toDataURL("image/jpeg", 0.95);
}

/* -------------------------------------------------------------------------- */
/*  Vector export (SVG)                                                       */
/*                                                                            */
/*  We rasterize to a canvas and embed as a base64 PNG inside an <image>.     */
/*  True vector SVG can't represent our multi-layer ellipse-radial stacks     */
/*  faithfully (alpha compositing of dozens of radials, mesh blobs, etc.),    */
/*  so an embedded raster is the pragmatic "scales infinitely" option.        */
/* -------------------------------------------------------------------------- */

export function renderSVG(config: SkyConfig, width: number, height: number): string {
  const canvas = renderToCanvas(config, width, height);
  const png = canvas.toDataURL("image/png");
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <image href="${png}" width="${width}" height="${height}"/>
</svg>`;
}

/* -------------------------------------------------------------------------- */
/*  File download helpers                                                     */
/* -------------------------------------------------------------------------- */

export function downloadImage(
  config: SkyConfig,
  width: number,
  height: number,
  format: "png" | "jpg",
  basename: string,
) {
  const dataUrl = renderRaster(config, width, height, format);
  triggerDownload(dataUrl, `${basename}.${format}`);
}

export function downloadSVG(
  config: SkyConfig,
  width: number,
  height: number,
  basename: string,
) {
  const svg = renderSVG(config, width, height);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${basename}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/* -------------------------------------------------------------------------- */
/*  Clipboard                                                                 */
/* -------------------------------------------------------------------------- */

export async function copyCSS(config: SkyConfig) {
  await navigator.clipboard.writeText(toCSSSnippet(config));
}
export async function copyHTML(config: SkyConfig) {
  await navigator.clipboard.writeText(toHTMLSnippet(config));
}
export async function copyReact(config: SkyConfig) {
  await navigator.clipboard.writeText(toReactSnippet(config));
}

/* -------------------------------------------------------------------------- */
/*  Mosaic export                                                             */
/* -------------------------------------------------------------------------- */

function renderMosaicRaster(
  config: MosaicConfig,
  source: MosaicSource,
  width: number,
  height: number,
  format: "png" | "jpg",
): string {
  const canvas = renderMosaicToCanvas(config, source, width, height);
  return format === "png"
    ? canvas.toDataURL("image/png")
    : canvas.toDataURL("image/jpeg", 0.95);
}

export function downloadMosaicImage(
  config: MosaicConfig,
  source: MosaicSource,
  width: number,
  height: number,
  format: "png" | "jpg",
  basename: string,
) {
  const dataUrl = renderMosaicRaster(config, source, width, height, format);
  triggerDownload(dataUrl, `${basename}.${format}`);
}

export function downloadMosaicSVG(
  config: MosaicConfig,
  source: MosaicSource,
  width: number,
  height: number,
  basename: string,
) {
  const canvas = renderMosaicToCanvas(config, source, width, height);
  const png = canvas.toDataURL("image/png");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <image href="${png}" width="${width}" height="${height}"/>
</svg>`;
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${basename}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyMosaicHex(config: MosaicConfig) {
  const palette = resolvePalette(config);
  await navigator.clipboard.writeText(palette.join(", "));
}
