import { describe, expect, it } from "vitest";
import { drawnBox, lightOf, lightUnder, wantsWhite } from "../src/theme-behind.ts";

describe("theme behind", () => {
  it("knows where a photo lies when it covers its box, is contained in it, or has a size of its own", () => {
    const box = { left: 10, top: 0, width: 200, height: 100 };
    expect(drawnBox(box, [100, 100], "cover", "50% 50%")).toEqual({ left: 10, top: -50, width: 200, height: 200 });
    expect(drawnBox(box, [100, 100], "contain", "0% 0%")).toEqual({ left: 10, top: 0, width: 100, height: 100 });
    expect(drawnBox(box, [100, 50], "50% auto", "10px 20px")).toEqual({ left: 20, top: 20, width: 100, height: 50 });
  });

  it("reads only the piece under the words", () => {
    const [white, black] = [
      [255, 255, 255, 255],
      [0, 0, 0, 255],
    ];
    // Two by two: white above, black below.
    const light = lightOf([...white, ...white, ...black, ...black]);
    const photo = { left: 0, top: 0, width: 100, height: 100 };
    const at = (top: number) => lightUnder(light, photo, { left: 10, top, width: 50, height: 20 });
    expect(wantsWhite(at(10)!, null)).toBe(false);
    expect(wantsWhite(at(70)!, null)).toBe(true);
    expect(at(200)).toBeNull();
  });

  it("keeps its words near the middle, so they don't flicker", () => {
    const middle = Math.log(0.24);
    expect(wantsWhite(middle + 0.05, true)).toBe(true);
    expect(wantsWhite(middle - 0.05, false)).toBe(false);
  });
});
