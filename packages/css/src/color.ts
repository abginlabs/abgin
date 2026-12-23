// Color math for the token build and the theme maker (D-23, D-58): OKLCH to sRGB and back (Ottosson's OKLab
// matrices), WCAG 2.2 relative luminance and contrast ratio, source-over compositing in gamma-encoded sRGB (as browsers
// composite CSS backgrounds), the static legibility floor of the CSS material, and reading and writing CSS colors.

export type Rgb = readonly [number, number, number];

export interface Oklch {
  /** Lightness, 0 to 1. */
  readonly l: number;
  readonly c: number;
  /** Hue in degrees. */
  readonly h: number;
  readonly alpha: number;
}

const GAMUT_TOLERANCE = 1e-4;

function toLinearSrgb({ l, c, h }: Oklch): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const lc = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mc = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sc = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ];
}

function encode(linear: number): number {
  const v = Math.min(1, Math.max(0, linear));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

/** Gamma-encoded sRGB, clipped to 0..1, and whether the color was inside the sRGB gamut. */
export function oklchToSrgb(color: Oklch): { rgb: Rgb; inGamut: boolean } {
  const linear = toLinearSrgb(color);
  const inGamut = linear.every((v) => v >= -GAMUT_TOLERANCE && v <= 1 + GAMUT_TOLERANCE);
  return { rgb: [encode(linear[0]), encode(linear[1]), encode(linear[2])], inGamut };
}

function linearize(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.2 relative luminance of a gamma-encoded sRGB color. */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function ratio(la: number, lb: number): number {
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function contrast(a: Rgb, b: Rgb): number {
  return ratio(luminance(a), luminance(b));
}

/** `top` with alpha `alpha` composited over `bottom` (source-over, gamma-encoded, as CSS backgrounds are). */
export function composite(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return [
    bottom[0] + (top[0] - bottom[0]) * alpha,
    bottom[1] + (top[1] - bottom[1]) * alpha,
    bottom[2] + (top[2] - bottom[2]) * alpha,
  ];
}

/** `color-mix(in oklch, a p, b)` for colors whose hues are close (the near-neutral tints of the themes). */
export function mixOklch(a: Oklch, b: Oklch, p: number): Oklch {
  return { l: a.l * p + b.l * (1 - p), c: a.c * p + b.c * (1 - p), h: b.c < 1e-3 ? a.h : b.h, alpha: 1 };
}

/** `color-mix(in oklab, a p, b)` for opaque colors. */
export function mixOklab(a: Oklch, b: Oklch, p: number): Oklch {
  const lab = ({ l, c, h }: Oklch): Rgb => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  const [la, aa, ba] = lab(a);
  const [lb, ab, bb] = lab(b);
  const x = aa * p + ab * (1 - p);
  const y = ba * p + bb * (1 - p);
  return { l: la * p + lb * (1 - p), c: Math.hypot(x, y), h: (Math.atan2(y, x) * 180) / Math.PI, alpha: 1 };
}

/**
 * Lowest tint alpha at which `foreground` keeps `target` contrast against `tint` composited over any backdrop.
 * Blur and saturation keep backdrop channels within 0..1, and the mixed luminance grows with every backdrop
 * channel, so black and white are the worst cases. A backdrop filter that narrows the range (dimming, contrast)
 * moves them: `range` is the darkest and the lightest gray it can leave. Returns 1 when even the opaque tint misses the
 * target.
 */
export function legibilityFloor(
  foreground: Rgb,
  tint: Rgb,
  target: number,
  range: readonly [number, number] = [0, 1],
): number {
  const fg = luminance(foreground);
  if (ratio(luminance(tint), fg) < target) return 1;
  let worst = 0;
  for (const backdrop of range.map((v): Rgb => [v, v, v])) {
    if (ratio(luminance(backdrop), fg) >= target) continue;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (ratio(luminance(composite(tint, mid, backdrop)), fg) >= target) hi = mid;
      else lo = mid;
    }
    worst = Math.max(worst, hi);
  }
  return worst;
}

/** OKLCH of a gamma-encoded sRGB color (channels 0 to 1). */
export function srgbToOklch(rgb: Rgb, alpha = 1): Oklch {
  const [r, g, b] = [linearize(rgb[0]), linearize(rgb[1]), linearize(rgb[2])];
  const lc = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const mc = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const sc = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * lc + 0.793617785 * mc - 0.0040720468 * sc;
  const a = 1.9779984951 * lc - 2.428592205 * mc + 0.4505937099 * sc;
  const bb = 0.0259040371 * lc + 0.7827717662 * mc - 0.808675766 * sc;
  const c = Math.hypot(a, bb);
  const h = c < 1e-4 ? 0 : ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  return { l, c: c < 1e-4 ? 0 : c, h, alpha };
}

/** Whether the color is inside the sRGB gamut. */
export function inGamut(color: Oklch): boolean {
  return oklchToSrgb(color).inGamut;
}

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

/** The color as `formatOklch` writes it: lightness to 0.01%, chroma to 0.0001, hue to 0.01 degree. */
export function roundOklch(color: Oklch): Oklch {
  return { l: round(color.l * 100, 2) / 100, c: round(color.c, 4), h: round(color.h, 2), alpha: round(color.alpha, 3) };
}

/**
 * The color with as much of its chroma as sRGB can show at its lightness and hue, rounded as `formatOklch` writes it,
 * so it stays in gamut once written out.
 */
export function fitGamut(color: Oklch): Oklch {
  let fitted = color;
  if (!inGamut(color)) {
    let lo = 0;
    let hi = color.c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut({ ...color, c: mid })) lo = mid;
      else hi = mid;
    }
    fitted = { ...color, c: lo };
  }
  let rounded = roundOklch(fitted);
  while (!inGamut(rounded) && rounded.c > 0) rounded = roundOklch({ ...rounded, c: Math.max(0, rounded.c - 0.0001) });
  return rounded;
}

