// Phase 03 review fix R01: computed object-position parsing and finite geometry, unit-tested in Node. The input
// strings are the serializations Chrome 158, Edge 158, and Firefox 159 return from getComputedStyle (recorded in
// reports/phase-03/test-summary.md); tests/browser/glass-geometry.e2e.ts checks them against live browsers.

import { describe, expect, it } from "vitest";
import { isUsableRect, objectFitRect, parseObjectPosition, regionInSource } from "../src/geometry.ts";

const o = (percent: number, px: number) => ({ percent, px });

describe("parseObjectPosition", () => {
  it("percentages and pixels, including negative and fractional values", () => {
    expect(parseObjectPosition("50% 50%")).toEqual({ x: o(50, 0), y: o(50, 0) });
    expect(parseObjectPosition("0% 100%")).toEqual({ x: o(0, 0), y: o(100, 0) });
    expect(parseObjectPosition("-10px -5px")).toEqual({ x: o(0, -10), y: o(0, -5) });
    expect(parseObjectPosition("10.5px 0.25px")).toEqual({ x: o(0, 10.5), y: o(0, 0.25) });
    expect(parseObjectPosition("0 0")).toEqual({ x: o(0, 0), y: o(0, 0) });
  });

  it("calc() sums of percentages and pixels, in either order", () => {
    // `right 10px top 5px` and `bottom 10px right 20px` as browsers compute them.
    expect(parseObjectPosition("calc(100% - 10px) 5px")).toEqual({ x: o(100, -10), y: o(0, 5) });
    expect(parseObjectPosition("calc(100% - 20px) calc(100% - 10px)")).toEqual({ x: o(100, -20), y: o(100, -10) });
    expect(parseObjectPosition("calc(20% + 10px) calc(30% - 5px)")).toEqual({ x: o(20, 10), y: o(30, -5) });
    expect(parseObjectPosition("calc(-10px + 100%) 0px")).toEqual({ x: o(100, -10), y: o(0, 0) });
    expect(parseObjectPosition("calc(10% + 5px - 2px) 0%")).toEqual({ x: o(10, 3), y: o(0, 0) });
  });

  it("keywords in one- and two-value forms, either order", () => {
    expect(parseObjectPosition("right top")).toEqual({ x: o(100, 0), y: o(0, 0) });
    expect(parseObjectPosition("top right")).toEqual({ x: o(100, 0), y: o(0, 0) });
    expect(parseObjectPosition("left bottom")).toEqual({ x: o(0, 0), y: o(100, 0) });
    expect(parseObjectPosition("center")).toEqual({ x: o(50, 0), y: o(50, 0) });
    expect(parseObjectPosition("top")).toEqual({ x: o(50, 0), y: o(0, 0) });
    expect(parseObjectPosition("right")).toEqual({ x: o(100, 0), y: o(50, 0) });
    expect(parseObjectPosition("10px top")).toEqual({ x: o(0, 10), y: o(0, 0) });
  });

  it("rejects what it cannot evaluate instead of guessing", () => {
    for (const value of [
      "calc(2px + min(10px, 5%)) 0px", // nested functions survive computation
      "calc(100% - max(10px,2%)) 50%",
      "calc(10px * 2) 0px",
      "calc(100%-10px) 0px", // operators need whitespace
      "calc(100% - 10px 5px",
      "10em 0px", // relative units never appear in a computed value
      "right 10px top 5px", // the four-value syntax is resolved by the browser
      "left left",
      "top 10px",
      "1e999px 0px",
      "",
      "a b c",
    ]) {
      expect(parseObjectPosition(value), value).toBeNull();
    }
  });
});

describe("objectFitRect with computed positions", () => {
  // A 400 x 100 image in a 600 x 300 content box at the origin (the browser test uses the same geometry).
  const box = { x: 0, y: 0, width: 600, height: 300 };
  const fit = (f: string, p: string) => objectFitRect(box, 400, 100, f, p);

  it("every object-fit value with keyword, pixel, and calc() positions", () => {
    expect(fit("fill", "calc(100% - 10px) 5px")).toEqual({ x: -10, y: 5, width: 600, height: 300 });
    expect(fit("contain", "50% 50%")).toEqual({ x: 0, y: 75, width: 600, height: 150 });
    expect(fit("contain", "0% 100%")).toEqual({ x: 0, y: 150, width: 600, height: 150 });
    expect(fit("cover", "100% 0%")).toEqual({ x: -600, y: 0, width: 1200, height: 300 });
    expect(fit("cover", "calc(50% + 10px) 20px")).toEqual({ x: -290, y: 20, width: 1200, height: 300 });
    expect(fit("none", "0% 100%")).toEqual({ x: 0, y: 200, width: 400, height: 100 });
    expect(fit("none", "calc(100% - 10px) 5px")).toEqual({ x: 190, y: 5, width: 400, height: 100 });
    expect(fit("scale-down", "10px calc(100% - 5px)")).toEqual({ x: 10, y: 195, width: 400, height: 100 });
  });

  it("an unsupported position gives no rectangle", () => {
    expect(fit("none", "calc(2px + min(10px, 5%)) 0px")).toBeNull();
    expect(fit("cover", "nonsense")).toBeNull();
  });

  it("non-finite inputs give no rectangle", () => {
    expect(objectFitRect({ ...box, x: Number.NaN }, 400, 100, "none", "50% 50%")).toBeNull();
    expect(objectFitRect({ ...box, width: Number.POSITIVE_INFINITY }, 400, 100, "none", "50% 50%")).toBeNull();
    expect(objectFitRect(box, Number.NaN, 100, "none", "50% 50%")).toBeNull();
    expect(objectFitRect(box, Number.POSITIVE_INFINITY, 100, "contain", "50% 50%")).toBeNull();
    // An extreme aspect ratio underflows to a zero-height image.
    expect(objectFitRect(box, 1e308, 1e-300, "contain", "50% 50%")).toBeNull();
  });
});

describe("regionInSource rejects non-finite and empty geometry", () => {
  const drawn = { x: 0, y: 0, width: 800, height: 200 };

  it("valid input maps to source pixels", () => {
    expect(regionInSource({ x: 60, y: 30, width: 60, height: 30 }, drawn, 400, 100)).toEqual({
      x: 30,
      y: 15,
      width: 30,
      height: 15,
    });
  });

  it("NaN, Infinity, and zero sizes give null", () => {
    expect(regionInSource({ x: Number.NaN, y: 0, width: 10, height: 10 }, drawn, 400, 100)).toBeNull();
    expect(regionInSource({ x: 0, y: 0, width: 10, height: 10 }, { ...drawn, width: 0 }, 400, 100)).toBeNull();
    expect(
      regionInSource({ x: 0, y: 0, width: 10, height: 10 }, { ...drawn, y: Number.NEGATIVE_INFINITY }, 400, 100),
    ).toBeNull();
    expect(regionInSource({ x: 0, y: 0, width: 0, height: 10 }, drawn, 400, 100)).toBeNull();
    expect(regionInSource({ x: 0, y: 0, width: 10, height: 10 }, drawn, Number.NaN, 100)).toBeNull();
  });

  it("isUsableRect", () => {
    expect(isUsableRect({ x: -5, y: 0, width: 1, height: 1 })).toBe(true);
    expect(isUsableRect({ x: 0, y: 0, width: 0, height: 1 })).toBe(false);
    expect(isUsableRect({ x: Number.NaN, y: 0, width: 1, height: 1 })).toBe(false);
  });
});
