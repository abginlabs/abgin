// The arithmetic of Abgin Move: boxes in an area, how far a group may go before it meets a neighbor, and the nearest
// free place for a group. Pure functions on numbers, no DOM, so they can later be tested on their own.
//
// x counts from the inline start of the area (the left in left-to-right, the right in right-to-left), y from its top.

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Where objects may stand: the area's box without its padding. */
export interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** A tiny tolerance, so boxes that only touch, or meet after rounding, don't count as overlapping. */
const EPS = 0.01;

/** Whether two boxes overlap when each keeps `gap` around it (boxes exactly `gap` apart don't). */
export function overlaps(a: Box, b: Box, gap: number): boolean {
  return (
    a.x < b.x + b.w + gap - EPS &&
    b.x < a.x + a.w + gap - EPS &&
    a.y < b.y + b.h + gap - EPS &&
    b.y < a.y + a.h + gap - EPS
  );
}

export const moved = (b: Box, dx: number, dy: number): Box => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h });

/** The offset that brings every box of a group inside the bounds, as close to `dx, dy` as they allow. */
export function clampGroup(group: readonly Box[], bounds: Bounds, dx: number, dy: number): readonly [number, number] {
  if (!group.length) return [dx, dy];
  const left = Math.min(...group.map((b) => b.x));
  const top = Math.min(...group.map((b) => b.y));
  const right = Math.max(...group.map((b) => b.x + b.w));
  const bottom = Math.max(...group.map((b) => b.y + b.h));
  const fit = (d: number, lo: number, hi: number): number => (lo > hi ? lo : Math.min(hi, Math.max(lo, d)));
  return [fit(dx, bounds.x0 - left, bounds.x1 - right), fit(dy, bounds.y0 - top, bounds.y1 - bottom)];
}

/**
 * How far a group may move along one axis, from where it stands, toward `distance` (signed), before one of its boxes
 * meets a wall with `gap` between them. The whole path is checked, so a fast move never jumps through a wall. A wall the
 * group already overlaps does not stop it, so it can leave.
 */
export function sweep(
  group: readonly Box[],
  walls: readonly Box[],
  axis: "x" | "y",
  distance: number,
  gap: number,
): number {
  if (!distance) return 0;
  let allowed = distance;
  const across = axis === "x" ? "y" : "x";
  const size = axis === "x" ? "w" : "h";
  const crossSize = axis === "x" ? "h" : "w";
  for (const box of group) {
    for (const wall of walls) {
      if (overlaps(box, wall, gap)) continue;
      // Only a wall beside the path, across the axis, can be met.
      const side =
        box[across] < wall[across] + wall[crossSize] + gap - EPS &&
        wall[across] < box[across] + box[crossSize] + gap - EPS;
      if (!side) continue;
      if (distance > 0) {
        const room = wall[axis] - gap - (box[axis] + box[size]);
        if (room >= -EPS) allowed = Math.min(allowed, Math.max(0, room));
      } else {
        const room = wall[axis] + wall[size] + gap - box[axis];
        if (room <= EPS) allowed = Math.max(allowed, Math.min(0, room));
      }
    }
  }
  return allowed;
}

/**
 * Moves a group toward `dx, dy` the way a solid thing slides: first along x as far as the walls allow, then along y, so
 * it stops at a neighbor's edge and slides along it. Stays inside the bounds.
 */
export function slide(
  group: readonly Box[],
  walls: readonly Box[],
  bounds: Bounds,
  dx: number,
  dy: number,
  gap: number,
): readonly [number, number] {
  const [cx, cy] = clampGroup(group, bounds, dx, dy);
  const x = sweep(group, walls, "x", cx, gap);
  const after = group.map((b) => moved(b, x, 0));
  const y = sweep(after, walls, "y", cy, gap);
  return [x, y];
}

/** Whether the group, moved by `dx, dy`, is inside the bounds and clear of every wall. */
export function fits(
  group: readonly Box[],
  walls: readonly Box[],
  bounds: Bounds,
  dx: number,
  dy: number,
  gap: number,
): boolean {
  for (const box of group) {
    const b = moved(box, dx, dy);
    if (b.x < bounds.x0 - EPS || b.y < bounds.y0 - EPS || b.x + b.w > bounds.x1 + EPS || b.y + b.h > bounds.y1 + EPS) {
      return false;
    }
    for (const wall of walls) if (overlaps(b, wall, gap)) return false;
  }
  return true;
}

