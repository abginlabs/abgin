// Pure scene logic, unit-tested in Node: object-fit mapping, source regions, transform and scroll relationship
// rules, classification reduction, color alpha parsing, and selector prefixing. DOM behavior is covered by the
// browser tests in tests/browser/glass-*.e2e.ts.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { combine, type PointResult } from "../src/classify.ts";
import { prefixSelector } from "../src/dom.ts";
import {
  containsRect,
  intersect,
  isAxisAligned,
  movesGeometry,
  objectFitRect,
  regionInSource,
  scrollRelation,
} from "../src/geometry.ts";
import { colorAlpha } from "../src/sources.ts";

const box = { x: 10, y: 20, width: 200, height: 100 };

describe("object-fit mapping", () => {
  it("fill stretches the image over the content box", () => {
    expect(objectFitRect(box, 400, 400, "fill")).toEqual(box);
  });

  it("cover scales to the larger ratio and centers by default", () => {
    // 400 x 400 into 200 x 100: scaled to 200 x 200, centered vertically.
    expect(objectFitRect(box, 400, 400, "cover")).toEqual({ x: 10, y: -30, width: 200, height: 200 });
  });

  it("contain scales to the smaller ratio", () => {
    expect(objectFitRect(box, 400, 400, "contain")).toEqual({ x: 60, y: 20, width: 100, height: 100 });
  });

  it("none keeps the intrinsic size; scale-down shrinks only when larger", () => {
    expect(objectFitRect(box, 50, 40, "none")).toEqual({ x: 85, y: 50, width: 50, height: 40 });
    expect(objectFitRect(box, 50, 40, "scale-down")).toEqual({ x: 85, y: 50, width: 50, height: 40 });
    expect(objectFitRect(box, 400, 400, "scale-down")).toEqual({ x: 60, y: 20, width: 100, height: 100 });
  });

  it("object-position in percentages and pixels", () => {
    expect(objectFitRect(box, 400, 400, "cover", "0% 0%")).toEqual({ x: 10, y: 20, width: 200, height: 200 });
    expect(objectFitRect(box, 400, 400, "cover", "0px 100%")).toEqual({ x: 10, y: -80, width: 200, height: 200 });
    expect(objectFitRect(box, 400, 400, "contain", "10px 50%")).toEqual({ x: 20, y: 20, width: 100, height: 100 });
  });

  it("degenerate sizes give no rectangle, so callers keep the CSS material", () => {
    expect(objectFitRect(box, 0, 10, "cover")).toBeNull();
    expect(objectFitRect({ ...box, width: 0 }, 10, 10, "cover")).toBeNull();
  });
});

describe("source regions", () => {
  it("maps a surface rectangle to source pixels", () => {
    const drawn = { x: 10, y: -30, width: 200, height: 200 }; // 400 x 400 image drawn at half scale
    expect(regionInSource({ x: 60, y: 20, width: 50, height: 20 }, drawn, 400, 400)).toEqual({
      x: 100,
      y: 100,
      width: 100,
      height: 40,
    });
  });

  it("mirrored layouts give mirrored regions (RTL needs no separate algorithm)", () => {
    const drawn = { x: 0, y: 0, width: 400, height: 100 };
    const ltr = regionInSource({ x: 20, y: 10, width: 100, height: 40 }, drawn, 800, 200);
    const rtl = regionInSource({ x: 400 - 20 - 100, y: 10, width: 100, height: 40 }, drawn, 800, 200);
    if (!ltr || !rtl) throw new Error("expected regions");
    expect(rtl.x).toBe(800 - ltr.x - ltr.width);
    expect(rtl.width).toBe(ltr.width);
  });

  it("containment and intersection allow sub-pixel rounding", () => {
    expect(containsRect(box, { x: 9.7, y: 20, width: 200.5, height: 100 })).toBe(true);
    expect(containsRect(box, { x: 9, y: 20, width: 10, height: 10 })).toBe(false);
    expect(intersect(box, { x: 200, y: 110, width: 50, height: 50 })).toEqual({
      x: 200,
      y: 110,
      width: 10,
      height: 10,
    });
    expect(intersect(box, { x: 300, y: 0, width: 5, height: 5 }).width).toBe(0);
  });
});

describe("transforms", () => {
  it("accepts translations and positive scales only", () => {
    expect(isAxisAligned({ is2D: true, a: 2, b: 0, c: 0, d: 1.5 })).toBe(true);
    expect(isAxisAligned({ is2D: true, a: 0.7, b: 0.7, c: -0.7, d: 0.7 })).toBe(false); // rotation
    expect(isAxisAligned({ is2D: true, a: 1, b: 0, c: 0.3, d: 1 })).toBe(false); // skew
    expect(isAxisAligned({ is2D: true, a: -1, b: 0, c: 0, d: 1 })).toBe(false); // mirror
    expect(isAxisAligned({ is2D: false, a: 1, b: 0, c: 0, d: 1 })).toBe(false); // 3D
  });
});

