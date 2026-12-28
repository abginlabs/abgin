// An edge that is sewn on: lace that hangs from a satin ribbon, with a small heart in every scallop. The taste gives the
// colors, the style of the page gives the material: soft felt in Clay, clear gum in Jelly, thread and stitches in Skeuo.

import { color, field, shadowOf, type Color, type Cover, type Shadow, type Tone } from "./cover.ts";
import { path, short, walk } from "./shape.ts";

interface Material {
  /** How wide a scallop is, how far it hangs next to Standard's, and how thick the ribbon is. */
  readonly wide: number;
  readonly drop: number;
  readonly ribbon: number;
  readonly lace: Tone;
  readonly satin: Tone;
  readonly shadow: Shadow;
  /** Small holes along the rim of a scallop. Thick lace has none. */
  readonly fine?: true;
  readonly gloss?: number;
  readonly stitched?: true;
}

const STANDARD: Material = {
  wide: 19,
  drop: 1,
  ribbon: 6,
  lace: [0, 1, 1],
  satin: [0, 1, 1],
  shadow: [0, 1.2, 0.8, 0.28],
  fine: true,
};
const MATERIALS: Readonly<Record<string, Material>> = {
  glass: {
    wide: 20,
    drop: 1,
    ribbon: 6.4,
    lace: [0.04, 1, 0.62],
    satin: [0.06, 1, 0.72],
    shadow: [0, 1.2, 1.2, 0.25],
    fine: true,
    gloss: 0.8,
  },
  neumorphism: {
    wide: 24,
    drop: 0.95,
    ribbon: 7,
    lace: [0.03, 0.7, 1],
    satin: [0.06, 0.8, 1],
    shadow: [2, 2.6, 2, 0.34],
  },
  clay: {
    wide: 27,
    drop: 1.2,
    ribbon: 9.5,
    lace: [0, 1.1, 1],
    satin: [0.04, 0.95, 1],
    shadow: [0, 2.8, 2, 0.4],
    gloss: 0.32,
  },
  jelly: {
    wide: 24,
    drop: 1.15,
    ribbon: 8.4,
    lace: [-0.04, 1.6, 0.84],
    satin: [0.02, 1.05, 0.88],
    shadow: [0, 2.2, 2, 0.42],
    gloss: 0.9,
  },
  skeuo: {
    wide: 17,
    drop: 1,
    ribbon: 6.4,
    lace: [0.03, 0.55, 1],
    satin: [-0.04, 0.95, 1],
    shadow: [0, 1.6, 1, 0.5],
    fine: true,
    stitched: true,
  },
};

/** A heart as a hole, `s` from its middle to its side. */
const heart = (x: number, y: number, s: number): string =>
  `M${short(x)} ${short(y + s)}c${[-s * 2.1, -s * 1.2, -s * 0.9, -s * 2.6, 0, -s * 1.5, s * 0.9, -s * 1.1, s * 2.1, s * 0.3, 0, s * 1.5].map(short).join(" ")}z`;
const hole = (x: number, y: number, r: number): string =>
  `M${short(x - r)} ${short(y)}a${short(r)} ${short(r)} 0 1 0 ${short(r * 2)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-r * 2)} 0z`;

/** Lace in one color, on a ribbon in another. `floor` are the two colors of a hero's ground. */
export function lace(thread: Color, satin: Color, floor: readonly [Color, Color]): Cover {
  return (line, { material, tall, deep, ground }) => {
    const m = MATERIALS[material] ?? STANDARD;
    if (ground) return field(ground, floor, m.lace);
    const points = walk(line, 2);
    const last = points.length - 1;
    const ribbon = m.ribbon * (0.6 + 0.4 * tall);
    // The ribbon lies on the edge, a little more above it than below, and gets thin where it goes round a corner.
    const thin = (i: number): number => Math.min(1, 0.3 + (Math.min(i, last - i) * 2) / 26);
    const strip = (up: number): [number, number][] =>
      points.map(([x, y, upX, upY], i) => [x + upX * up * thin(i), y + upY * up * thin(i)]);
    const low = -ribbon * 0.42;

    // Whole scallops only, between the corners and as wide as they come out even.
    const flat = points.filter(([, , , upY]) => upY < -0.995);
    const [from, to] = [flat[0]?.[0] ?? 0, flat.at(-1)?.[0] ?? 0];
    const y = (flat[0]?.[1] ?? 0) - low - 1;
    const hang = Math.min(m.wide * 0.52 * m.drop, deep - ribbon * 0.42 - 2);
    const many = hang < 4 ? 0 : Math.max(0, Math.round((to - from) / m.wide));
    const half = many ? (to - from) / many / 2 : 0;
    let cloth = many ? `M${short(from)} ${short(y)}` : "";
    let holes = "";
    let rim = "";
    for (let i = 0; i < many; i++) {
      const middle = from + half * (2 * i + 1);
      cloth += `a${short(half)} ${short(hang)} 0 0 0 ${short(half * 2)} 0`;
      const size = Math.min(hang * 0.24, half * 0.3) * (m.fine ? 0.92 : 1.12);
      holes += heart(middle, y + hang * 0.46, size);
      if (m.fine)
        for (const turn of [0.45, 0.98, 1.57, 2.16, 2.69])
          holes += hole(middle + Math.cos(turn) * half * 0.77, y + Math.sin(turn) * hang * 0.78, 0.62);
      rim += `M${short(middle - half)} ${short(y)}a${short(half)} ${short(hang)} 0 0 0 ${short(half * 2)} 0`;
    }
    const middle = path(strip(ribbon * 0.12));
    return (
      shadowOf(m.shadow, satin[2]) +
      `<linearGradient id="s" gradientUnits="userSpaceOnUse" y1="${short(-ribbon * 0.7)}" x2="0" y2="${short(ribbon * 0.5)}"><stop stop-color="${color([satin[0] + 0.1, satin[1] * 0.85, satin[2]], m.satin)}"/><stop offset="1" stop-color="${color([satin[0] - 0.07, satin[1], satin[2]], m.satin)}"/></linearGradient>` +
      `<g filter="url(#f)">` +
      (cloth &&
        `<path d="${cloth}Z${holes}" fill="${color(thread, m.lace)}" fill-rule="evenodd"/><path d="${rim}" fill="none" stroke="${color([thread[0] - 0.14, thread[1] + 0.05, thread[2]], m.lace)}" stroke-width="${m.fine ? "1" : "1.4"}"/>`) +
      `<path d="M${path([...strip(ribbon * 0.72), ...strip(low).reverse()])}Z" fill="url(#s)" stroke="url(#s)" stroke-linejoin="round"/></g>` +
      (m.gloss
        ? `<path d="M${path(strip(ribbon * 0.42).slice(6, -6))}" fill="none" stroke="oklch(100% 0 0 / ${String(m.gloss)})" stroke-width="${short(ribbon * 0.16)}" stroke-linecap="round"/>`
        : "") +
      (m.stitched
        ? `<path d="M${middle}" fill="none" stroke="${color(thread)}" stroke-width=".8" stroke-dasharray="3 2.4"/>`
        : "")
    );
  };
}
