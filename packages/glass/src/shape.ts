// Surface geometry (D-76): one parametric shape for every glass surface, its signed distance field (SDF),
// the smooth union of a glass group, and morph interpolation. The fragment shader (webgl-shaders.ts) evaluates the
// same math; this module is the CPU reference used by the engine and the tests.
//
// A shape is a rounded box: center, half size, a radius per corner, and a corner exponent. Exponent 2 gives
// circular corners (rounded rectangles, capsules, circles); larger exponents give superellipse corners, the
// squircle-like shape of CSS `corner-shape: superellipse(k)` with exponent 2^k (squircle: k = 2, exponent 4).
// Capsules and circles are rounded boxes whose radius is half their shorter side, so one field serves every shape.
// Every circular radius CSS allows is represented exactly; elliptical corners are not (optics.ts, readCorners).
//
// Coordinates are layer-local device pixels: origin at the top-left corner of the layer, y down, pixel centers at
// +0.5. Pure functions only; nothing runs at import time.

/** Corner radii: top-left, top-right, bottom-right, bottom-left. */
export type Corners = readonly [number, number, number, number];

export type ShapeKind = "rect" | "capsule" | "circle" | "squircle";

export const SHAPE_KINDS: readonly ShapeKind[] = ["rect", "capsule", "circle", "squircle"];

export interface Shape {
  readonly cx: number;
  readonly cy: number;
  /** Half width and half height. */
  readonly hw: number;
  readonly hh: number;
  readonly radii: Corners;
  /** Corner exponent: 2 for circular corners, up to MAX_EXPONENT for superellipse corners. */
  readonly exponent: number;
}

export interface Field {
  /** Signed distance to the edge (negative inside). Exact for circular corners; see `shapeField`. */
  readonly d: number;
  /** Gradient of the field: a unit vector for one shape, shorter where a smooth union blends two normals. */
  readonly gx: number;
  readonly gy: number;
}

export interface SceneField extends Field {
  /** Share of each shape in the field at this point; they sum to 1 (DOM order of the shapes). */
  readonly weights: readonly number[];
}

/** Exponent of circular corners. */
export const CIRCULAR = 2;
/** Upper bound of the corner exponent (CSS `superellipse(3)`). */
export const MAX_EXPONENT = 8;
/** Exponent of the `squircle` shape (CSS `corner-shape: squircle`, `superellipse(2)`). */
export const SQUIRCLE = 4;
/** Upper bound of shapes in one field (one draw call); the shader declares the same constant. */
export const MAX_SHAPES = 16;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const finite = (v: number, fallback: number): number => (Number.isFinite(v) ? v : fallback);

/** Corner exponent for a smoothing value (0: circular, 1: squircle), as CSS `superellipse(1 + smoothing)`. */
export function cornerExponent(smoothing: number): number {
  return 2 ** (1 + clamp(finite(smoothing, 0), 0, 1));
}

/**
 * Radii reduced as CSS reduces overlapping corner curves (CSS Backgrounds, 4.5): one factor for all four, so that the
 * radii of no side exceed it. There is no limit per corner: one radius may be as long as its sides when its neighbors
 * leave the room. Negative and non-finite radii count as 0.
 */
export function fitCorners(radii: Corners, width: number, height: number): Corners {
  const [tl, tr, br, bl] = radii.map((r) => Math.max(0, finite(r, 0))) as [number, number, number, number];
  const f = Math.max(
    0,
    Math.min(
      1,
      tl + tr > 0 ? width / (tl + tr) : 1,
      bl + br > 0 ? width / (bl + br) : 1,
      tl + bl > 0 ? height / (tl + bl) : 1,
      tr + br > 0 ? height / (tr + br) : 1,
    ),
  );
  return [tl * f, tr * f, br * f, bl * f];
}

