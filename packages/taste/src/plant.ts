// An edge that grows: grass with small flowers. The taste gives the colors, the style of the page gives the material:
// fine blades on soil in Skeuo, soft fingers in Clay, drops of light in Jelly.

import { path, short, walk, type Point } from "./shape.ts";

/** A color as `oklch()` takes it: lightness from 0 to 1, chroma, hue. */
export type Color = readonly [lightness: number, chroma: number, hue: number];

/** How to draw along a line. */
export interface Look {
  /** The style's material, by the style's name; one it doesn't know looks like Standard's. */
  readonly material: string;
  /** How much of its full height it may take, from 0 to 1: less where something stands close above. */
  readonly tall: number;
  /** Numbers from 0 to 1, the same for the same panel. */
  readonly random: () => number;
  /** The path below the line, when it is ground to stand on and not the top of a panel. */
  readonly ground?: string;
}

/** Draws something along a line, as the inside of an SVG. */
export type Cover = (line: readonly Point[], look: Look) => string;

export interface Flower {
  readonly petals: Color;
  readonly heart: Color;
}

interface Material {
  /** From one blade to the next, how thick a blade is, and how long next to Standard's. */
  readonly step: number;
  readonly blade: number;
  readonly long: number;
  /** How deep the turf reaches over the line. */
  readonly turf: number;
  /** What the material does to the colors: added lightness, a share of the chroma, and how solid they are. */
  readonly tone: readonly [lighter: number, chroma: number, solid: number];
  readonly flower: number;
  /** The shadow: sideways, down, blur, and how strong. */
  readonly shadow: readonly [number, number, number, number];
  readonly gloss?: number;
  readonly soil?: true;
}

const STANDARD: Material = {
  step: 2.6,
  blade: 2.3,
  long: 1,
  turf: 3.4,
  tone: [0, 1, 1],
  flower: 1,
  shadow: [0, 1.4, 0.7, 0.3],
};
const MATERIALS: Readonly<Record<string, Material>> = {
  glass: {
    step: 3.4,
    blade: 2.8,
    long: 1.05,
    turf: 3.6,
    tone: [0.11, 0.82, 0.78],
    flower: 1,
    shadow: [0, 1.2, 1.2, 0.25],
    gloss: 0.7,
  },
  neumorphism: {
    step: 4.6,
    blade: 4.4,
    long: 0.86,
    turf: 4.4,
    tone: [0.07, 0.65, 1],
    flower: 1.05,
    shadow: [1.8, 2.2, 1.8, 0.4],
  },
  clay: {
    step: 7,
    blade: 7.6,
    long: 0.98,
    turf: 6,
    tone: [0.05, 0.94, 1],
    flower: 1.5,
    shadow: [0, 2.6, 1.8, 0.42],
    gloss: 0.42,
  },
  jelly: {
    step: 5.6,
    blade: 5.6,
    long: 1.04,
    turf: 5,
    tone: [0.06, 1.06, 0.87],
    flower: 1.25,
    shadow: [0, 2, 1.8, 0.45],
    gloss: 0.85,
  },
  skeuo: {
    step: 1.7,
    blade: 1.35,
    long: 1.08,
    turf: 3,
    tone: [-0.11, 0.72, 1],
    flower: 0.95,
    shadow: [0, 1.4, 0.8, 0.5],
    soil: true,
  },
};

const PETALS = [0, 72, 144, 216, 288];
const color = ([l, c, h]: Color, [lighter, chroma, solid]: Material["tone"] = [0, 1, 1]): string =>
  `oklch(${String(Math.round((l + lighter) * 1000) / 10)}% ${(c * chroma).toFixed(3)} ${String(h)}${solid < 1 ? ` / ${String(solid)}` : ""})`;

