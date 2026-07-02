import { CUSTOM_THEME_ID, DEFAULT_CUSTOM_COLORS, getTheme } from "./themes";
import type { Intensity, SkyConfig } from "./types";

/* -------------------------------------------------------------------------- */
/*  Intensity tables                                                          */
/* -------------------------------------------------------------------------- */

/** How wide a span the mid stops cover (percent). The remainder fades to base. */
const LINEAR_RANGE: Record<Intensity, number> = {
  subtle: 55,
  medium: 78,
  strong: 100,
};

const RADIAL_RANGE: Record<Intensity, number> = {
  subtle: 58,
  medium: 72,
  strong: 92,
};

const MESH_REACH: Record<Intensity, number> = {
  subtle: 38,
  medium: 55,
  strong: 75,
};

const MESH_ALPHA: Record<Intensity, number> = {
  subtle: 0.55,
  medium: 0.8,
  strong: 1,
};

const CONIC_SPREAD: Record<Intensity, number> = {
  subtle: 18,
  medium: 28,
  strong: 42,
};

/** Aurora "terrain": layered wave-shaped ridges. Each ridge is a row of wide,
 * shallow ellipses whose Y positions undulate via sin(), producing the look
 * of an angled mesh plane with noise on the height axis. */
const AURORA_INTENSITY: Record<Intensity, { alpha: number; amp: number; ryMul: number }> = {
  subtle: { alpha: 0.6, amp: 0.7, ryMul: 0.85 },
  medium: { alpha: 0.85, amp: 1.0, ryMul: 1.0 },
  strong: { alpha: 1.0, amp: 1.3, ryMul: 1.2 },
};

