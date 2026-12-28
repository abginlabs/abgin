// Slices of a fruit that tumble down with a few leaves and drops. A slice or a leaf that meets the top of a panel lies
// there for a moment, a drop is gone. Thrown up they are a splash: mostly drops.

import { between, oneOf, type Effect } from "../air.ts";

interface Bit {
  x: number;
  y: number;
  readonly kind: "slice" | "leaf" | "drop";
  readonly size: number;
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

/** The colors of the peel, of the skin below it, of the flesh and of the leaves. */
export function slices([peel = "", skin = "", flesh = "", leaves = ""]: readonly string[]): Effect<Bit> {
  const bit = (x: number, y: number, kind: Bit["kind"]): Bit => ({
    x,
    y,
    kind,
    size: kind === "drop" ? between(2.5, 5) : between(8, 13),
    drift: kind === "drop" ? 0 : between(-14, 26),
    fall: kind === "drop" ? between(170, 260) : between(58, 104),
    spin: between(0.8, 2.2) * oneOf([-1, 1]),
    turn: between(0, 6),
    aside: 0,
    lift: 0,
    rest: 0,
  });
  return {
    many: 30,
    born: ({ width, height }, anywhere) =>
      bit(
        between(-20, width + 20),
        anywhere ? between(-0.4 * height, height) : between(-80, -16),
        oneOf(["slice", "slice", "slice", "leaf", "leaf", "drop"]),
      ),
    thrown: (x, y, { width }) => ({
      ...bit(x, y, oneOf(["drop", "drop", "drop", "slice", "leaf"])),
      aside: (x / width - 0.5) * 320 + between(-70, 70),
      lift: between(320, 720),
    }),
    draw(bit, pen, { width, height, ledges }, seconds) {
      const { kind, size } = bit;
      if (bit.rest > 0) {
        bit.rest -= seconds;
        if (bit.rest <= 0) return false;
      } else {
        const from = bit.y;
        const slower = Math.exp(-2.6 * seconds);
        bit.turn += bit.spin * seconds;
        bit.x += (bit.drift + bit.aside + (kind === "leaf" ? Math.sin(bit.turn * 1.4) * 34 : 0)) * seconds;
        bit.y += (bit.fall - bit.lift) * seconds;
        bit.aside *= slower;
        bit.lift *= slower;
        const ledge = ledges.find(([start, end, top]) => from <= top && bit.y > top && bit.x > start && bit.x < end);
        if (ledge) {
          if (kind === "drop") return false;
          bit.rest = between(2, 4);
          bit.y = ledge[2] - size * 0.4;
        }
      }
      const { rest, turn } = bit;
      const disc = (color: string, far: number): void => {
        pen.beginPath();
        pen.arc(0, 0, far, 0, 7);
        pen.fillStyle = color;
        pen.fill();
      };
      pen.save();
      pen.globalAlpha = rest ? Math.min(1, rest) : 1;
      pen.translate(bit.x, bit.y);
      if (kind === "drop") {
        pen.beginPath();
        pen.moveTo(0, -size * 2);
        pen.quadraticCurveTo(size * 1.3, 0, 0, size);
        pen.quadraticCurveTo(-size * 1.3, 0, 0, -size * 2);
        pen.fillStyle = flesh;
        pen.fill();
      } else {
        // It tumbles: seen from the side it is narrow, and lying it is flat.
        if (!rest) pen.rotate(turn * 0.5);
        pen.scale(1, rest ? 0.36 : 0.3 + 0.7 * Math.abs(Math.cos(turn)));
        if (kind === "leaf") {
          pen.beginPath();
          pen.moveTo(-size, 0);
          pen.quadraticCurveTo(0, -size * 0.9, size, 0);
          pen.quadraticCurveTo(0, size * 0.9, -size, 0);
          pen.fillStyle = leaves;
          pen.fill();
        } else {
          pen.rotate(turn);
          disc(peel, size);
          disc(skin, size * 0.84);
          pen.beginPath();
          for (let part = 0; part < 6.2; part += 1.047) {
            pen.moveTo(Math.cos(part) * size * 0.14, Math.sin(part) * size * 0.14);
            pen.arc(0, 0, size * 0.72, part - 0.41, part + 0.41);
          }
          pen.fillStyle = flesh;
          pen.fill();
        }
      }
      pen.restore();
      return bit.y < height + 30 && bit.x > -80 && bit.x < width + 80;
    },
  };
}
