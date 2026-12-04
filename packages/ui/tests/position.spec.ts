// Placement arithmetic (D-94) and typeahead of menus: the parts of the Phase 11 behaviors that need no browser.
import { describe, expect, it } from "vitest";
import { typeaheadIndex } from "../src/menu.ts";
import { computePosition, originOf, parsePlacement, type PositionInput } from "../src/position.ts";

const viewport = { left: 0, top: 0, width: 400, height: 300 };
const place = (over: Partial<PositionInput> = {}) =>
  computePosition({
    anchor: { left: 100, top: 100, width: 80, height: 30 },
    floating: { width: 120, height: 60 },
    viewport,
    placement: { side: "block-end", align: "start" },
    direction: "ltr",
    offset: 6,
    padding: 8,
    ...over,
  });

describe("originOf", () => {
  const button = { left: 100, top: 100, width: 80, height: 30 };
  it("grows out of the middle of the button, from the edge that faces it", () => {
    expect(originOf(button, { left: 100, top: 136, width: 200, height: 90 })).toBe("40px 0px");
    expect(originOf(button, { left: 60, top: 4, width: 200, height: 90 })).toBe("80px 90px");
    expect(originOf(button, { left: 186, top: 80, width: 120, height: 200 })).toBe("0px 35px");
  });
  it("stays inside its own box when the button is beside it", () => {
    expect(originOf(button, { left: 300, top: 300, width: 100, height: 50 })).toBe("0px 0px");
    expect(originOf(button, { left: 0, top: 0, width: 50, height: 50 })).toBe("50px 50px");
  });
});

describe("parsePlacement", () => {
  const fallback = { side: "block-end", align: "start" } as const;
  it.each([
    ["block-start center", { side: "block-start", align: "center" }],
    ["  end   inline-start ", { side: "inline-start", align: "end" }],
    ["inline-end", { side: "inline-end", align: "start" }],
    ["center", { side: "block-end", align: "center" }],
    ["top left", fallback],
    ["", fallback],
    [null, fallback],
  ])("%s", (text, expected) => {
    expect(parsePlacement(text, fallback)).toEqual(expected);
  });
});

describe("computePosition", () => {
  it("puts content below, starting where the anchor starts in the inline direction", () => {
    expect(place()).toMatchObject({ x: 100, y: 136, side: "block-end", align: "start" });
    expect(place({ direction: "rtl" })).toMatchObject({ x: 60, y: 136, align: "start" });
  });

  it("resolves inline sides and alignments with the direction", () => {
    const inline = { placement: { side: "inline-end", align: "start" } } as const;
    expect(place(inline)).toMatchObject({ x: 186, y: 100, side: "inline-end" });
    expect(
      place({ ...inline, direction: "rtl", anchor: { left: 200, top: 100, width: 80, height: 30 } }),
    ).toMatchObject({ x: 74, y: 100, side: "inline-end" });
    expect(place({ placement: { side: "block-end", align: "end" } })).toMatchObject({ x: 60, align: "end" });
    expect(place({ placement: { side: "block-end", align: "center" } })).toMatchObject({ x: 80, align: "center" });
    expect(place({ placement: { side: "inline-end", align: "end" } })).toMatchObject({ y: 70 });
  });

  it("flips where the other side has more room, and stays where it has not", () => {
    const low = { left: 100, top: 240, width: 80, height: 30 };
    expect(place({ anchor: low })).toMatchObject({ side: "block-start", y: 174 });
    expect(place({ anchor: low, placement: { side: "block-start", align: "start" } })).toMatchObject({
      side: "block-start",
    });
    // Neither side has room: the larger one, limited to it.
    const tall = place({ anchor: low, floating: { width: 120, height: 500 } });
    expect(tall).toMatchObject({ side: "block-start", y: 8, maxHeight: 226 });
  });

  it("changes the alignment before it leaves the viewport, and never leaves it", () => {
    const edge = { left: 350, top: 100, width: 40, height: 30 };
    expect(place({ anchor: edge })).toMatchObject({ align: "end", x: 270 });
    expect(place({ anchor: edge, placement: { side: "block-end", align: "center" } })).toMatchObject({ x: 272 });
    expect(
      place({ anchor: { left: 10, top: 100, width: 40, height: 30 }, direction: "rtl" }),
      "rtl, at the start of the viewport",
    ).toMatchObject({ align: "end", x: 10 });
    for (const left of [-200, -20, 0, 200, 399, 700])
      for (const direction of ["ltr", "rtl"] as const)
        for (const side of ["block-start", "block-end", "inline-start", "inline-end"] as const) {
          const p = place({
            anchor: { left, top: 100, width: 40, height: 30 },
            direction,
            placement: { side, align: "center" },
          });
          expect(p.x, `${String(left)} ${direction} ${side}`).toBeGreaterThanOrEqual(8);
          expect(p.x + 120, `${String(left)} ${direction} ${side}`).toBeLessThanOrEqual(392);
        }
  });

  it("keeps content wider than the viewport at its start edge", () => {
    expect(place({ floating: { width: 900, height: 60 } }).x).toBe(8);
  });
});

describe("typeaheadIndex", () => {
  const labels = ["new", "open", "open recent", "save", "save as", "print"];
  it("goes to the next item that starts with the letter", () => {
    expect(typeaheadIndex(labels, "o", 0)).toBe(1);
    expect(typeaheadIndex(labels, "o", 1)).toBe(2);
    expect(typeaheadIndex(labels, "o", 2)).toBe(1);
    expect(typeaheadIndex(labels, "p", 5)).toBe(5);
  });
  it("extends a search at the current item, and goes on when one letter is repeated", () => {
    expect(typeaheadIndex(labels, "open r", 1)).toBe(2);
    expect(typeaheadIndex(labels, "sa", 3)).toBe(3);
    expect(typeaheadIndex(labels, "ss", 3)).toBe(4);
    expect(typeaheadIndex(labels, "sss", 4)).toBe(3);
  });
  it("finds nothing without a match, and works for any script", () => {
    expect(typeaheadIndex(labels, "x", 0)).toBe(-1);
    expect(typeaheadIndex([], "a", 0)).toBe(-1);
    expect(typeaheadIndex(["پرونده", "ویرایش", "نما"], "و", 0)).toBe(1);
    expect(typeaheadIndex(["𝒳 value", "y"], "𝒳", 1)).toBe(0);
  });
});
