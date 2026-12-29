import { describe, expect, it } from "vitest";
import { colorOf, oklchOf } from "../src/glass-tint.ts";

describe("glass tint", () => {
  it("writes a color in oklch", () => {
    expect(oklchOf([1, 1, 1])).toBe("oklch(100.0% 0.000 0.0)");
    expect(oklchOf([0, 0, 0])).toBe("oklch(0.0% 0.000 0.0)");
    // sRGB red is oklch(62.8% 0.258 29.2).
    expect(oklchOf([1, 0, 0])).toBe("oklch(62.8% 0.258 29.2)");
  });

  it("takes the hue most of a picture has, not a gray mean", () => {
    const orange = [255, 140, 0, 255];
    const blue = [0, 110, 255, 255];
    // Three orange pixels and two blue ones: the picture is orange.
    expect(colorOf([...orange, ...orange, ...orange, ...blue, ...blue])).toBe(oklchOf([1, 140 / 255, 0]));
  });

  it("gives a gray picture its mean color, and a clear one none", () => {
    expect(colorOf([0, 0, 0, 255, 255, 255, 255, 255])).toBe("oklch(50.0% 0.000 0.0)");
    // A clear pixel counts for nothing.
    expect(colorOf([255, 0, 0, 255, 0, 0, 255, 0])).toBe(oklchOf([1, 0, 0]));
    expect(colorOf([10, 20, 30, 0])).toBeNull();
  });
});
