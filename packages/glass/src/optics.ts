// Optical parameter model and CPU reference (RENDERING_STRATEGY.md section 6, D-52, D-74). Parameters come from
// CSS tokens on each surface (D-56: CSS decides, the engine reads), so ordinary users never write GLSL. The CPU
// reference implements the same math as the WebGL 2 fragment shader (webgl-shaders.ts) and backs the optical
// correctness tests. Pure functions and DOM readers only; nothing runs at import time.

import type { Quality } from "@abgin/core/config";
import { CIRCULAR, cornerExponent, MAX_EXPONENT, shapeField } from "./shape.ts";

/** Optical quality above the CSS tier. `auto` starts at `balanced`. */
export type OpticalQuality = "balanced" | "ultra";

/**
 * Optical and material parameters of one surface. Lengths are CSS pixels; the backend scales them by the
 * device pixel ratio. Every value is clamped to the range in `OPTICAL_PARAMETERS`.
 */
export interface OpticalParameters {
  /** Refraction strength: refractive index at the curved rim; 1 disables refraction. */
  readonly ior: number;
  /** Edge width: width of the curved rim, inward from the edge; the interior is flat. */
  readonly bevel: number;
  /** Virtual slab thickness; scales the rim height and so the displacement. */
  readonly thickness: number;
  /** Upper bound on the length of the sample displacement. */
  readonly maxShift: number;
  /** Lens strength: interior magnification about the center, 1 + lens / 2 (0 = flat). */
  readonly lens: number;
  /** Blur radius of the scattered backdrop (0 = sharp). */
  readonly blur: number;
  /** Relative spread of per-channel refractive index (`ultra` only; 0 disables it). */
  readonly dispersion: number;
  /** Highlight intensity: specular highlight on the rim facing the light. */
  readonly specular: number;
  /** Rim light along the outer edge. */
  readonly rimLight: number;
  /** Direction toward the light, degrees clockwise from the top of the viewport (physical, not mirrored). */
  readonly lightAngle: number;
  /** Tint strength: scales the design tint alpha. Legibility tint is added per pixel regardless (D-58). */
  readonly tint: number;
  /** Material saturation factor (`--ab-material-saturation`). */
  readonly saturation: number;
  /** Material brightness factor (`--ab-material-brightness`). */
  readonly brightness: number;
  /** Alpha of the dimming layer between backdrop and tint (`--ab-material-dim`). */
  readonly dim: number;
  /** Width of the rim line exempt from the legibility floor (`--ab-material-edge-width`). */
  readonly edgeWidth: number;
  /** Label contrast target of the per-pixel legibility floor (`--ab-material-min-contrast`); never below 4.5. */
  readonly minContrast: number;
  /** Strength of backdrop adaptation, 0 to 1 (`--ab-material-adaptivity`, D-75); 0 keeps the preset values. */
  readonly adaptivity: number;
}

export interface OpticalParameterSpec {
  readonly token: string;
  readonly default: number;
  readonly min: number;
  readonly max: number;
  readonly unit: "px" | "deg" | "";
}

/** Token, default, range, and unit of every parameter. The defaults equal the CSS token initial values. */
export const OPTICAL_PARAMETERS: { readonly [K in keyof OpticalParameters]: OpticalParameterSpec } = {
  ior: { token: "--ab-optics-ior", default: 1.45, min: 1, max: 2, unit: "" },
  bevel: { token: "--ab-optics-bevel", default: 16, min: 0, max: 64, unit: "px" },
  thickness: { token: "--ab-optics-thickness", default: 12, min: 0, max: 64, unit: "px" },
  maxShift: { token: "--ab-optics-max-shift", default: 24, min: 0, max: 64, unit: "px" },
  lens: { token: "--ab-optics-lens", default: 0.1, min: 0, max: 1, unit: "" },
  blur: { token: "--ab-optics-blur", default: 6, min: 0, max: 48, unit: "px" },
  dispersion: { token: "--ab-optics-dispersion", default: 0.15, min: 0, max: 1, unit: "" },
  specular: { token: "--ab-optics-specular", default: 0.6, min: 0, max: 1, unit: "" },
  rimLight: { token: "--ab-optics-rim-light", default: 0.4, min: 0, max: 1, unit: "" },
  lightAngle: { token: "--ab-optics-light-angle", default: -45, min: -360, max: 360, unit: "deg" },
  tint: { token: "--ab-optics-tint", default: 1, min: 0, max: 1, unit: "" },
  saturation: { token: "--ab-material-saturation", default: 1.8, min: 0, max: 4, unit: "" },
  brightness: { token: "--ab-material-brightness", default: 1, min: 0, max: 4, unit: "" },
  dim: { token: "--ab-material-dim", default: 0, min: 0, max: 1, unit: "" },
  edgeWidth: { token: "--ab-material-edge-width", default: 1, min: 0, max: 8, unit: "px" },
  // Accessibility safeguard: a material may raise the target but never lower it below 4.5:1 (D-75).
  minContrast: { token: "--ab-material-min-contrast", default: 4.5, min: 4.5, max: 21, unit: "" },
  adaptivity: { token: "--ab-material-adaptivity", default: 1, min: 0, max: 1, unit: "" },
};

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const ENTRIES = Object.entries(OPTICAL_PARAMETERS) as readonly [keyof OpticalParameters, OpticalParameterSpec][];

