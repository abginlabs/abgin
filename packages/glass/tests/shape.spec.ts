// Phase 06: the geometry model (packages/glass/src/shape.ts, D-76, D-77). Each operation is checked against an
// independent definition: the Phase 04 rounded-rectangle field, the CSS definition of rounded corners, a brute-force
// distance to the CSS outline, the superellipse equation, numeric gradients, and the analytic junction of two edges.

import { describe, expect, it } from "vitest";
import { fitRadii, roundedRectField } from "../src/optics.ts";
import {
  boxShape,
  cornerExponent,
  coverage,
  dominant,
  fitCorners,
  interpolateShape,
  MAX_EXPONENT,
  mergeConstants,
  sceneField,
  scaleShape,
  shapeBounds,
  shapeField,
  SQUIRCLE,
  translateShape,
  type Corners,
  type Shape,
} from "../src/shape.ts";

/** Pseudo-random but deterministic points. */
function* points(n: number, w: number, h: number): Generator<[number, number]> {
  let seed = 12345;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < n; i++) yield [next() * (w + 40) - 20, next() * (h + 40) - 20];
}

/** Central-difference gradient of the field. */
function numericGradient(s: Shape, x: number, y: number): [number, number] {
  const e = 1e-4;
  return [
    (shapeField(x + e, y, s).d - shapeField(x - e, y, s).d) / (2 * e),
    (shapeField(x, y + e, s).d - shapeField(x, y - e, s).d) / (2 * e),
  ];
}

describe("rounded rectangles", () => {
  it("equal the Phase 04 rounded-rectangle field exactly (distance and normal)", () => {
    const radii = [12, 4, 20, 0] as const;
    const s = boxShape("rect", 0, 0, 180, 96, radii);
    for (const [x, y] of points(2000, 180, 96)) {
      const a = shapeField(x, y, s);
      const b = roundedRectField(x, y, 180, 96, radii);
      expect(a.d).toBe(b.d);
      expect(a.gx).toBe(b.gx);
      expect(a.gy).toBe(b.gy);
    }
  });

  it("has zero distance on the edge, negative inside, positive outside", () => {
    const s = boxShape("rect", 10, 20, 100, 50, [10, 10, 10, 10]);
    expect(shapeField(60, 20, s).d).toBeCloseTo(0, 9); // top edge
    expect(shapeField(10, 45, s).d).toBeCloseTo(0, 9); // left edge
    expect(shapeField(60, 45, s).d).toBe(-25); // center: half of the height
    expect(shapeField(60, 0, s).d).toBe(20);
    // On the corner arc: center (20, 30), radius 10.
    expect(shapeField(20 - 10 / Math.SQRT2, 30 - 10 / Math.SQRT2, s).d).toBeCloseTo(0, 9);
  });

  it("fits radii as CSS does", () => {
    expect(fitCorners([60, 60, 60, 60], 200, 40)).toEqual([20, 20, 20, 20]);
    expect(fitCorners([10, 0, 30, 0], 100, 40)).toEqual([10, 0, 30, 0]);
    expect(fitCorners([-4, Number.NaN, 8, 8], 100, 40)).toEqual([0, 0, 8, 8]);
  });
});