export function formatOklch(color: Oklch): string {
  const alpha = color.alpha < 1 ? ` / ${String(round(color.alpha, 3))}` : "";
  return `oklch(${String(round(color.l * 100, 2))}% ${String(round(color.c, 4))} ${String(round(color.h, 2))}${alpha})`;
}

/** `#rrggbb` of an opaque color, clipped to sRGB. */
export function formatHex(color: Oklch): string {
  return `#${oklchToSrgb(color)
    .rgb.map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/**
 * A CSS color as OKLCH: `oklch()`, the one form Abgin writes, or `#rgb`, `#rrggbb`, `#rrggbbaa` and `rgb()`, the forms
 * a brand color often comes in, to turn into it. Returns null for anything else.
 */
export function parseColor(text: string): Oklch | null {
  const value = text.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(value)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? hex.replace(/./g, "$&$&") : hex;
    const channel = (i: number): number => Number.parseInt(full.slice(i * 2, i * 2 + 2), 16) / 255;
    return srgbToOklch([channel(0), channel(1), channel(2)], full.length === 8 ? channel(3) : 1);
  }
  const fn = /^(rgba?|oklch)\(\s*([^)]*)\)$/.exec(value);
  if (!fn?.[1] || fn[2] === undefined) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  const number = (part: string | undefined, percent: number): number => {
    if (part === undefined || part === "none") return 0;
    const n = Number.parseFloat(part);
    return part.endsWith("%") ? (n / 100) * percent : n;
  };
  if (parts.length < 3 || parts.slice(0, 3).some((p) => Number.isNaN(Number.parseFloat(p)) && p !== "none"))
    return null;
  const alpha = parts[3] === undefined ? 1 : number(parts[3], 1);
  if (fn[1] === "oklch") return { l: number(parts[0], 1), c: number(parts[1], 0.4), h: number(parts[2], 1), alpha };
  return srgbToOklch([number(parts[0], 255) / 255, number(parts[1], 255) / 255, number(parts[2], 255) / 255], alpha);
}

/** Whether a text is written as `oklch()`, the one form Abgin keeps a color in. */
export const isOklch = (text: string): boolean => /^oklch\(/i.test(text.trim()) && parseColor(text) !== null;

/**
 * A hex or `rgb()` color, such as a brand color, as `oklch()`: the same color, with enough digits that every pixel
 * stays the same. An `oklch()` color comes back as it is; anything else gives null.
 */
export function toOklch(text: string): string | null {
  if (isOklch(text)) return text.trim();
  const color = parseColor(text);
  if (!color) return null;
  const alpha = color.alpha < 1 ? ` / ${String(round(color.alpha, 3))}` : "";
  const hue = color.c < 0.00002 ? 0 : round(color.h, 2);
  return `oklch(${String(round(color.l * 100, 3))}% ${String(round(color.c, 5))} ${String(hue)}${alpha})`;
}

/**
 * Why a value is not an `oklch()` color, in words, or null when it is one. A hex or `rgb()` color gets the same color
 * in `oklch()`, ready to paste.
 */
export function oklchProblem(value: unknown): string | null {
  if (typeof value === "string" && isOklch(value)) return null;
  const shown =
    typeof value === "string" ? `"${value}"` : ((JSON.stringify(value) as string | undefined) ?? String(value));
  if (typeof value === "string") {
    const same = toOklch(value);
    if (same)
      return `${shown} is ${value.trim().startsWith("#") ? "a hex color" : "an rgb() color"}: Abgin keeps colors as oklch(). The same color is "${same}", ready to paste`;
  }
  return `${shown} is not a color: write it as oklch(), such as "oklch(62% 0.19 255)"`;
}
