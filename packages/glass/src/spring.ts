// Spring solver (D-79): a damped harmonic oscillator, m x'' + c x' + k (x - target) = 0, advanced with its closed-form
// solution. A step is exact for any duration, so the result does not depend on the frame rate, a long gap cannot make
// it unstable, and the same inputs give the same motion. Pure functions and a small state object; no timers, no DOM,
// nothing runs at import time.

export interface SpringParameters {
  /** Restoring force per unit of displacement (k). */
  readonly stiffness: number;
  /** Resistance per unit of velocity (c). */
  readonly damping: number;
  readonly mass: number;
}

/** Ranges the parameters are clamped to. */
export const SPRING_LIMITS: Readonly<Record<keyof SpringParameters, readonly [number, number]>> = Object.freeze({
  stiffness: [20, 10000],
  damping: [0, 1000],
  mass: [0.05, 5],
} as const);

/** The smallest damping ratio: a spring below it would ring for too long, and without damping never stop. */
export const MIN_DAMPING_RATIO = 0.1;
/** The largest damping ratio: a spring above it would only creep toward its target. */
export const MAX_DAMPING_RATIO = 3;

/** A spring that has not come to rest by then is ended at its target, in seconds. */
export const MAX_DURATION = 10;

/**
 * Stiffness and damping of a spring with mass 1 from the design parameters of the motion tokens (DESIGN_TOKENS.md):
 * the period of the undamped oscillation in seconds and the damping ratio.
 */
export function springFromResponse(response: number, dampingRatio: number): SpringParameters {
  const w = (2 * Math.PI) / response;
  return { stiffness: w * w, damping: 2 * dampingRatio * w, mass: 1 };
}

/** The default spring: the `snappy` preset of the motion tokens (response 0.3 s, damping ratio 0.86). */
export const DEFAULT_SPRING: SpringParameters = Object.freeze(springFromResponse(0.3, 0.86));

/** Valid parameters: non-finite values take `base`, every value is clamped, and the damping ratio is 0.1 to 3. */
export function clampSpring(
  values: Partial<SpringParameters>,
  base: SpringParameters = DEFAULT_SPRING,
): SpringParameters {
  const pick = (key: keyof SpringParameters): number => {
    const v = values[key];
    const [lo, hi] = SPRING_LIMITS[key];
    return Math.min(hi, Math.max(lo, typeof v === "number" && Number.isFinite(v) ? v : base[key]));
  };
  const stiffness = pick("stiffness");
  const mass = pick("mass");
  const critical = 2 * Math.sqrt(stiffness * mass);
  const damping = Math.min(MAX_DAMPING_RATIO * critical, Math.max(MIN_DAMPING_RATIO * critical, pick("damping")));
  return { stiffness, mass, damping };
}

/**
 * Displacement and velocity after `dt` seconds, from a displacement `x` (value minus target) and velocity `v`. Exact for
 * every damping ratio; `dt` 0 or less, or a non-finite input, changes nothing.
 */
export function advance(x: number, v: number, p: SpringParameters, dt: number): readonly [number, number] {
  if (!(dt > 0) || !Number.isFinite(x) || !Number.isFinite(v) || !Number.isFinite(dt)) return [x, v];
  const w0 = Math.sqrt(p.stiffness / p.mass);
  const zeta = p.damping / (2 * Math.sqrt(p.stiffness * p.mass));
  if (Math.abs(zeta - 1) < 1e-4) {
    // Critically damped: (x + (v + w0 x) t) e^(-w0 t).
    const e = Math.exp(-w0 * dt);
    const b = v + w0 * x;
    return [(x + b * dt) * e, (v - w0 * b * dt) * e];
  }
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const e = Math.exp(-zeta * w0 * dt);
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    const b = (v + zeta * w0 * x) / wd;
    return [(x * cos + b * sin) * e, (v * cos - (zeta * w0 * b + wd * x) * sin) * e];
  }
  // Overdamped: two decaying exponentials.
  const root = w0 * Math.sqrt(zeta * zeta - 1);
  const r1 = -zeta * w0 + root;
  const r2 = -zeta * w0 - root;
  const c2 = (v - r1 * x) / (r2 - r1);
  const c1 = x - c2;
  const e1 = Math.exp(r1 * dt);
  const e2 = Math.exp(r2 * dt);
  return [c1 * e1 + c2 * e2, c1 * r1 * e1 + c2 * r2 * e2];
}

export interface SpringOptions {
  readonly value?: number;
  readonly parameters?: SpringParameters;
  /** At rest when the value is this close to the target and slower than `restSpeed` (units per second). */
  readonly restDelta?: number;
  readonly restSpeed?: number;
}

/** A value moving toward a target. Retargeting keeps its position and velocity, so motion never jumps. */
export interface Spring {
  readonly value: number;
  readonly velocity: number;
  readonly target: number;
  /** At rest on the target: `step()` does nothing. */
  readonly settled: boolean;
  /** Moves toward `target` from here; `velocity` replaces the current velocity. Non-finite values are ignored. */
  to(target: number, options?: { velocity?: number; parameters?: SpringParameters }): void;
  /** Places the value at rest on `value`. Non-finite values are ignored. */
  set(value: number): void;
  /** Ends the motion on its target. */
  finish(): void;
  /** Advances by `dt` seconds; returns whether the value changed. */
  step(dt: number): boolean;
}

export function createSpring(options: SpringOptions = {}): Spring {
  const restDelta = options.restDelta ?? 0.001;
  const restSpeed = options.restSpeed ?? restDelta * 10;
  let parameters = options.parameters ?? DEFAULT_SPRING;
  let value = options.value !== undefined && Number.isFinite(options.value) ? options.value : 0;
  let target = value;
  let velocity = 0;
  let settled = true;
  let elapsed = 0;

  const rest = (): void => {
    value = target;
    velocity = 0;
    settled = true;
    elapsed = 0;
  };
  const resting = (): boolean => Math.abs(value - target) <= restDelta && Math.abs(velocity) <= restSpeed;

  return {
    get value() {
      return value;
    },
    get velocity() {
      return velocity;
    },
    get target() {
      return target;
    },
    get settled() {
      return settled;
    },
    to(next, to = {}) {
      if (!Number.isFinite(next)) return;
      if (to.parameters) parameters = to.parameters;
      if (to.velocity !== undefined && Number.isFinite(to.velocity)) velocity = to.velocity;
      target = next;
      elapsed = 0;
      settled = false;
      if (resting()) rest();
    },
    set(next) {
      if (!Number.isFinite(next)) return;
      target = next;
      rest();
    },
    finish: rest,
    step(dt) {
      if (settled || !(dt > 0)) return false;
      const [x, v] = advance(value - target, velocity, parameters, dt);
      elapsed += dt;
      if (!Number.isFinite(x) || !Number.isFinite(v) || elapsed >= MAX_DURATION) {
        rest();
        return true;
      }
      value = target + x;
      velocity = v;
      if (resting()) rest();
      return true;
    },
  };
}
