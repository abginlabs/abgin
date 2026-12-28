// What makes a liquid of something poured (pour.ts), such as juice: it lies thinner than snow, shines, and runs down over
// the edge in fingers of different lengths.

import type { Look } from "./cover.ts";
import type { Finger, Liquid, Material } from "./pour.ts";
import { short, type Point } from "./shape.ts";

/** How far a liquid hangs over the edge between two fingers. */
const THIN = 2.6;
interface Run extends Finger {
  readonly middle: number;
  readonly half: number;
  readonly top: number;
  readonly long: number;
}
/** The fingers a liquid runs down in: straight sides, a round tip, and a soft bend where they leave the edge. */
function fingers(points: readonly Point[], step: number, { wide, drop }: Material, { random, deep }: Look): Run[] {
  const out: Run[] = [];
  for (let at = 22 + random() * 16; at < (points.length - 1) * step - 26;) {
    const half = (3.4 + random() * 2) * wide;
    const [middle, top, , up] = points[Math.round(at / step)] as Point;
    const long = Math.min((random() < 0.45 ? 11 + random() * 8 : 4.5 + random() * 5) * drop, deep - 5);
    at += half * 3.5 + 6 + random() * 24;
    // None runs down a corner, and none is shorter than it is round.
    if (up > -0.999 || long < half) continue;
    const side = (way: number): [number, number][] => [
      [middle + way * half * 1.75, top + THIN],
      [middle + way * half * 1.15, top + THIN + half * 0.15],
      [middle + way * half * 0.95, top + THIN + half * 0.7],
      ...[0, 0.35, 0.7, 1.05, 1.4].map((turn): [number, number] => [
        middle + way * half * Math.cos(turn),
        top + THIN + long - half * (1 - Math.sin(turn)),
      ]),
    ];
    const outline = [...side(-1), ...side(1).reverse()];
    out.push({ from: middle - half * 1.75, to: middle + half * 1.75, middle, half, top, long, outline });
  }
  return out;
}

export const run: Liquid = {
  thin: THIN,
  // It has its color already, so the style only makes it lighter, darker or clearer.
  material: (own) => ({
    ...own,
    thick: own.thick * 0.62,
    wide: Math.sqrt(own.wide),
    low: [own.low[0] / 2, 1, own.low[2]],
    gloss: own.gloss ?? 0.8,
    rim: own.rim ?? 0.6,
    grain: undefined,
  }),
  fingers,
  light: (all) =>
    `<path d="${(all as readonly Run[])
      .filter(({ long }) => long > 6)
      .map(
        ({ middle, half, top, long }) =>
          `M${short(middle - half * 0.35)} ${short(top + 2)}v${short(long - half * 1.3)}`,
      )
      .join("")}" stroke="oklch(100% 0 0 / 0.65)" stroke-width="1.6" stroke-linecap="round"/>`,
};