/**
 * The shape of a box (x, y, width, height). `rect` and `squircle` use the given radii (fitted to the box); a
 * capsule has a radius of half its shorter side; a circle is the largest circle centered in the box. Invalid
 * input (negative or non-finite sizes) yields an empty shape at the box origin.
 */
export function boxShape(
  kind: ShapeKind,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: Corners = [0, 0, 0, 0],
  exponent: number = kind === "squircle" ? SQUIRCLE : CIRCULAR,
): Shape {
  const w = Math.max(0, finite(width, 0));
  const h = Math.max(0, finite(height, 0));
  const e = clamp(finite(exponent, CIRCULAR), CIRCULAR, MAX_EXPONENT);
  const cx = finite(x, 0) + w / 2;
  const cy = finite(y, 0) + h / 2;
  if (kind === "circle") {
    const r = Math.min(w, h) / 2;
    return { cx, cy, hw: r, hh: r, radii: [r, r, r, r], exponent: CIRCULAR };
  }
  if (kind === "capsule") {
    const r = Math.min(w, h) / 2;
    return { cx, cy, hw: w / 2, hh: h / 2, radii: [r, r, r, r], exponent: CIRCULAR };
  }
  return { cx, cy, hw: w / 2, hh: h / 2, radii: fitCorners(radii, w, h), exponent: e };
}

/** Bounding box of a shape: x, y, width, height. */
export function shapeBounds(s: Shape): { x: number; y: number; width: number; height: number } {
  return { x: s.cx - s.hw, y: s.cy - s.hh, width: s.hw * 2, height: s.hh * 2 };
}

/** The shape scaled about the layer origin (CSS px to device px). */
export function scaleShape(s: Shape, k: number): Shape {
  return {
    cx: s.cx * k,
    cy: s.cy * k,
    hw: s.hw * k,
    hh: s.hh * k,
    radii: [s.radii[0] * k, s.radii[1] * k, s.radii[2] * k, s.radii[3] * k],
    exponent: s.exponent,
  };
}

/** The shape moved by (dx, dy). */
export function translateShape(s: Shape, dx: number, dy: number): Shape {
  return { ...s, cx: s.cx + dx, cy: s.cy + dy };
}

/**
 * Morph interpolation: every parameter moves linearly from `a` (t = 0) to `b` (t = 1). Radii fitted to each end
 * stay fitted in between (every limit is linear in t), and the exponent moves between the corner
 * shapes, so the edge changes continuously. `t` is clamped to 0..1; a non-finite `t` counts as 1.
 */
export function interpolateShape(a: Shape, b: Shape, t: number): Shape {
  const k = clamp(finite(t, 1), 0, 1);
  const mix = (x: number, y: number): number => x + (y - x) * k;
  const hw = mix(a.hw, b.hw);
  const hh = mix(a.hh, b.hh);
  return {
    cx: mix(a.cx, b.cx),
    cy: mix(a.cy, b.cy),
    hw,
    hh,
    radii: fitCorners(
      [
        mix(a.radii[0], b.radii[0]),
        mix(a.radii[1], b.radii[1]),
        mix(a.radii[2], b.radii[2]),
        mix(a.radii[3], b.radii[3]),
      ],
      hw * 2,
      hh * 2,
    ),
    exponent: mix(a.exponent, b.exponent),
  };
}

/** A temporary change of a shape by motion (D-79): compression toward the center, and stretching along an axis. */
export interface Deformation {
  /** Compression as a fraction of the size (0: none; a spring may overshoot below 0). */
  readonly press: number;
  /** Stretch along x and y as a fraction of the size; the other axis narrows by half of it. */
  readonly stretchX: number;
  readonly stretchY: number;
  /** Largest distance a pressed edge moves inward, in the shape's units. */
  readonly maxInset: number;
}

/**
 * The deformed shape: scaled about its center, with corners that keep their proportion to the shorter side (a capsule
 * stays a capsule). Continuous in every parameter; a zero deformation returns the shape itself.
 */