export const DEFAULT_OPTICS: OpticalParameters = Object.freeze(
  Object.fromEntries(Object.entries(OPTICAL_PARAMETERS).map(([key, spec]) => [key, spec.default])),
) as unknown as OpticalParameters;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const ANGLE = /^(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i;
const TO_DEG: Readonly<Record<string, number>> = { deg: 1, rad: 180 / Math.PI, grad: 0.9, turn: 360 };

/**
 * Parses one computed token value. Registered tokens compute to canonical units (`16px`, `-45deg`, `1.45`);
 * anything else (another unit, a keyword, an empty value) returns null so the default applies.
 */
export function parseToken(value: string, unit: OpticalParameterSpec["unit"]): number | null {
  const v = value.trim();
  if (!v) return null;
  if (unit === "deg") {
    const m = ANGLE.exec(v);
    if (!m) return null;
    const n = Number.parseFloat(m[1] ?? "") * (TO_DEG[(m[2] ?? "deg").toLowerCase()] ?? 1);
    return Number.isFinite(n) ? n : null;
  }
  if (unit === "px" && !/^-?[\d.]+(?:e[+-]?\d+)?px$/i.test(v) && v !== "0") return null;
  if (unit === "" && !/^-?[\d.]+(?:e[+-]?\d+)?$/i.test(v)) return null;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

/** Clamps every value to its range; missing or non-finite values take the default. */
export function clampOptics(values: Partial<OpticalParameters>): OpticalParameters {
  const out = {} as Mutable<OpticalParameters>;
  for (const [key, spec] of ENTRIES) {
    const v = values[key];
    out[key] = typeof v === "number" && Number.isFinite(v) ? clamp(v, spec.min, spec.max) : spec.default;
  }
  return out;
}

/** Token values as read from a computed style, with what they parse to. */
export interface OpticsReading {
  /** The texts of all tokens: equal texts parse to the same object. */
  readonly text: string;
  readonly optics: OpticalParameters;
}

/** Reads the optical and material tokens of a computed style; `previous` is returned when nothing changed. */
export function readOpticsTokens(style: CSSStyleDeclaration, previous?: OpticsReading | null): OpticsReading {
  const texts = ENTRIES.map(([, spec]) => style.getPropertyValue(spec.token));
  const own = style.getPropertyValue("--ab-private-text-contrast");
  const text = `${texts.join("|")}|${own}`;
  if (previous?.text === text) return previous;
  const values: Partial<Mutable<OpticalParameters>> = {};
  ENTRIES.forEach(([key, spec], i) => {
    const n = parseToken(texts[i] ?? "", spec.unit);
    if (n !== null) values[key] = n;
  });
  // A surface with text of any kind has a target of its own, raised by the inherited one (D-89).
  values.minContrast = Math.max(values.minContrast ?? DEFAULT_OPTICS.minContrast, parseToken(own, "") ?? 0);
  return { text, optics: clampOptics(values) };
}

/** Reads the optical and material tokens from a surface's computed style. */
export function readOptics(style: CSSStyleDeclaration): OpticalParameters {
  return readOpticsTokens(style).optics;
}

/** `auto` resolves to `balanced`; `ultra` is used only when requested and not capped by `maxQuality`. */
export function resolveQuality(quality: Quality, maxQuality: Quality | undefined): OpticalQuality {
  return quality === "ultra" && maxQuality !== "balanced" && maxQuality !== "lite" ? "ultra" : "balanced";
}

/** Corner radii in CSS px: top-left, top-right, bottom-right, bottom-left. */
export type Radii = readonly [number, number, number, number];

/** Horizontal and vertical radius of one computed corner (`8px`, `8px 4px`, `50%`); null for anything else (`calc()`). */
function cornerAxes(value: string, width: number, height: number): readonly [number, number] | null {
  const parts = value.trim().split(/\s+/);
  if (parts.length > 2) return null;
  const axis = (part: string, length: number): number => {
    const m = /^(\d*\.?\d+(?:e[+-]?\d+)?)(px|%)$/i.exec(part);
    if (!m) return Number.NaN;
    const n = Number.parseFloat(m[1] ?? "");
    return m[2] === "%" ? (n / 100) * length : n;
  };
  const rx = axis(parts[0] ?? "", width);
  // One value applies to both axes, each resolved against its own side (percentages differ).
  const ry = axis(parts[1] ?? parts[0] ?? "", height);
  if (!Number.isFinite(rx) || !Number.isFinite(ry)) return null;
  // A corner with a zero radius on either axis is square.
  return rx > 0 && ry > 0 ? [rx, ry] : [0, 0];
}

/** One radius per corner; elliptical corners use the smaller axis (a GPU layer is never drawn for them). */
function cornerRadius(value: string, width: number, height: number): number {
  const axes = cornerAxes(value, width, height);
  return axes ? Math.min(axes[0], axes[1]) : 0;
}

/** Corner radii reduced as CSS does when adjacent radii exceed the side (CSS Backgrounds, corner overlap). */
export function fitRadii(radii: Radii, width: number, height: number): Radii {
  const [tl, tr, br, bl] = radii;
  const f = Math.min(
    1,
    tl + tr > 0 ? width / (tl + tr) : 1,
    bl + br > 0 ? width / (bl + br) : 1,
    tl + bl > 0 ? height / (tl + bl) : 1,
    tr + br > 0 ? height / (tr + br) : 1,
  );
  return [tl * f, tr * f, br * f, bl * f];
}

/** Reads and fits a surface's border radii. */
export function readRadii(style: CSSStyleDeclaration, width: number, height: number): Radii {
  return fitRadii(
    [
      cornerRadius(style.borderTopLeftRadius, width, height),
      cornerRadius(style.borderTopRightRadius, width, height),
      cornerRadius(style.borderBottomRightRadius, width, height),
      cornerRadius(style.borderBottomLeftRadius, width, height),
    ],
    width,
    height,
  );
}

/** The corners of a surface as CSS renders them, and whether the GPU tiers can draw exactly these corners (D-77). */
export interface CornerGeometry {
  /** Circular radii in CSS px (top-left, top-right, bottom-right, bottom-left), reduced as CSS does. */
  readonly radii: Radii;
  /** Corner exponent: 2 for circular corners, 2^k for `corner-shape: superellipse(k)`. */
  readonly exponent: number;
  /** False for corners the distance field cannot represent; the surface then keeps the CSS material. */
  readonly supported: boolean;
}

/** Largest difference of a corner's two radii that still counts as circular, in CSS px (the edge moves 0.02 px). */
const ELLIPSE_TOLERANCE = 1 / 16;

/** `k` of a computed corner shape (`round`, `squircle`, `superellipse(k)`), or NaN. */
function curvature(value: string): number {
  const v = value.trim().toLowerCase();
  if (v === "round") return 1;
  if (v === "squircle") return 2;
  return Number.parseFloat(/^superellipse\(([^)]+)\)$/.exec(v)?.[1] ?? "");
}

/**
 * Reads the corner geometry CSS renders. Supported: corners whose horizontal and vertical radii are equal after CSS
 * overlap scaling, in any combination (a percentage on a non-square box is elliptical), and one shape for all rounded
 * corners, from circular to `superellipse(3)`. Everything else is reported as unsupported instead of being
 * approximated. Browsers without `corner-shape` take the exponent of the `--ab-glass-corner-smoothing` token.
 *
 * `width` and `height` are the box on screen and `scaleX` and `scaleY` its scale (D-78): computed lengths are in the
 * element's own CSS px, so a non-uniform scale makes a circular corner elliptical. The radii returned are on screen.
 */
export function readCorners(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  scaleX = 1,
  scaleY = 1,
): CornerGeometry {
  const k = Math.min(scaleX, scaleY);
  const own = readRadii(style, width / scaleX, height / scaleY);
  const radii: Radii = k === 1 ? own : [own[0] * k, own[1] * k, own[2] * k, own[3] * k];
  const axes = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].map((value) => {
    const a = cornerAxes(value, width / scaleX, height / scaleY);
    return a && ([a[0] * scaleX, a[1] * scaleY] as const);
  });
  const [tl, tr, br, bl] = axes;
  if (!tl || !tr || !br || !bl) return { radii, exponent: CIRCULAR, supported: false };
  const ratio = (length: number, sum: number): number => (sum > 0 ? length / sum : 1);
  const f = Math.min(
    1,
    ratio(width, tl[0] + tr[0]),
    ratio(width, bl[0] + br[0]),
    ratio(height, tl[1] + bl[1]),
    ratio(height, tr[1] + br[1]),
  );
  let supported = axes.every((a) => a !== null && Math.abs(a[0] - a[1]) * f <= ELLIPSE_TOLERANCE);
  const names = ["top-left", "top-right", "bottom-right", "bottom-left"];
  const shapes = names.map((name) => style.getPropertyValue(`corner-${name}-shape`));
  let exponent: number = CIRCULAR;
  if (shapes[0]) {
    // Corners without a radius have no curve.
    const rounded = shapes.map(curvature).filter((_, i) => (radii[i] ?? 0) > 0);
    const k = rounded[0] ?? 1;
    if (rounded.some((v) => v !== k) || !(k >= 1 && 2 ** k <= MAX_EXPONENT)) supported = false;
    else exponent = 2 ** k;
  } else {
    exponent = cornerExponent(Number.parseFloat(style.getPropertyValue("--ab-glass-corner-smoothing")));
  }
  return { radii, exponent, supported };
}