/* -------------------------------------------------------------------------- */
/*  Color helpers                                                             */
/* -------------------------------------------------------------------------- */

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hexA(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

/* -------------------------------------------------------------------------- */
/*  Gradient string builders                                                  */
/* -------------------------------------------------------------------------- */

export type GradientCSS = {
  /** Value for `background:` — uses `var(--sky-*)` drift variables so the
   * gradient animates by interpolating its actual internals (position, angle,
   * stops) rather than scrolling a static image. */
  background: string;
  /** Clean literal version of `background:` (no `calc()`/`var()`) used for
   * code export when animation is OFF. */
  staticBackground: string;
  backgroundColor: string;
  animationClass: string | null;
  animationName: string | null;
};

/** Helpers to keep gradient strings readable. */
const dx = `var(--sky-dx, 0%)`;
const dy = `var(--sky-dy, 0%)`;
const da = `var(--sky-da, 0deg)`;
const ds = `var(--sky-ds, 0%)`;

/** Anything that can supply a palette: SkyConfig, MosaicConfig, or an
 * ad-hoc { themeId, mode, customColors? } object. */
export type PaletteSource = {
  themeId: string;
  mode: SkyConfig["mode"];
  customColors?: SkyConfig["customColors"];
};

export function resolvePalette(src: PaletteSource): string[] {
  if (src.themeId === CUSTOM_THEME_ID) {
    const c = src.customColors ?? DEFAULT_CUSTOM_COLORS;
    return src.mode === "light" ? c.light : c.dark;
  }
  const theme = getTheme(src.themeId);
  return src.mode === "light" ? theme.colors.light : theme.colors.dark;
}

/** Interpolate a single color out of the palette at t∈[0,1]. */
export function paletteAt(palette: string[], t: number): string {
  if (palette.length === 1) return palette[0];
  const segs = palette.length - 1;
  const scaled = Math.max(0, Math.min(0.99999, t)) * segs;
  const seg = Math.floor(scaled);
  const local = scaled - seg;
  return mixHex(palette[seg], palette[seg + 1], local);
}

function mixHex(a: string, b: string, t: number): string {
  // Return hex (not rgb()) so downstream helpers that re-parse as hex (hexA,
  // canvas rgba()) don't silently produce black via parseInt("rgb(...)", 16).
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  const h = (n: number) => n.toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(bl)}`;
}

/** Spread N palette colors across CSS-percent stops. The first color anchors at
 * 0%, the last at 100%, and middle colors spread linearly across [0, range]
 * (e.g. range=55 for "subtle" gives an early concentration of mids followed by
 * a long fade to base). */
function distributeStops(n: number, range: number): number[] {
  if (n <= 1) return [0];
  if (n === 2) return [0, 100];
  return Array.from({ length: n }, (_, i) => {
    if (i === 0) return 0;
    if (i === n - 1) return 100;
    return Math.round(((i / (n - 2)) * range) * 100) / 100;
  });
}

export function buildGradient(config: SkyConfig): GradientCSS {
  const palette = resolvePalette(config);
  const base = palette[palette.length - 1];
  const backgroundColor = base;

  switch (config.type) {
    case "linear": {
      const stops = distributeStops(palette.length, LINEAR_RANGE[config.intensity]);
      const a = config.angle;
      const staticParts = palette.map((c, i) => `${c} ${stops[i]}%`).join(", ");
      const animParts = palette
        .map((c, i) => {
          if (i === 0 || i === palette.length - 1) return `${c} ${stops[i]}%`;
          return `${c} calc(${stops[i]}% + ${ds})`;
        })
        .join(", ");
      const staticBackground = `linear-gradient(${a}deg, ${staticParts})`;
      const background = `linear-gradient(calc(${a}deg + ${da}), ${animParts})`;
      return {
        background,
        staticBackground,
        backgroundColor,
        animationClass: config.animated ? "sky-pulse-linear" : null,
        animationName: config.animated ? "skyPulseLinear" : null,
      };
    }

    case "radial": {
      const stops = distributeStops(palette.length, RADIAL_RANGE[config.intensity]);
      const { x, y } = config.position;
      const staticParts = palette.map((c, i) => `${c} ${stops[i]}%`).join(", ");
      const animParts = palette
        .map((c, i) => {
          if (i === 0 || i === palette.length - 1) return `${c} ${stops[i]}%`;
          return `${c} calc(${stops[i]}% + ${ds})`;
        })
        .join(", ");
      const staticBackground = `radial-gradient(ellipse 90% 70% at ${x}% ${y}%, ${staticParts})`;
      const background = `radial-gradient(ellipse 90% 70% at calc(${x}% + ${dx}) calc(${y}% + ${dy}), ${animParts})`;
      return {
        background,
        staticBackground,
        backgroundColor,
        animationClass: config.animated ? "sky-pulse-radial" : null,
        animationName: config.animated ? "skyPulseRadial" : null,
      };
    }

    case "mesh": {
      const reach = MESH_REACH[config.intensity];
      const alpha = MESH_ALPHA[config.intensity];
      const { x: px, y: py } = config.position;
      // Mesh draws blobs around the canvas. We use up to the first N-1 palette
      // colors (excluding base, which fills behind). If the palette is bigger
      // than 4 we lay out additional blobs around the canvas center.
      const blobColors = palette.slice(0, Math.max(1, palette.length - 1));
      type Blob = {
        color: string;
        x: number;
        y: number;
        r: number;
        opX: "+" | "-";
        opY: "+" | "-";
      };
      const blobs: Blob[] = blobColors.map((color, i) => {
        const angle = (i / blobColors.length) * Math.PI * 2;
        const radius = 30; // distance from anchor
        const offX = Math.cos(angle) * radius;
        const offY = Math.sin(angle) * radius;
        const x = i === 0 ? px : 100 - px + offX;
        const y = i === 0 ? py : 100 - py + offY;
        const r = reach * (1 - i * 0.06);
        return {
          color,
          x: Math.max(0, Math.min(100, x)),
          y: Math.max(0, Math.min(100, y)),
          r,
          opX: i % 2 === 0 ? "+" : "-",
          opY: i < 2 ? "+" : "-",
        };
      });
      const staticLayers = blobs
        .map(
          (b) =>
            `radial-gradient(circle at ${b.x}% ${b.y}%, ${hexA(b.color, alpha)} 0%, ${hexA(b.color, 0)} ${b.r}%)`,
        )
        .join(", ");
      const animatedLayers = blobs
        .map(
          (b) =>
            `radial-gradient(circle at calc(${b.x}% ${b.opX} ${dx}) calc(${b.y}% ${b.opY} ${dy}), ${hexA(b.color, alpha)} 0%, ${hexA(b.color, 0)} ${b.r}%)`,
        )
        .join(", ");
      return {
        background: `${animatedLayers}, ${base}`,
        staticBackground: `${staticLayers}, ${base}`,
        backgroundColor,
        animationClass: config.animated ? "sky-pulse-mesh" : null,
        animationName: config.animated ? "skyPulseMesh" : null,
      };
    }

    case "conic": {
      const spread = CONIC_SPREAD[config.intensity];
      const a = config.angle;
      const { x, y } = config.position;
      // Conic ramp: base → up the palette (accent at the apex) → back down → base.
      // For N palette colors that's 2*(N-1) transitions, each `spread` wide.
      const buildStops = () => {
        const parts: string[] = [`${base} 0deg`];
        // Climb from base toward accent (palette[N-1] → palette[0]).
        for (let i = 1; i < palette.length; i++) {
          const c = palette[palette.length - 1 - i];
          parts.push(`${c} ${spread * i}deg`);
        }
        // Descend back from accent to base.
        for (let i = 1; i < palette.length; i++) {
          const c = palette[i];
          parts.push(`${c} ${spread * (palette.length - 1 + i)}deg`);
        }
        parts.push(`${base} 360deg`);
        return parts.join(", ");
      };
      const stopsStr = buildStops();
      const staticBackground = `conic-gradient(from ${a}deg at ${x}% ${y}%, ${stopsStr})`;
      const background = `conic-gradient(from calc(${a}deg + ${da}) at ${x}% ${y}%, ${stopsStr})`;
      return {
        background,
        staticBackground,
        backgroundColor,
        animationClass: config.animated ? "sky-pulse-conic" : null,
        animationName: config.animated ? "skyPulseConic" : null,
      };
    }

    case "aurora": {
      // Aurora — layered terrain ridges. Each ridge is a row of wide-thin
      // ellipses whose Y positions follow a sine wave, so the silhouette reads
      // as undulating curves rather than discrete blobs. Three ridges stack
      // by depth: front (closest/brightest), mid, back (farthest/dimmest).
      const { alpha, amp, ryMul } = AURORA_INTENSITY[config.intensity];
      const { y: py } = config.position;
      // Angle tilts the ridge line. 180deg (default) = horizontal ridges.
      // Deviation from 180 introduces a per-X slope so ridges aren't level.
      const tilt = Math.tan(((config.angle - 180) * Math.PI) / 180) * 0.35;

      type Ridge = {
        yBase: number;
        amp: number;
        phase: number;
        rx: number;
        ry: number;
        a: number;
        color: string;
      };
      // Sample 3 ridge colors evenly across the palette (skipping base at the end).
      const ridgeColor = (t: number) => paletteAt(palette.slice(0, -1), t);
      const ridges: Ridge[] = [
        { yBase: py, amp: 11 * amp, phase: 0.0, rx: 28, ry: 18 * ryMul, a: 1.0, color: ridgeColor(0) },
        { yBase: py - 24, amp: 8 * amp, phase: 0.9, rx: 34, ry: 13 * ryMul, a: 0.7, color: ridgeColor(0.5) },
        { yBase: py - 46, amp: 5 * amp, phase: 1.7, rx: 42, ry: 9 * ryMul, a: 0.42, color: ridgeColor(1) },
      ];

      type Node = {
        x: number;
        y: number;
        rx: number;
        ry: number;
        color: string;
        a: number;
        opX: "+" | "-";
        opY: "+" | "-";
      };
      const nodes: Node[] = [];
      ridges.forEach((r, ri) => {
        const count = 6;
        for (let i = 0; i < count; i++) {
          const t = i / (count - 1); // 0..1
          // Extend nodes past the edges so ridge ends don't taper visibly.
          const xPos = -10 + t * 120;
          // Sine wave undulation + per-ridge phase so they're not aligned.
          const wave = Math.sin(t * Math.PI * 2.4 + r.phase) * r.amp;
          // Tilt across X (Y shifts with horizontal position).
          const yTilt = (t - 0.5) * tilt * 100;
          const yPos = r.yBase + wave + yTilt;
          // Intensity noise per-node so the ridge isn't uniform.
          const aMod = 0.78 + Math.sin(t * Math.PI * 3 + r.phase + ri) * 0.22;
          nodes.push({
            x: xPos,
            y: yPos,
            rx: r.rx * (0.85 + ((i + ri) % 3) * 0.1),
            ry: r.ry,
            color: r.color,
            a: r.a * aMod,
            opX: i % 2 === 0 ? "+" : "-",
            opY: ri % 2 === 0 ? "+" : "-",
          });
        }
      });

      const layerFor = (n: Node, anim: boolean) => {
        const pos = anim
          ? `calc(${n.x.toFixed(2)}% ${n.opX} ${dx}) calc(${n.y.toFixed(2)}% ${n.opY} ${dy})`
          : `${n.x.toFixed(2)}% ${n.y.toFixed(2)}%`;
        const w = anim ? `calc(${n.rx.toFixed(1)}% + ${ds})` : `${n.rx.toFixed(1)}%`;
        const h = anim ? `calc(${n.ry.toFixed(1)}% + ${ds})` : `${n.ry.toFixed(1)}%`;
        const a0 = alpha * n.a;
        return `radial-gradient(ellipse ${w} ${h} at ${pos}, ${hexA(n.color, a0)} 0%, ${hexA(n.color, a0 * 0.45)} 45%, ${hexA(n.color, 0)} 100%)`;
      };
      const staticLayers = nodes.map((n) => layerFor(n, false)).join(", ");
      const animLayers = nodes.map((n) => layerFor(n, true)).join(", ");
      return {
        background: `${animLayers}, ${base}`,
        staticBackground: `${staticLayers}, ${base}`,
        backgroundColor,
        animationClass: config.animated ? "sky-pulse-aurora" : null,
        animationName: config.animated ? "skyPulseAurora" : null,
      };
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Code export                                                               */
/* -------------------------------------------------------------------------- */

export function toCSSSnippet(config: SkyConfig, className = "sky"): string {
  const g = buildGradient(config);
  const blur = config.blur > 0 ? `\n  filter: blur(${config.blur}px);` : "";

  if (!config.animated) {
    return `.${className} {
  background: ${g.staticBackground};
  background-color: ${g.backgroundColor};${blur}
}`;
  }

  const propsDecl = animationProperties(config);
  const keyframes = animationKeyframes(config);
  return `${propsDecl}

.${className} {
  background: ${g.background};
  background-color: ${g.backgroundColor};${blur}
  animation: ${g.animationName} ${config.animationSpeed}s ${animationEasing(config)} infinite;
}

${keyframes}`;
}

export function toHTMLSnippet(config: SkyConfig): string {
  const css = toCSSSnippet(config, "sky");
  return `<div class="sky"></div>

<style>
${css}

.sky {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
}
</style>`;
}

export function toReactSnippet(config: SkyConfig): string {
  const g = buildGradient(config);
  const bg = config.animated ? g.background : g.staticBackground;
  const styleEntries: string[] = [
    `background: "${bg.replace(/"/g, '\\"')}"`,
    `backgroundColor: "${g.backgroundColor}"`,
  ];
  if (config.blur > 0) styleEntries.push(`filter: "blur(${config.blur}px)"`);
  if (config.animated) {
    styleEntries.push(
      `animation: "${g.animationName} ${config.animationSpeed}s ${animationEasing(config)} infinite"`,
    );
  }

  const animations = config.animated
    ? `

/* Add this once to your global stylesheet */
${animationProperties(config)}

${animationKeyframes(config)}`
    : "";

  return `export function Sky() {
  return (
    <div
      style={{
        ${styleEntries.join(",\n        ")},
        width: "100%",
        aspectRatio: "16 / 9",
      }}
    />
  );
}${animations}`;
}