export function deformShape(s: Shape, d: Deformation): Shape {
  if (d.press === 0 && d.stretchX === 0 && d.stretchY === 0) return s;
  const inset = (half: number): number => {
    const limit = half > 0 ? Math.min(0.5, Math.max(0, finite(d.maxInset, 0)) / half) : 0;
    return clamp(finite(d.press, 0), -limit, limit);
  };
  const ax = clamp(finite(d.stretchX, 0), 0, 1);
  const ay = clamp(finite(d.stretchY, 0), 0, 1);
  const hw = s.hw * (1 - inset(s.hw)) * (1 + ax) * (1 - ay / 2);
  const hh = s.hh * (1 - inset(s.hh)) * (1 + ay) * (1 - ax / 2);
  const before = Math.min(s.hw, s.hh);
  const k = before > 0 ? Math.min(hw, hh) / before : 1;
  return {
    cx: s.cx,
    cy: s.cy,
    hw,
    hh,
    radii: fitCorners([s.radii[0] * k, s.radii[1] * k, s.radii[2] * k, s.radii[3] * k], hw * 2, hh * 2),
    exponent: s.exponent,
  };
}

/** One corner's curve at the offset (qx, qy) from its center toward the corner, both positive (its square). */
function cornerField(qx: number, qy: number, r: number, e: number): Field {
  if (e === CIRCULAR) {
    const l = Math.hypot(qx, qy);
    return { d: l - r, gx: qx / l, gy: qy / l };
  }
  const l = (qx ** e + qy ** e) ** (1 / e);
  if (!(l > 0)) return { d: -r, gx: 1, gy: 0 };
  // grad L = (q / L)^(e - 1) per component.
  const gx = (qx / l) ** (e - 1);
  const gy = (qy / l) ** (e - 1);
  const len = Math.hypot(gx, gy);
  return { d: (l - r) / len, gx: gx / len, gy: gy / len };
}

/**
 * Signed distance and gradient of one shape at (px, py), for every radius CSS allows (D-77). The shape is the box cut by
 * the curve of each corner inside that corner's square (radius x radius at the corner), as CSS draws it. Squares of
 * adjacent corners never overlap (`fitCorners`), but a radius above half a side reaches past the center line, and then
 * the squares of two opposite corners can overlap: both curves bound the shape there. Inside a square its curve replaces
 * the corner's two edges; everywhere the nearest bound (the largest signed distance) counts.
 *
 * With circular corners this is the exact Euclidean distance inside and next to the edge. A quadrant-based
 * rounded-rectangle field agrees where no radius passes half a side. Superellipse corners use the p-norm of the corner offset
 * and its first-order distance estimate (L - r) / |grad L|: exact on the edge, which is what clipping and
 * anti-aliasing need, and an approximation of the depth inside the bevel.
 */
export function shapeField(px: number, py: number, s: Shape): Field {
  const dx = px - s.cx;
  const dy = py - s.cy;
  const [rtl, rtr, rbr, rbl] = s.radii;
  // Offsets from each corner curve's center toward its corner.
  const left = (r: number): number => -dx - (s.hw - r);
  const right = (r: number): number => dx - (s.hw - r);
  const above = (r: number): number => -dy - (s.hh - r);
  const below = (r: number): number => dy - (s.hh - r);
  const tl = left(rtl) > 0 && above(rtl) > 0;
  const tr = right(rtr) > 0 && above(rtr) > 0;
  const br = right(rbr) > 0 && below(rbr) > 0;
  const bl = left(rbl) > 0 && below(rbl) > 0;
  let best: Field = { d: Number.NEGATIVE_INFINITY, gx: 0, gy: 0 };
  const bound = (d: number, gx: number, gy: number): void => {
    if (d >= best.d) best = { d, gx, gy };
  };
  if (!tl && !bl) bound(-dx - s.hw, -1, 0);
  if (!tr && !br) bound(dx - s.hw, 1, 0);
  if (!tl && !tr) bound(-dy - s.hh, 0, -1);
  if (!bl && !br) bound(dy - s.hh, 0, 1);
  if (tl || tr) {
    const f = tl
      ? cornerField(left(rtl), above(rtl), rtl, s.exponent)
      : cornerField(right(rtr), above(rtr), rtr, s.exponent);
    bound(f.d, tl ? -f.gx : f.gx, -f.gy);
  }
  if (bl || br) {
    const f = bl
      ? cornerField(left(rbl), below(rbl), rbl, s.exponent)
      : cornerField(right(rbr), below(rbr), rbr, s.exponent);
    bound(f.d, bl ? -f.gx : f.gx, f.gy);
  }
  return best;
}

