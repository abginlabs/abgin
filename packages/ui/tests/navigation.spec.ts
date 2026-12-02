import { describe, expect, it } from "vitest";
import {
  inlineSign,
  logicalSide,
  oppositeSide,
  physicalSide,
  type LogicalSide,
  type PhysicalSide,
} from "../src/direction.ts";
import { navigationIndex, navigationIntent, type NavigationOptions } from "../src/keyboard.ts";

const intent = (key: string, options?: NavigationOptions, event: object = {}) =>
  navigationIntent({ key, ...event }, options);

describe("navigation keys", () => {
  it("the arrow toward the inline end is next, in both directions", () => {
    expect(intent("ArrowRight")).toBe("next");
    expect(intent("ArrowLeft")).toBe("previous");
    expect(intent("ArrowRight", { direction: "rtl" })).toBe("previous");
    expect(intent("ArrowLeft", { direction: "rtl" })).toBe("next");
  });

  it("vertical arrows never reverse, and only the widget's own axis navigates", () => {
    for (const direction of ["ltr", "rtl"] as const) {
      expect(intent("ArrowDown", { orientation: "vertical", direction })).toBe("next");
      expect(intent("ArrowUp", { orientation: "vertical", direction })).toBe("previous");
      expect(intent("ArrowLeft", { orientation: "vertical", direction })).toBeNull();
      expect(intent("ArrowRight", { orientation: "vertical", direction })).toBeNull();
      expect(intent("ArrowDown", { direction })).toBeNull();
      expect(intent("ArrowUp", { direction })).toBeNull();
      expect(intent("ArrowDown", { orientation: "both", direction })).toBe("next");
      expect(intent("ArrowUp", { orientation: "both", direction })).toBe("previous");
      expect(intent("Home", { direction })).toBe("first");
      expect(intent("End", { direction })).toBe("last");
    }
    expect(intent("ArrowLeft", { orientation: "both", direction: "rtl" })).toBe("next");
  });

  it("leaves everything else alone: other keys, modifiers, handled events, and composition", () => {
    for (const key of ["a", "Enter", " ", "Tab", "Escape", "PageDown"]) expect(intent(key)).toBeNull();
    for (const event of [
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
      { shiftKey: true },
      { isComposing: true },
      { defaultPrevented: true },
    ])
      expect(intent("ArrowRight", {}, event)).toBeNull();
  });

  it("moves through a list, wraps on request, and enters at the near end", () => {
    expect(navigationIndex("next", 0, 3)).toBe(1);
    expect(navigationIndex("next", 2, 3)).toBe(0);
    expect(navigationIndex("next", 2, 3, false)).toBe(2);
    expect(navigationIndex("previous", 0, 3)).toBe(2);
    expect(navigationIndex("previous", 0, 3, false)).toBe(0);
    expect(navigationIndex("first", 2, 3)).toBe(0);
    expect(navigationIndex("last", 0, 3)).toBe(2);
    expect(navigationIndex("next", -1, 3)).toBe(0);
    expect(navigationIndex("previous", -1, 3)).toBe(2);
    expect(navigationIndex("next", 9, 3)).toBe(0);
    expect(navigationIndex("next", 0, 1)).toBe(0);
    for (const i of ["next", "previous", "first", "last"] as const) expect(navigationIndex(i, 0, 0)).toBe(-1);
  });
});

describe("sides", () => {
  const logical: readonly LogicalSide[] = ["block-start", "block-end", "inline-start", "inline-end"];
  const physical: readonly PhysicalSide[] = ["top", "bottom", "left", "right"];

  it("maps logical sides to physical ones and back, in both directions", () => {
    expect(physicalSide("inline-start", "ltr")).toBe("left");
    expect(physicalSide("inline-start", "rtl")).toBe("right");
    expect(physicalSide("inline-end", "ltr")).toBe("right");
    expect(physicalSide("inline-end", "rtl")).toBe("left");
    for (const direction of ["ltr", "rtl"] as const) {
      expect(physicalSide("block-start", direction)).toBe("top");
      expect(physicalSide("block-end", direction)).toBe("bottom");
      for (const side of logical) expect(logicalSide(physicalSide(side, direction), direction)).toBe(side);
      for (const side of physical) expect(physicalSide(logicalSide(side, direction), direction)).toBe(side);
    }
  });

  it("flips to the opposite side and gives the sign of the inline axis", () => {
    for (const side of logical) {
      expect(oppositeSide(side)).not.toBe(side);
      expect(oppositeSide(oppositeSide(side))).toBe(side);
      expect(oppositeSide(side).split("-")[0]).toBe(side.split("-")[0]);
    }
    expect([inlineSign("ltr"), inlineSign("rtl")]).toEqual([1, -1]);
  });
});