/** The Phase 04 field, frozen: the radius is chosen per quadrant (valid only while no radius passes half a side). */
function quadrantField(px: number, py: number, w: number, h: number, radii: Corners): [number, number, number] {
  const dx = px - w / 2;
  const dy = py - h / 2;
  const r = dx < 0 ? (dy < 0 ? radii[0] : radii[3]) : dy < 0 ? radii[1] : radii[2];
  const qx = Math.abs(dx) - (w / 2 - r);
  const qy = Math.abs(dy) - (h / 2 - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const outside = Math.hypot(ox, oy);
  const d = outside + Math.min(Math.max(qx, qy), 0) - r;
  const sx = dx >= 0 ? 1 : -1;
  const sy = dy >= 0 ? 1 : -1;
  if (outside > 0) return [d, (ox / outside) * sx, (oy / outside) * sy];
  return qx > qy ? [d, sx, 0] : [d, 0, sy];
}

/** CSS's definition of the shape: inside the box and inside the curve of every corner whose square holds the point. */
function cssInside(x: number, y: number, w: number, h: number, radii: Corners, e = 2): boolean {
  if (x <= 0 || y <= 0 || x >= w || y >= h) return false;
  const [tl, tr, br, bl] = radii;
  const corners: [number, number, number][] = [
    [tl - x, tl - y, tl],
    [x - (w - tr), tr - y, tr],
    [x - (w - br), y - (h - br), br],
    [bl - x, y - (h - bl), bl],
  ];
  return corners.every(([a, b, r]) => a <= 0 || b <= 0 || (a / r) ** e + (b / r) ** e <= 1);
}

/** Points of the outline CSS draws, `step` px apart: the four arcs and the straight edges between them. */
function cssOutline(w: number, h: number, radii: Corners, step = 0.02): [number, number][] {
  const out: [number, number][] = [];
  const [tl, tr, br, bl] = radii;
  const arc = (cx: number, cy: number, r: number, from: number) => {
    const n = Math.max(1, Math.ceil((r * Math.PI) / 2 / step));
    for (let i = 0; i <= n; i++) {
      const a = from + (i / n) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i <= n; i++) out.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  };
  arc(tl, tl, tl, Math.PI);
  line(tl, 0, w - tr, 0);
  arc(w - tr, tr, tr, -Math.PI / 2);
  line(w, tr, w, h - br);
  arc(w - br, h - br, br, 0);
  line(w - br, h, bl, h);
  arc(bl, h - bl, bl, Math.PI / 2);
  line(0, h - bl, 0, tl);
  return out;
}

/** Deterministic legal radii for a box: random lengths, fitted as CSS fits them. */
function* legalRadii(n: number): Generator<[number, number, Corners]> {
  let seed = 987654321;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < n; i++) {
    const w = 8 + Math.floor(next() * 300);
    const h = 8 + Math.floor(next() * 200);
    const r = () => (next() < 0.3 ? 0 : next() * Math.max(w, h) * 1.2);
    yield [w, h, fitCorners([r(), r(), r(), r()], w, h)];
  }
}

const LARGE: readonly [string, number, number, Corners][] = [
  ["10 0 30 0", 100, 40, [10, 0, 30, 0]],
  ["80 0 0 0", 100, 100, [80, 0, 0, 0]],
  ["opposite 80", 100, 100, [80, 0, 80, 0]],
  ["lens", 100, 100, [0, 100, 0, 100]],
  ["half disk", 60, 120, [60, 0, 0, 60]],
  ["overlap", 120, 60, [80, 60, 40, 20]],
  ["four", 200, 120, [10, 40, 70, 25]],
  ["vertical", 40, 120, [0, 34, 6, 0]],
];

