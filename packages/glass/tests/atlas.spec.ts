// Placement of layers in the drawing buffer, and the resolution of still images (D-83).
import { describe, expect, it } from "vitest";
import { ATLAS_SIDE, packAtlas, textureLevel, type AtlasBatch, type AtlasItem } from "../src/atlas.ts";

function check(items: readonly AtlasItem[], batches: readonly AtlasBatch[]): void {
  const seen = batches.flatMap((b) => b.places.map((p) => p.index)).sort((a, b) => a - b);
  expect(seen).toEqual(items.map((_, i) => i));
  for (const batch of batches) {
    const boxes = batch.places.map((p) => {
      const { width, height } = items[p.index] as AtlasItem;
      return { x0: p.x, y0: p.y, x1: p.x + width, y1: p.y + height };
    });
    for (const [i, a] of boxes.entries()) {
      expect(a.x0).toBeGreaterThanOrEqual(0);
      expect(a.y0).toBeGreaterThanOrEqual(0);
      expect(a.x1).toBeLessThanOrEqual(batch.width);
      expect(a.y1).toBeLessThanOrEqual(batch.height);
      for (const b of boxes.slice(i + 1))
        expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0).toBe(true);
    }
    if (batch.places.length > 1) {
      expect(batch.width).toBeLessThanOrEqual(ATLAS_SIDE);
      expect(batch.height).toBeLessThanOrEqual(ATLAS_SIDE);
    }
  }
}

describe("packAtlas", () => {
  it("places one item at the origin, as large as it is", () => {
    expect(packAtlas([{ width: 300, height: 40 }])).toEqual([
      { width: 300, height: 40, places: [{ index: 0, x: 0, y: 0 }] },
    ]);
    expect(packAtlas([])).toEqual([]);
  });

  it("never overlaps items, and places every item once", () => {
    let seed = 7;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 200; round++) {
      const items = Array.from({ length: 1 + Math.floor(random() * 60) }, () => ({
        width: 1 + Math.floor(random() ** 3 * 2600),
        height: 1 + Math.floor(random() ** 3 * 2600),
      }));
      check(items, packAtlas(items));
    }
  });

  it("puts ordinary controls into one batch without wasting the buffer", () => {
    const items = Array.from({ length: 32 }, () => ({ width: 240, height: 96 }));
    const batches = packAtlas(items);
    check(items, batches);
    expect(batches).toHaveLength(1);
    const [batch] = batches as [AtlasBatch];
    expect(batch.width * batch.height).toBeLessThan(32 * 240 * 96 * 1.4);
  });

  it("stacks wide items", () => {
    const items = Array.from({ length: 3 }, () => ({ width: 1600, height: 200 }));
    const batches = packAtlas(items);
    check(items, batches);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({ width: 1600, height: 600 });
  });

  it("splits what does not fit, and gives a larger item its own batch", () => {
    const items = [
      { width: 3000, height: 100 },
      { width: 1500, height: 1500 },
      { width: 1500, height: 1500 },
      { width: 100, height: 3000 },
    ];
    const batches = packAtlas(items);
    check(items, batches);
    expect(batches).toHaveLength(4);
  });
});

describe("textureLevel", () => {
  it("keeps at least 1.25 texels per device pixel", () => {
    for (let density = 0.1; density < 40; density += 0.1) {
      const level = textureLevel(density);
      if (level > 0) expect(density / 2 ** level).toBeGreaterThanOrEqual(1.25);
      expect(density / 2 ** (level + 1)).toBeLessThan(1.25);
    }
  });

  it("uploads images at their own resolution unless they are much larger than shown", () => {
    expect([1, 2, 2.49].map(textureLevel)).toEqual([0, 0, 0]);
    expect([2.5, 3.33, 5, 10].map(textureLevel)).toEqual([1, 1, 2, 3]);
  });

  it("ignores values that are no density", () => {
    expect([0, -3, Number.NaN, Infinity].map(textureLevel)).toEqual([0, 0, 0, 0]);
  });
});
