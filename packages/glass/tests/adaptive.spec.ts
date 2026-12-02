// Phase 05: backdrop adaptation of the GPU material (packages/glass/src/adaptive.ts, D-75) and the tint color the
// legibility floor moves toward (floorFill in webgl-backend.ts). Pure functions; the browser tests measure the
// rendered result (tests/browser/glass-material.e2e.ts).

import { describe, expect, it } from "vitest";
import {
  adaptMaterial,
  cellsUnder,
  materialBackdrop,
  MAX_CELLS,
  presetMaterial,
  requiredAlpha,
  sampleCells,
  smoothMaterial,
  smoothstep,
  type AdaptiveInputs,
  type BackdropGrid,
} from "../src/adaptive.ts";
import { contrast, luminance, readOptics } from "../src/optics.ts";
import { floorFill } from "../src/webgl-backend.ts";

const WHITE = [1, 1, 1] as const;
/** A dark label over a white tint at 0.44 (the light theme's regular control). */
const LIGHT: AdaptiveInputs = {
  fill: [1, 1, 1, 0.44],
  tint: 1,
  labelLuminance: luminance(0.1, 0.1, 0.12),
  target: 4.6,
  saturation: 1.8,
  brightness: 1,
  dim: 0,
  adaptivity: 1,
};

function grid(width: number, height: number, paint: (x: number, y: number) => number): BackdropGrid {
  const rgb = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) rgb.fill(paint(x, y), (y * width + x) * 3, (y * width + x) * 3 + 3);
  return { width, height, rgb };
}
const all = (g: BackdropGrid) => Array.from({ length: g.width * g.height }, (_, i) => i);

describe("materialBackdrop", () => {
  it("applies saturation, brightness, and the dimming layer as the shader does", () => {
    expect(materialBackdrop(0.5, 0.5, 0.5, 1.8, 1, 0)).toEqual([0.5, 0.5, 0.5]);
    expect(materialBackdrop(1, 1, 1, 1, 1, 0.35)).toEqual([0.65, 0.65, 0.65]);
    // Channels stay within 0 to 1 at any brightness.
    for (const c of materialBackdrop(0.9, 0.2, 0.1, 3, 3, 0)) expect(c).toBeLessThanOrEqual(1);
    const [r, g, b] = materialBackdrop(1, 0, 0, 0, 1, 0);
    expect(r).toBeCloseTo(0.2126, 6);
    expect(g).toBeCloseTo(0.2126, 6);
    expect(b).toBeCloseTo(0.2126, 6);
  });
});

describe("requiredAlpha", () => {
  it("returns the design alpha when it is enough and the lowest alpha that reaches the target otherwise", () => {
    expect(requiredAlpha([1, 1, 1], WHITE, LIGHT.labelLuminance, 4.6, 0.44)).toBe(0.44);
    const a = requiredAlpha([0, 0, 0], WHITE, LIGHT.labelLuminance, 4.6, 0.44);
    expect(a).toBeGreaterThan(0.44);
    const mixed = (x: number) => contrast(luminance(x, x, x), LIGHT.labelLuminance);
    expect(mixed(a)).toBeGreaterThanOrEqual(4.6);
    expect(mixed(a - 0.001)).toBeLessThan(4.6);
  });

  it("returns 1 when even full tint cannot reach the target", () => {
    expect(requiredAlpha([0, 0, 0], [0.5, 0.5, 0.5], LIGHT.labelLuminance, 7, 0.2)).toBe(1);
  });
});

describe("cellsUnder", () => {
  it("maps a rectangle in source pixels to the grid cells it overlaps, at least one", () => {
    const g = grid(100, 50, () => 0);
    // A 400 x 200 source: 4 source px per cell.
    expect(cellsUnder(g, 400, 200, 0, 0, 8, 4)).toEqual([0, 1]);
    expect(cellsUnder(g, 400, 200, 396, 196, 400, 200)).toEqual([49 * 100 + 99]);
    expect(cellsUnder(g, 400, 200, 10, 10, 10, 10)).toHaveLength(1);
    expect(cellsUnder(g, 400, 200, -50, -50, 1000, 1000)).toHaveLength(100 * 50);
  });
});

