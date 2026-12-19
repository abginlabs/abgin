// The shape of glass letters (packages/glass/src/text-field.ts, D-112). The distance transform is checked against a
// brute-force search over every texel with the same start values, and against the exact distance to a circle; the
// stroke depth against bars of known width.

import { describe, expect, it } from "vitest";
import { MAX_TEXELS, signedDistance, strokeDepth } from "../src/text-field.ts";

/** Coverage 0 to 255 of each texel of a `width` x `height` grid, from `inside(x, y)` sampled 8 x 8 times per texel. */
function raster(width: number, height: number, inside: (x: number, y: number) => boolean): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let n = 0;
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (inside(x + (i + 0.5) / 8, y + (j + 0.5) / 8)) n++;
      out[y * width + x] = Math.round((n / 64) * 255);
    }
  return out;
}

/** The same definition as the transform, by searching every texel: slow, but plainly right. */
function bruteForce(coverage: Uint8Array, width: number, height: number): Float32Array {
  const outer: number[] = [];
  const inner: number[] = [];
  for (const c of coverage) {
    const a = c / 255;
    outer.push(a >= 1 ? 0 : a <= 0 ? Infinity : Math.max(0, 0.5 - a) ** 2);
    inner.push(a >= 1 ? Infinity : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2);
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let o = Infinity;
      let n = Infinity;
      for (let v = 0; v < height; v++)
        for (let u = 0; u < width; u++) {
          const d2 = (u - x) ** 2 + (v - y) ** 2;
          o = Math.min(o, (outer[v * width + u] ?? Infinity) + d2);
          n = Math.min(n, (inner[v * width + u] ?? Infinity) + d2);
        }
      out[y * width + x] = Math.sqrt(o) - Math.sqrt(n);
    }
  return out;
}

describe("signed distance of letters", () => {
  it("matches a brute-force search on shapes with soft edges, holes, and texels on the border", () => {
    const width = 23;
    const height = 17;
    const shapes = [
      (x: number, y: number) => Math.hypot(x - 11, y - 8) < 6.3 && Math.hypot(x - 11, y - 8) > 2.6,
      (x: number, y: number) => (x > 2.2 && x < 7.7 && y > 0 && y < 17) || (x > 14 && y > 10.4 && x + y < 36),
      (x: number, y: number) => x < 3 || y > 15.5,
    ];
    for (const inside of shapes) {
      const coverage = raster(width, height, inside);
      const fast = signedDistance(coverage, width, height);
      const slow = bruteForce(coverage, width, height);
      for (let i = 0; i < fast.length; i++) expect(fast[i], `texel ${i}`).toBeCloseTo(slow[i] ?? 0, 4);
    }
  });

  it("is negative inside, positive outside, and close to the true distance from a circle", () => {
    const size = 64;
    const r = 20;
    const coverage = raster(size, size, (x, y) => Math.hypot(x - 32, y - 32) < r);
    const d = signedDistance(coverage, size, size);
    let worst = 0;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const truth = Math.hypot(x + 0.5 - 32, y + 0.5 - 32) - r;
        worst = Math.max(worst, Math.abs((d[y * size + x] ?? 0) - truth));
      }
    expect(d[32 * size + 32]).toBeLessThan(-r + 1.5);
    expect(d[0]).toBeGreaterThan(20);
    expect(worst).toBeLessThan(0.75);
  });

  it("reads RGBA alpha and keeps every value finite when nothing is covered", () => {
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    rgba[4 * 5 + 3] = 255;
    const d = signedDistance(rgba, 4, 4, 4, 3);
    expect(d[5]).toBeLessThan(0);
    expect(d[0]).toBeCloseTo(Math.SQRT2, 5);
    const empty = signedDistance(new Uint8Array(9), 3, 3);
    expect([...empty].every((v) => Number.isFinite(v) && v > 0)).toBe(true);
  });
});

describe("stroke depth", () => {
  it("is half the width of a bar, and the thinner strokes count most", () => {
    const bar = (w: number) => raster(40, 30, (x) => x > 10 && x < 10 + w);
    expect(strokeDepth(signedDistance(bar(8), 40, 30), 40, 30)).toBeCloseTo(4, 0);
    expect(strokeDepth(signedDistance(bar(16), 40, 30), 40, 30)).toBeCloseTo(8, 0);
    // A thin and a thick bar: the depth most center lines reach is the thin one's.
    const both = raster(60, 30, (x) => (x > 6 && x < 12) || (x > 24 && x < 48));
    expect(strokeDepth(signedDistance(both, 60, 30), 60, 30)).toBeLessThan(4);
    expect(strokeDepth(signedDistance(new Uint8Array(100), 10, 10), 10, 10)).toBe(0);
  });

  it("bounds the field so a large title stays cheap to make", () => {
    expect(MAX_TEXELS).toBeLessThanOrEqual(512 * 768);
    const side = Math.round(Math.sqrt(MAX_TEXELS));
    const coverage = raster(side, side, (x, y) => Math.hypot(x - side / 2, y - side / 2) < side / 3);
    const started = performance.now();
    signedDistance(coverage, side, side);
    expect(performance.now() - started).toBeLessThan(400);
  });
});
