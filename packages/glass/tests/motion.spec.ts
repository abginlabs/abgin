// Phase 07: the channel engine, motion configuration, deformation, and the transform arithmetic (D-78, D-79). The spring
// solver and the drag arithmetic are tested with @abgin/core/motion. Everything here is deterministic.

import { advance, clampSpring, DEFAULT_SPRING, springFromResponse } from "@abgin/core/motion";
import { describe, expect, it } from "vitest";
import { ownScale, parseScale, scaleAgrees } from "../src/geometry.ts";
import { createMotion, MAX_STEP, type MotionChannel } from "../src/motion.ts";
import { MOTION_TOKENS, parseDrag, readMotion } from "../src/motion-config.ts";
import { boxShape, deformShape, shapeField, type Deformation } from "../src/shape.ts";

describe("motion channels", () => {
  interface T {
    name: string;
  }
  const setup = () => {
    const changes: [string, MotionChannel[]][] = [];
    let requests = 0;
    const engine = createMotion<T>({
      changed: (t, c) => changes.push([t.name, [...c].sort()]),
      request: () => requests++,
    });
    return { engine, changes, requests: () => requests };
  };
  /** Runs updates at 60 Hz until nothing moves; returns the number of updates. */
  const run = (engine: ReturnType<typeof setup>["engine"], start = 0, max = 2000) => {
    let n = 0;
    while (engine.active && n < max) engine.update(start + (++n * 1000) / 60);
    return n;
  };

  it("advances channels independently, reports each target once per update, and goes idle", async () => {
    const { engine, changes, requests } = setup();
    const a = { name: "a" };
    const b = { name: "b" };
    expect(engine.active).toBe(false);
    const done = [engine.to(a, "x", 40), engine.to(a, "press", 1), engine.to(b, "morph", 0)];
    expect(requests()).toBe(3);
    engine.update(16);
    expect(changes).toEqual([
      ["a", ["press", "x"]],
      ["b", ["morph"]],
    ]);
    const n = run(engine, 16);
    expect(n).toBeGreaterThan(10);
    expect(engine.active).toBe(false);
    expect(await Promise.all(done)).toEqual([true, true, true]);
    expect([engine.value(a, "x"), engine.value(a, "press"), engine.value(b, "morph")]).toEqual([40, 1, 0]);
    const before = changes.length;
    engine.update(99999);
    expect(changes.length).toBe(before);
    expect(engine.stats()).toMatchObject({ targets: 0, channels: 0 });
  });

  it("resolves false when retargeted, released, or disposed, and true when finished", async () => {
    const { engine } = setup();
    const a = { name: "a" };
    const first = engine.to(a, "x", 100);
    engine.update(16);
    const second = engine.to(a, "x", 0);
    expect(await first).toBe(false);
    engine.release(a, "x");
    expect(await second).toBe(false);
    expect(engine.value(a, "x")).toBeUndefined();
    const third = engine.to(a, "scale", 2);
    engine.finish(a);
    expect(await third).toBe(true);
    expect(engine.value(a, "scale")).toBe(2);
    const fourth = engine.to(a, "y", 5);
    engine.dispose();
    expect(await fourth).toBe(false);
    expect(await engine.to(a, "y", 5)).toBe(false);
    expect(engine.active).toBe(false);
    expect(await setup().engine.to(a, "x", Number.NaN)).toBe(false);
  });

  it("keeps no queue: any number of retargets holds one spring per channel", () => {
    const { engine } = setup();
    const a = { name: "a" };
    for (let i = 0; i < 1000; i++) void engine.to(a, "x", i);
    expect(engine.stats().channels).toBe(1);
  });

  it("bounds the time of one update, so a suspended tab continues instead of jumping", () => {
    const { engine } = setup();
    const a = { name: "a" };
    void engine.to(a, "x", 100, { spring: { stiffness: 20, damping: 9, mass: 1 } });
    engine.update(1000);
    const early = engine.value(a, "x")!;
    engine.update(1000 + 3600 * 1000);
    const after = engine.value(a, "x")!;
    const [x] = advance(early - 100, engine.velocity(a, "x"), clampSpring({ stiffness: 20, damping: 9, mass: 1 }), 0);
    expect(x).toBeCloseTo(early - 100, 12);
    expect(after).toBeLessThan(50);
    expect(after).toBeGreaterThan(early);
    // Clocks that step back advance nothing; non-finite times are ignored.
    engine.update(0);
    expect(engine.value(a, "x")).toBe(after);
    engine.update(Number.NaN);
    expect(Number.isFinite(engine.value(a, "x")!)).toBe(true);
    expect(MAX_STEP).toBeLessThan(0.1);
  });

  it("gives the same motion at 60, 120, and 144 Hz, and at an uneven rate", () => {
    const at = (times: number[]) => {
      const { engine } = setup();
      const a = { name: "a" };
      void engine.to(a, "x", 100, { spring: springFromResponse(0.6, 0.5) });
      // The first update has no previous frame; align it to one 60 Hz step.
      engine.update(0);
      for (const t of times) engine.update(t);
      return engine.value(a, "x")!;
    };
    const rate = (hz: number) => Array.from({ length: hz / 4 }, (_, i) => ((i + 1) * 1000) / hz);
    const reference = at(rate(60));
    expect(at(rate(120))).toBeCloseTo(reference, 6);
    expect(at(rate(144))).toBeCloseTo(reference, 6);
    expect(at([7, 30, 31, 90, 140, 141, 190, 230, 250])).toBeCloseTo(reference, 6);
  });

  it("instant targets and set values are reported once", async () => {
    const { engine, changes } = setup();
    const a = { name: "a" };
    expect(await engine.to(a, "scale", 1.5, { instant: true })).toBe(true);
    engine.set(a, "x", 12);
    expect(engine.active).toBe(true);
    engine.update(16);
    expect(changes).toEqual([["a", ["scale", "x"]]]);
    expect(engine.active).toBe(false);
  });

  it("survives a host that throws or releases targets while it is called", () => {
    const a = { name: "a" };
    const b = { name: "b" };
    const seen: string[] = [];
    const engine = createMotion<T>({
      changed(t) {
        seen.push(t.name);
        if (t === a) {
          engine.release(b);
          throw new Error("host");
        }
      },
      request: () => {},
    });
    void engine.to(a, "x", 10);
    void engine.to(b, "x", 10);
    expect(() => {
      engine.update(16);
    }).toThrow("host");
    expect(seen).toEqual(["a"]);
    expect(engine.value(b, "x")).toBeUndefined();
    expect(engine.value(a, "x")).toBeGreaterThan(0);
  });
});

