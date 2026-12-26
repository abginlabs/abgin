// Petals of blossom: they turn as they fall, and some come to rest on the edge of a panel for a moment.

import type { Effect } from "./air.ts";

interface Petal {
  x: number;
  y: number;
  readonly size: number;
  readonly color: string;
  readonly drift: number;
  readonly fall: number;
  readonly spin: number;
  turn: number;
  /** Seconds it still lies on a panel. */
  rest: number;
}

const between = (low: number, high: number): number => low + (high - low) * Math.random();

export function petals(colors: readonly string[]): Effect<Petal> {
  return {
    many: 34,
    born: ({ width, height }, anywhere) => ({
      x: between(-160, width),
      y: anywhere ? between(-0.4 * height, height) : between(-80, -10),
      size: between(5, 9),
      color: colors[Math.floor(Math.random() * colors.length)] ?? "currentColor",
      drift: between(20, 60),
      fall: between(40, 78),
      spin: between(1, 3),
      turn: between(0, 6),
      rest: 0,
    }),
    draw(petal, pen, { width, height, ledges }, seconds) {
      if (petal.rest > 0) {
        petal.rest -= seconds;
        if (petal.rest <= 0) return false;
      } else {
        const from = petal.y;
        petal.turn += petal.spin * seconds;
        petal.x += (petal.drift + Math.sin(petal.turn) * 18) * seconds;
        petal.y += petal.fall * seconds;
        const ledge = ledges.find(
          ([start, end, top]) => from <= top && petal.y > top && petal.x > start && petal.x < end,
        );
        if (ledge) {
          petal.rest = between(3, 6);
          petal.y = ledge[2] - between(3, 14);
        }
      }
      const { size, rest, turn } = petal;
      pen.save();
      pen.globalAlpha = rest ? Math.min(1, rest) : 0.96;
      pen.translate(petal.x, petal.y);
      pen.rotate(rest ? 1.3 : turn * 0.7);
      pen.scale(1, rest ? 0.7 : 0.35 + 0.65 * Math.abs(Math.cos(turn)));
      pen.beginPath();
      pen.moveTo(0, -size);
      pen.quadraticCurveTo(size, -size * 0.2, 0, size);
      pen.quadraticCurveTo(-size, -size * 0.2, 0, -size);
      pen.fillStyle = petal.color;
      pen.fill();
      pen.lineWidth = 0.7;
      pen.strokeStyle = "oklch(66% .13 2 / .5)";
      pen.stroke();
      pen.restore();
      return petal.y < height + 30 && petal.x < width + 60;
    },
  };
}
