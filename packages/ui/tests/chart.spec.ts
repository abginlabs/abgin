import { describe, expect, it } from "vitest";
import { linePath } from "../src/chart.ts";

/** Every number of a path, in pairs: the points of its curves. */
const points = (path: string): [number, number][] => {
  const numbers = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) pairs.push([numbers[i] ?? NaN, numbers[i + 1] ?? NaN]);
  return pairs;
};

describe("linePath", () => {
  it("goes through every number, from one side of the box to the other", () => {
    const all = points(linePath([0, 50, 100]));
    // The start, then two handles and an end for each piece.
    expect([all[0], all[3], all[6]]).toEqual([
      [0, 100],
      [50, 50],
      [100, 0],
    ]);
  });

  it("never swings past a number: every handle stays between the two numbers beside it", () => {
    const values = [3, 9, 9, 2, 40, 41, 0, 12, 12, 11];
    const all = points(linePath(values));
    for (let i = 0; i < values.length - 1; i += 1) {
      const [from, one, two, to] = all.slice(i * 3, i * 3 + 4).map(([, y]) => y);
      const [low, high] = [Math.min(from ?? NaN, to ?? NaN), Math.max(from ?? NaN, to ?? NaN)];
      for (const y of [one, two]) {
        expect(y).toBeGreaterThanOrEqual(low);
        expect(y).toBeLessThanOrEqual(high);
      }
    }
  });

  it("takes the ends of a scale", () => {
    expect(points(linePath([50, 100], 0, 200)).at(-1)).toEqual([100, 50]);
  });

  it("draws one number as a flat line, equal numbers through the middle, and nothing for no numbers", () => {
    expect(linePath([7])).toBe("M0 50H100");
    expect(points(linePath([5, 5, 5])).every(([, y]) => y === 50)).toBe(true);
    expect(linePath([])).toBe("");
  });
});
