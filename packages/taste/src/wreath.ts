// An edge that is bound: a wreath of leaves with the flowers of a meadow in it. The taste gives the colors, the style of
// the page gives the material: fat leaves in Clay, clear ones in Glass, wet and shiny ones in Jelly.

import { color, field, shadowOf, type Color, type Cover, type Shadow, type Tone } from "./cover.ts";
import type { Flower } from "./plant.ts";
import { short, walk, type Point } from "./shape.ts";

interface Material {
  /** From one leaf to the next, how long a leaf is and how wide next to its length. */
  readonly step: number;
  readonly leaf: number;
  readonly wide: number;
  readonly tone: Tone;
  /** How large a flower is next to Standard's, and how far apart they are. */
  readonly flower: number;
  readonly gap: number;
  readonly shadow: Shadow;
  readonly gloss?: number;
  readonly vein?: true;
}

const STANDARD: Material = {
  step: 3.4,
  leaf: 11,
  wide: 0.3,
  tone: [0, 1, 1],
  flower: 1,
  gap: 26,
  shadow: [0, 1.4, 0.8, 0.3],
};
const MATERIALS: Readonly<Record<string, Material>> = {
  glass: { ...STANDARD, tone: [0.1, 0.85, 0.78], shadow: [0, 1.2, 1.2, 0.25], gloss: 0.7 },
  neumorphism: { ...STANDARD, step: 4.4, leaf: 12, wide: 0.4, tone: [0.06, 0.7, 1], shadow: [1.8, 2.2, 1.8, 0.4] },
  clay: {
    step: 6,
    leaf: 15,
    wide: 0.52,
    tone: [0.05, 0.94, 1],
    flower: 1.35,
    gap: 32,
    shadow: [0, 2.6, 1.8, 0.42],
    gloss: 0.4,
  },
  jelly: {
    step: 5,
    leaf: 13,
    wide: 0.46,
    tone: [0.05, 1.06, 0.87],
    flower: 1.2,
    gap: 30,
    shadow: [0, 2, 1.8, 0.45],
    gloss: 0.85,
  },
  skeuo: { ...STANDARD, step: 3, tone: [-0.06, 0.8, 1], shadow: [0, 1.6, 0.9, 0.5], vein: true },
};

/** Leaves in three greens, from the ones at the back to the ones in front, with flowers of different kinds. */
export function wreath(
  greens: readonly [Color, Color, Color],
  flowers: readonly Flower[],
  floor: readonly [Color, Color],
): Cover {
  return (line, { material, tall, deep, random, ground }) => {
    const m = MATERIALS[material] ?? STANDARD;
    if (ground) return field(ground, floor, m.tone);
    const points = walk(line, m.step);
    const last = points.length - 1;
    // It gets thin at its ends, and where there is little room above it.
    const size = (i: number): number =>
      (0.6 + 0.4 * tall) * (0.5 + 0.5 * Math.min(1, (Math.min(i, last - i) * m.step) / 30));

    const leaves = ["", "", ""];
    let light = "";
    points.forEach(([x, y, upX, upY], i) => {
      const kind = Math.floor(random() * 3);
      const long = m.leaf * size(i) * (0.8 + random() * 0.4);
      // Along the line and a little out of it, to one side and the other. Below it a leaf ends before the first words.
      const out = i % 3 ? 0.35 + random() * 0.75 : -0.3 - random() * 0.3;
      const [dirX, dirY] = [
        -upY * Math.cos(out) + upX * Math.sin(out),
        Math.min(upX * Math.cos(out) + upY * Math.sin(out), (deep - 6) / long),
      ];
      const half = long * m.wide;
      const at = (along: number, side: number): string =>
        `${short(x + dirX * along - dirY * side)} ${short(y + dirY * along + dirX * side)}`;
      leaves[kind] =
        `${leaves[kind] as string}M${at(-2, 0)}Q${at(long * 0.4, half * 1.7)} ${at(long, 0)}Q${at(long * 0.4, -half * 1.7)} ${at(-2, 0)}`;
      if (m.gloss ? kind === 2 : m.vein) light += `M${at(long * 0.15, 0)}L${at(long * 0.75, 0)}`;
    });

    let bloom = "";
    let kind = Math.floor(random() * flowers.length);
    for (let i = Math.round((16 + random() * 8) / m.step); i < last - 14 / m.step;) {
      const [x, y] = points[i] as Point;
      const { petals, heart, count = 5 } = flowers[kind++ % flowers.length] as Flower;
      const r = 6.2 * m.flower * size(i) * (count < 5 ? 0.86 : 1);
      const wide = Math.min(0.62, 2.1 / count);
      const parts = Array.from(
        { length: count },
        (_, k) =>
          `<ellipse cy="-.58" rx="${short(wide * 10)}e-1" ry=".46" transform="rotate(${String(Math.round((k * 360) / count))})"${k % 2 ? ` opacity=".88"` : ""}/>`,
      );
      bloom += `<g transform="translate(${short(x)} ${short(y - r * 0.25)}) rotate(${String(Math.round(random() * 60))}) scale(${short(r)})"><g fill="${color(petals)}">${parts.join("")}</g><circle r=".32" fill="${color(heart)}"/></g>`;
      i += Math.max(1, Math.round((m.gap * (0.75 + random() * 0.5) * (0.6 + 0.4 * tall)) / m.step));
    }

    return `${shadowOf(m.shadow, 150)}<g filter="url(#f)">${leaves
      .map((d, i) => `<path d="${d}" fill="${color(greens[i] as Color, m.tone)}"/>`)
      .join("")}</g>${
      light &&
      `<path d="${light}" fill="none" stroke="${m.vein ? color(greens[0], [-0.12, 1, 0.6]) : `oklch(100% 0 0 / ${String(m.gloss)})`}" stroke-width="${m.vein ? ".5" : "1"}" stroke-linecap="round"/>`
    }<g filter="url(#f)">${bloom}</g>`;
  };
}