describe("every circular radius CSS allows (D-77)", () => {
  it("keeps a radius longer than half the shorter side when its neighbors leave the room", () => {
    expect(fitCorners([10, 0, 30, 0], 100, 40)).toEqual([10, 0, 30, 0]);
    expect(fitCorners([80, 0, 0, 0], 100, 100)).toEqual([80, 0, 0, 0]);
    expect(fitCorners([0, 100, 0, 100], 100, 100)).toEqual([0, 100, 0, 100]);
    // One factor for all corners, from the side that overflows most: 60 / (80 + 20) on the left.
    const scaled = fitCorners([80, 60, 40, 20], 120, 60);
    [48, 36, 24, 12].forEach((v, i) => {
      expect(scaled[i]).toBeCloseTo(v, 12);
    });
    expect(fitCorners([200, 0, 0, 0], 100, 40)).toEqual([40, 0, 0, 0]);
    expect(fitCorners([5, 5, 5, 5], 0, 40)).toEqual([0, 0, 0, 0]);
    // The same radii as the reader of computed styles.
    for (const [w, h, r] of legalRadii(200)) {
      const again = fitRadii(r, w, h);
      r.forEach((v, i) => {
        expect(again[i]).toBeCloseTo(v, 9);
      });
    }
  });

  it("clips the reviewed pixel (99, 18) of a 100 x 40 box with 10 0 30 0, as CSS does", () => {
    const s = boxShape("rect", 0, 0, 100, 40, [10, 0, 30, 0]);
    expect(shapeField(99.5, 18.5, s).d).toBeGreaterThan(0.5);
    expect(coverage(shapeField(99.5, 18.5, s))).toBe(0);
    // Around the curve's center (70, 10) the distance is exact, above the center line too.
    expect(shapeField(99.5, 18.5, s).d).toBeCloseTo(Math.hypot(29.5, 8.5) - 30, 12);
    expect(shapeField(98, 14, s).d).toBeCloseTo(Math.hypot(28, 4) - 30, 12);
    // A point above the curve's square belongs to the straight end edge.
    expect(shapeField(98, 9, s).d).toBe(-2);
  });

  it("is inside exactly where CSS is, for the required cases and for random legal radii", () => {
    const check = (w: number, h: number, radii: Corners, n: number, e = 2) => {
      const s = boxShape(e === 2 ? "rect" : "squircle", 0, 0, w, h, radii, e);
      for (const [x, y] of points(n, w, h)) {
        const { d } = shapeField(x, y, s);
        if (Math.abs(d) < 1e-9) continue;
        expect(d < 0, `${w} x ${h} ${radii.join(" ")} at ${x}, ${y}`).toBe(cssInside(x, y, w, h, s.radii, e));
      }
    };
    for (const [, w, h, radii] of LARGE) for (const e of [2, 3, 4]) check(w, h, radii, 4000, e);
    for (const [w, h, radii] of legalRadii(300)) check(w, h, radii, 120);
  });

  it("gives the Euclidean distance to the CSS outline, inside and next to the edge", () => {
    for (const [name, w, h, radii] of LARGE) {
      const s = boxShape("rect", 0, 0, w, h, radii);
      const outline = cssOutline(w, h, s.radii);
      for (const [x, y] of points(250, w, h)) {
        const { d } = shapeField(x, y, s);
        if (d > 3) continue;
        let nearest = Number.POSITIVE_INFINITY;
        for (const [ox, oy] of outline) nearest = Math.min(nearest, Math.hypot(x - ox, y - oy));
        // The cusps of a lens and a half disk are the only places where the exterior distance is a lower bound.
        if (d > 0 && nearest > 3) continue;
        const inside = d <= 0;
        if (inside) expect(Math.abs(-d - nearest), `${name} at ${x}, ${y}`).toBeLessThan(0.02);
        else expect(d, `${name} at ${x}, ${y}`).toBeLessThanOrEqual(nearest + 0.02);
      }
    }
  });

  it("is continuous: the field never changes faster than the distance moved, across squares and center lines", () => {
    for (const [name, w, h, radii] of LARGE) {
      const s = boxShape("rect", 0, 0, w, h, radii);
      for (const [x, y] of points(3000, w, h)) {
        const a = shapeField(x, y, s).d;
        for (const [ex, ey] of [
          [0.05, 0],
          [0, 0.05],
          [0.05, 0.05],
        ] as const) {
          const b = shapeField(x + ex, y + ey, s).d;
          expect(Math.abs(b - a), `${name} at ${x}, ${y}`).toBeLessThanOrEqual(Math.hypot(ex, ey) + 1e-9);
        }
      }
    }
  });

  it("has unit outward normals that follow the gradient on large and opposite arcs, circular and superellipse", () => {
    for (const [name, w, h, radii] of LARGE) {
      for (const e of [2, 4]) {
        const s = boxShape(e === 2 ? "rect" : "squircle", 0, 0, w, h, radii, e);
        let checked = 0;
        for (const [x, y] of points(1500, w, h)) {
          const f = shapeField(x, y, s);
          expect(Math.hypot(f.gx, f.gy)).toBeCloseTo(1, 9);
          // The superellipse distance is a first-order estimate: its gradient is the normal in the anti-aliased band.
          if (Math.abs(f.d) > (e === 2 ? 2 : 0.5)) continue;
          const [nx, ny] = numericGradient(s, x, y);
          const n = Math.hypot(nx, ny);
          // Away from the medial axis and cusps, where the gradient is not defined.
          if (Math.abs(n - 1) > (e === 2 ? 1e-3 : 0.2)) continue;
          checked++;
          expect(f.gx * (nx / n) + f.gy * (ny / n), `${name} at ${x}, ${y}`).toBeGreaterThan(0.99);
        }
        expect(checked, name).toBeGreaterThan(10);
      }
    }
  });

  it("equals the Phase 04 quadrant field where no radius passes half a side", () => {
    for (const [w, h, radii] of [
      [180, 96, [12, 4, 20, 0]],
      [100, 40, [20, 20, 20, 20]],
      [64, 64, [32, 32, 32, 32]],
      [300, 80, [0, 40, 12, 1]],
    ] as const) {
      const s = boxShape("rect", 0, 0, w, h, radii);
      for (const [x, y] of points(3000, w, h)) {
        const f = shapeField(x, y, s);
        const [d, gx, gy] = quadrantField(x, y, w, h, radii);
        expect(f.d).toBeCloseTo(d, 11);
        expect(f.gx).toBeCloseTo(gx, 11);
        expect(f.gy).toBeCloseTo(gy, 11);
      }
    }
  });

  it("morphs to large asymmetric radii through fitted shapes, continuously and reversibly", () => {
    const origin = boxShape("capsule", 0, 0, 120, 44);
    const target = boxShape("rect", 0, 0, 200, 100, [10, 0, 80, 0]);
    let previous = interpolateShape(origin, target, 0);
    for (let i = 1; i <= 100; i++) {
      const s = interpolateShape(origin, target, i / 100);
      const w = s.hw * 2;
      const h = s.hh * 2;
      fitCorners(s.radii, w, h).forEach((v, k) => {
        expect(v).toBeCloseTo(s.radii[k]!, 9);
      });
      for (const [x, y] of points(60, 200, 100)) {
        const step = Math.abs(shapeField(x, y, s).d - shapeField(x, y, previous).d);
        // Every parameter moves by at most 1% of its range per step.
        expect(step).toBeLessThanOrEqual(0.01 * (80 + 56 + 22 * 2) + 1e-9);
      }
      expect(interpolateShape(origin, target, i / 100)).toEqual(s);
      previous = s;
    }
    expect(interpolateShape(origin, target, 1)).toEqual(target);
    expect(interpolateShape(origin, target, 0)).toEqual(origin);
  });

  it("merges asymmetric shapes without removing area and separates them exactly", () => {
    const shapes = [boxShape("rect", 0, 0, 100, 100, [0, 80, 0, 0]), boxShape("rect", 112, 0, 100, 40, [10, 0, 30, 0])];
    for (const [x, y] of points(2000, 212, 100)) {
      const a = shapeField(x, y, shapes[0]!);
      const b = shapeField(x, y, shapes[1]!);
      const merged = sceneField(x, y, shapes, { distance: 24, smoothness: 1 });
      expect(merged.d).toBeLessThanOrEqual(Math.min(a.d, b.d) + 1e-12);
      expect(sceneField(x, y, shapes).d).toBe(Math.min(a.d, b.d));
    }
  });
});

