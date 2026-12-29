// The arithmetic of Abgin Move, on numbers alone: how a group meets its neighbors under each rule (block, settle, push;
// swap and overlap are choices of the area, tried in tests/browser/move-*.e2e.ts), what happens when there is no room
// or an object is bigger than its area, how a grip pulls a box, and where a window's zones are.

import { describe, expect, it } from "vitest";
import {
  boxShare,
  keepsSides,
  linesOf,
  pullShares,
  shareBox,
  shareOf,
  clampGroup,
  clear,
  fits,
  nearestFree,
  overlapArea,
  overlaps,
  pack,
  pulled,
  push,
  readingOrder,
  slide,
  sweep,
  type Bounds,
  type Box,
  type Cell,
} from "../src/geometry.ts";

const ROOM: Bounds = { x0: 0, y0: 0, x1: 400, y1: 300 };
const GAP = 8;
const box = (x: number, y: number, w = 100, h = 50): Box => ({ x, y, w, h });
const NO_LIMITS = { minW: 0, maxW: Infinity, minH: 0, maxH: Infinity };

describe("overlaps", () => {
  it("counts boxes closer than the gap as meeting, and boxes exactly the gap apart as not", () => {
    expect(overlaps(box(0, 0), box(107, 0), GAP)).toBe(true);
    expect(overlaps(box(0, 0), box(108, 0), GAP)).toBe(false);
    expect(overlaps(box(0, 0), box(100, 0), 0)).toBe(false);
  });
  it("measures how much two boxes cover each other", () => {
    expect(overlapArea(box(0, 0), box(50, 25))).toBe(50 * 25);
    expect(overlapArea(box(0, 0), box(200, 0))).toBe(0);
  });
});

describe("block", () => {
  it("stops a group at a neighbor's edge, with the gap between them", () => {
    expect(sweep([box(0, 0)], [box(200, 0)], "x", 300, GAP)).toBe(92);
    expect(sweep([box(200, 0)], [box(0, 0)], "x", -300, GAP)).toBe(-92);
  });
  it("never jumps through a wall, however fast the move", () => {
    expect(sweep([box(0, 0)], [box(150, 0, 10, 50)], "x", 10_000, GAP)).toBe(42);
  });
  it("lets a group leave a wall it already overlaps", () => {
    expect(sweep([box(0, 0)], [box(50, 0)], "x", 100, GAP)).toBe(100);
  });
  it("ignores a wall that is not beside the path", () => {
    expect(sweep([box(0, 0)], [box(200, 100)], "x", 250, GAP)).toBe(250);
  });
  it("slides along a neighbor: stopped across, free along it", () => {
    const [dx, dy] = slide([box(0, 0)], [box(200, 0)], ROOM, 300, 100, GAP);
    expect(dx).toBe(92);
    expect(dy).toBe(100);
  });
  it("keeps a group inside the area", () => {
    expect(slide([box(0, 0)], [], ROOM, 1000, -50, GAP)).toEqual([300, 0]);
  });
});

describe("settle", () => {
  it("leaves a group that fits where it is", () => {
    expect(nearestFree([box(0, 0)], [box(200, 0)], ROOM, GAP)).toEqual([0, 0]);
  });
  it("moves a group that lands on another to the nearest free place", () => {
    const wall = box(200, 0, 100, 250);
    const free = nearestFree([box(150, 0)], [wall], ROOM, GAP);
    expect(free).toEqual([-58, 0]);
    expect(fits([box(150, 0)], [wall], ROOM, ...(free as [number, number]), GAP)).toBe(true);
  });
  it("finds a place for the whole group together", () => {
    const group = [box(0, 0), box(0, 58)];
    const free = nearestFree(group, [box(0, 0, 100, 100)], ROOM, GAP);
    expect(free).not.toBeNull();
    const [dx, dy] = free as [number, number];
    expect(fits(group, [box(0, 0, 100, 100)], ROOM, dx, dy, GAP)).toBe(true);
    expect(Math.hypot(dx, dy)).toBe(108);
  });
});

describe("push", () => {
  it("pushes what stands ahead, in a chain, only as far as the gap needs", () => {
    const others = [box(110, 0), box(220, 0)];
    const result = push([box(0, 0)], others, [false, false], ROOM, 50, 0, GAP);
    expect(result.dx).toBe(50);
    expect(result.others.map((b) => b.x)).toEqual([158, 266]);
  });
  it("leaves what is not in the way", () => {
    const result = push([box(0, 0)], [box(0, 200)], [false], ROOM, 50, 0, GAP);
    expect(result.others).toEqual([box(0, 200)]);
  });
  it("stops the whole chain at a locked object, as Block does", () => {
    // 2 px to spare between each pair: the first goes 2 to meet the locked one, the group 2 more to meet the first.
    const result = push([box(0, 0)], [box(110, 0), box(220, 0)], [false, true], ROOM, 50, 0, GAP);
    expect(result.dx).toBeCloseTo(4, 1);
    expect(result.others[1]).toEqual(box(220, 0));
  });
  it("stops the chain at the edge of the area: no room is no room", () => {
    const result = push([box(0, 0)], [box(110, 0), box(220, 0)], [false, false], ROOM, 200, 0, GAP);
    // The last one goes 80 to the edge, and 2 px to spare before each of the other two.
    expect(result.dx).toBeCloseTo(84, 1);
    expect(Math.max(...result.others.map((b) => b.x + b.w))).toBeLessThanOrEqual(ROOM.x1 + 0.01);
  });
});

