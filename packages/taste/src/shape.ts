// The lines a taste draws along: the top of a panel with its corners, and the ground at the foot of a hero. Plain
// geometry, in units of a sixteenth of a rem, with no page and no pictures.

/** A place on a line, and the direction that leads up and away from it. */
export type Point = readonly [x: number, y: number, upX: number, upY: number];

/** How far down a corner something still lies before it would slide off, in radians from straight up. */
const STEEP = 0.98;

/**
 * How square a corner is, from the browser's `corner-top-left-shape`: 2 is a circle, 4 the squircle of Clay, 1 a cut.
 * A browser that doesn't know the property draws circles.
 */
export function cornerPower(shape: string): number {
  const own = /^superellipse\((-?[\d.]+|infinity)\)$/.exec(shape)?.[1];
  if (own) return 2 ** Math.min(6, Math.max(0, own === "infinity" ? 6 : Number(own)));
  return { squircle: 4, bevel: 1, square: 64 }[shape] ?? 2;
}

/** The top of a panel from one corner to the other, as far down each corner as something would stay lying there. */
export function edgeLine(width: number, radius: number, power: number): Point[] {
  const corner: Point[] = [];
  for (let i = 0; i <= 60; i++) {
    const angle = (i / 60) * (Math.PI / 2);
    const x = Math.sin(angle) ** (2 / power);
    const y = Math.cos(angle) ** (2 / power);
    const upX = x ** (power - 1);
    const upY = y ** (power - 1);
    if (Math.atan2(upX, upY) > STEEP) break;
    const length = Math.hypot(upX, upY) || 1;
    corner.push([x * radius, radius - y * radius, upX / length, -upY / length]);
  }
  return [
    ...corner.map(([x, y, upX, upY]): Point => [radius - x, y, -upX, upY]).reverse(),
    ...corner.map(([x, y, upX, upY]): Point => [width - radius + x, y, upX, upY]),
  ];
}

/** How high a hill is at `at` of its way, 0 to 1. It is flat on top, and falls over `end` of its way on both sides. */
export const hillAt = (at: number, end: number): number => 1 - (1 - Math.min(1, at / end, (1 - at) / end)) ** 4;

/** A low hill, `high` on top. */
export function hillLine(width: number, high: number, end: number): Point[] {
  const steps = Math.max(24, Math.round(width / 12));
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const at = i / steps;
    const fall = 1 - Math.min(1, at / end, (1 - at) / end);
    const slope = ((4 * high) / (end * width)) * fall ** 3 * Math.sign(at - 0.5);
    const length = Math.hypot(slope, 1);
    return [at * width, -high * hillAt(at, end), slope / length, -1 / length];
  });
}

/** The same line as points `step` apart. */
export function walk(line: readonly Point[], step: number): Point[] {
  const out: Point[] = [];
  let rest = 0;
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1] as Point;
    const to = line[i] as Point;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    for (; rest <= length; rest += step) {
      const t = length ? rest / length : 0;
      const at = (k: 0 | 1 | 2 | 3): number => from[k] + (to[k] - from[k]) * t;
      out.push([at(0), at(1), at(2), at(3)]);
    }
    rest -= length;
  }
  return out;
}

/** A number as short as a drawing needs it. */
export const short = (value: number): string => String(Math.round(value * 10) / 10);

/** Points as the inside of a path. */
export const path = (points: readonly (readonly [number, number])[]): string =>
  points.map(([x, y]) => `${short(x)} ${short(y)}`).join("L");

/** Random numbers that are the same every time for the same seed, so a panel keeps its grass when it is drawn again. */
export function seeded(seed: number): () => number {
  let state = (seed % 2147483646) + 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