/**
 * The offset of the nearest place where the whole group fits, from where it stands, or null when there is none. The
 * nearest free place of boxes always lines up with an edge: of the bounds, of a wall (with the gap), or where the group
 * is now. So only those offsets are tried, along each axis, and every pair of them is checked.
 */
export function nearestFree(
  group: readonly Box[],
  walls: readonly Box[],
  bounds: Bounds,
  gap: number,
): readonly [number, number] | null {
  if (!group.length) return [0, 0];
  if (fits(group, walls, bounds, 0, 0, gap)) return [0, 0];
  const xs = new Set<number>([0]);
  const ys = new Set<number>([0]);
  for (const box of group) {
    xs.add(bounds.x0 - box.x);
    xs.add(bounds.x1 - box.x - box.w);
    ys.add(bounds.y0 - box.y);
    ys.add(bounds.y1 - box.y - box.h);
    for (const wall of walls) {
      xs.add(wall.x - gap - box.w - box.x);
      xs.add(wall.x + wall.w + gap - box.x);
      ys.add(wall.y - gap - box.h - box.y);
      ys.add(wall.y + wall.h + gap - box.y);
    }
  }
  const pairs: [number, number, number][] = [];
  for (const x of xs) for (const y of ys) pairs.push([x, y, x * x + y * y]);
  pairs.sort((a, b) => a[2] - b[2]);
  for (const [x, y] of pairs) if (fits(group, walls, bounds, x, y, gap)) return [x, y];
  return null;
}

/** How much of two boxes covers each other, as an area. */
export function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

const inside = (b: Box, bounds: Bounds): boolean =>
  b.x >= bounds.x0 - EPS && b.y >= bounds.y0 - EPS && b.x + b.w <= bounds.x1 + EPS && b.y + b.h <= bounds.y1 + EPS;

/**
 * Moves a group along one axis by `distance` and pushes what stands ahead of it, in a chain, only as far as needed to
 * keep `gap`. Only boxes that were ahead at the start are pushed, so a fast move never jumps over one. A box that can't
 * move (`fixed`), or the edge of the bounds, stops the whole chain: the group then goes only as far as the chain allows,
 * as in Block. Returns how far the group went and where every other box ends up.
 */
export function pushAlong(
  group: readonly Box[],
  others: readonly Box[],
  fixed: readonly boolean[],
  bounds: Bounds,
  axis: "x" | "y",
  distance: number,
  gap: number,
): { readonly distance: number; readonly others: readonly Box[] } {
  const across = axis === "x" ? "y" : "x";
  const size = axis === "x" ? "w" : "h";
  const crossSize = axis === "x" ? "h" : "w";
  const at = (b: Box, value: number): Box => (axis === "x" ? { ...b, x: value } : { ...b, y: value });
  const beside = (a: Box, b: Box): boolean =>
    a[across] < b[across] + b[crossSize] + gap - EPS && b[across] < a[across] + a[crossSize] + gap - EPS;
  /** Whether `b` stood ahead of `a` at the start, in the direction of the move. */
  const ahead = (a: Box, b: Box, forward: boolean): boolean =>
    forward ? b[axis] >= a[axis] + a[size] - EPS : b[axis] + b[size] <= a[axis] + EPS;

  const simulate = (d: number): Box[] | null => {
    const forward = d > 0;
    const movers = group.map((b) => at(b, b[axis] + d));
    if (movers.some((b) => !inside(b, bounds))) return null;
    const placed = [...others];
    const starts = [...group, ...others];
    const now = (): Box[] => [...movers, ...placed];
    // Relax until nothing changes: each box keeps its gap from every box behind it that it stood ahead of.
    for (let round = 0; round <= others.length + 1; round++) {
      let changed = false;
      const all = now();
      for (let i = 0; i < others.length; i++) {
        const start = others[i];
        let box = placed[i];
        if (!start || !box) continue;
        for (let j = 0; j < all.length; j++) {
          if (j === group.length + i) continue;
          const pusher = all[j];
          const pusherStart = starts[j];
          if (!pusher || !pusherStart || !beside(pusher, box) || !ahead(pusherStart, start, forward)) continue;
          const need = forward ? pusher[axis] + pusher[size] + gap : pusher[axis] - gap - box[size];
          if (forward ? need > box[axis] + EPS : need < box[axis] - EPS) {
            if (fixed[i]) return null;
            box = at(box, need);
            changed = true;
          }
        }
        if (box !== placed[i]) {
          if (!inside(box, bounds)) return null;
          placed[i] = box;
        }
      }
      if (!changed) return placed;
    }
    return placed;
  };

  const full = simulate(distance);
  if (full) return { distance, others: full };
  // The largest part of the move the chain allows: the room only shrinks as the move grows.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (simulate(distance * mid)) lo = mid;
    else hi = mid;
  }
  const d = distance * lo;
  return { distance: d, others: simulate(d) ?? others };
}