describe("adaptMaterial", () => {
  it("keeps the preset values without cells or with adaptivity 0", () => {
    const g = grid(8, 8, () => 0);
    expect(adaptMaterial(g, [], LIGHT)).toEqual(presetMaterial(LIGHT));
    const off = adaptMaterial(g, all(g), { ...LIGHT, dim: 0.35, adaptivity: 0 });
    expect(off).toMatchObject({ baseAlpha: 0.44, designAlpha: 0.44, dim: 0.35, lightScale: 1, blurScale: 1 });
  });

  it("raises the tint baseline over dark backdrops for a dark label, never above 1 or below the design alpha", () => {
    const dark = adaptMaterial(
      grid(8, 8, () => 0),
      all(grid(8, 8, () => 0)),
      LIGHT,
    );
    expect(dark.baseAlpha).toBeGreaterThan(0.44);
    expect(dark.baseAlpha).toBeLessThanOrEqual(1);
    const bright = adaptMaterial(
      grid(8, 8, () => 1),
      all(grid(8, 8, () => 1)),
      LIGHT,
    );
    expect(bright.baseAlpha).toBe(0.44);
  });

  it("uses the 90th percentile of the required alpha: a few dark cells do not raise the whole surface", () => {
    // 5 of 100 cells black: below the percentile, the per-pixel floor handles them.
    const sparse = grid(10, 10, (x, y) => (y === 0 && x < 5 ? 0 : 1));
    expect(adaptMaterial(sparse, all(sparse), LIGHT).baseAlpha).toBe(0.44);
    // 20 of 100 black: above it.
    const dense = grid(10, 10, (_, y) => (y < 2 ? 0 : 1));
    expect(adaptMaterial(dense, all(dense), LIGHT).baseAlpha).toBeGreaterThan(0.44);
  });

  it("reduces dimming over dark backdrops and keeps it over bright ones", () => {
    const clear = { ...LIGHT, dim: 0.35 };
    expect(
      adaptMaterial(
        grid(4, 4, () => 0),
        all(grid(4, 4, () => 0)),
        clear,
      ).dim,
    ).toBe(0);
    expect(
      adaptMaterial(
        grid(4, 4, () => 1),
        all(grid(4, 4, () => 1)),
        clear,
      ).dim,
    ).toBeCloseTo(0.35, 6);
    const half = adaptMaterial(
      grid(4, 4, () => 0.5),
      all(grid(4, 4, () => 0.5)),
      { ...clear, adaptivity: 0.5 },
    );
    expect(half.dim).toBeGreaterThan(0.175);
    expect(half.dim).toBeLessThanOrEqual(0.35);
  });

  it("scales edge lighting between 0.75 and 1.25 and scattering between 1 and 1.5", () => {
    const black = adaptMaterial(
      grid(4, 4, () => 0),
      all(grid(4, 4, () => 0)),
      LIGHT,
    );
    const white = adaptMaterial(
      grid(4, 4, () => 1),
      all(grid(4, 4, () => 1)),
      LIGHT,
    );
    expect(black.lightScale).toBeCloseTo(1.25, 6);
    expect(white.lightScale).toBeCloseTo(0.75, 6);
    expect(black.blurScale).toBe(1);
    const stripes = grid(16, 16, (x) => (x % 2 ? 1 : 0));
    expect(adaptMaterial(stripes, all(stripes), LIGHT).blurScale).toBeCloseTo(1.5, 6);
    expect(adaptMaterial(stripes, all(stripes), { ...LIGHT, adaptivity: 0.5 }).blurScale).toBeCloseTo(1.25, 6);
  });

  it("evaluates at most MAX_CELLS cells, a fixed sample that does not alias with periodic backdrops", () => {
    // Alternate columns of a 128-wide grid: an even stride of 64 would see only one of the two colors.
    const big = grid(128, 128, (x) => (x % 2 ? 1 : 0));
    const result = adaptMaterial(big, all(big), LIGHT);
    expect(result.cells).toBe(MAX_CELLS);
    expect(result.mean).toBeGreaterThan(0.4);
    expect(result.mean).toBeLessThan(0.6);
    expect(result.deviation).toBeGreaterThan(0.45);
    // Deterministic: the same cells every time.
    expect(sampleCells(all(big))).toEqual(sampleCells(all(big)));
    const rows = grid(128, 128, (_, y) => (y % 2 ? 1 : 0));
    expect(adaptMaterial(rows, all(rows), LIGHT).deviation).toBeGreaterThan(0.45);
    expect(sampleCells([1, 2, 3])).toEqual([1, 2, 3]);
  });
});