/** Merge parameters of a group in device pixels: the largest gap that is bridged, and the junction shape. */
export interface Merge {
  /** Gap (device px) at and below which neighboring shapes connect; 0 disables blending (plain union). */
  readonly distance: number;
  /** 0 to 1: 1 gives the widest, roundest junction; 0 a narrow neck. */
  readonly smoothness: number;
}

export const NO_MERGE: Merge = Object.freeze({ distance: 0, smoothness: 1 });

/**
 * Smooth-union constants: exponent p from the smoothness (2 at 1, 6 at 0) and radius k = p x distance. With the
 * blend f(h) = h^p / (2p) the junction of two parallel edges a gap g apart reaches the surface exactly when
 * g = distance, for every smoothness. Shapes further apart than k keep their exact edges and interiors (only the
 * field outside both is lowered); between the distance and k the facing edges bulge toward each other without
 * connecting.
 */
export function mergeConstants(merge: Merge): { k: number; p: number } {
  const distance = Math.max(0, finite(merge.distance, 0));
  const p = 2 + 4 * (1 - clamp(finite(merge.smoothness, 1), 0, 1));
  return { k: distance * p, p };
}

/**
 * The field of several shapes: a left fold of the polynomial smooth minimum over the shapes in order. Its
 * gradient is the weighted sum of the shape normals, so it is shorter than 1 where two normals meet at a junction;
 * the weights say how much each shape contributes (they decide the tint, label, and lens center per pixel).
 */
export function sceneField(px: number, py: number, shapes: readonly Shape[], merge: Merge = NO_MERGE): SceneField {
  if (!shapes.length) return { d: Number.POSITIVE_INFINITY, gx: 0, gy: 0, weights: [] };
  const { k, p } = mergeConstants(merge);
  const first = shapeField(px, py, shapes[0] as Shape);
  let d = first.d;
  let gx = first.gx;
  let gy = first.gy;
  const weights = [1];
  for (let i = 1; i < shapes.length && i < MAX_SHAPES; i++) {
    const f = shapeField(px, py, shapes[i] as Shape);
    let share: number; // the accumulated field's share
    let next: number;
    if (k > 0) {
      const h = Math.max(k - Math.abs(d - f.d), 0) / k;
      const fp = 0.5 * h ** (p - 1);
      next = Math.min(d, f.d) - (k * h ** p) / (2 * p);
      share = d <= f.d ? 1 - fp : fp;
    } else {
      next = Math.min(d, f.d);
      share = d <= f.d ? 1 : 0;
    }
    for (let j = 0; j < i; j++) weights[j] = (weights[j] as number) * share;
    weights.push(1 - share);
    gx = gx * share + f.gx * (1 - share);
    gy = gy * share + f.gy * (1 - share);
    d = next;
  }
  return { d, gx, gy, weights };
}

/** Anti-aliased coverage of a pixel center from its field sample, as the shader computes it. */
export function coverage(f: Field): number {
  const len = Math.max(Math.hypot(f.gx, f.gy), 0.25);
  return clamp(0.5 - f.d / len, 0, 1);
}

/** Index of the shape with the largest weight (the first one on ties). */
export function dominant(weights: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < weights.length; i++) if ((weights[i] as number) > (weights[best] as number)) best = i;
  return best;
}