function animationEasing(config: SkyConfig): string {
  return config.type === "conic" ? "linear" : "ease-in-out";
}

function animationProperties(config: SkyConfig): string {
  const decls: string[] = [];
  if (config.type === "linear" || config.type === "conic") {
    decls.push(`@property --sky-da { syntax: "<angle>"; initial-value: 0deg; inherits: false; }`);
  }
  if (config.type === "linear") {
    decls.push(`@property --sky-ds { syntax: "<percentage>"; initial-value: 0%; inherits: false; }`);
  }
  if (config.type === "radial" || config.type === "mesh" || config.type === "aurora") {
    decls.push(`@property --sky-dx { syntax: "<percentage>"; initial-value: 0%; inherits: false; }`);
    decls.push(`@property --sky-dy { syntax: "<percentage>"; initial-value: 0%; inherits: false; }`);
  }
  if (config.type === "radial" || config.type === "aurora") {
    decls.push(`@property --sky-ds { syntax: "<percentage>"; initial-value: 0%; inherits: false; }`);
  }
  return decls.join("\n");
}

function animationKeyframes(config: SkyConfig): string {
  switch (config.type) {
    case "linear":
      return `@keyframes skyPulseLinear {
  0%, 100% { --sky-da: -8deg; --sky-ds: -8%; }
  50%      { --sky-da:  8deg; --sky-ds: 10%; }
}`;
    case "radial":
      return `@keyframes skyPulseRadial {
  0%, 100% { --sky-dx: -10%; --sky-dy:  3%; --sky-ds: -6%; }
  50%      { --sky-dx:  10%; --sky-dy: -3%; --sky-ds:  6%; }
}`;
    case "mesh":
      return `@keyframes skyPulseMesh {
  0%, 100% { --sky-dx: -8%; --sky-dy: -6%; }
  50%      { --sky-dx:  8%; --sky-dy:  6%; }
}`;
    case "conic":
      return `@keyframes skyPulseConic {
  0%   { --sky-da: 0deg;   }
  100% { --sky-da: 360deg; }
}`;
    case "aurora":
      return `@keyframes skyPulseAurora {
  0%, 100% { --sky-dx: -6%; --sky-dy: -4%; --sky-ds: -4%; }
  50%      { --sky-dx:  6%; --sky-dy:  4%; --sky-ds:  4%; }
}`;
  }
}

