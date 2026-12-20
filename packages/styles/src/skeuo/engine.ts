// The engine of Skeuo (@abgin/styles/skeuo/engine), optional. It reads the style's motion profile where the style is
// in force and starts what it asks for: the light of the page follows the mouse or the tilt
// (`--ab-light-follow`), so the sheen on caps and plates moves with it. The rest of the feel is CSS: keys travel 2px and
// click back on a firm spring, switches snap over past their middle, LEDs come on fast. Click sounds would live
// here; not yet.

import { startLight, type Engine, type EngineOptions } from "../shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../shared/engine.ts";

/** Starts the style's motion for `region` (an element with `data-design="skeuo"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  return startLight(region, options);
}
