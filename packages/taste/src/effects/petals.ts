// Petals of blossom: they turn as they fall, and some come to rest on the edge of a panel for a moment.

import { between, oneOf, type Effect } from "../air.ts";

interface Petal {
  x: number;
  y: number;
  readonly size: number;
  readonly color: string;
  readonly drift: number;
  readonly fall: number;
  readonly spin: number;
  turn: number;
  /** What a throw still gives it, sideways and up, in pixels a second. */
  aside: number;
  lift: number;
  /** Seconds it still lies on a panel. */
  rest: number;
}

/** What a petal is, `size` from its middle to its tip. */
type Shape = (pen: CanvasRenderingContext2D, size: number) => void;
const leaf: Shape = (pen, size) => {
  pen.moveTo(0, -size);
  pen.quadraticCurveTo(size, -size * 0.2, 0, size);
  pen.quadraticCurveTo(-size, -size * 0.2, 0, -size);
};

export function petals(colors: readonly string[], shape: Shape = leaf): Effect<Petal> {
  const petal = (x: number, y: number): Petal => ({
    x,
    y,
    size: between(5, 9),
    color: oneOf(colors),
    drift: between(20, 60),
    fall: between(40, 78),
    spin: between(1, 3),
    turn: between(0, 6),
    aside: 0,
    lift: 0,
    rest: 0,
  });
  return {
    many: 34,
    born: ({ width, height }, anywhere) =>
      petal(between(-160, width), anywhere ? between(-0.4 * height, height) : between(-80, -10)),
    thrown: (x, y, { width }) => ({
      ...petal(x, y),
      drift: between(-20, 20),
      spin: between(2, 6),
      aside: (x / width - 0.5) * 320 + between(-60, 60),
      lift: between(260, 620),
    }),
    draw(petal, pen, { width, height, ledges }, seconds) {
      if (petal.rest > 0) {
        petal.rest -= seconds;
        if (petal.rest <= 0) return false;
      } else {
        const from = petal.y;
        const slower = Math.exp(-2.6 * seconds);
        petal.turn += petal.spin * seconds;
        petal.x += (petal.drift + petal.aside + Math.sin(petal.turn) * 18) * seconds;
        petal.y += (petal.fall - petal.lift) * seconds;
        petal.aside *= slower;
        petal.lift *= slower;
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
      shape(pen, size);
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
