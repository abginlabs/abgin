// Adaptive quality (D-84): the policy alone, with samples and times chosen by the test.
import { describe, expect, it } from "vitest";
import { createGovernor, GOVERNOR, type FrameSample, type Governor } from "../src/governor.ts";

const FRAME = 1000 / 60;
/** Frames that complete a window at 60 frames per second, whatever the rounding. */
const WINDOW = Math.ceil(GOVERNOR.window / FRAME) + 1;
const all = (): boolean => true;
const noEconomy = (level: string): boolean => level !== "economy";

/** Feeds `n` frames with the same cost; returns the time of the last one. */
function feed(g: Governor, from: number, n: number, frame: Partial<FrameSample> & { interval?: number }): number {
  let time = from;
  for (let i = 0; i < n; i++) {
    time += frame.interval ?? FRAME;
    g.sample({ time, cpu: 1, consecutive: true, backlog: 0, ...frame });
  }
  return time;
}
const HEAVY = { cpu: FRAME * 0.8 };

/** Overloaded frames until the level changes; returns the time of the change. */
function overload(g: Governor, from: number, frame: Partial<FrameSample> & { interval?: number } = HEAVY): number {
  const { changes } = g;
  let time = from;
  for (let i = 0; i < 1000 && g.changes === changes; i++) time = feed(g, time, 1, frame);
  expect(g.changes).toBe(changes + 1);
  return time;
}