/** Push along x, then along y from there, as the Block rule slides. */
export function push(
  group: readonly Box[],
  others: readonly Box[],
  fixed: readonly boolean[],
  bounds: Bounds,
  dx: number,
  dy: number,
  gap: number,
): { readonly dx: number; readonly dy: number; readonly others: readonly Box[] } {
  const [cx, cy] = clampGroup(group, bounds, dx, dy);
  const alongX = pushAlong(group, others, fixed, bounds, "x", cx, gap);
  const after = group.map((b) => moved(b, alongX.distance, 0));
  const alongY = pushAlong(after, alongX.others, fixed, bounds, "y", cy, gap);
  return { dx: alongX.distance, dy: alongY.distance, others: alongY.others };
}

/** Which side of a box a grip pulls, per axis: -1 the start or top, 1 the end or bottom, 0 neither. */
export interface Grip {
  readonly x: -1 | 0 | 1;
  readonly y: -1 | 0 | 1;
}

export interface SizeLimits {
  readonly minW: number;
  readonly maxW: number;
  readonly minH: number;
  readonly maxH: number;
}

/**
 * The box a grip pulls `from` into by `dx, dy`. The opposite side stays where it is; with `fromCenter` both sides move;
 * with `keepShape` the box keeps its proportions, and a side grip grows the other way from the middle.
 */
export function pulled(
  from: Box,
  grip: Grip,
  dx: number,
  dy: number,
  limits: SizeLimits,
  options: { readonly keepShape?: boolean; readonly fromCenter?: boolean } = {},
): Box {
  const twice = options.fromCenter ? 2 : 1;
  let w = from.w + grip.x * dx * twice;
  let h = from.h + grip.y * dy * twice;
  const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));
  let centerX = Boolean(options.fromCenter);
  let centerY = Boolean(options.fromCenter);
  if (options.keepShape && from.w > 0 && from.h > 0) {
    const sw = w / from.w;
    const sh = h / from.h;
    let s = grip.x && grip.y ? (Math.abs(sw - 1) >= Math.abs(sh - 1) ? sw : sh) : grip.x ? sw : sh;
    const lo = Math.max(limits.minW / from.w, limits.minH / from.h);
    const hi = Math.min(limits.maxW / from.w, limits.maxH / from.h);
    s = clamp(s, lo, hi);
    w = from.w * s;
    h = from.h * s;
    if (!grip.x) centerX = true;
    if (!grip.y) centerY = true;
  } else {
    w = clamp(w, limits.minW, limits.maxW);
    h = clamp(h, limits.minH, limits.maxH);
  }
  const place = (start: number, size: number, next: number, side: -1 | 0 | 1, center: boolean): number =>
    center ? start + (size - next) / 2 : side === -1 ? start + size - next : start;
  return {
    x: place(from.x, from.w, w, grip.x, centerX),
    y: place(from.y, from.h, h, grip.y, centerY),
    w,
    h,
  };
}

/** Boxes in between, from `a` (at 0) to `b` (at 1): each side moves in a straight line. */
export function between(a: Box, b: Box, t: number): Box {
  const mix = (p: number, q: number): number => p + (q - p) * t;
  const x0 = mix(a.x, b.x);
  const y0 = mix(a.y, b.y);
  return { x: x0, y: y0, w: mix(a.x + a.w, b.x + b.w) - x0, h: mix(a.y + a.h, b.y + b.h) - y0 };
}