describe("capsules and circles", () => {
  it("a capsule has a radius of half its shorter side", () => {
    const s = boxShape("capsule", 0, 0, 200, 44, [3, 3, 3, 3]);
    expect(s.radii).toEqual([22, 22, 22, 22]);
    expect(s.hw).toBe(100);
    expect(shapeField(22, 22, s).d).toBe(-22); // center of the start cap
    expect(shapeField(0, 22, s).d).toBeCloseTo(0, 9);
    expect(shapeField(200, 22, s).d).toBeCloseTo(0, 9);
    // A vertical capsule.
    expect(boxShape("capsule", 0, 0, 40, 120).radii).toEqual([20, 20, 20, 20]);
  });

  it("a circle is the largest circle centered in its box, with the exact Euclidean distance", () => {
    const s = boxShape("circle", 0, 0, 100, 60);
    expect(s).toMatchObject({ cx: 50, cy: 30, hw: 30, hh: 30, exponent: 2 });
    for (const [x, y] of points(500, 100, 60)) {
      expect(shapeField(x, y, s).d).toBeCloseTo(Math.hypot(x - 50, y - 30) - 30, 9);
    }
  });
});

describe("superellipse (squircle) corners", () => {
  it("uses the CSS corner-shape exponent 2^(1 + smoothing)", () => {
    expect(cornerExponent(0)).toBe(2);
    expect(cornerExponent(1)).toBe(SQUIRCLE);
    expect(cornerExponent(5)).toBe(4);
    expect(cornerExponent(Number.NaN)).toBe(2);
  });

  it("puts the corner edge on the superellipse |x/r|^4 + |y/r|^4 = 1", () => {
    const r = 20;
    const s = boxShape("squircle", 0, 0, 100, 100, [r, r, r, r]);
    // Corner center at (80, 80) for the bottom-right corner.
    for (let a = 0.05; a < Math.PI / 2; a += 0.1) {
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const k = r / (c ** 4 + sn ** 4) ** 0.25;
      expect(shapeField(80 + c * k, 80 + sn * k, s).d).toBeCloseTo(0, 6);
    }
    // The squircle corner bulges past the circular one (closer to the box corner).
    const round = boxShape("rect", 0, 0, 100, 100, [r, r, r, r]);
    const diagonal = 80 + r / Math.SQRT2;
    expect(shapeField(diagonal, diagonal, s).d).toBeLessThan(0);
    expect(shapeField(diagonal, diagonal, round).d).toBeCloseTo(0, 9);
  });

  it("estimates the distance to first order near the edge, with a unit normal", () => {
    const s = boxShape("squircle", 0, 0, 120, 80, [24, 24, 24, 24]);
    for (const [x, y] of points(800, 120, 80)) {
      const f = shapeField(x, y, s);
      expect(Math.hypot(f.gx, f.gy)).toBeCloseTo(1, 9);
      if (Math.abs(f.d) < 2) {
        const [nx, ny] = numericGradient(s, x, y);
        const n = Math.hypot(nx, ny);
        // The normal follows the field's gradient direction.
        expect(f.gx * (nx / n) + f.gy * (ny / n)).toBeGreaterThan(0.999);
      }
    }
  });

  it("clamps the exponent", () => {
    expect(boxShape("rect", 0, 0, 10, 10, [2, 2, 2, 2], 99).exponent).toBe(MAX_EXPONENT);
    expect(boxShape("rect", 0, 0, 10, 10, [2, 2, 2, 2], 1).exponent).toBe(2);
  });
});