describe("motion configuration", () => {
  const style = (values: Record<string, string>) => ({ getPropertyValue: (n: string) => values[n] ?? "" });
  it("takes defaults, reads tokens, clamps ranges, and replaces invalid values", () => {
    const d = readMotion(style({}), { reduced: false, drag: null });
    expect(d).toMatchObject({ enabled: true, reduced: false, press: 0.04, glow: 0.6, dragLimit: 64, drag: null });
    expect(d.spring).toEqual(DEFAULT_SPRING);
    const c = readMotion(
      style({
        "--ab-motion-enabled": "0",
        "--ab-motion-press": "5",
        "--ab-motion-stiffness": "-3",
        "--ab-motion-damping": "nonsense",
        "--ab-motion-drag-limit": "4em",
        "--ab-motion-stretch": "0.25",
        "--ab-motion-morph": "0",
      }),
      { reduced: true, drag: "x" },
    );
    expect(c).toMatchObject({ enabled: false, reduced: true, press: 0.2, dragLimit: 64, stretch: 0.25, drag: "x" });
    expect(c.morph).toBe(false);
    expect(c.spring.stiffness).toBe(20);
    expect(Number.isFinite(c.spring.damping)).toBe(true);
    for (const spec of Object.values(MOTION_TOKENS)) {
      expect(spec.default).toBeGreaterThanOrEqual(spec.min);
      expect(spec.default).toBeLessThanOrEqual(spec.max);
    }
  });

  it("enables dragging only for its own values", () => {
    expect([null, "none", "true", "z"].map(parseDrag)).toEqual([null, null, null, null]);
    expect(["", "both", " X ", "y"].map(parseDrag)).toEqual(["both", "both", "x", "y"]);
  });
});

