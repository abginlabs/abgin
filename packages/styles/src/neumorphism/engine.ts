// The engine of Neumorphism (@abgin/styles/neumorphism/engine), optional: it reads the style's motion
// profile where the style is in force and starts what it asks for: the light of the page follows the mouse or the tilt
// (`--ab-light-follow`). The rest of the profile (springs, press depth, squish, stretch) is CSS and needs no script.

import { startLight, type Engine, type EngineOptions } from "../shared/engine.ts";

export { profileOf, type Engine, type EngineOptions } from "../shared/engine.ts";

/** Starts the style's motion for `region` (an element with `data-design="neumorphism"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  return startLight(region, options);
}
