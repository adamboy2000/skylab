import * as React from "react";
import {
  Check,
  Copy,
  Download,
  FileCode,
  FileVideo,
  Grid3x3,
  Image as ImageIcon,
  Minus,
  Plus,
  RotateCcw,
  Upload,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CUSTOM_THEME_ID, DEFAULT_CUSTOM_COLORS, THEMES, getTheme } from "@/lib/themes";
import { resolvePalette } from "@/lib/gradient";
import { DEFAULT_MOSAIC_CONFIG, loadImageFile, type MosaicSource } from "@/lib/mosaic";
import {
  downloadMosaicImage,
  downloadMosaicSVG,
  downloadMosaicVideo,
  copyMosaicHex,
} from "@/lib/export";
import { extractPaletteFromImage } from "@/lib/palette-extract";
import {
  PALETTE_MAX,
  PALETTE_MIN,
  SIZE_PRESETS,
  type GradientType,
  type Intensity,
  type MosaicConfig,
} from "@/lib/types";

type Props = {
  config: MosaicConfig;
  setConfig: React.Dispatch<React.SetStateAction<MosaicConfig>>;
  source: MosaicSource;
};

export function MosaicControls({ config, setConfig, source }: Props) {
  const theme = getTheme(config.themeId);
  const palette = resolvePalette(config);
  const [copied, setCopied] = React.useState<string | null>(null);

  const update = <K extends keyof MosaicConfig>(key: K, value: MosaicConfig[K]) =>
    setConfig((c) => ({ ...c, [key]: value }));

  const flash = (key: string) => {
    setCopied(key);
    window.setTimeout(() => setCopied((curr) => (curr === key ? null : curr)), 1400);
  };

  return (
    <aside className="flex h-full w-full flex-col gap-5 overflow-y-auto border-l border-border/60 bg-card px-5 py-5">
      {/* Theme */}
      <Section label="Theme">
        <div className="grid grid-cols-5 gap-1.5">
          {THEMES.map((t) => {
            const isCustom = t.id === CUSTOM_THEME_ID;
            const swatchSrc = isCustom
              ? config.customColors ?? DEFAULT_CUSTOM_COLORS
              : t.colors;
            const swatch = config.mode === "light" ? swatchSrc.light : swatchSrc.dark;
            return (
              <button
                key={t.id}
                onClick={() => update("themeId", t.id)}
                title={t.name}
                className={cn(
                  "relative aspect-square overflow-hidden rounded-md ring-1 ring-border/60 transition-all",
                  config.themeId === t.id &&
                    "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                )}
                style={{
                  background: `linear-gradient(135deg, ${swatch[0]} 0%, ${swatch[1]} 55%, ${swatch[3]} 100%)`,
                }}
              >
                {isCustom && (
                  <span className="absolute inset-x-0 bottom-0 bg-background/70 py-0.5 text-center text-[8px] font-semibold uppercase tracking-wider text-foreground">
                    Custom
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">{theme.name}</span> —{" "}
          {theme.description}
        </p>
        {config.themeId === CUSTOM_THEME_ID && (
          <CustomPaletteEditor config={config} setConfig={setConfig} />
        )}
      </Section>

      {/* Mode */}
      <Section label="Mode">
        <ToggleGroup
          type="single"
          value={config.mode}
          onValueChange={(v) => v && update("mode", v as "light" | "dark")}
          className="w-full"
        >
          <ToggleGroupItem value="light">Light</ToggleGroupItem>
          <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
        </ToggleGroup>
      </Section>

      <Separator />

      {/* Tile settings */}
      <Section icon={<Grid3x3 className="h-3.5 w-3.5" />} label="Tile Grid">
        <div className="space-y-3 rounded-md border border-border/40 bg-background/20 p-2.5">
          <LabeledSlider
            label="Resolution"
            suffix={`${config.resolution} cells`}
            min={12}
            max={80}
            step={1}
            value={config.resolution}
            onChange={(v) => update("resolution", v)}
          />
          <LabeledSlider
            label="Levels"
            suffix={`${config.levels}`}
            min={2}
            max={8}
            step={1}
            value={config.levels}
            onChange={(v) => update("levels", v)}
          />
        </div>
      </Section>

      {/* Mapping */}
      <Section label="Mapping">
        <div className="space-y-3 rounded-md border border-border/40 bg-background/20 p-2.5">
          <LabeledSlider
            label="Falloff"
            suffix={config.gamma.toFixed(2)}
            min={0.3}
            max={3}
            step={0.05}
            value={config.gamma}
            onChange={(v) => update("gamma", v)}
          />
          <LabeledSlider
            label="Clamp ↓"
            suffix={config.clampLo.toFixed(2)}
            min={0}
            max={0.5}
            step={0.01}
            value={config.clampLo}
            onChange={(v) => update("clampLo", v)}
          />
          <LabeledSlider
            label="Clamp ↑"
            suffix={config.clampHi.toFixed(2)}
            min={0.5}
            max={1}
            step={0.01}
            value={config.clampHi}
            onChange={(v) => update("clampHi", v)}
          />
          <Row
            label="Invert"
            sub="Flip light/dark mapping"
            control={
              <Switch
                checked={config.invert}
                onCheckedChange={(v) => update("invert", v)}
              />
            }
          />
        </div>
      </Section>

      {/* Base sky */}
      <Section label="Base Sky">
        <div className="space-y-2.5 rounded-md border border-border/40 bg-background/20 p-2.5">
          <Row
            label="Enable"
            sub="Render a sky gradient behind tiles"
            control={
              <Switch
                checked={config.baseSky}
                onCheckedChange={(v) => update("baseSky", v)}
              />
            }
          />
          {config.baseSky && (
            <>
              <Separator />
              <div className="space-y-2">
                <Label className="text-[11px]">Sky type</Label>
                <Select
                  value={config.skyType}
                  onValueChange={(v) => update("skyType", v as GradientType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="linear">Linear</SelectItem>
                    <SelectItem value="radial">Radial (Box)</SelectItem>
                    <SelectItem value="mesh">Mesh</SelectItem>
                    <SelectItem value="conic">Conic</SelectItem>
                    <SelectItem value="aurora">Aurora (Warped)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[11px]">Sky intensity</Label>
                <ToggleGroup
                  type="single"
                  value={config.intensity}
                  onValueChange={(v) => v && update("intensity", v as Intensity)}
                  className="w-full"
                >
                  <ToggleGroupItem value="subtle">Subtle</ToggleGroupItem>
                  <ToggleGroupItem value="medium">Medium</ToggleGroupItem>
                  <ToggleGroupItem value="strong">Strong</ToggleGroupItem>
                </ToggleGroup>
              </div>
            </>
          )}
        </div>
      </Section>

      {/* Effects */}
      <Section label="Effects & Motion">
        <div className="space-y-2.5 rounded-md border border-border/40 bg-background/20 p-2.5">
          <LabeledSlider
            label="Blur"
            suffix={`${config.blur}px`}
            min={0}
            max={40}
            step={1}
            value={config.blur}
            onChange={(v) => update("blur", v)}
          />
          <Separator />
          <Row
            label="Animate"
            sub="Subtle shimmer across cells"
            control={
              <Switch
                checked={config.animated}
                onCheckedChange={(v) => update("animated", v)}
              />
            }
          />
          {config.animated && (
            <LabeledSlider
              label="Speed"
              suffix={`${config.animationSpeed}s`}
              min={8}
              max={60}
              step={1}
              value={config.animationSpeed}
              onChange={(v) => update("animationSpeed", v)}
            />
          )}
        </div>
      </Section>

      {/* Palette preview */}
      <Section label="Palette">
        <div className="flex h-7 overflow-hidden rounded-md ring-1 ring-border/60">
          {palette.map((c, i) => (
            <div key={i} className="relative flex-1" style={{ background: c }} title={c} />
          ))}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px] uppercase text-muted-foreground">
          {palette.map((c, i) => (
            <span key={i} className="flex-1 text-center">
              {c.replace("#", "")}
            </span>
          ))}
        </div>
      </Section>

      <Separator />

      {/* Export */}
      <Section icon={<Download className="h-3.5 w-3.5" />} label="Export Image">
        <ExportImage config={config} source={source} />
      </Section>

      <Section label="Copy">
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          disabled={!source}
          onClick={async () => {
            await copyMosaicHex(config);
            flash("copy-hex");
          }}
        >
          {copied === "copy-hex" ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          Copy palette as hex
        </Button>
      </Section>

      <Separator />

      <div className="flex items-center justify-between pt-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setConfig(DEFAULT_MOSAIC_CONFIG)}
          className="text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </Button>
        <span className="text-[10px] text-muted-foreground">v0.1</span>
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */

function Section({
  label,
  icon,
  suffix,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  suffix?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1.5">
          {icon}
          {label}
        </Label>
        {suffix !== undefined && (
          <span className="font-mono text-[11px] text-muted-foreground">{suffix}</span>
        )}
      </div>
      {children}
    </div>
  );
}

function Row({
  label,
  sub,
  control,
}: {
  label: string;
  sub?: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-xs font-medium text-foreground">{label}</div>
        {sub && <div className="text-[10.5px] text-muted-foreground">{sub}</div>}
      </div>
      {control}
    </div>
  );
}

function LabeledSlider({
  label,
  suffix,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  suffix: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span className="font-mono text-[11px] text-muted-foreground">{suffix}</span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
    </div>
  );
}

function ExportImage({ config, source }: { config: MosaicConfig; source: MosaicSource }) {
  const [size, setSize] = React.useState("ig-square");
  const [busy, setBusy] = React.useState<string | null>(null);
  const preset = SIZE_PRESETS.find((p) => p.id === size)!;
  const basename = `mosaic-${config.themeId}-${config.mode}-${preset.width}x${preset.height}`;

  const handle = async (format: "png" | "jpg" | "svg" | "webm") => {
    setBusy(format);
    try {
      if (format === "svg") {
        downloadMosaicSVG(config, source, preset.width, preset.height, basename);
      } else if (format === "webm") {
        await downloadMosaicVideo(config, source, preset.width, preset.height, basename);
      } else {
        downloadMosaicImage(config, source, preset.width, preset.height, format, basename);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-2">
      <Select value={size} onValueChange={setSize}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(["Social", "Web", "Blog"] as const).map((group) => (
            <React.Fragment key={group}>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group}
              </div>
              {SIZE_PRESETS.filter((p) => p.group === group).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}{" "}
                  <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                    {p.width}×{p.height}
                  </span>
                </SelectItem>
              ))}
            </React.Fragment>
          ))}
        </SelectContent>
      </Select>
      <div className="grid grid-cols-3 gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={!!busy || !source}
          onClick={() => handle("png")}
        >
          {busy === "png" ? (
            <Wand2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5" />
          )}
          PNG
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!!busy || !source}
          onClick={() => handle("jpg")}
        >
          {busy === "jpg" ? (
            <Wand2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5" />
          )}
          JPG
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!!busy || !source}
          onClick={() => handle("svg")}
        >
          {busy === "svg" ? (
            <Wand2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileCode className="h-3.5 w-3.5" />
          )}
          SVG
        </Button>
      </div>
      {config.animated && (
        <Button
          variant="outline"
          size="sm"
          disabled={!!busy || !source}
          onClick={() => handle("webm")}
          className="w-full"
        >
          {busy === "webm" ? (
            <Wand2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileVideo className="h-3.5 w-3.5" />
          )}
          Loop video (WebM)
        </Button>
      )}
      {!source && (
        <p className="text-center text-[10px] text-muted-foreground">
          Upload an image to enable exports
        </p>
      )}
    </div>
  );
}

function CustomPaletteEditor({
  config,
  setConfig,
}: {
  config: MosaicConfig;
  setConfig: React.Dispatch<React.SetStateAction<MosaicConfig>>;
}) {
  const colors = config.customColors ?? DEFAULT_CUSTOM_COLORS;
  const active = colors[config.mode];
  const [extracting, setExtracting] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const labelFor = (idx: number, total: number): string => {
    if (idx === 0) return "Accent";
    if (idx === total - 1) return "Base";
    return `Stop ${idx + 1}`;
  };

  const setStop = (idx: number, hex: string) => {
    setConfig((c) => {
      const cc = c.customColors ?? DEFAULT_CUSTOM_COLORS;
      const next = [...cc[c.mode]];
      next[idx] = hex;
      return { ...c, customColors: { ...cc, [c.mode]: next } };
    });
  };

  const addStop = () => {
    setConfig((c) => {
      const cc = c.customColors ?? DEFAULT_CUSTOM_COLORS;
      const cur = cc[c.mode];
      if (cur.length >= PALETTE_MAX) return c;
      const next = [...cur];
      next.splice(cur.length - 1, 0, mixHexAverage(cur[cur.length - 2], cur[cur.length - 1]));
      return { ...c, customColors: { ...cc, [c.mode]: next } };
    });
  };

  const removeStop = () => {
    setConfig((c) => {
      const cc = c.customColors ?? DEFAULT_CUSTOM_COLORS;
      const cur = cc[c.mode];
      if (cur.length <= PALETTE_MIN) return c;
      const next = [...cur];
      next.splice(cur.length - 2, 1);
      return { ...c, customColors: { ...cc, [c.mode]: next } };
    });
  };

  const handleExtract = async (file: File) => {
    setExtracting(true);
    try {
      const img = await loadImageFile(file);
      const count = Math.min(PALETTE_MAX, Math.max(PALETTE_MIN, active.length));
      const extracted = extractPaletteFromImage(img, count, config.mode);
      setConfig((c) => {
        const cc = c.customColors ?? DEFAULT_CUSTOM_COLORS;
        return { ...c, themeId: CUSTOM_THEME_ID, customColors: { ...cc, [c.mode]: extracted } };
      });
    } catch (err) {
      console.error("Palette extraction failed", err);
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="mt-3 space-y-2 rounded-md border border-border/40 bg-background/20 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-foreground">
          Custom hex ({config.mode}) · {active.length} stops
        </span>
        <button
          onClick={() => setConfig((c) => ({ ...c, customColors: DEFAULT_CUSTOM_COLORS }))}
          className="text-[10px] text-muted-foreground hover:text-foreground"
        >
          Reset
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {active.map((hex, i) => (
          <HexInput
            key={i}
            label={labelFor(i, active.length)}
            value={hex}
            onChange={(v) => setStop(i, v)}
          />
        ))}
      </div>
      <div className="flex items-center gap-1.5 pt-1">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={addStop}
          disabled={active.length >= PALETTE_MAX}
        >
          <Plus className="h-3 w-3" /> Add stop
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={removeStop}
          disabled={active.length <= PALETTE_MIN}
        >
          <Minus className="h-3 w-3" /> Remove
        </Button>
      </div>
      <div className="pt-1">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleExtract(f);
            e.target.value = "";
          }}
        />
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          disabled={extracting}
          onClick={() => fileRef.current?.click()}
        >
          {extracting ? (
            <Wand2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          {extracting ? "Extracting…" : "Extract from image"}
        </Button>
        <p className="mt-1 text-center text-[10px] text-muted-foreground">
          Replaces the {config.mode}-mode palette
        </p>
      </div>
    </div>
  );
}

function HexInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [text, setText] = React.useState(value);
  React.useEffect(() => setText(value), [value]);

  const commit = (raw: string) => {
    const v = raw.trim();
    const normalized = v.startsWith("#") ? v : `#${v}`;
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(normalized)) {
      onChange(normalized);
    } else {
      setText(value);
    }
  };

  return (
    <label className="flex items-center gap-1.5 rounded-sm bg-background/60 p-1 ring-1 ring-border/50">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-6 shrink-0 cursor-pointer rounded-sm border-0 bg-transparent p-0"
        aria-label={`${label} color`}
      />
      <div className="min-w-0 flex-1">
        <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <input
          type="text"
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          className="w-full bg-transparent font-mono text-[10.5px] uppercase text-foreground outline-none"
        />
      </div>
    </label>
  );
}

function mixHexAverage(a: string, b: string): string {
  const parse = (h: string): [number, number, number] => {
    const s = h.replace("#", "");
    const full = s.length === 3 ? s.split("").map((c) => c + c).join("") : s;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return `#${hex((r1 + r2) / 2)}${hex((g1 + g2) / 2)}${hex((b1 + b2) / 2)}`.toUpperCase();
}