describe("bounds, normals, and transforms", () => {
  it("reports bounds and scales or moves shapes", () => {
    const s = boxShape("rect", 10, 20, 100, 50, [8, 8, 8, 8]);
    expect(shapeBounds(s)).toEqual({ x: 10, y: 20, width: 100, height: 50 });
    expect(shapeBounds(scaleShape(s, 2))).toEqual({ x: 20, y: 40, width: 200, height: 100 });
    expect(scaleShape(s, 2).radii).toEqual([16, 16, 16, 16]);
    expect(shapeBounds(translateShape(s, -10, 5))).toEqual({ x: 0, y: 25, width: 100, height: 50 });
  });

  it("returns unit outward normals equal to the numeric gradient of circular shapes", () => {
    for (const s of [boxShape("rect", 0, 0, 160, 90, [30, 10, 0, 45]), boxShape("capsule", 0, 0, 160, 90)]) {
      for (const [x, y] of points(600, 160, 90)) {
        const f = shapeField(x, y, s);
        const [nx, ny] = numericGradient(s, x, y);
        // Away from the medial axis, where the gradient is not defined.
        if (Math.abs(Math.hypot(nx, ny) - 1) > 1e-3) continue;
        expect(f.gx).toBeCloseTo(nx, 3);
        expect(f.gy).toBeCloseTo(ny, 3);
      }
    }
  });

  it("rejects invalid sizes as empty shapes", () => {
    expect(boxShape("rect", Number.NaN, 0, -5, Number.POSITIVE_INFINITY)).toMatchObject({ cx: 0, cy: 0, hw: 0, hh: 0 });
  });
});

