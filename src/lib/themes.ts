import type { Theme } from "./types";

export const LIGHT_BASE = "#F7F7F7";
export const DARK_BASE = "#151920";

export const CUSTOM_THEME_ID = "custom";

/**
 * Brand "Sky" themes. Each defines a palette ordered from the strongest accent
 * through mid + near stops down to the mode anchor. Mid/near stops give mesh
 * and conic variants enough range without going muddy.
 *
 * The "custom" entry is a stub — the live palette comes from `SkyConfig.customColors`.
 */
export const THEMES: Theme[] = [
  {
    id: "daybreak",
    name: "Daybreak",
    description: "Soft blue sky drifting over morning light",
    colors: {
      light: ["#2F4FA6", "#7894D4", "#C4D2EE", LIGHT_BASE],
      dark: ["#3D5FB0", "#1E2A4A", "#181E2C", DARK_BASE],
    },
  },
  {
    id: "twilight",
    name: "Twilight",
    description: "Deep navy melting into cool slate",
    colors: {
      light: ["#1B2B4A", "#536485", "#B8C1D2", LIGHT_BASE],
      dark: ["#2C3A5B", "#1C2436", "#171C27", DARK_BASE],
    },
  },
  {
    id: "horizon",
    name: "Horizon",
    description: "Royal blue dropping into warm sand",
    colors: {
      light: ["#1E4FA8", "#7892C4", "#D8C6A6", LIGHT_BASE],
      dark: ["#1F3F86", "#2A2D38", "#221E1F", DARK_BASE],
    },
  },
  {
    id: "mist",
    name: "Mist",
    description: "Lavender haze on a near-white canvas",
    colors: {
      light: ["#9098C8", "#C0C6E0", "#E4E6F2", LIGHT_BASE],
      dark: ["#4D5380", "#2A2E45", "#1A1D28", DARK_BASE],
    },
  },
  {
    id: "ember",
    name: "Ember",
    description: "Warm coral glow at the edge of frame",
    colors: {
      light: ["#D45F4A", "#E4A076", "#F0D8C0", LIGHT_BASE],
      dark: ["#9A4233", "#3A2722", "#21181A", DARK_BASE],
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    description: "Coral / amber / butter horizon",
    colors: {
      light: ["#FF8A66", "#FFB347", "#FFE56B", LIGHT_BASE],
      dark: ["#FF8A66", "#3E2418", "#241814", DARK_BASE],
    },
  },
  {
    id: "lilac",
    name: "Lilac",
    description: "Plum to peach mesh, soft and dreamy",
    colors: {
      light: ["#7D45A0", "#C28CD8", "#F4C9B8", LIGHT_BASE],
      dark: ["#A45CC2", "#3E2746", "#1F1822", DARK_BASE],
    },
  },
  {
    id: "slate",
    name: "Slate",
    description: "Cool charcoal fog on a pale ground",
    colors: {
      light: ["#3F4D5A", "#7E8B97", "#CFD5DB", LIGHT_BASE],
      dark: ["#7E8B97", "#222933", "#161A22", DARK_BASE],
    },
  },
  {
    id: CUSTOM_THEME_ID,
    name: "Custom",
    description: "Define your own hex colors",
    colors: {
      light: ["#2F4FA6", "#7894D4", "#C4D2EE", LIGHT_BASE],
      dark: ["#3D5FB0", "#1E2A4A", "#181E2C", DARK_BASE],
    },
  },
];

export const DEFAULT_CUSTOM_COLORS: { light: string[]; dark: string[] } = {
  light: ["#2F4FA6", "#7894D4", "#C4D2EE", LIGHT_BASE],
  dark: ["#3D5FB0", "#1E2A4A", "#181E2C", DARK_BASE],
};

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
