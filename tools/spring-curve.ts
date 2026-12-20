// Prints the CSS of a spring, so a design language never writes a curve by hand: the linear() easing, how long it takes
// to settle, and the numbers behind it, for a response (the period of the undamped spring) and a damping ratio. It uses
// the spring of @abgin/core (packages/core/src/motion.ts), so a pack's CSS and its script move alike.
//
//   node tools/spring-curve.ts 600ms 1 calm
//
// prints the four tokens of a preset named `calm`, ready for the pack's [data-design] scope:
//   --ab-spring-calm-response, --ab-spring-calm-damping, --ab-spring-calm, --ab-spring-calm-duration
// A damping ratio of 1 settles without overshoot; less overshoots and rings, more creeps (up to 3).

import { advance, clampSpring, MAX_DURATION, springFromResponse } from "../packages/core/src/motion.ts";

/** Samples of the curve: the same number the build uses for the presets of @abgin/css. */
const SAMPLES = 40;
/** Settled once it stays this close to the end, as the build's presets. */
const TOLERANCE = 0.001;
/** The step of the search for the settle time, in seconds. */
const STEP = 0.0005;

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

/** A duration as `600ms`, `0.6s` or `0.6` (seconds). */
function readSeconds(text: string): number {
  const match = /^(\d*\.?\d+)(ms|s)?$/.exec(text.trim());
  if (!match) throw new Error(`"${text}" is not a duration: write 600ms, 0.6s or 0.6`);
  const value = Number(match[1]);
  return match[2] === "ms" ? value / 1000 : value;
}

export interface SpringCurve {
  readonly response: number;
  readonly damping: number;
  readonly stiffness: number;
  readonly damping_coefficient: number;
  /** Seconds until the motion stays within 0.1% of its end. */
  readonly duration: number;
  /** How far past its end the motion goes, as a fraction of the distance (0 when it doesn't overshoot). */
  readonly overshoot: number;
  readonly easing: string;
}

/** The curve of a spring with mass 1 moving from 0 to 1 from rest. */
export function springCurve(response: number, dampingRatio: number): SpringCurve {
  if (!(response > 0)) throw new Error("the response must be more than 0");
  if (!(dampingRatio > 0)) throw new Error("the damping ratio must be more than 0");
  const p = clampSpring(springFromResponse(response, dampingRatio));
  const at = (t: number): number => 1 + advance(-1, 0, p, t)[0];
  let settle = 0;
  let peak = 0;
  for (let t = 0; t <= MAX_DURATION; t += STEP) {
    const value = at(t);
    peak = Math.max(peak, value);
    if (Math.abs(1 - value) >= TOLERANCE) settle = t;
  }
  const duration = Math.ceil((settle + STEP) * 1000) / 1000;
  const points = Array.from({ length: SAMPLES + 1 }, (_, i) =>
    i === SAMPLES ? 1 : round(at((duration * i) / SAMPLES), 4),
  );
  return {
    response,
    damping: dampingRatio,
    stiffness: round(p.stiffness, 3),
    damping_coefficient: round(p.damping, 3),
    duration,
    overshoot: round(Math.max(0, peak - 1), 4),
    easing: `linear(${points.join(", ")})`,
  };
}

function main(args: readonly string[]): void {
  const [responseText, dampingText, name = "NAME"] = args;
  if (!responseText || !dampingText) {
    console.error("usage: node tools/spring-curve.ts <response, e.g. 600ms> <damping ratio, e.g. 1> [preset name]");
    process.exitCode = 1;
    return;
  }
  const curve = springCurve(readSeconds(responseText), Number(dampingText));
  console.log(
    `/* Spring "${name}": response ${String(curve.response * 1000)}ms, damping ratio ${String(curve.damping)}.`,
  );
  console.log(
    `   Stiffness ${String(curve.stiffness)}, damping ${String(curve.damping_coefficient)}, mass 1; settles in ${String(curve.duration)}s; overshoot ${String(round(curve.overshoot * 100, 2))}%. */`,
  );
  console.log(`--ab-spring-${name}-response: ${String(round(curve.response * 1000, 3))}ms;`);
  console.log(`--ab-spring-${name}-damping: ${String(curve.damping)};`);
  console.log(`--ab-spring-${name}: ${curve.easing};`);
  console.log(`--ab-spring-${name}-duration: ${String(curve.duration)}s;`);
}

if (import.meta.main) main(process.argv.slice(2));
