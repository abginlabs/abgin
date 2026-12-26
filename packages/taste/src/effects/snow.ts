// Snow: small flakes far away and large ones near, a few of them crystals. They sway as they come down, and a flake that
// meets the top of a panel lies there for a moment and melts.

import { between, oneOf, type Effect } from "../air.ts";

interface Flake {
  x: number;
  y: number;
  /** How near it is, 0 to 1: a near flake is larger, faster and clearer. */
  readonly near: number;
  readonly size: number;
  readonly crystal: boolean;
  readonly light: string;
  readonly dark: string;
  readonly sway: number;
  readonly spin: number;
  time: number;
  aside: number;
  lift: number;
  /** Seconds until it has melted on a panel. */
  rest: number;
}

const ARMS = [0, 1, 2, 3, 4, 5];

/** Snow in some colors for a light page, where white would not show, and some for a dark one. */
export function snow(light: readonly string[], dark: readonly string[]): Effect<Flake> {
  const flake = (x: number, y: number): Flake => {
    const near = Math.random() ** 1.6;
    const crystal = near > 0.45 && Math.random() < 0.5;
    return {
      x,
      y,
      near,
      size: crystal ? between(5, 8) : 1.3 + near * 3.4,
      crystal,
      light: oneOf(light),
      dark: oneOf(dark),
      sway: between(8, 26),
      spin: between(-0.7, 0.7),
      time: between(0, 6),
      aside: 0,
      lift: 0,
      rest: 0,
    };
  };
  return {
    many: 110,
    born: ({ width, height }, anywhere) =>
      flake(between(-60, width + 20), anywhere ? between(-0.3 * height, height) : between(-60, -8)),
    thrown: (x, y, { width }) => ({
      ...flake(x, y),
      near: 0.8,
      aside: (x / width - 0.5) * 300 + between(-60, 60),
      lift: between(240, 600),
    }),
    draw(flake, pen, { width, height, dark: night, ledges }, seconds) {
      const { near, size, crystal } = flake;
      if (flake.rest > 0) {
        flake.rest -= seconds;
        if (flake.rest <= 0) return false;
      } else {
        const from = flake.y;
        const slower = Math.exp(-2.6 * seconds);
        flake.time += seconds;
        flake.x += (10 + near * 14 + flake.aside + Math.sin(flake.time * 1.3) * flake.sway) * seconds;
        flake.y += (38 + near * 62 - flake.lift) * seconds;
        flake.aside *= slower;
        flake.lift *= slower;
        const ledge = near > 0.3 && ledges.find((one) => from <= one[2] && flake.y > one[2] && lies(flake.x, one));
        if (ledge) {
          flake.rest = between(1.5, 4);
          flake.y = ledge[2] - size * 0.5;
        }
      }
      pen.save();
      pen.globalAlpha = (0.5 + near * 0.5) * (flake.rest ? Math.min(1, flake.rest) : 1);
      pen.translate(flake.x, flake.y);
      pen.fillStyle = pen.strokeStyle = night ? flake.dark : flake.light;
      pen.beginPath();
      if (crystal) {
        pen.rotate(flake.time * flake.spin);
        for (const arm of ARMS) {
          const [x, y] = [Math.cos((arm * Math.PI) / 3), Math.sin((arm * Math.PI) / 3)];
          pen.moveTo(0, 0);
          pen.lineTo(x * size, y * size);
          // Two twigs on each arm.
          for (const side of [-1, 1]) {
            pen.moveTo(x * size * 0.55, y * size * 0.55);
            pen.lineTo(x * size * 0.82 - y * side * size * 0.24, y * size * 0.82 + x * side * size * 0.24);
          }
        }
        pen.lineWidth = 1.1;
        pen.lineCap = "round";
        pen.stroke();
      } else {
        pen.arc(0, 0, size, 0, 7);
        pen.fill();
      }
      pen.restore();
      return flake.y < height + 12 && flake.x < width + 40;
    },
  };
}

const lies = (x: number, [start, end]: readonly [number, number, number]): boolean => x > start && x < end;