describe("scroll relationship (D-54)", () => {
  const container = { kind: "container", container: {} as Element } as const;
  const other = { kind: "container", container: {} as Element } as const;
  it("together: both scroll with the root, both fixed, or both in the same container", () => {
    expect(scrollRelation({ kind: "root" }, { kind: "root" })).toBe("together");
    expect(scrollRelation({ kind: "fixed" }, { kind: "fixed" })).toBe("together");
    expect(scrollRelation(container, container)).toBe("together");
  });
  it("independent: fixed over scrolling, sticky, different containers, or container against root", () => {
    expect(scrollRelation({ kind: "fixed" }, { kind: "root" })).toBe("independent");
    expect(scrollRelation({ kind: "sticky" }, { kind: "root" })).toBe("independent");
    expect(scrollRelation({ kind: "root" }, { kind: "sticky" })).toBe("independent");
    expect(scrollRelation(container, other)).toBe("independent");
    expect(scrollRelation(container, { kind: "root" })).toBe("independent");
  });
});

describe("classification reduction", () => {
  const src = (sourceId: number): PointResult => ({ kind: "source", sourceId });
  const solid = (color: string, declared = false): PointResult => ({ kind: "uniform", color, declared });
  const outside: PointResult = { kind: "outside" };

  it("B1 only when every in-viewport sample hits the same declared source", () => {
    expect(combine([src(1), src(1), outside])).toEqual({ class: "B1", reason: "declared-source", sourceId: 1 });
    expect(combine([src(1), src(2)])).toEqual({ class: "B0", reason: "mixed" });
    expect(combine([src(1), solid("rgb(0, 0, 0)")])).toEqual({ class: "B0", reason: "mixed" });
  });

  it("B2 only for one uniform color; declared only when every sample is declared", () => {
    expect(combine([solid("rgb(1, 2, 3)"), solid("rgb(1, 2, 3)")])).toEqual({
      class: "B2",
      reason: "uniform",
      color: "rgb(1, 2, 3)",
      declared: false,
    });
    expect(combine([solid("rgb(1, 2, 3)", true), solid("rgb(1, 2, 3)", true)])).toMatchObject({
      class: "B2",
      reason: "declared-uniform",
      declared: true,
    });
    expect(combine([solid("rgb(1, 2, 3)"), solid("rgb(1, 2, 4)")])).toEqual({ class: "B0", reason: "mixed" });
  });

  it("any unknown sample makes the surface B0 with that reason (safe fallback)", () => {
    expect(combine([src(1), { kind: "unknown", reason: "text" }, src(1)])).toEqual({ class: "B0", reason: "text" });
    expect(combine([outside, outside])).toEqual({ class: "B0", reason: "not-in-viewport" });
    expect(combine([])).toEqual({ class: "B0", reason: "not-in-viewport" });
  });
});

describe("color alpha", () => {
  it("parses legacy, modern, and keyword colors", () => {
    expect(colorAlpha("transparent")).toBe(0);
    expect(colorAlpha("rgb(1, 2, 3)")).toBe(1);
    expect(colorAlpha("rgba(1, 2, 3, 0.5)")).toBe(0.5);
    expect(colorAlpha("rgba(0, 0, 0, 0)")).toBe(0);
    expect(colorAlpha("oklch(0.5 0.1 200 / 0.92)")).toBe(0.92);
    expect(colorAlpha("color(srgb 1 0 0 / 40%)")).toBe(0.4);
    expect(colorAlpha("oklch(0.98 0 0)")).toBe(1);
  });
});

describe("selector prefixing", () => {
  it("prefixes class selectors of the manifest and leaves other parts alone", () => {
    expect(prefixSelector(".btn", "ab-")).toBe(".ab-btn");
    expect(prefixSelector(".navbar, .tabs-list", "ab-")).toBe(".ab-navbar, .ab-tabs-list");
    expect(prefixSelector('[data-surface="bar"]', "ab-")).toBe('[data-surface="bar"]');
    expect(prefixSelector(".btn", "")).toBe(".btn");
  });
});

describe("animated properties (D-73)", () => {
  it("paint-only properties do not move geometry; layout, transform, and position properties do", () => {
    for (const name of [
      "opacity",
      "color",
      "background-color",
      "backgroundColor",
      "box-shadow",
      "outline-color",
      "outline-offset",
      "outlineWidth",
    ])
      expect(movesGeometry(name), name).toBe(false);
    for (const name of ["transform", "translate", "object-position", "objectFit", "width", "left", "inset", "all"])
      expect(movesGeometry(name), name).toBe(true);
  });

  it("ignores keyframe metadata keys", () => {
    for (const key of ["offset", "easing", "composite", "computedOffset"]) expect(movesGeometry(key), key).toBe(false);
  });

  it("treats Abgin's interactive color mix as paint without assuming other custom properties are paint", () => {
    expect(movesGeometry("--ab-private-state-mix")).toBe(false);
    expect(movesGeometry("--size")).toBe(true);
  });
});

describe("elements that cannot host a layer (D-90)", () => {
  it("are the same for the loader, which must not load the engine's modules, and the engine", () => {
    const list = (file: string): string | undefined =>
      /HOSTLESS = "([^"]+)"/.exec(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"))?.[1];
    expect(list("dom.ts")).toContain("input, select, textarea");
    expect(list("loader.ts")).toBe(list("dom.ts"));
  });
});
