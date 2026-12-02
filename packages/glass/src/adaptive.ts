// Backdrop adaptation of the GPU material (D-75). The backdrop of a B1 surface is known from its declared source:
// the WebGL 2 backend reads a small mipmap level of the source texture back once per content version (at most
// 128 texels per side; throttled for continuously changing sources) and passes the cells under each surface here.
// The result is a bounded, region-level adjustment of the material, applied uniformly to the surface:
//
// - tint baseline: the alpha that keeps 90% of the region's cells at the label contrast target, between the
//   design alpha and 1 (the per-pixel floor in the shader still guarantees every pixel);
// - dimming: the preset's dim is reduced over dark backdrops (DESIGN_TOKENS.md, "Clear and dimming");
// - edge lighting: stronger over dark backdrops, subtler over bright ones (factor 0.75 to 1.25);
// - scattering: up to 1.5 times the preset's blur over busy, high-contrast backdrops.
//
// At most 256 cells are evaluated per surface, so the cost is bounded. Larger areas are sampled with a fixed
// golden-ratio sequence over the cells under the surface: deterministic (the same cells every time, so no flicker)
// and free of the aliasing an even stride has with periodic backdrops such as stripes.
//
// `adaptivity` (0 to 1) scales every adjustment; 0 keeps the preset values. B0 and B2 surfaces have no source
// pixels and keep the deterministic CSS material. Pure functions only; nothing runs at import time.

import { contrast, luminance } from "./optics.ts";

/** Straight sRGB colors of a backdrop sampled on a grid covering the whole source (channels 0 to 1). */
export interface BackdropGrid {
  readonly width: number;
  readonly height: number;
  /** 3 values per cell, row by row from the top. */
  readonly rgb: Float32Array;
}

export interface AdaptiveInputs {
  /** Design fill: straight sRGB color and alpha. */
  readonly fill: readonly [number, number, number, number];
  readonly tint: number;
  readonly labelLuminance: number;
  /** Contrast target with its rounding margin. */
  readonly target: number;
  readonly saturation: number;
  readonly brightness: number;
  readonly dim: number;
  readonly adaptivity: number;
}

