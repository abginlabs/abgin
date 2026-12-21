// The engine of Skeuo (@abgin/styles/skeuo/engine), optional: it moves the light of the page with the
// mouse or the tilt, when a page asks for it (`follow`), so the sheen on caps and plates moves too. Without that it does
// nothing. The feel of the style is CSS: keys travel 2px and click back on a firm spring, switches snap over past their
// middle, LEDs come on fast. Click sounds would live here; not yet.

import { startLight, type Engine, type EngineOptions } from "../shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../shared/engine.ts";

/** Starts the style's motion for `region` (an element with `data-design="skeuo"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  return startLight(region, options);
}
