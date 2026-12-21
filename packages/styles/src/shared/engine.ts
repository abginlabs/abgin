// What the engines of the styles share: reading the motion profile where a style is in force, and the
// one light of the page, which is still until a page asks it to follow something. A style's engine starts this, and adds
// what is its own.

import { createLight, type Light, type LightFollow, type LightState } from "./light.ts";

export interface EngineOptions {
  /**
   * What the light follows: `pointer` or `tilt` moves it. Without it the light does what the motion profile says
   * (`--ab-light-follow`), and that is nothing in every style: the light is still until a page asks.
   */
  readonly follow?: LightFollow;
  /** Each new position of the light, for a page that hands it on (to its frames, say). */
  readonly onLight?: (light: LightState) => void;
}

export interface Engine {
  /** What the profile asks the light to follow: `none`, unless the page set `--ab-light-follow` itself. */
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