describe("smoothMaterial", () => {
  const from = { ...presetMaterial(LIGHT), lightScale: 0.75, baseAlpha: 0.44 };
  const to = { ...presetMaterial(LIGHT), lightScale: 1.25, baseAlpha: 0.8 };

  it("moves toward the target with a time constant of 400 ms", () => {
    const step = smoothMaterial(from, to, 16);
    const k = 1 - Math.exp(-16 / 400);
    expect(step.lightScale).toBeCloseTo(0.75 + 0.5 * k, 6);
    expect(step.baseAlpha).toBeCloseTo(0.44 + 0.36 * k, 6);
    expect(smoothMaterial(from, to, 4000).lightScale).toBeCloseTo(1.25, 3);
    expect(smoothMaterial(from, to, -5)).toMatchObject({ lightScale: 0.75, baseAlpha: 0.44 });
  });
});

describe("smoothstep", () => {
  it("is 0 below, 1 above, and smooth between the edges", () => {
    expect(smoothstep(0.08, 0.3, 0)).toBe(0);
    expect(smoothstep(0.08, 0.3, 1)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
  });
});

describe("safeguards", () => {
  it("never lets a material lower the contrast target below 4.5:1", () => {
    const style = (values: Record<string, string>) =>
      ({ getPropertyValue: (name: string) => values[name] ?? "" }) as unknown as CSSStyleDeclaration;
    expect(readOptics(style({ "--ab-material-min-contrast": "1" })).minContrast).toBe(4.5);
    expect(readOptics(style({ "--ab-material-min-contrast": "7" })).minContrast).toBe(7);
    expect(readOptics(style({ "--ab-material-adaptivity": "3" })).adaptivity).toBe(1);
  });

  it("gives the legibility floor a color that can reach the target", () => {
    const dark = luminance(0.1, 0.1, 0.12);
    const light = luminance(0.95, 0.95, 0.95);
    // A usable design fill is kept.
    expect(floorFill([1, 1, 1, 0.44], [1, 1, 1, 0.6], dark)).toEqual([1, 1, 1, 0.44]);
    // A fill without color (alpha 0) takes the CSS fill's color and keeps the design alpha.
    expect(floorFill([0, 0, 0, 0], [0.99, 0.99, 1, 0.6], dark)).toEqual([0.99, 0.99, 1, 0]);
    // A color that cannot reach 4.5:1 falls back to black or white, whichever contrasts more with the label.
    expect(floorFill([0.5, 0.5, 0.5, 0.3], [0.5, 0.5, 0.5, 0.6], dark)).toEqual([1, 1, 1, 0.3]);
    expect(floorFill([0.5, 0.5, 0.5, 0.3], null, light)).toEqual([0, 0, 0, 0.3]);
    // For any label luminance, the fallback reaches at least 4.58:1.
    for (let l = 0; l <= 1; l += 0.01) {
      const [r, g, b] = floorFill([0.5, 0.5, 0.5, 0], null, l);
      expect(contrast(luminance(r, g, b), l)).toBeGreaterThanOrEqual(4.58);
    }
  });
});
