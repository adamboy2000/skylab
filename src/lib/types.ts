export type GradientType = "linear" | "radial" | "mesh" | "conic" | "aurora";
export type Mode = "light" | "dark";
export type Intensity = "subtle" | "medium" | "strong";

/** A palette is 4–8 ordered colors going accent → … → base. The last entry is
 * always the mode anchor (#F7F7F7 light / #151920 dark) so the gradient closes
 * cleanly into the canvas background. */
export type ThemeColors = {
  light: string[];
  dark: string[];
};

export const PALETTE_MIN = 4;
export const PALETTE_MAX = 8;

export type Theme = {
  id: string;
  name: string;
  description: string;
  colors: ThemeColors;
};

export type SkyConfig = {
  themeId: string;
  type: GradientType;
  mode: Mode;
  intensity: Intensity;
  angle: number; // 0–360 (linear / aurora / conic)
  position: { x: number; y: number }; // 0–100 (radial / conic / mesh / aurora anchor)
  blur: number; // 0–120 px applied on rendered canvas
  grain: boolean;
  animated: boolean;
  animationSpeed: number; // seconds per cycle (8–60)
  /** Used only when themeId === "custom". 4–8 colors per mode, ordered accent → … → base. */
  customColors?: {
    light: string[];
    dark: string[];
  };
};

export type ExportFormat = "png" | "jpg" | "svg" | "css" | "html" | "react";

/* -------------------------------------------------------------------------- */
/*  Mosaic Maker                                                              */
/* -------------------------------------------------------------------------- */

export type MosaicConfig = {
  themeId: string;
  mode: Mode;
  intensity: Intensity;
  resolution: number; // cells along the longest edge (16–80)
  levels: number; // quantization steps (2–8)
  gamma: number; // 0.3–3.0 — pre-quantization luminance curve
  clampLo: number; // 0–0.5 — dark floor
  clampHi: number; // 0.5–1 — light ceiling
  invert: boolean; // flip light/dark mapping
  baseSky: boolean; // render a sky gradient underneath
  skyType: GradientType; // type of base sky
  blur: number; // 0–40 px post-effect blur
  animated: boolean;
  animationSpeed: number; // seconds per shimmer cycle (8–60)
  customColors?: {
    light: string[];
    dark: string[];
  };
};

export type SizePreset = {
  id: string;
  label: string;
  group: "Social" | "Web" | "Blog" | "Custom";
  width: number;
  height: number;
};

export const SIZE_PRESETS: SizePreset[] = [
  { id: "ig-square", label: "Instagram Square", group: "Social", width: 1080, height: 1080 },
  { id: "ig-portrait", label: "Instagram Portrait", group: "Social", width: 1080, height: 1350 },
  { id: "ig-story", label: "Story / Reel", group: "Social", width: 1080, height: 1920 },
  { id: "tw-card", label: "X / Twitter Card", group: "Social", width: 1600, height: 900 },
  { id: "li-banner", label: "LinkedIn Banner", group: "Social", width: 1584, height: 396 },
  { id: "og", label: "Open Graph", group: "Web", width: 1200, height: 630 },
  { id: "hero-2x", label: "Hero @2x", group: "Web", width: 2880, height: 1620 },
  { id: "wide", label: "Wide 16:9", group: "Web", width: 1920, height: 1080 },
  { id: "blog-hero", label: "Blog Hero", group: "Blog", width: 2400, height: 1200 },
  { id: "blog-thumb", label: "Blog Thumb", group: "Blog", width: 1200, height: 800 },
];
