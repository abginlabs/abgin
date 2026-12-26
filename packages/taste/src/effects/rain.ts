// Rain: thin lines that come down at a slant, and a small splash where one meets the top of a panel or the foot of the
// screen.

import { between, oneOf, type Effect } from "../air.ts";

interface Drop {
  x: number;
  y: number;
  /** How near it is, 0 to 1: a near drop is longer, faster and clearer. */
  readonly near: number;
  readonly light: string;
  readonly dark: string;
  /** Where it ends when no panel is in its way: at the foot of the screen, a little further back when it is far. */
  readonly end: number;
  /** Seconds since it burst, or less than zero while it falls. */
  splash: number;
}

/** How far a drop goes sideways for each step down. */
const SLANT = 0.16;
const SPLASH = 0.32;
/** The droplets of a splash: how far each one flies sideways and up. */
const DROPLETS = [
  [-9, 7],
  [-3, 11],
  [4, 10],
  [10, 6],
] as const;

export function rain(light: readonly string[], dark: readonly string[]): Effect<Drop> {
  return {
    many: 170,
    born: ({ width, height }, anywhere) => {
      const near = Math.random();
      return {
        x: between(-height * SLANT, width),
        y: anywhere ? between(-height, height * 0.9) : between(-0.5 * height, -20),
        near,
        light: oneOf(light),
        dark: oneOf(dark),
        end: height - between(2, 26) * (1.2 - near),
        splash: -1,
      };
    },
    draw(drop, pen, { dark: night, ledges }, seconds) {
      const { near } = drop;
      pen.save();
      pen.strokeStyle = pen.fillStyle = night ? drop.dark : drop.light;
      pen.lineCap = "round";
      if (drop.splash >= 0) {
        drop.splash += seconds;
        const at = Math.min(1, drop.splash / SPLASH);
        pen.globalAlpha = (1 - at) * (0.5 + near * 0.5);
        // Up and down again, with a flat ring that opens below them.
        for (const [aside, up] of DROPLETS) {
          pen.beginPath();
          pen.arc(drop.x + aside * at, drop.y - up * 4 * at * (1 - at), 0.7 + near * 0.5, 0, 7);
          pen.fill();
        }
        pen.lineWidth = 0.8;
        pen.beginPath();
        pen.ellipse(drop.x, drop.y, 2 + 9 * at, 0.6 + 1.8 * at, 0, 0, 7);
        pen.stroke();
        pen.restore();
        return at < 1;
      }
      const from = drop.y;
      const step = (620 + near * 460) * seconds;
      drop.x += step * SLANT;
      drop.y += step;
      const long = 12 + near * 16;
      pen.globalAlpha = 0.4 + near * 0.55;
      pen.lineWidth = 0.9 + near * 0.8;
      pen.beginPath();
      pen.moveTo(drop.x - long * SLANT, drop.y - long);
      pen.lineTo(drop.x, drop.y);
      pen.stroke();
      pen.restore();
      // The near half of the rain falls on the panels; the other half falls behind them.
      const ledge =
        near > 0.5 && ledges.find(([start, end, top]) => from <= top && drop.y > top && drop.x > start && drop.x < end);
      if (ledge) drop.y = ledge[2] - 1;
      else if (drop.y > drop.end) drop.y = drop.end;
      else return true;
      drop.splash = 0;
      return true;
    },
  };
}
