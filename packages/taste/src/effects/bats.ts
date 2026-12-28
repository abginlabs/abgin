// Bats: they come from both sides, beat their wings and are gone at the other side.

import { between, oneOf, type Effect } from "../air.ts";

interface Bat {
  x: number;
  y: number;
  readonly size: number;
  readonly pick: number;
  /** How fast it flies, and to which side. */
  readonly speed: number;
  time: number;
  /** What a throw still gives it upward, in pixels a second. */
  lift: number;
}

/** One half of a bat, from its head to its tail: the points where the outline bends and where it has a corner. */
const HALF = [
  [0.06, -0.28, 0.12, -0.36],
  [0.16, -0.24, 0.18, -0.16],
  [0.38, -0.4, 0.6, -0.36],
  [0.86, -0.34, 1, -0.06],
  [0.82, -0.14, 0.7, 0.1],
  [0.52, -0.06, 0.38, 0.16],
  [0.22, 0.04, 0, 0.32],
] as const;

export function bats(light: readonly string[], dark: readonly string[]): Effect<Bat> {
  const bat = (x: number, y: number, side: number): Bat => ({
    x,
    y,
    size: between(12, 26),
    pick: Math.random(),
    speed: side * between(90, 190),
    time: between(0, 6),
    lift: 0,
  });
  return {
    many: 16,
    born({ width, height }, anywhere) {
      const side = oneOf([-1, 1]);
      const x = anywhere ? between(0, width) : width / 2 - side * (width / 2 + between(30, 120));
      return bat(x, between(0.04, 0.8) * height, side);
    },
    thrown: (x, y) => ({ ...bat(x, y, oneOf([-1, 1])), size: between(8, 16), lift: between(160, 420) }),
    draw(bat, pen, { width, dark: night }, seconds) {
      const { size, speed } = bat;
      bat.time += seconds;
      bat.lift *= 1 - seconds;
      bat.x += speed * seconds;
      bat.y += (Math.sin(bat.time * 2.3) * 42 - 14 - bat.lift) * seconds;
      const colors = night ? dark : light;
      const beat = Math.sin(bat.time * (260 / size + 6));
      pen.save();
      pen.translate(bat.x, bat.y);
      pen.fillStyle = colors[Math.floor(bat.pick * colors.length)] as string;
      pen.beginPath();
      for (const side of [-1, 1]) {
        pen.moveTo(0, -0.18 * size);
        // The tips go up and down with each beat, the body stays.
        for (const [bendX, bendY, x, y] of HALF)
          pen.quadraticCurveTo(
            side * bendX * size,
            (bendY - beat * bendX * 0.4) * size,
            side * x * size,
            (y - beat * x * 0.4) * size,
          );
      }
      pen.fill();
      pen.restore();
      return Math.abs(bat.x - width / 2) < width / 2 + 130;
    },
  };
}
