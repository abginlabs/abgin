// The engine of Neumorphism: the script a page loads with the pack (the manifest's `engine`). It reads the pack's motion
// profile where the pack is in force and starts what it asks for: the light of the page follows the mouse or the tilt
// (`--ab-light-follow`). The rest of the profile (springs, press depth, squish, stretch) is CSS and needs no script.
// Development only, until the pack ships.

import { startLight, type LightFollow, type LightState } from "../shared/light.ts";

export interface EngineOptions {
  /** Follow this instead of what the profile says: `tilt` once the reader has allowed it, say. */
  readonly follow?: LightFollow;
  /** Each new position of the light, for a page that hands it on (to its frames, say). */
  readonly onLight?: (light: LightState) => void;
}

const follows = (value: string): value is LightFollow => value === "pointer" || value === "tilt" || value === "none";

/** Starts the pack's motion for `region` (an element with `data-design="neumorphism"`). Returns a function that stops it. */
export function start(region: HTMLElement, options: EngineOptions = {}): () => void {
  const said = getComputedStyle(region).getPropertyValue("--ab-light-follow").trim();
  const follow = options.follow ?? (follows(said) ? said : "none");
  // One light for the whole page, wherever the pack is in force.
  return startLight(document.documentElement, {
    follow,
    ...(options.onLight ? { onChange: options.onLight } : {}),
  });
}