/** Grass in four greens, from the darkest, at the back, to the lightest. */
export function plant(greens: readonly [Color, Color, Color, Color], flowers: readonly Flower[]): Cover {
  return (line, look) => {
    const { random, tall, ground } = look;
    const m = MATERIALS[look.material] ?? STANDARD;
    const green = greens.map((one) => color(one, m.tone));
    const points = walk(line, m.step);
    const last = points.length - 1;
    // How far a blade is from the nearest end, 0 to 1: the grass gets shorter there, and stops growing sideways.
    const inside = (i: number): number => (ground ? 1 : Math.min(1, (Math.min(i, last - i) * m.step + 3) / 34));

    const blades = ["", "", "", ""];
    let light = "";
    for (const layer of [0, 1])
      points.forEach(([x, y, upX, upY], i) => {
        const near = inside(i);
        const long = (9 + random() * 11) * (0.34 + 0.66 * near) * (layer ? 0.8 : 1.12) * m.long * tall;
        const tipX = x + upX * long * 0.9 + (random() - 0.5) * 9 * near * tall;
        const tipY = y + upY * long - (1 - near) * 2;
        const midX = x + upX * long * 0.45;
        const midY = y + upY * long * 0.6;
        const green = layer * 2 + Math.floor(random() * 2);
        blades[green] =
          `${blades[green] as string}M${short(x)} ${short(y + 1)}Q${short(midX)} ${short(midY)} ${short(tipX)} ${short(tipY)}`;
        if (layer && m.gloss)
          light += `M${short(midX + (tipX - midX) * 0.35 - m.blade * 0.16)} ${short(midY + (tipY - midY) * 0.35)}L${short(tipX - m.blade * 0.16)} ${short(tipY + 0.6)}`;
      });

    const stroke = (d: string, paint: string, width: number): string =>
      d && `<path d="${d}" stroke="${paint}" stroke-width="${short(width)}"/>`;

    // The turf the blades stand in: a thin band over the edge of a panel, with earth under it in Skeuo.
    const under = walk(line, 2.6);
    const wave = random() * 6;
    const band = (deep: number, rough: number): string => {
      const lower = under.map(([x, y, upX, upY], i): [number, number] => {
        const ends = Math.min(1, Math.min(i, under.length - 1 - i) / 9);
        const d = (deep * (1 + 0.3 * Math.sin(i * 0.5 + wave)) + random() * rough) * ends;
        return [x - upX * d, y - upY * d];
      });
      return `M${path([...under.map(([x, y]): [number, number] => [x, y - 1]), ...lower.reverse()])}Z`;
    };
    const soil = m.soil && !ground ? `<path d="${band(5.4, 1.6)}" fill="oklch(36% .05 60)" stroke="none"/>` : "";
    const turf = `<path d="${ground ?? band(m.turf, 0.7)}" fill="${ground ? "url(#g)" : (green[1] as string)}" stroke="none"/>`;

    let bloom = "";
    const gap = 24 / m.step;
    const size = m.flower * (0.6 + 0.4 * tall);
    if (flowers.length)
      for (
        let i = Math.floor(30 / m.step + random() * gap);
        i < last - 24 / m.step;
        i += Math.floor((1 + random()) * gap * 1.7) + 3
      ) {
        const [x, y] = points[i] as Point;
        const high = (12 + random() * 6) * (m.flower > 1.2 ? 1.1 : 1) * tall;
        const one = flowers[Math.floor(random() * flowers.length)] as Flower;
        const petals = PETALS.map((turn) => `<ellipse cy="-3" rx="2.2" ry="2.9" transform="rotate(${String(turn)})"/>`);
        bloom += `<path d="M${short(x)} ${short(y)}v${short(-high)}" fill="none" stroke="${green[1] as string}" stroke-width="1.6"/><g transform="translate(${short(x)} ${short(y - high)}) scale(${short((0.85 + random() * 0.25) * size)})"><g fill="${color(one.petals)}">${petals.join("")}</g><circle r="1.7" fill="${color(one.heart)}"/></g>`;
      }

    const [sideways, down, blur, strong] = m.shadow;
    return (
      `<filter id="f" x="-5%" y="-60%" width="110%" height="260%"><feDropShadow dx="${String(sideways)}" dy="${String(down)}" stdDeviation="${String(blur)}" flood-color="oklch(30% .06 150 / ${String(strong)})"/></filter>` +
      (ground
        ? // The ground runs out below, so it ends softly on whatever comes after it.
          `<linearGradient id="g" x2="0" y2="1"><stop stop-color="${green[2] as string}"/><stop offset=".3" stop-color="${green[1] as string}"/><stop offset="1" stop-color="${green[1] as string}" stop-opacity="0"/></linearGradient>`
        : "") +
      `<g fill="none" stroke-linecap="round" filter="url(#f)">${soil}` +
      stroke(blades[0] as string, green[0] as string, m.blade) +
      stroke(blades[1] as string, green[1] as string, m.blade) +
      turf +
      stroke(blades[2] as string, green[2] as string, m.blade * 0.94) +
      stroke(blades[3] as string, green[3] as string, m.blade * 0.94) +
      stroke(light, `oklch(100% 0 0 / ${short((m.gloss ?? 0) * 0.6)})`, m.blade * 0.24) +
      `</g>${bloom}`
    );
  };
}