describe("morph interpolation", () => {
  const circle = boxShape("circle", 0, 0, 44, 44);
  const capsule = boxShape("capsule", 0, 0, 200, 44);
  const rect = boxShape("rect", 0, 0, 280, 320, [12, 12, 12, 12]);
  const squircle = boxShape("squircle", 0, 0, 280, 320, [24, 24, 24, 24]);

  it("starts and ends at the endpoints", () => {
    expect(interpolateShape(circle, capsule, 0)).toEqual(circle);
    expect(interpolateShape(circle, capsule, 1)).toEqual(capsule);
  });

  it("moves every parameter linearly and keeps radii fitted", () => {
    const m = interpolateShape(circle, capsule, 0.5);
    expect(m.cx).toBe((22 + 100) / 2);
    expect(m.hw).toBe((22 + 100) / 2);
    expect(m.radii).toEqual([22, 22, 22, 22]);
    for (let t = 0; t <= 1; t += 0.05) {
      const s = interpolateShape(capsule, rect, t);
      for (const r of s.radii) expect(r).toBeLessThanOrEqual(Math.min(s.hw, s.hh) + 1e-9);
    }
    expect(interpolateShape(rect, squircle, 0.5).exponent).toBe(3);
  });

  it("changes the edge continuously: a small step in progress moves the edge by a small distance", () => {
    for (const [a, b] of [
      [circle, capsule],
      [capsule, rect],
      [rect, squircle],
    ] as const) {
      for (let t = 0; t < 1; t += 0.01) {
        const s0 = interpolateShape(a, b, t);
        const s1 = interpolateShape(a, b, t + 0.01);
        // Sample the field of the next step on the current edge: it stays within the parameter change.
        // An edge point moves at most by the corner's movement: its x and y offsets combined, plus the change of the
        // radius and, for the corner shape, a margin of 0.4 px per step.
        const ax = Math.abs(b.hw - a.hw) + Math.abs(b.cx - a.cx);
        const ay = Math.abs(b.hh - a.hh) + Math.abs(b.cy - a.cy);
        const ar = Math.max(...a.radii.map((r, i) => Math.abs((b.radii[i] ?? 0) - r)));
        const maxStep = 0.01 * (Math.hypot(ax, ay) + ar + 40);
        for (let angle = 0; angle < Math.PI * 2; angle += 0.3) {
          // A point on the edge of s0 along a ray from its center (bisection).
          let lo = 0;
          let hi = Math.max(s0.hw, s0.hh) * 2;
          for (let i = 0; i < 40; i++) {
            const m = (lo + hi) / 2;
            if (shapeField(s0.cx + Math.cos(angle) * m, s0.cy + Math.sin(angle) * m, s0).d < 0) lo = m;
            else hi = m;
          }
          const x = s0.cx + Math.cos(angle) * lo;
          const y = s0.cy + Math.sin(angle) * lo;
          expect(Math.abs(shapeField(x, y, s1).d)).toBeLessThanOrEqual(maxStep + 1e-6);
        }
      }
    }
  });

  it("is reversible and supports retargeting: the shape depends only on the endpoints and the progress", () => {
    const forward = [0, 0.25, 0.5, 0.75, 1].map((t) => interpolateShape(circle, capsule, t));
    const backward = [1, 0.75, 0.5, 0.25, 0].map((t) => interpolateShape(circle, capsule, t)).reverse();
    expect(backward).toEqual(forward);
    // Rapid retargeting: any sequence of progress values ends where its last value says.
    const sequence = [0.1, 0.9, 0.3, 0.95, 0.05, 0.6];
    let last: Shape = circle;
    for (const t of sequence) last = interpolateShape(circle, capsule, t);
    expect(last).toEqual(interpolateShape(circle, capsule, 0.6));
    // Out-of-range and non-finite progress.
    expect(interpolateShape(circle, capsule, -1)).toEqual(circle);
    expect(interpolateShape(circle, capsule, 7)).toEqual(capsule);
    expect(interpolateShape(circle, capsule, Number.NaN)).toEqual(capsule);
  });
});

