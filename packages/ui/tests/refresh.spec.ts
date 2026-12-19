// How far the content of pull to refresh follows a finger, without a browser.
import { describe, expect, it } from "vitest";
import { pullOf } from "../src/refresh.ts";

describe("pullOf", () => {
  it("moves a little more than half as far as the finger at first", () => {
    expect(pullOf(10, 800)).toBeCloseTo(5.46, 1);
  });

  it("moves ever less the further the finger goes, and never past the height of the scroller", () => {
    const gains = [0, 100, 200, 300, 400].map((from) => pullOf(from + 100, 800) - pullOf(from, 800));
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1] ?? 0);
    expect(pullOf(100_000, 800)).toBeLessThan(800);
  });

  it("does not move for no pull, an upward one, or a scroller with no height", () => {
    expect(pullOf(0, 800)).toBe(0);
    expect(pullOf(-40, 800)).toBe(0);
    expect(pullOf(40, 0)).toBe(0);
  });
});