// CPU reference of the shader math, in device pixels. Surface-local coordinates: origin at the top-left corner,
// y down, pixel centers at +0.5.

export interface FieldSample {
  /** Signed distance to the edge (negative inside). */
  readonly d: number;
  /** Unit outward normal of the nearest edge. */
  readonly gx: number;
  readonly gy: number;
}

/** Rounded-rectangle signed distance and gradient, for every radius CSS allows (shape.ts, `shapeField`). */
export function roundedRectField(px: number, py: number, width: number, height: number, radii: Radii): FieldSample {
  const hw = width / 2;
  const hh = height / 2;
  return shapeField(px, py, { cx: hw, cy: hh, hw, hh, radii, exponent: CIRCULAR });
}

/** GLSL `refract()`: incident (0, 0, -1) through a surface with normal n and ratio eta. */
function refractDown(nx: number, ny: number, nz: number, eta: number): [number, number, number] {
  const cos = -nz; // dot(n, I) with I = (0, 0, -1)
  const k = 1 - eta * eta * (1 - cos * cos);
  if (k < 0) return [0, 0, 0];
  const f = eta * cos + Math.sqrt(k);
  return [-f * nx, -f * ny, -eta - f * nz];
}

/** Device-pixel optical lengths: the CSS lengths scaled by the device pixel ratio. */
export interface DeviceOptics {
  readonly bevel: number;
  readonly thickness: number;
  readonly ior: number;
  readonly maxShift: number;
  readonly lens: number;
}