describe("deformation", () => {
  const none: Deformation = { press: 0, stretchX: 0, stretchY: 0, maxInset: 4 };
  const pill = boxShape("rect", 0, 0, 200, 60, [30, 30, 30, 30]);
  it("is the shape itself at zero, compresses about the center, and is limited for large surfaces", () => {
    expect(deformShape(pill, none)).toBe(pill);
    const p = deformShape(pill, { ...none, press: 0.04 });
    expect([p.cx, p.cy]).toEqual([100, 30]);
    expect(p.hw).toBeCloseTo(96, 12);
    expect(p.hh).toBeCloseTo(28.8, 12);
    // 4% of a 1000 px surface would be 20 px per side; the edge moves 4 px.
    const big = deformShape(boxShape("rect", 0, 0, 1000, 600, [40, 40, 40, 40]), { ...none, press: 0.04 });
    expect(500 - big.hw).toBeCloseTo(4, 9);
    expect(300 - big.hh).toBeCloseTo(4, 9);
  });

  it("stretches along the movement, narrows across it, and keeps capsules capsules", () => {
    const s = deformShape(pill, { ...none, stretchX: 0.12 });
    expect(s.hw).toBeCloseTo(112, 9);
    expect(s.hh).toBeCloseTo(28.2, 9);
    for (const r of s.radii) expect(r).toBeCloseTo(s.hh, 9);
    const v = deformShape(pill, { ...none, stretchY: 0.12 });
    expect(v.hh).toBeGreaterThan(pill.hh);
    for (const r of v.radii) expect(r).toBeCloseTo(Math.min(v.hw, v.hh), 9);
  });

  it("is continuous in every parameter and survives invalid input", () => {
    const at = (d: Partial<Deformation>) => deformShape(pill, { ...none, ...d });
    for (let t = -0.2; t < 1; t += 0.01) {
      const a = at({ press: t * 0.1, stretchX: Math.max(0, t) * 0.3 });
      const b = at({ press: (t + 0.01) * 0.1, stretchX: Math.max(0, t + 0.01) * 0.3 });
      for (let x = -10; x < 210; x += 11)
        expect(Math.abs(shapeField(x, 30, a).d - shapeField(x, 30, b).d)).toBeLessThan(1.2);
    }
    const bad = at({ press: Number.NaN, stretchX: Number.POSITIVE_INFINITY, stretchY: -3 });
    for (const v of [bad.hw, bad.hh, ...bad.radii]) expect(Number.isFinite(v)).toBe(true);
  });
});

describe("transforms (D-78)", () => {
  it("reads scales of computed transforms, individual scale, and zoom", () => {
    expect(ownScale({ transform: "none" })).toEqual([1, 1]);
    expect(ownScale({ transform: "matrix(1.5, 0, 0, 0.75, 10, 20)" })).toEqual([1.5, 0.75]);
    expect(ownScale({ transform: "matrix(2, 0, 0, 2, 0, 0)", scale: "1.5", zoom: "1.25" })).toEqual([3.75, 3.75]);
    expect(ownScale({ transform: "none", scale: "50% 2", zoom: "150%" })).toEqual([0.75, 3]);
    expect(ownScale({ transform: "none", zoom: "normal" })).toEqual([1, 1]);
  });

  it("rejects rotation, skew, mirroring, 3D, and motion paths", () => {
    for (const style of [
      { transform: "matrix(0.9, 0.1, -0.1, 0.9, 0, 0)" },
      { transform: "matrix(1, 0, 0.2, 1, 0, 0)" },
      { transform: "matrix(-1, 0, 0, 1, 0, 0)" },
      { transform: "matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)" },
      { transform: "none", rotate: "10deg" },
      { transform: "none", scale: "-1 1" },
      { transform: "none", scale: "0" },
      { transform: "none", scale: "1 1 2" },
      { transform: "none", offsetPath: "circle(40px)" },
      { transform: "garbage" },
    ])
      expect(ownScale(style), JSON.stringify(style)).toBeNull();
    expect(parseScale("1 2 3 4")).toBeNull();
    expect(parseScale("x")).toBeNull();
  });

  it("compares measured boxes with the scale, allowing for rounded layout sizes", () => {
    const rect = { x: 0, y: 0, width: 150, height: 60 };
    expect(scaleAgrees(rect, 100, 40, { x: 1.5, y: 1.5, ok: true })).toBe(true);
    expect(scaleAgrees(rect, 100, 40, { x: 1, y: 1, ok: true })).toBe(false);
    expect(scaleAgrees({ ...rect, width: 100.4, height: 40.2 }, 100, 40, { x: 1, y: 1, ok: true })).toBe(true);
  });
});