describe("adaptive quality governor", () => {
  it("starts at balanced and stays there under ordinary load", () => {
    const g = createGovernor(all);
    expect(g.level).toBe("balanced");
    feed(g, 0, 2000, { cpu: FRAME * 0.4 });
    expect([g.level, g.changes, g.reason, g.raiseAt]).toEqual(["balanced", 0, "initial", null]);
  });

  it("lowers the level after two overloaded windows, not after one", () => {
    const g = createGovernor(all);
    // The first frame only sets the time.
    const t = feed(g, 0, 1 + WINDOW, HEAVY);
    expect(g.level).toBe("balanced");
    feed(g, t, WINDOW, HEAVY);
    expect([g.level, g.reason, g.changes]).toEqual(["economy", "cpu", 1]);
  });

  it("needs overloaded windows in a row", () => {
    const g = createGovernor(all);
    let t = feed(g, 0, 1, HEAVY);
    for (let i = 0; i < 20; i++) {
      t = feed(g, t, WINDOW, HEAVY);
      t = feed(g, t, 3 * WINDOW, { cpu: 2 });
    }
    expect(g.changes).toBe(0);
  });

  it("skips economy where it would draw as many pixels, and ends at lite", () => {
    const g = createGovernor(noEconomy);
    const t = overload(g, 0);
    expect(g.level).toBe("lite");
    feed(g, t, 10 * WINDOW, HEAVY);
    expect([g.level, g.changes]).toEqual(["lite", 1]);
  });

  it("goes down one level at a time", () => {
    const g = createGovernor(all);
    const t = overload(g, 0);
    expect(g.level).toBe("economy");
    overload(g, t);
    expect(g.level).toBe("lite");
  });

  it("does not take late frames for load: the page or the display may be slow", () => {
    const g = createGovernor(all);
    feed(g, 0, 1000, { interval: 1000 / 30, cpu: FRAME * 0.45 });
    expect(g.changes).toBe(0);
    // Slower still, with the engine taking a small part of the time between frames.
    feed(g, 100_000, 1000, { interval: 100, cpu: FRAME * 1.5 });
    expect(g.changes).toBe(0);
    // Late, and half of the budget in the engine.
    overload(g, 300_000, { interval: 1000 / 30, cpu: FRAME * 0.55 });
    expect(g.level).toBe("economy");
    // Very late because of the engine.
    overload(g, 400_000, { interval: 100, cpu: 60 });
    expect(g.level).toBe("lite");
  });

  it("frames at the source's own rate are not late", () => {
    const g = createGovernor(all);
    feed(g, 0, 1000, { interval: 40, cpu: FRAME * 0.55, consecutive: false });
    feed(g, 100_000, 1000, { interval: 50, cpu: FRAME, consecutive: false });
    expect(g.changes).toBe(0);
  });

  it("takes about a second of sustained overload at any rate, and a handful of frames at least", () => {
    for (const interval of [1000 / 120, FRAME, 1000 / 30, 100]) {
      const g = createGovernor(all);
      let t = 0;
      while (g.changes === 0 && t < 20_000) t = feed(g, t, 1, { interval, cpu: Math.max(14, interval * 0.8) });
      expect(t, String(interval)).toBeGreaterThanOrEqual(2 * GOVERNOR.window);
      expect(t, String(interval)).toBeLessThanOrEqual(1400);
    }
    // Four frames per second are separate frames, not an animation.
    const g = createGovernor(all);
    feed(g, 0, 100, { interval: 251, cpu: 200 });
    expect(g.changes).toBe(0);
  });

  it("counts a GPU that falls behind", () => {
    const g = createGovernor(all);
    feed(g, 0, 400, { backlog: GOVERNOR.backlog - 1 });
    expect(g.changes).toBe(0);
    overload(g, 60_000, { backlog: GOVERNOR.backlog });
    expect([g.level, g.reason]).toEqual(["economy", "gpu"]);
  });

  it("starts again after a pause, so separate short animations never add up", () => {
    const g = createGovernor(all);
    let t = 0;
    for (let i = 0; i < 50; i++) t = feed(g, t + 1000, WINDOW + 10, HEAVY);
    expect(g.changes).toBe(0);
  });

  it("ignores frames without elapsed time", () => {
    const g = createGovernor(all);
    for (let i = 0; i < 200; i++) g.sample({ time: 5, cpu: 100, consecutive: true, backlog: 9 });
    expect(g.changes).toBe(0);
  });

  it("raises a lowered level after the cooldown, once", () => {
    const g = createGovernor(noEconomy);
    const t = overload(g, 0);
    expect(g.raiseAt).toBe(t + GOVERNOR.cooldown);
    expect(g.raise(t + GOVERNOR.cooldown - 1)).toBe(false);
    expect(g.raise(t + GOVERNOR.cooldown)).toBe(true);
    expect([g.level, g.reason, g.raiseAt]).toEqual(["balanced", "recovery", null]);
    expect(g.raise(t + GOVERNOR.cooldown * 2)).toBe(false);
  });

  it("raises one level at a time", () => {
    const g = createGovernor(all);
    const t = overload(g, overload(g, 0));
    expect(g.level).toBe("lite");
    expect(g.raise(t + GOVERNOR.cooldown)).toBe(true);
    expect(g.level).toBe("economy");
    expect(g.raiseAt).toBe(t + 2 * GOVERNOR.cooldown);
    expect(g.raise(t + 2 * GOVERNOR.cooldown)).toBe(true);
    expect(g.level).toBe("balanced");
  });

  it("waits longer each time raising fails, up to the bound, so a permanent overload does not oscillate", () => {
    const g = createGovernor(noEconomy);
    let t = overload(g, 0);
    const waits: number[] = [];
    const end = t + 30 * 60_000;
    while (t < end) {
      const at = g.raiseAt ?? Number.NaN;
      waits.push(Math.round(at - t));
      expect(g.raise(at)).toBe(true);
      t = overload(g, at);
      expect(g.level).toBe("lite");
    }
    expect(waits.slice(0, 7)).toEqual([10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000]);
    // Half an hour of permanent overload: a handful of attempts.
    expect(waits.length).toBeLessThanOrEqual(11);
  });

  it("starts with the short cooldown again after a stable period", () => {
    const g = createGovernor(noEconomy);
    let t = overload(g, 0);
    g.raise(t + GOVERNOR.cooldown);
    t = overload(g, t + GOVERNOR.cooldown);
    expect(Math.round((g.raiseAt ?? 0) - t)).toBe(20_000);
    g.raise(t + 20_000);
    t = overload(g, t + 20_000 + GOVERNOR.stable);
    expect(g.level).toBe("lite");
    expect(Math.round((g.raiseAt ?? 0) - t)).toBe(GOVERNOR.cooldown);
  });

  it("depends on nothing but its samples: equal samples give equal decisions", () => {
    const run = (): unknown[] => {
      const g = createGovernor(all);
      const out: unknown[] = [];
      let t = 0;
      for (let i = 0; i < 12; i++) {
        t = feed(g, t, 37, i % 3 ? HEAVY : { cpu: 3 });
        out.push([g.level, g.changes, g.raiseAt]);
      }
      return out;
    };
    expect(run()).toEqual(run());
  });
});
