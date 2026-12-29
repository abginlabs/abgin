// The seeds of a pomegranate, round at one end and pointed at the other. They fall and rest as petals do.

import type { Effect } from "../air.ts";
import { petals } from "./petals.ts";

export const arils = (colors: readonly string[]): Effect =>
  petals(colors, (pen, size) => {
    pen.moveTo(0, -size);
    pen.bezierCurveTo(size * 1.5, size * 0.4, size * 0.6, size, 0, size);
    pen.bezierCurveTo(-size * 0.6, size, -size * 1.5, size * 0.4, 0, -size);
  });
