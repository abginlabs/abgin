// What the edges of a taste have in common: what grows along a panel (plant.ts) and what is poured over it (pour.ts).

import type { Point } from "./shape.ts";

/** A color as `oklch()` takes it: lightness from 0 to 1, chroma, hue. */
export type Color = readonly [lightness: number, chroma: number, hue: number];

/** How to draw along a line. */
export interface Look {
  /** The style's material, by the style's name; one it doesn't know looks like Standard's. */
  readonly material: string;
  /** How much of its full height it may take, from 0 to 1: less where something stands close above. */
  readonly tall: number;
  /** How far down it may hang over the panel, where the first words of the panel begin. */
  readonly deep: number;
  /** Numbers from 0 to 1, the same for the same panel. */
  readonly random: () => number;
  /** The path below the line, when it is ground to stand on and not the top of a panel. */
  readonly ground?: string;
}

/** Draws something along a line, as the inside of an SVG. */
export type Cover = (line: readonly Point[], look: Look) => string;

/** What a material does to a color: added lightness, a share of the chroma, and how solid it is. */
export type Tone = readonly [lighter: number, chroma: number, solid: number];

export const color = ([l, c, h]: Color, [lighter, chroma, solid]: Tone = [0, 1, 1]): string =>
  `oklch(${String(Math.round(Math.min(1, l + lighter) * 1000) / 10)}% ${(c * chroma).toFixed(3)} ${String(h)}${solid < 1 ? ` / ${String(solid)}` : ""})`;

/** A shadow as the filter `f`: sideways, down, how soft and how strong, in the hue of what throws it. */
export type Shadow = readonly [sideways: number, down: number, blur: number, strong: number];

export const shadowOf = ([sideways, down, blur, strong]: Shadow, hue: number): string =>
  `<filter id="f" x="-5%" y="-60%" width="110%" height="260%"><feDropShadow dx="${String(sideways)}" dy="${String(down)}" stdDeviation="${String(blur)}" flood-color="oklch(30% .06 ${String(hue)} / ${String(strong)})"/></filter>`;

/** Open ground in two colors: bright where the light falls on it, and running out softly on whatever comes after it. */
export function field(ground: string, [near, far]: readonly [Color, Color], tone: Tone): string {
  const stops: readonly (readonly [at: number, way: number, solid: number])[] = [
    [0, 0.1, 1],
    [0.14, 0.2, 1],
    [0.4, 1, 1],
    [0.62, 1, 0.6],
    [0.82, 1, 0.22],
    [1, 1, 0],
  ];
  const between = (way: number): Color => [
    near[0] + (far[0] - near[0]) * way,
    near[1] + (far[1] - near[1]) * way,
    far[2],
  ];
  return (
    `<linearGradient id="s" x2="0" y2="1">${stops
      .map(
        ([at, way, solid]) =>
          `<stop offset="${String(at)}" stop-color="${color(between(way), tone)}" stop-opacity="${String(solid)}"/>`,
      )
      .join("")}</linearGradient>` + `<path d="${ground}" fill="url(#s)"/>`
  );
}
