// What the engines of the languages in progress share: reading the motion profile where a pack is in force, and the
// one light of the page that follows what the profile asks. A pack's engine.ts starts this, and adds what is its own.
// Development only, until the packs ship.

import { createLight, type Light, type LightFollow, type LightState } from "./light.ts";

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

/** Starts the light the profile of `region` asks for: one light for the whole page, wherever the pack is in force. */
export function startLight(region: HTMLElement, options: EngineOptions = {}): Engine {
  const profile = profileOf(region);
  const light = createLight(document.documentElement, {
    follow: options.follow ?? profile,
    ...(options.onLight ? { onChange: options.onLight } : {}),
  });
  return { profile, light };
}