/** The largest step from `a` toward `b` (0 to 1) for which `ok` holds, when it holds at 0 and only shrinks after. */
export function furthest(a: Box, b: Box, ok: (box: Box) => boolean): Box {
  if (ok(b)) return b;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (ok(between(a, b, mid))) lo = mid;
    else hi = mid;
  }
  return between(a, b, lo);
}

/** Whether a box is inside the bounds and clear of the walls it didn't already overlap at `start`. */
export function clear(box: Box, start: Box, walls: readonly Box[], bounds: Bounds, gap: number): boolean {
  if (!inside(box, bounds)) return false;
  for (const wall of walls) if (!overlaps(start, wall, gap) && overlaps(box, wall, gap)) return false;
  return true;
}

/** A part of the room a window can take, by its name. Start and end follow the direction. */
export type Zone =
  | "max"
  | "start"
  | "end"
  | "start-top"
  | "start-bottom"
  | "end-top"
  | "end-bottom"
  | "start-third"
  | "middle-third"
  | "end-third"
  | "start-two-thirds"
  | "end-two-thirds"
  | "start-quarter"
  | "middle"
  | "end-quarter";
/**
 * A part of the room by its lines: the start, the top, the end and the bottom, from 0 to 1. "0 0 0.4 1" is the first
 * two fifths, from top to bottom.
 */
export type ZoneLines = `${number} ${number} ${number} ${number}`;
export type Share = readonly [x0: number, y0: number, x1: number, y1: number];

const T = 1 / 3;
const ZONES: Readonly<Record<Zone, Share>> = {
  max: [0, 0, 1, 1],
  start: [0, 0, 0.5, 1],
  end: [0.5, 0, 1, 1],
  "start-top": [0, 0, 0.5, 0.5],
  "start-bottom": [0, 0.5, 0.5, 1],
  "end-top": [0.5, 0, 1, 0.5],
  "end-bottom": [0.5, 0.5, 1, 1],
  "start-third": [0, 0, T, 1],
  "middle-third": [T, 0, 2 * T, 1],
  "end-third": [2 * T, 0, 1, 1],
  "start-two-thirds": [0, 0, 2 * T, 1],
  "end-two-thirds": [T, 0, 1, 1],
  "start-quarter": [0, 0, 0.25, 1],
  middle: [0.25, 0, 0.75, 1],
  "end-quarter": [0.75, 0, 1, 1],
};

/** Whether a zone has one of the names. */
export const isNamed = (zone: string): zone is Zone => Object.hasOwn(ZONES, zone);

/** The lines of a zone, from its name or written out; null when it is neither, as from a damaged layout. */
export function shareOf(zone: string | null | undefined): Share | null {
  if (!zone) return null;
  if (isNamed(zone)) return ZONES[zone];
  const [x0 = -1, y0 = -1, x1 = 0, y1 = 0, more] = zone.split(" ").map(Number);
  return x0 >= 0 && y0 >= 0 && x0 < x1 && y0 < y1 && x1 <= 1 && y1 <= 1 && more === undefined ? [x0, y0, x1, y1] : null;
}

export const linesOf = (share: Share): ZoneLines =>
  share.map((n) => String(Math.round(n * 1e4) / 1e4)).join(" ") as ZoneLines;

/** The box a share takes in a room. Between two that meet, there is the gap. */
export function shareBox([x0, y0, x1, y1]: Share, bounds: Bounds, gap: number): Box {
  const w = bounds.x1 - bounds.x0 + gap;
  const h = bounds.y1 - bounds.y0 + gap;
  return { x: bounds.x0 + x0 * w, y: bounds.y0 + y0 * h, w: (x1 - x0) * w - gap, h: (y1 - y0) * h - gap };
}

/** The share a box takes, so the other way round. */
export function boxShare(box: Box, bounds: Bounds, gap: number): Share {
  const w = bounds.x1 - bounds.x0 + gap;
  const h = bounds.y1 - bounds.y0 + gap;
  const [x, y] = [box.x - bounds.x0, box.y - bounds.y0];
  return [x / w, y / h, (x + box.w + gap) / w, (y + box.h + gap) / h];
}

