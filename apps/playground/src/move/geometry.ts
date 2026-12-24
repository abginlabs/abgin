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
