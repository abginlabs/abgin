// An edge that is poured: a cap of snow that lies along a panel and hangs over it in soft drops. The taste gives the
// colors, the style of the page gives the material: thick in Clay, clear and glossy in Jelly, thin ice in Glass, with a
// grain in Skeuo. What is wet, such as juice, lies thinner, shines and runs down in fingers (run.ts).

import { color, shadowOf, type Color, type Cover, type Look, type Shadow, type Tone } from "./cover.ts";
import { short, walk, type Point } from "./shape.ts";

export interface Material {
  /** How thick it lies, how far its drops hang next to Standard's, and how wide they are. */
  readonly thick: number;
  readonly drop: number;
  readonly wide: number;
  /** What the material does to the color on top and to the one below. */
  readonly top: Tone;
  readonly low: Tone;
  readonly shadow: Shadow;
  /** How bright the light on it is, and how clear the line around it. */
  readonly gloss?: number;
  readonly rim?: number;
  readonly grain?: true | undefined;
}

const STANDARD: Material = {
  thick: 11,
  drop: 1,
  wide: 1,
  top: [0, 1, 1],
  low: [0, 1, 1],
  shadow: [0, 1.6, 0.9, 0.34],
};
const MATERIALS: Readonly<Record<string, Material>> = {
  glass: {
    thick: 10,
    drop: 1.1,
    wide: 1.1,
    top: [0, 1, 0.9],
    low: [0.02, 1.1, 0.55],
    shadow: [0, 1.2, 1.4, 0.3],
    gloss: 0.95,
    rim: 0.9,
  },
  neumorphism: {
    thick: 12,
    drop: 0.8,
    wide: 1.8,
    top: [0, 1, 1],
    low: [0.03, 0.8, 1],
    shadow: [2.2, 3, 2.4, 0.36],
  },
  clay: {
    thick: 15,
    drop: 1.25,
    wide: 2,
    top: [0, 1, 1],
    low: [-0.05, 1.7, 1],
    shadow: [0, 3, 2.2, 0.36],
  },
  jelly: {
    thick: 14,
    drop: 1.3,
    wide: 1.6,
    top: [-0.03, 1, 0.94],
    low: [-0.1, 3, 0.8],
    shadow: [0, 2.2, 2, 0.4],
    gloss: 1,
    rim: 0.55,
  },
  skeuo: {
    thick: 13,
    drop: 1.1,
    wide: 1,
    top: [0, 1, 1],
    low: [-0.06, 0.9, 1],
    shadow: [0, 1.6, 1, 0.55],
    grain: true,
  },
};

/** A smooth curve from the first point to the last, as the rest of a path: the points between only pull at it. */
const curve = (points: readonly (readonly [number, number])[]): string => {
  const [x, y] = points.at(-1) as readonly [number, number];
  const bends = points.slice(1, -1).map(([x, y], i) => {
    const [nextX, nextY] = points[i + 2] as readonly [number, number];
    return `${short(x)} ${short(y)} ${short((x + nextX) / 2)} ${short((y + nextY) / 2)}`;
  });
  return `Q${bends.join(" ")}L${short(x)} ${short(y)}`;
};
/** A color on the way from one to the other. */
const between = (a: Color, b: Color, way: number): Color => [
  a[0] + (b[0] - a[0]) * way,
  a[1] + (b[1] - a[1]) * way,
  b[2],
];
const from = ([x, y]: readonly [number, number]): string => `${short(x)} ${short(y)}`;

/** What makes a liquid of it: see run.ts. */
export interface Liquid {
  /** How far it hangs over the edge between two fingers. */
  readonly thin: number;
  readonly material: (own: Material) => Material;
  readonly fingers: (points: readonly Point[], step: number, material: Material, look: Look) => readonly Finger[];
  /** The light on the fingers. */
  readonly light: (fingers: readonly Finger[]) => string;
}
/** One finger, from and to where it breaks the edge, and the line around it. */
export interface Finger {
  readonly from: number;
  readonly to: number;
  readonly outline: readonly [number, number][];
}

/**
 * Something poured in two colors: the one on top, and the one at the end of its drops. `floor` are the two of a hero's
 * ground, where its picture stands on something else.
 */