/* -------------------------------------------------------------------------- */
/*  Defaults                                                                  */
/* -------------------------------------------------------------------------- */

export const DEFAULT_CONFIG: SkyConfig = {
  themeId: "daybreak",
  type: "radial",
  mode: "light",
  intensity: "medium",
  angle: 180,
  position: { x: 78, y: 92 },
  blur: 0,
  grain: false,
  animated: false,
  animationSpeed: 24,
  customColors: DEFAULT_CUSTOM_COLORS,
};

/* -------------------------------------------------------------------------- */
/*  Presets                                                                   */
/* -------------------------------------------------------------------------- */

export type Preset = {
  id: string;
  name: string;
  config: Partial<SkyConfig> & Pick<SkyConfig, "themeId" | "type" | "mode" | "intensity">;
};

export const PRESETS: Preset[] = [
  {
    id: "daybreak-glow",
    name: "Daybreak Glow",
    config: {
      themeId: "daybreak",
      type: "radial",
      mode: "light",
      intensity: "medium",
      angle: 180,
      position: { x: 78, y: 92 },
    },
  },
  {
    id: "twilight-fade",
    name: "Twilight Fade",
    config: {
      themeId: "twilight",
      type: "linear",
      mode: "dark",
      intensity: "strong",
      angle: 180,
      position: { x: 50, y: 100 },
    },
  },
  {
    id: "horizon-sweep",
    name: "Horizon Sweep",
    config: {
      themeId: "horizon",
      type: "linear",
      mode: "light",
      intensity: "strong",
      angle: 180,
      position: { x: 50, y: 100 },
    },
  },
  {
    id: "mist-swirl",
    name: "Mist Swirl",
    config: {
      themeId: "mist",
      type: "mesh",
      mode: "light",
      intensity: "subtle",
      position: { x: 40, y: 55 },
    },
  },
  {
    id: "ember-edge",
    name: "Ember Edge",
    config: {
      themeId: "ember",
      type: "radial",
      mode: "light",
      intensity: "subtle",
      position: { x: 88, y: 88 },
    },
  },
  {
    id: "conic-aurora",
    name: "Conic Aurora",
    config: {
      themeId: "daybreak",
      type: "conic",
      mode: "dark",
      intensity: "medium",
      angle: 30,
      position: { x: 50, y: 50 },
    },
  },
  {
    id: "sunset-aurora",
    name: "Sunset Aurora",
    config: {
      themeId: "sunset",
      type: "aurora",
      mode: "dark",
      intensity: "strong",
      angle: 180,
      position: { x: 50, y: 78 },
    },
  },
  {
    id: "lilac-curtain",
    name: "Lilac Curtain",
    config: {
      themeId: "lilac",
      type: "aurora",
      mode: "light",
      intensity: "strong",
      angle: 180,
      position: { x: 50, y: 78 },
    },
  },
  {
    id: "slate-drift",
    name: "Slate Drift",
    config: {
      themeId: "slate",
      type: "mesh",
      mode: "light",
      intensity: "medium",
      position: { x: 30, y: 50 },
    },
  },
];
