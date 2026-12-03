// Color math for the token build (D-23, D-58): OKLCH to sRGB (Ottosson's OKLab matrices), WCAG 2.2 relative
// luminance and contrast ratio, source-over compositing in gamma-encoded sRGB (as browsers composite CSS
// backgrounds), and the static legibility floor of the CSS material.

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
