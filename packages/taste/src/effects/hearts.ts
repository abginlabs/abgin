// Paper hearts, which fall and rest as petals do.

import type { Effect } from "../air.ts";
import { petals } from "./petals.ts";

export const hearts = (colors: readonly string[]): Effect =>
  petals(colors, (pen, size) => {
    pen.moveTo(0, size);
    pen.bezierCurveTo(-size * 2, -size * 0.2, -size * 0.9, -size * 1.7, 0, -size * 0.5);
    pen.bezierCurveTo(size * 0.9, -size * 1.7, size * 2, -size * 0.2, 0, size);
  });
