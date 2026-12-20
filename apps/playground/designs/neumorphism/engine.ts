// The engine of Neumorphism: the script a page loads with the pack (the manifest's `engine`). It reads the pack's motion
// profile where the pack is in force and starts what it asks for: the light of the page follows the mouse or the tilt
// (`--ab-light-follow`). The rest of the profile (springs, press depth, squish, stretch) is CSS and needs no script.
// Development only, until the pack ships.

import { startLight, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";

/** Starts the pack's motion for `region` (an element with `data-design="neumorphism"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  return startLight(region, options);
}
