// The engine of Skeuo: the script a page loads with the pack (the manifest's `engine`). It reads the pack's motion
// profile where the pack is in force and starts what it asks for: the light of the page follows the mouse or the tilt
// (`--ab-light-follow`), so the sheen on caps and plates moves with it. The rest of the feel is CSS: keys travel 2px and
// click back on a firm spring, switches snap over past their middle, LEDs come on fast. Development only, until the pack
// ships. Click sounds would live here; not yet.

import { startLight, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../../../../packages/styles/src/shared/engine.ts";

/** Starts the pack's motion for `region` (an element with `data-design="skeuo"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  return startLight(region, options);
}