describe("no room", () => {
  it("finds no free place in a full area", () => {
    const walls = [box(0, 0, 400, 300)];
    expect(nearestFree([box(10, 10)], walls, ROOM, GAP)).toBeNull();
  });
  it("finds no place for an object bigger than the area", () => {
    expect(nearestFree([box(0, 0, 500, 50)], [], ROOM, GAP)).toBeNull();
  });
  it("keeps an object bigger than the area at its start, never past it", () => {
    expect(clampGroup([box(30, 0, 500, 50)], ROOM, 40, 0)).toEqual([-30, 0]);
    expect(clampGroup([box(30, 0, 500, 50)], ROOM, -80, 0)).toEqual([-30, 0]);
  });
  it("calls a place outside the area not clear", () => {
    expect(clear(box(350, 0), box(0, 0), [], ROOM, GAP)).toBe(false);
    expect(clear(box(250, 0), box(0, 0), [], ROOM, GAP)).toBe(true);
  });
});

describe("tiles", () => {
  const read = (boxes: Record<string, Box>): string =>
    readingOrder(Object.keys(boxes), (name) => boxes[name] ?? box(0, 0)).join("");
  it("are read in rows, each from the start", () => {
    expect(read({ d: box(0, 60), b: box(60, 8), a: box(0, 0), c: box(120, 0) })).toBe("abcd");
  });
  it("beside a tall one, a second short one is in a row of its own", () => {
    expect(read({ c: box(60, 60), b: box(60, 0), a: box(0, 0, 50, 110), d: box(0, 120) })).toBe("abcd");
  });
  it("fill the cells, and a small one takes the hole a wide one leaves", () => {
    const tile = (cols: number, rows = 1): Cell => ({ cols, rows, col: 0, row: 0 });
    const tiles = [tile(2), tile(2), tile(1), tile(1, 2)];
    pack(tiles, 3, (col, row) => col === 0 && row === 2);
    expect(tiles.map((t) => [t.col, t.row])).toEqual([
      [0, 0],
      [0, 1],
      [2, 0],
      [2, 1],
    ]);
  });
});

describe("resize", () => {
  const from = box(100, 100, 100, 50);
  it("pulls one side and keeps the other where it is", () => {
    expect(pulled(from, { x: 1, y: 0 }, 20, 0, NO_LIMITS)).toEqual(box(100, 100, 120, 50));
    expect(pulled(from, { x: -1, y: -1 }, -20, -10, NO_LIMITS)).toEqual(box(80, 90, 120, 60));
  });
  it("grows from the middle with Alt", () => {
    expect(pulled(from, { x: 1, y: 0 }, 20, 0, NO_LIMITS, { fromCenter: true })).toEqual(box(80, 100, 140, 50));
  });
  it("keeps the shape with Shift", () => {
    const next = pulled(from, { x: 1, y: 1 }, 100, 0, NO_LIMITS, { keepShape: true });
    expect(next.w / next.h).toBe(2);
    expect(next).toEqual(box(100, 100, 200, 100));
  });
  it("stays within the smallest and largest size", () => {
    const limits = { minW: 60, maxW: 150, minH: 40, maxH: 80 };
    expect(pulled(from, { x: 1, y: 1 }, -500, 500, limits)).toEqual(box(100, 100, 60, 80));
    expect(pulled(from, { x: -1, y: 0 }, -500, 0, limits)).toEqual(box(50, 100, 150, 50));
  });
});

describe("window zones", () => {
  const at = (zone: string): Box => shareBox(shareOf(zone) ?? [0, 0, 0, 0], ROOM, GAP);
  it("fill a part of the room, with the gap between two that meet", () => {
    expect(at("max")).toEqual(box(0, 0, 400, 300));
    expect(at("start")).toEqual(box(0, 0, 196, 300));
    expect(at("end")).toEqual(box(204, 0, 196, 300));
    expect(at("end-bottom")).toEqual(box(204, 154, 196, 146));
    expect(at("0 0 0.25 1")).toEqual(box(0, 0, 94, 300));
    expect(at("end-third").x - (at("middle-third").x + at("middle-third").w)).toBeCloseTo(GAP);
    expect(at("start-two-thirds").w + GAP + at("end-third").w).toBeCloseTo(400);
  });
  it("are the same read back from a box, and nothing when they are damaged", () => {
    expect(linesOf(boxShare(at("middle"), ROOM, GAP))).toBe("0.25 0 0.75 1");
    for (const bad of ["", "toString", "0 0 1", "0.5 0 0.2 1", "0 0 2 1", "a b c d"]) expect(shareOf(bad)).toBeNull();
  });
  it("move every window at a pulled edge, and none under the least size", () => {
    const shares = ["start", "end-top", "end-bottom"].map((zone) => shareOf(zone) ?? ([0, 0, 1, 1] as const));
    const lines = (one: number, to: readonly [number, number, number, number]): string[] =>
      pullShares(shares, one, to, [0.2, 0.2]).map(linesOf);
    expect(lines(1, [0.4, 0, 1, 0.5])).toEqual(["0 0 0.4 1", "0.4 0 1 0.5", "0.4 0.5 1 1"]);
    expect(lines(1, [0.5, 0, 1, 0.7])).toEqual(["0 0 0.5 1", "0.5 0 1 0.7", "0.5 0.7 1 1"]);
    expect(lines(0, [0, 0, 0.95, 1])[2]).toBe("0.8 0.5 1 1");
    expect(keepsSides([0, 0, 0.5, 1], [0, 0, 0.7, 1])).toBe(true);
    expect(keepsSides([0, 0, 0.5, 1], [0, 0.1, 0.5, 1])).toBe(false);
  });
});
