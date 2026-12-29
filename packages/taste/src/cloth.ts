// An edge that is laid over: the hem of a woven cloth, with a row of diamonds between two borders and tassels below it.
// The taste gives the color of the cloth and of its thread, the style of the page gives the material: felt in Clay, clear
// gum in Jelly, cloth with a weave you can see in Skeuo.

import { color, field, shadowOf, type Color, type Cover, type Shadow, type Tone } from "./cover.ts";
import { path, short, walk } from "./shape.ts";

interface Material {
  /** How wide the hem is, how far apart its diamonds are, how far a tassel hangs and how thick it is. */
  readonly hem: number;
  readonly apart: number;
  readonly drop: number;
  readonly tassel: number;
  readonly cloth: Tone;
  readonly thread: Tone;
  readonly shadow: Shadow;
  /** Single threads between the tassels. */
  readonly fringe?: true;
  readonly gloss?: number;
  readonly woven?: true;
}

const STANDARD: Material = {
  hem: 10,
  apart: 14,
  drop: 11,
  tassel: 2.2,
  cloth: [0, 1, 1],
  thread: [0, 1, 1],
  shadow: [0, 1.2, 0.8, 0.3],
  fringe: true,
};
const MATERIALS: Readonly<Record<string, Material>> = {
  glass: { ...STANDARD, cloth: [0.05, 1, 0.68], thread: [0.03, 1, 0.9], shadow: [0, 1.2, 1.2, 0.26], gloss: 0.7 },
  neumorphism: {
    ...STANDARD,
    apart: 18,
    tassel: 2.6,
    cloth: [0.05, 0.85, 1],
    thread: [0.02, 0.8, 1],
    shadow: [2, 2.6, 2, 0.34],
  },
  clay: {
    hem: 12,
    apart: 22,
    drop: 13,
    tassel: 4,
    cloth: [0.05, 0.95, 1],
    thread: [0.02, 0.9, 1],
    shadow: [0, 2.8, 2, 0.4],
    gloss: 0.3,
  },
  jelly: {
    hem: 11,
    apart: 20,
    drop: 12,
    tassel: 3.6,
    cloth: [0.03, 1.05, 0.86],
    thread: [0, 1.05, 0.92],
    shadow: [0, 2.2, 2, 0.42],
    gloss: 0.85,
  },
  skeuo: { ...STANDARD, cloth: [-0.02, 0.9, 1], thread: [-0.02, 0.85, 1], shadow: [0, 1.8, 1, 0.5], woven: true },
};

/** A cloth in one color, woven with a thread in another. `floor` are the two colors of a hero's ground. */
export function cloth(fabric: Color, thread: Color, floor: readonly [Color, Color]): Cover {
  return (line, { material, tall, deep, ground }) => {
    const m = MATERIALS[material] ?? STANDARD;
    if (ground) return field(ground, floor, m.cloth);
    const points = walk(line, 2);
    const last = points.length - 1;
    const hem = m.hem * (0.5 + 0.5 * tall);
    // It lies on the edge, half above it and half below, and gets thin where it goes round a corner.
    const thin = (i: number): number => Math.min(1, 0.3 + (Math.min(i, last - i) * 2) / 26);
    const strip = (up: number): [number, number][] =>
      points.map(([x, y, upX, upY], i) => [x + upX * up * thin(i), y + upY * up * thin(i)]);
    const top = strip(hem * 0.55);
    const low = strip(-hem * 0.45);

    // Tassels and diamonds take turns on the straight part, as far apart as they come out even.
    const flat = points.filter(([, , , upY]) => upY < -0.995);
    const [from, to] = [flat[0]?.[0] ?? 0, flat.at(-1)?.[0] ?? 0];
    const y = (flat[0]?.[1] ?? 0) + hem * 0.45;
    const hang = Math.min(m.drop * (0.5 + 0.5 * tall), deep - hem * 0.45 - 2);
    const many = Math.max(1, Math.round((to - from) / m.apart));
    const step = (to - from) / many;
    const [d, t] = [hem * 0.24, m.tassel];
    let diamonds = "";
    let tassels = "";
    let knots = "";
    let fringe = "";
    for (let i = 0; i <= many; i++) {
      const x = from + step * i;
      if (i < many)
        diamonds += `M${short(x + step / 2 - d * 1.5)} ${short(y - hem / 2)}l${short(d * 1.5)} ${short(-d)} ${short(d * 1.5)} ${short(d)} ${short(-d * 1.5)} ${short(d)}z`;
      if (hang < 4) continue;
      const long = hang - t * 1.2;
      tassels += `M${short(x)} ${short(y + t)}q${short(t)} ${short(long * 0.3)} ${short(t)} ${short(long)}q${short(-t)} ${short(t * 0.5)} ${short(-t * 2)} 0q0 ${short(-long * 0.7)} ${short(t)} ${short(-long)}z`;
      knots += `M${short(x)} ${short(y + t * 0.7)}h0`;
      if (m.fringe && i < many)
        for (let k = 1; k < 5; k++) fringe += `M${short(x + (step * k) / 5)} ${short(y)}v${short(hang * 0.42)}`;
    }
    const [gold, deepGold] = [color(thread, m.thread), color([thread[0] - 0.16, thread[1], thread[2]], m.thread)];
    const stroke = (d: string, paint: string, width: number, more = ""): string =>
      `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${short(width)}" stroke-linecap="round"${more}/>`;
    return (
      shadowOf(m.shadow, fabric[2]) +
      `<linearGradient id="s" gradientUnits="userSpaceOnUse" y1="${short(-hem * 0.6)}" x2="0" y2="${short(hem * 0.5)}"><stop stop-color="${color([fabric[0] + 0.08, fabric[1], fabric[2]], m.cloth)}"/><stop offset="1" stop-color="${color([fabric[0] - 0.08, fabric[1] * 0.9, fabric[2]], m.cloth)}"/></linearGradient>` +
      `<g filter="url(#f)">` +
      (fringe && stroke(fringe, deepGold, 0.9)) +
      (tassels && `<path d="${tassels}" fill="${color(fabric, m.cloth)}"/>` + stroke(knots, gold, t * 1.5)) +
      `<path d="M${path([...top, ...low.reverse()])}Z" fill="url(#s)" stroke="url(#s)" stroke-linejoin="round"/></g>` +
      stroke(`M${path(strip(hem * 0.4))}M${path(strip(-hem * 0.32))}`, gold, 1) +
      `<path d="${diamonds}" fill="${gold}"/>` +
      (m.gloss
        ? stroke(`M${path(strip(hem * 0.2).slice(6, -6))}`, `oklch(100% 0 0 / ${String(m.gloss)})`, hem * 0.1)
        : "") +
      (m.woven
        ? stroke(
            `M${path(strip(hem * 0.05))}`,
            "oklch(20% .05 20 / .2)",
            hem * 0.9,
            ` stroke-dasharray=".7 1.3" style="stroke-linecap:butt"`,
          )
        : "")
    );
  };
}