export interface AdaptiveMaterial {
  /** Alpha of the tint over the whole surface before the per-pixel floor. */
  readonly baseAlpha: number;
  /** The design alpha it started from (fill alpha times tint). */
  readonly designAlpha: number;
  readonly dim: number;
  readonly lightScale: number;
  readonly blurScale: number;
  /** Mean relative luminance and its standard deviation over the cells under the surface. */
  readonly mean: number;
  readonly deviation: number;
  readonly cells: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Upper bound on the cells evaluated per surface. */
export const MAX_CELLS = 256;
const GOLDEN = 0.6180339887498949;

/** The cells evaluated: all of them, or MAX_CELLS chosen by the golden-ratio sequence. */
export function sampleCells(all: readonly number[]): readonly number[] {
  if (all.length <= MAX_CELLS) return all;
  return Array.from({ length: MAX_CELLS }, (_, k) => all[Math.floor(((k * GOLDEN) % 1) * all.length)] ?? 0);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** The material's backdrop color before the tint, as the shader computes it: saturation, brightness, dimming. */
export function materialBackdrop(
  r: number,
  g: number,
  b: number,
  saturation: number,
  brightness: number,
  dim: number,
): [number, number, number] {
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const ch = (c: number): number => clamp01((luma + (c - luma) * saturation) * brightness) * (1 - dim);
  return [ch(r), ch(g), ch(b)];
}

/** The lowest tint alpha, at least `from`, at which `base` tinted with `fill` keeps `target` against the label. */
export function requiredAlpha(
  base: readonly [number, number, number],
  fill: readonly [number, number, number],
  labelLuminance: number,
  target: number,
  from: number,
): number {
  const ok = (a: number): boolean =>
    contrast(
      luminance(
        base[0] + (fill[0] - base[0]) * a,
        base[1] + (fill[1] - base[1]) * a,
        base[2] + (fill[2] - base[2]) * a,
      ),
      labelLuminance,
    ) >= target;
  if (ok(from)) return from;
  if (!ok(1)) return 1;
  let lo = from;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const m = (lo + hi) / 2;
    if (ok(m)) hi = m;
    else lo = m;
  }
  return hi;
}

/** First and last column and row of grid cells, inclusive. */
export type CellRange = readonly [x0: number, y0: number, x1: number, y1: number];

/** The grid cells that overlap a rectangle in source pixels (at least one cell). */
export function cellRange(
  grid: BackdropGrid,
  sourceWidth: number,
  sourceHeight: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): CellRange {
  const fx = grid.width / sourceWidth;
  const fy = grid.height / sourceHeight;
  const cx0 = Math.min(grid.width - 1, Math.max(0, Math.floor(x0 * fx)));
  const cy0 = Math.min(grid.height - 1, Math.max(0, Math.floor(y0 * fy)));
  const cx1 = Math.min(grid.width - 1, Math.max(cx0, Math.ceil(x1 * fx) - 1));
  const cy1 = Math.min(grid.height - 1, Math.max(cy0, Math.ceil(y1 * fy) - 1));
  return [cx0, cy0, cx1, cy1];
}

/** Indices of the cells in a range. */
export function cellsIn(grid: BackdropGrid, [x0, y0, x1, y1]: CellRange): number[] {
  const cells: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.push(y * grid.width + x);
  return cells;
}

/** Indices of the grid cells that overlap a rectangle in source pixels (at least one cell). */
export function cellsUnder(
  grid: BackdropGrid,
  sourceWidth: number,
  sourceHeight: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number[] {
  return cellsIn(grid, cellRange(grid, sourceWidth, sourceHeight, x0, y0, x1, y1));
}

/** Whether two sets of inputs give the same material over the same cells. */
export function sameInputs(a: AdaptiveInputs, b: AdaptiveInputs): boolean {
  return (
    a.tint === b.tint &&
    a.labelLuminance === b.labelLuminance &&
    a.target === b.target &&
    a.saturation === b.saturation &&
    a.brightness === b.brightness &&
    a.dim === b.dim &&
    a.adaptivity === b.adaptivity &&
    a.fill.every((v, i) => v === b.fill[i])
  );
}

/** The neutral result: the preset values, used without backdrop knowledge. */
export function presetMaterial(inputs: AdaptiveInputs): AdaptiveMaterial {
  const designAlpha = clamp01(inputs.fill[3] * inputs.tint);
  return {
    baseAlpha: designAlpha,
    designAlpha,
    dim: inputs.dim,
    lightScale: 1,
    blurScale: 1,
    mean: Number.NaN,
    deviation: Number.NaN,
    cells: 0,
  };
}

export function adaptMaterial(grid: BackdropGrid, all: readonly number[], inputs: AdaptiveInputs): AdaptiveMaterial {
  if (!all.length) return presetMaterial(inputs);
  const cells = sampleCells(all);
  const a = clamp01(inputs.adaptivity);
  const lums = cells.map((i) => luminance(grid.rgb[i * 3] ?? 0, grid.rgb[i * 3 + 1] ?? 0, grid.rgb[i * 3 + 2] ?? 0));
  const mean = lums.reduce((s, v) => s + v, 0) / lums.length;
  const deviation = Math.sqrt(lums.reduce((s, v) => s + (v - mean) ** 2, 0) / lums.length);
  const designAlpha = clamp01(inputs.fill[3] * inputs.tint);
  // Dimming helps over bright media only; over dark media it would only lower the backdrop further.
  const dim = inputs.dim * (1 - a + a * smoothstep(0.08, 0.3, mean));
  const fill = [inputs.fill[0], inputs.fill[1], inputs.fill[2]] as const;
  const required = cells
    .map((i) =>
      requiredAlpha(
        materialBackdrop(
          grid.rgb[i * 3] ?? 0,
          grid.rgb[i * 3 + 1] ?? 0,
          grid.rgb[i * 3 + 2] ?? 0,
          inputs.saturation,
          inputs.brightness,
          dim,
        ),
        fill,
        inputs.labelLuminance,
        inputs.target,
        designAlpha,
      ),
    )
    .sort((x, y) => x - y);
  const needed = required[Math.floor(0.9 * (required.length - 1))] ?? designAlpha;
  return {
    baseAlpha: designAlpha + a * (needed - designAlpha),
    designAlpha,
    dim,
    lightScale: 1 + a * (0.25 - 0.5 * mean),
    blurScale: 1 + a * 0.5 * smoothstep(0.08, 0.25, deviation),
    mean,
    deviation,
    cells: cells.length,
  };
}

/**
 * Moves a previous result toward a new target with a time constant of `tau` milliseconds, for sources that change
 * continuously (video, animated canvas), so the material follows the content without visible steps.
 */
export function smoothMaterial(
  previous: AdaptiveMaterial,
  target: AdaptiveMaterial,
  elapsedMs: number,
  tau: number = 400,
): AdaptiveMaterial {
  const k = 1 - Math.exp(-Math.max(0, elapsedMs) / tau);
  const step = (p: number, t: number): number => p + (t - p) * k;
  return {
    ...target,
    baseAlpha: step(previous.baseAlpha, target.baseAlpha),
    dim: step(previous.dim, target.dim),
    lightScale: step(previous.lightScale, target.lightScale),
    blurScale: step(previous.blurScale, target.blurScale),
  };
}
