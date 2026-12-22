// CSS and engine motion agree (DESIGN_TOKENS.md, Motion; D-29, D-79): the `linear()` easing generated for a spring preset
// is the step response of the engine's solver with the same parameters, and the tokens glass CSS declares for a preset
// are that spring.

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { springEasing } from "../../packages/css/scripts/tokens.ts";
import { advance, DEFAULT_SPRING, springFromResponse } from "../../packages/core/src/motion.ts";

const PRESETS: readonly [string, number, number][] = [
  ["snappy", 0.3, 0.86],
  ["smooth", 0.45, 1],
  ["bouncy", 0.5, 0.7],
];

describe("spring presets in CSS and in the engine", () => {
  it("the generated easing is the solver's step response", () => {
    for (const [name, response, damping] of PRESETS) {
      const { easing, duration } = springEasing(response, damping);
      const stops = easing
        .replace(/^linear\(|\)$/g, "")
        .split(",")
        .map((s) => s.trim().split(/\s+/))
        .map(([v, at], i, all) => ({
          value: Number(v),
          at: at ? Number.parseFloat(at) / 100 : i / (all.length - 1),
        }));
      expect(stops.length, name).toBeGreaterThan(8);
      for (const stop of stops) {
        const [x] = advance(-1, 0, springFromResponse(response, damping), stop.at * duration);
        expect(Math.abs(1 + x - stop.value), `${name} at ${stop.at}`).toBeLessThan(0.004);
      }
    }
  });

  it("the preset tokens of glass CSS are the same springs", () => {
    const css = readFileSync(new URL("../../packages/styles/dist/glass/base.css", import.meta.url), "utf8");
    for (const [name, response, damping] of PRESETS) {
      const block = css.split(`[data-glass-motion="${name}"]`)[1]?.split("}")[0] ?? "";
      const p = springFromResponse(response, damping);
      expect(Number(/--ab-motion-stiffness: ([\d.]+)/.exec(block)?.[1]), name).toBeCloseTo(p.stiffness, 1);
      expect(Number(/--ab-motion-damping: ([\d.]+)/.exec(block)?.[1]), name).toBeCloseTo(p.damping, 1);
    }
    const initial = /@property --ab-motion-stiffness \{[^}]*initial-value: ([\d.]+)/.exec(css)?.[1];
    expect(Number(initial)).toBeCloseTo(DEFAULT_SPRING.stiffness, 1);
  });
});
