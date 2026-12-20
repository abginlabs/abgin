// The engine of Neumorphism: the script a page loads with the pack (the manifest's `engine`). It reads the pack's motion
// profile where the pack is in force and starts what it asks for: the light of the page follows the mouse or the tilt
// (`--ab-light-follow`). The rest of the profile (springs, press depth, squish, stretch) is CSS and needs no script.
// Development only, until the pack ships.

import { createLight, type Light, type LightFollow, type LightState } from "../shared/light.ts";

export interface EngineOptions {
  /** Follow this instead of what the profile says: `none` when the reader turned the moving light off, say. */
  readonly follow?: LightFollow;
  /** Each new position of the light, for a page that hands it on (to its frames, say). */
  readonly onLight?: (light: LightState) => void;
}

export interface Engine {
  /** What the profile asks the light to follow. A page offers a switch for the moving light only when it isn't `none`. */
  readonly profile: LightFollow;
  /** The light: tell it to follow something else, or nothing, and stop it. */
  readonly light: Light;
}

const follows = (value: string): value is LightFollow => value === "pointer" || value === "tilt" || value === "none";

/** What the motion profile of `region` asks the light to follow. */
export function profileOf(region: Element): LightFollow {
  const said = getComputedStyle(region).getPropertyValue("--ab-light-follow").trim();
  return follows(said) ? said : "none";
}

/** Starts the pack's motion for `region` (an element with `data-design="neumorphism"`). */
export function start(region: HTMLElement, options: EngineOptions = {}): Engine {
  const profile = profileOf(region);
  // One light for the whole page, wherever the pack is in force.
  const light = createLight(document.documentElement, {
    follow: options.follow ?? profile,
    ...(options.onLight ? { onChange: options.onLight } : {}),
  });
  return { profile, light };
}