export function pour(top: Color, low: Color, wet?: Liquid | null, floor: readonly [Color, Color] = [top, low]): Cover {
  return (line, look) => {
    const { random, tall, ground } = look;
    const own = MATERIALS[look.material] ?? STANDARD;
    const m = wet ? wet.material(own) : own;
    const step = 4;
    const all = walk(line, step);
    // Down a steep corner nothing stays lying, so it ends a little before the line does.
    const points = ground ? all : all.slice(1, -1);
    const last = points.length - 1;
    const [light, dark] = [color(top, m.top), color(low, m.low)];
    const thick = m.thick * (0.55 + 0.4 * tall);
    const wavy = 0.15 * tall;
    /** From 0 at the ends to 1 after `far`, as round as the end of a finger. */
    const round = (i: number, far: number): number => {
      const at = ground ? 1 : Math.min(1, (Math.min(i, last - i) * step) / far);
      return Math.sqrt(at * (2 - at));
    };

    // Drops of different widths beside each other, a third of them long.
    const drops: (readonly [middle: number, half: number, deep: number])[] = [];
    for (let at = 14 + random() * 8; !wet && at < last * step - 26;) {
      const wide = (15 + random() * 24) * m.wide;
      const deep = (random() < 0.35 ? 6 + random() * 4 : 2 + random() * 4) * m.drop;
      drops.push([at + wide / 2, wide / 2, Math.min(deep, look.deep - 2)]);
      at += wide * 0.94;
    }
    const fingers = wet && !ground ? wet.fingers(points, step, m, look) : [];
    const waves = [random() * 6, random() * 6] as const;
    const above: [number, number][] = [];
    const below: [number, number][] = [];
    points.forEach(([x, y, upX, upY], i) => {
      const bump = 1 - wavy * (2 - Math.sin(i * 0.07 + waves[0]) - Math.sin(i * 0.19 + waves[1]));
      const end = round(i, 22);
      const high = thick * (0.15 + 0.85 * end * bump);
      let deep = wet?.thin ?? 1.6;
      for (const [middle, half, down] of drops) {
        const at = (i * step - middle) / half;
        if (Math.abs(at) < 1) deep = Math.max(deep, 1.6 + down * Math.sqrt(1 - at * at));
      }
      // At its end it closes in a round tip, a little above the panel.
      const hang = deep * round(i, 30) - thick * 0.15 * (1 - end);
      above.push([x + upX * high, y + upY * high]);
      const finger = fingers.find(({ from, to }) => x > from && x < to);
      if (!finger) below.push([x - upX * hang, y - upY * hang]);
      else if (!below.includes(finger.outline[0] as [number, number])) below.push(...finger.outline);
      // Straight up and straight down from the tip, so it is round and not a corner.
      if (!ground && (i === 0 || i === last)) {
        above.splice(i ? -1 : 1, 0, [x + upX * thick * 0.5, y + upY * thick * 0.5]);
        below.splice(i ? -1 : 1, 0, [x, y]);
      }
    });
    below.reverse();
    const [start, under] = [above[0], below[0]] as [[number, number], [number, number]];

    if (ground) {
      // A field of snow: bright where the light falls on it, and running out softly on whatever comes after it.
      const stops: readonly (readonly [at: number, way: number, solid: number])[] = [
        [0, 0.1, 1],
        [0.14, 0.2, 1],
        [0.4, 1, 1],
        [0.62, 1, 0.6],
        [0.82, 1, 0.22],
        [1, 1, 0],
      ];
      return (
        `<linearGradient id="s" x2="0" y2="1">${stops
          .map(
            ([at, way, solid]) =>
              `<stop offset="${String(at)}" stop-color="${color(between(...floor, way), own.top)}" stop-opacity="${String(solid)}"/>`,
          )
          .join("")}</linearGradient>` + `<path d="${ground}" fill="url(#s)"/>`
      );
    }

    let grain = "";
    if (m.grain)
      for (let i = 0; i < last * 1.6; i++) {
        const [x, y, upX, upY] = points[4 + Math.floor(random() * Math.max(1, last - 8))] as Point;
        const high = random() * thick * 0.72;
        grain += `M${short(x + upX * high)} ${short(y + upY * high)}h0`;
      }
    const shine = above.slice(5, -5).map(([x, y]): [number, number] => [x, y + thick * 0.27]);
    return (
      shadowOf(m.shadow, wet ? low[2] : 255) +
      `<linearGradient id="s" gradientUnits="userSpaceOnUse" y1="${short(-thick)}" x2="0" y2="${short((wet ? 17 : 11) * m.drop + 2)}"><stop offset=".3" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>` +
      `<path d="M${from(start)}${curve(above)}L${from(under)}${curve(below)}Z" fill="url(#s)" stroke="${color([low[0] - 0.18, low[1] + 0.02, low[2]], [0, 1, m.rim ? 0.5 : 0.35])}" stroke-width=".8" stroke-linejoin="round" filter="url(#f)"/>` +
      (grain &&
        `<path d="${grain}" fill="none" stroke="${color([low[0] - 0.08, low[1], low[2]], [0, 1, 0.7])}" stroke-width=".8" stroke-linecap="round"/>`) +
      (m.gloss && shine.length > 2
        ? `<path d="M${from(shine[0] as [number, number])}${curve(shine)}" fill="none" stroke="oklch(100% 0 0 / ${String(m.gloss)})" stroke-width="${wet ? `1.6" stroke-dasharray="64 9 6 38` : "2.2"}" stroke-linecap="round"/>`
        : "") +
      (wet?.light(fingers) ?? "")
    );
  };
}
