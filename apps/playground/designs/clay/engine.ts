// The engine of Clay: the script a page loads with the pack (the manifest's `engine`). It starts the light the motion
// profile asks for, and adds Clay's own motion, from the pieces the soft languages share (designs/shared):
// - a knob you drag stretches along the drag with its speed and springs back round (shared/stretch.ts);
// - a count in a badge bounces when its number changes (shared/counts.ts).
// Development only, until the pack ships.

import { motionScale } from "@abgin/core/motion";
import { watchCounts } from "../../../../packages/styles/src/shared/counts.ts";
import { once, playOnce } from "../../../../packages/styles/src/shared/dom.ts";
import { startLight, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";
import { watchDrags } from "../../../../packages/styles/src/shared/stretch.ts";

export { profileOf, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";

/** A count that changed bounces: it grows past its size and settles, on about the bouncy spring's time. */
function bounce(badge: HTMLElement): void {
  const scale = motionScale(badge);
  if (!(scale > 0)) return;
  const seconds = Number.parseFloat(getComputedStyle(badge).getPropertyValue("--ab-spring-bouncy-duration")) || 0.6;
  playOnce(
    badge,
    "cl-count",
    { scale: ["1", `${1 + 0.3 * scale}`, `${1 - 0.06 * scale}`, "1"], offset: [0, 0.3, 0.65, 1] },
    { duration: seconds * 1000 * scale, easing: "ease-out" },
  );
}

/** Watches a document's knobs and badges, wherever Clay is in force in it. Watching twice changes nothing. */
export function watch(doc: Document): void {
  once(doc, "clay", () => {
    watchCounts(doc, "clay", bounce);
    // Clay stretches two fifths longer at most: it is stiffer than jelly.
    watchDrags(doc, "clay", { most: 0.4 });
  });
}

/** Starts the pack's motion for `region` (an element with `data-design="clay"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  watch(region.ownerDocument);
  return startLight(region, options);
}