describe("smooth union", () => {
  // Two 80 x 40 boxes side by side, `gap` px apart.
  const pair = (gap: number): Shape[] => [
    boxShape("rect", 0, 0, 80, 40, [8, 8, 8, 8]),
    boxShape("rect", 80 + gap, 0, 80, 40, [8, 8, 8, 8]),
  ];
  const midpoint = (gap: number): [number, number] => [80 + gap / 2, 20];

  it("without merging is the plain union", () => {
    const shapes = pair(10);
    for (const [x, y] of points(500, 170, 40)) {
      const f = sceneField(x, y, shapes);
      expect(f.d).toBe(Math.min(shapeField(x, y, shapes[0]!).d, shapeField(x, y, shapes[1]!).d));
    }
  });

  it("bridges a gap exactly up to the merge distance, for every smoothness", () => {
    for (const smoothness of [1, 0.5, 0]) {
      const merge = { distance: 16, smoothness };
      expect(sceneField(...midpoint(15.9), pair(15.9), merge).d).toBeLessThan(0);
      expect(sceneField(...midpoint(16), pair(16), merge).d).toBeCloseTo(0, 9);
      expect(sceneField(...midpoint(16.1), pair(16.1), merge).d).toBeGreaterThan(0);
    }
  });

  it("never removes area: the union contains every shape", () => {
    const shapes = pair(6);
    for (const [x, y] of points(2000, 166, 40)) {
      const f = sceneField(x, y, shapes, { distance: 16, smoothness: 1 });
      expect(f.d).toBeLessThanOrEqual(Math.min(shapeField(x, y, shapes[0]!).d, shapeField(x, y, shapes[1]!).d) + 1e-12);
    }
  });

  it("keeps shapes further apart than k exact: separation restores each edge and interior", () => {
    const { k } = mergeConstants({ distance: 16, smoothness: 1 });
    expect(k).toBe(32);
    const shapes = pair(k + 1);
    let checked = 0;
    for (const [x, y] of points(4000, 80 * 2 + k + 1, 40)) {
      const a = shapeField(x, y, shapes[0]!);
      const b = shapeField(x, y, shapes[1]!);
      // Inside either shape or within half a pixel of its edge (the pixels that coverage depends on).
      if (Math.min(a.d, b.d) > 0.5) continue;
      checked++;
      const f = sceneField(x, y, shapes, { distance: 16, smoothness: 1 });
      expect(f.d).toBe(Math.min(a.d, b.d));
      expect(f.weights).toEqual(a.d <= b.d ? [1, 0] : [0, 1]);
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it("is reversible: the field depends only on the gap, whether shapes approach or separate", () => {
    const gaps = [40, 30, 20, 12, 6, 0, 6, 12, 20, 30, 40];
    const values = gaps.map((g) => sceneField(...midpoint(g), pair(g), { distance: 16, smoothness: 1 }).d);
    for (let i = 0; i < gaps.length; i++) expect(values[i]).toBe(values[gaps.length - 1 - i]);
  });

  it("weights sum to 1, favor the nearer shape, and split evenly on the junction's midline", () => {
    const shapes = [...pair(8), boxShape("circle", 200, 0, 40, 40)];
    const merge = { distance: 24, smoothness: 1 };
    for (const [x, y] of points(1000, 240, 40)) {
      const f = sceneField(x, y, shapes, merge);
      expect(f.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      for (const w of f.weights) expect(w).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(f.gx, f.gy)).toBeLessThanOrEqual(1 + 1e-12);
    }
    const mid = sceneField(84, 20, pair(8), merge);
    expect(mid.weights[0]).toBeCloseTo(0.5, 12);
    expect(dominant([0.2, 0.5, 0.3])).toBe(1);
  });

  it("anti-aliases with the gradient length, as the shader does", () => {
    const s = boxShape("rect", 0, 0, 10, 10);
    expect(coverage(shapeField(5, 0.5, s))).toBe(1);
    expect(coverage(shapeField(5, -0.5, s))).toBe(0);
    expect(coverage(shapeField(5, 0, s))).toBe(0.5);
  });
});
