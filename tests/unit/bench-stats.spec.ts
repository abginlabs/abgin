// Statistics of the benchmarks (tools/bench-stats.ts): a difference is reported only where the runs show one.
import { describe, expect, it } from "vitest";
import {
  compare,
  distribution,
  median,
  quantile,
  randomFrom,
  ratioInterval,
  samplesOf,
} from "../../tools/bench-stats.ts";

const noise = (seed: number, center: number, spread: number, n = 50): number[] => {
  const random = randomFrom(seed);
  return Array.from({ length: n }, () => center + (random() - 0.5) * spread);
};
const runs = (seed: number, center: number, spread: number, n = 5): number[][] =>
  Array.from({ length: n }, (_, i) => noise(seed + i, center, spread));

describe("distributions", () => {
  it("interpolates quantiles", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([5], 0.95)).toBe(5);
    expect(quantile([], 0.5)).toBeNaN();
    expect(median([9, 1, 5])).toBe(5);
  });

  it("describes unsorted samples", () => {
    const { p95, ...rest } = distribution([4, 1, 3, 2]);
    expect(rest).toEqual({ n: 4, min: 1, p25: 1.75, median: 2.5, p75: 3.25, max: 4 });
    expect(p95).toBeCloseTo(3.85, 10);
  });
});

describe("comparison of two versions", () => {
  it("reports a clear difference in either direction", () => {
    expect(compare(runs(1, 10, 2), runs(50, 5, 2)).verdict).toBe("lower");
    expect(compare(runs(1, 5, 2), runs(50, 10, 2)).verdict).toBe("higher");
  });

  it("reports none for equal versions, whatever the seed", () => {
    for (let seed = 0; seed < 40; seed++)
      expect(compare(runs(seed * 100, 10, 4), runs(seed * 100 + 50, 10, 4), 20).verdict).toBe("no difference shown");
  });

  it("reports none below 5 %, however many samples show it", () => {
    expect(compare(runs(1, 100, 0.1), runs(50, 97, 0.1)).verdict).toBe("no difference shown");
  });

  it("reports none when a single run overlaps", () => {
    const after = runs(50, 5, 1);
    after[2] = noise(99, 10, 1);
    expect(compare(runs(1, 10, 1), after).verdict).toBe("no difference shown");
  });

  it("needs five runs of each", () => {
    expect(compare(runs(1, 10, 1, 4), runs(50, 5, 1, 5)).verdict).toBe("too few runs");
    expect(compare(runs(1, 10, 1, 5), [[], [], [1], [1], [1]]).verdict).toBe("too few runs");
  });

  it("the interval contains the ratio, is reproducible, and follows the differences between runs", () => {
    const a = runs(1, 10, 2);
    const b = runs(50, 5, 2);
    const [low, high] = ratioInterval(a, b);
    expect(low).toBeLessThanOrEqual(0.5);
    expect(high).toBeGreaterThanOrEqual(0.5);
    expect(ratioInterval(a, b)).toEqual([low, high]);
    const uneven = [noise(1, 2, 0.1), noise(2, 5, 0.1), noise(3, 8, 0.1), noise(4, 5, 0.1), noise(5, 5, 0.1)];
    const [wideLow, wideHigh] = ratioInterval(a, uneven);
    expect(wideHigh - wideLow).toBeGreaterThan(high - low);
  });
});

describe("samples", () => {
  it("collects numbers and lists of numbers by path", () => {
    const found = samplesOf({ a: { pass: [1, 2], note: "x", bad: Number.NaN, list: ["y"], one: 3 }, b: null });
    expect([...found]).toEqual([
      ["a/pass", [1, 2]],
      ["a/one", [3]],
    ]);
  });
});
