// Reading a saved layout that came from storage, from another version of an app or from a hand: what can be read is
// kept, every number finite, and nothing of what can't. Putting it back on a page is tried in the browser.

import { describe, expect, it } from "vitest";
import { readLayout } from "../src/saved.ts";

const OBJECT = { name: "Notes", x: 10, y: 20, width: 120, height: 80, sized: true, layer: 2, locked: false };
const layout = (objects: unknown[], extra: Record<string, unknown> = {}): unknown => ({
  version: 1,
  areas: [{ id: "desk", width: 400, height: 300, objects, ...extra }],
});

describe("readLayout", () => {
  it("keeps a good layout as it is", () => {
    expect(readLayout(layout([OBJECT]))).toEqual(layout([OBJECT]));
  });
  it("is null for what is no layout at all", () => {
    for (const data of [null, undefined, "x", 3, [], {}, { version: 2, areas: [] }, { version: 1, areas: {} }]) {
      expect(readLayout(data)).toBeNull();
    }
  });
  it("drops an object or an area it can't place, and keeps the others", () => {
    const read = readLayout({
      version: 1,
      areas: [
        { id: "desk", width: 400, height: 300, objects: [OBJECT, { name: "Lost", x: "10", y: 0 }, null, 7] },
        { width: 100, objects: [] },
        "area",
      ],
    });
    expect(read?.areas.map((a) => a.id)).toEqual(["desk"]);
    expect(read?.areas[0]?.objects.map((o) => o.name)).toEqual(["Notes"]);
  });
  it("turns numbers that are not finite, and missing parts, into safe ones", () => {
    const read = readLayout(
      layout(
        [{ name: "Notes", x: 0, y: 0, width: Number.NaN, height: -5, sized: true, layer: Infinity, locked: "yes" }],
        {
          width: null,
          objects: undefined,
        },
      ),
    );
    expect(read?.areas[0]).toEqual({ id: "desk", width: 0, height: 300, objects: [] });
    const object = readLayout(
      layout([
        { name: "Notes", x: 0, y: 0, width: Number.NaN, height: -5, sized: true, layer: Infinity, locked: "yes" },
      ]),
    )?.areas[0]?.objects[0];
    expect(object).toEqual({ name: "Notes", x: 0, y: 0, width: 0, height: 0, sized: false, layer: 0, locked: false });
  });
  it("keeps a window's state only as far as it makes sense", () => {
    const read = readLayout(
      layout([
        { ...OBJECT, window: { zone: "max", minimized: true, restore: "0 0 100 100 1" } },
        { ...OBJECT, name: "Other", window: { zone: "sideways", minimized: "no", restore: 5 } },
      ]),
    );
    expect(read?.areas[0]?.objects.map((o) => o.window)).toEqual([
      { zone: "max", minimized: true, restore: "0 0 100 100 1" },
      { zone: null, minimized: false, restore: null },
    ]);
  });
});
