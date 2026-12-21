// The engine of Neumorphism (@abgin/styles/neumorphism/engine), optional: it moves the light
// of the page with the mouse or the tilt, when a page asks for it (`follow`). Without that it does nothing. The motion of
// the style (springs, press depth, squish, stretch) is CSS and needs no script.

import { startLight, type Engine, type EngineOptions } from "../shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../shared/engine.ts";

/** Starts the style's motion for `region` (an element with `data-design="neumorphism"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  return startLight(region, options);
}