/** Rim refraction: bevel profile h(t) = 1 - (1 - t)^2 and Snell's law toward the backdrop plane (D-52). */
export function rimOffset(field: FieldSample, o: DeviceOptics, ior: number = o.ior): [number, number] {
  const depth = -field.d;
  if (depth <= 0 || depth >= o.bevel || o.bevel <= 0 || o.thickness <= 0 || ior <= 1) return [0, 0];
  const t = depth / o.bevel;
  const slope = (o.thickness * 2 * (1 - t)) / o.bevel;
  const len = Math.hypot(slope * field.gx, slope * field.gy, 1);
  const [rx, ry, rz] = refractDown((slope * field.gx) / len, (slope * field.gy) / len, 1 / len, 1 / ior);
  const height = o.thickness * (1 - (1 - t) * (1 - t));
  const z = Math.max(-rz, 1e-3);
  return [(rx / z) * height, (ry / z) * height];
}

/** Lens magnification about the center: content appears scaled by 1 + lens / 2. */
export function lensOffset(px: number, py: number, width: number, height: number, lens: number): [number, number] {
  const k = 1 / (1 + 0.5 * lens) - 1;
  return [(px - width / 2) * k, (py - height / 2) * k];
}

/** Total sample displacement in device px (rim refraction plus lens), limited to `maxShift`. */
export function displacement(
  px: number,
  py: number,
  width: number,
  height: number,
  radii: Radii,
  o: DeviceOptics,
  ior: number = o.ior,
): [number, number] {
  const field = roundedRectField(px, py, width, height, radii);
  const [rx, ry] = rimOffset(field, o, ior);
  const [lx, ly] = lensOffset(px, py, width, height, o.lens);
  let x = rx + lx;
  let y = ry + ly;
  const m = Math.hypot(x, y);
  if (m > o.maxShift && m > 0) {
    x *= o.maxShift / m;
    y *= o.maxShift / m;
  }
  return [x, y];
}

/** Relative luminance of an sRGB color with channels in 0 to 1 (WCAG 2). */
export function luminance(r: number, g: number, b: number): number {
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two relative luminances. */
export function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Margin added to the contrast target for 8-bit rounding (D-58): 4.5:1 is enforced as 4.6:1. */
export const CONTRAST_MARGIN = 0.1;

/** Label contrast target of the GPU legibility floor with the default token: 4.5:1 plus the rounding margin. */
export const MIN_CONTRAST: number = 4.5 + CONTRAST_MARGIN;