/** Lines this close are one line. */
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.003;

/** Whether a share still touches every side of the room that it touched before. */
export const keepsSides = (was: Share, now: Share): boolean =>
  was.every((line, i) => !(near(line, 0) || near(line, 1)) || near(now[i] ?? 0, line));

/**
 * What the shares of a room become when one of them is pulled to `to`: a line it moves takes along all that meet there,
 * one after the other, so a tall one between two short ones keeps them all together. None gets smaller than `least`,
 * across and down. The sides of the room stay where they are.
 */
export function pullShares(
  shares: readonly Share[],
  one: number,
  to: Share,
  least: readonly [number, number],
): Share[] {
  const out = shares.map((share) => [...share] as [number, number, number, number]);
  for (const side of [0, 1, 2, 3] as const) {
    const axis = (side % 2) as 0 | 1;
    const cross = (1 - axis) as 0 | 1;
    const line = shares[one]?.[side] ?? 0;
    if (near(line, 0) || near(line, 1) || near(line, to[side])) continue;
    // Which of their lines moves, for each that comes along.
    const moved = new Map<number, 0 | 1 | 2 | 3>([[one, side]]);
    for (const [i, own] of moved) {
      const met = ((own + 2) % 4) as 0 | 1 | 2 | 3;
      const a = shares[i];
      shares.forEach((b, j) => {
        const beside = a && b[cross] < a[(cross + 2) as 2 | 3] - 0.003 && b[(cross + 2) as 2 | 3] > a[cross] + 0.003;
        if (beside && !moved.has(j) && near(b[met], line)) moved.set(j, met);
      });
    }
    let at = to[side];
    for (const [i, own] of moved) {
      const far = shares[i]?.[((own + 2) % 4) as 0 | 1 | 2 | 3] ?? 0;
      at = own < 2 ? Math.min(at, far - least[axis]) : Math.max(at, far + least[axis]);
    }
    for (const [i, own] of moved) {
      const share = out[i];
      if (share) share[own] = at;
    }
  }
  return out;
}

/** Things in the order people read them: rows from the top, a thing joining a row that has a middle below its top. */
export function readingOrder<T>(things: readonly T[], boxOf: (thing: T) => Box): T[] {
  const rows: T[][] = [];
  let middle = -Infinity;
  for (const thing of [...things].sort((a, b) => boxOf(a).y - boxOf(b).y)) {
    const { y, h } = boxOf(thing);
    const row = rows[rows.length - 1];
    if (row && y < middle) {
      row.push(thing);
      // Beside a tall one, a second short one starts a row of its own.
      middle = Math.min(middle, y + h / 2);
    } else {
      rows.push([thing]);
      middle = y + h / 2;
    }
  }
  return rows.flatMap((row) => row.sort((a, b) => boxOf(a).x - boxOf(b).x));
}

/** A tile of a grid, `cols` wide and `rows` tall, and the cell it starts in. */
export interface Cell {
  col: number;
  row: number;
  readonly cols: number;
  readonly rows: number;
}

/**
 * Puts tiles into the cells of a grid: each in turn into the first place, from the start and the top, where it fits. A
 * small one fills a hole that a wide one left, so nothing is empty that doesn't have to be. `taken` names the cells that
 * are not free.
 */
export function pack(tiles: readonly Cell[], columns: number, taken: (col: number, row: number) => boolean): void {
  const full = new Set<number>();
  const free = (col: number, row: number): boolean => !full.has(row * columns + col) && !taken(col, row);
  for (const tile of tiles) {
    const cells = (col: number, row: number): number[] =>
      Array.from(
        { length: tile.cols * tile.rows },
        (_, i) => (row + Math.floor(i / tile.cols)) * columns + col + (i % tile.cols),
      );
    for (let at = 0; ; at++) {
      const col = at % columns;
      const row = Math.floor(at / columns);
      if (col + tile.cols > columns) continue;
      const wanted = cells(col, row);
      if (!wanted.every((cell) => free(cell % columns, Math.floor(cell / columns)))) continue;
      for (const cell of wanted) full.add(cell);
      tile.col = col;
      tile.row = row;
      break;
    }
  }
}
