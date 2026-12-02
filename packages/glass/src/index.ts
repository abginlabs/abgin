// @abgin/glass: the optional glass engine (ARCHITECTURE.md section 6.3). Applications normally use
// `@abgin/glass/loader`, which imports this entry only when a glass surface above `lite` needs it. Importing this
// module has no side effects: nothing runs until `startGlass()` (or the loader) starts a controller. GPU contexts
// are created only by a backend (`@abgin/glass/webgl`) when a surface first needs one.

export { createEngine, startGlass, type Engine, type EngineOptions } from "./engine.ts";
/** The optical parameter table (tokens, defaults, ranges) for tools and debug pages; pages set the CSS tokens. */
export { DEFAULT_OPTICS, OPTICAL_PARAMETERS, type OpticalParameterSpec } from "./optics.ts";
/** The motion parameter table (D-79), for the same use. */
export { MOTION_TOKENS, type MotionTokenSpec } from "./motion-config.ts";
export type * from "./types.ts";
