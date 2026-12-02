// Phase 07: the spring solver (against an independent RK4 integration), the channel engine, input helpers, motion
// configuration, deformation, and the transform arithmetic (D-78, D-79). Everything here is deterministic.

import { describe, expect, it } from "vitest";
import { ownScale, parseScale, scaleAgrees } from "../src/geometry.ts";
import { rubberBand, velocityOf } from "../src/gestures.ts";
import { createMotion, MAX_STEP, type MotionChannel } from "../src/motion.ts";
import { MOTION_TOKENS, parseDrag, readMotion } from "../src/motion-config.ts";
import { boxShape, deformShape, shapeField, type Deformation } from "../src/shape.ts";
import {
  advance,
  clampSpring,
  createSpring,
  DEFAULT_SPRING,
  MAX_DAMPING_RATIO,
  MAX_DURATION,
  MIN_DAMPING_RATIO,
  SPRING_LIMITS,
  springFromResponse,
  type SpringParameters,
} from "../src/spring.ts";

const SPRINGS: readonly [string, SpringParameters][] = [
  ["underdamped", springFromResponse(0.5, 0.4)],
  ["snappy", springFromResponse(0.3, 0.86)],
  ["critical", springFromResponse(0.45, 1)],
  ["overdamped", springFromResponse(0.4, 2.5)],
  ["heavy", { stiffness: 300, damping: 20, mass: 4 }],
  ["stiff", { stiffness: 10000, damping: 60, mass: 0.05 }],
];

/** Independent reference: fourth-order Runge-Kutta with tiny steps. */
function rk4(x0: number, v0: number, p: SpringParameters, t: number): [number, number] {
  const n = Math.ceil(t / 1e-5);
  const h = t / n;
  const a = (x: number, v: number) => (-p.stiffness * x - p.damping * v) / p.mass;
  let x = x0;
  let v = v0;
  for (let i = 0; i < n; i++) {
    const k1x = v;
    const k1v = a(x, v);
    const k2x = v + (h / 2) * k1v;
    const k2v = a(x + (h / 2) * k1x, v + (h / 2) * k1v);
    const k3x = v + (h / 2) * k2v;
    const k3v = a(x + (h / 2) * k2x, v + (h / 2) * k2v);
    const k4x = v + h * k3v;
    const k4v = a(x + h * k3x, v + h * k3v);
    x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  }
  return [x, v];
}

describe("spring solver", () => {
  it("equals an independent numerical integration for every damping regime", () => {
    for (const [name, p] of SPRINGS) {
      for (const [x, v] of [
        [1, 0],
        [0, 5],
        [-40, 900],
      ] as const) {
        for (const t of [0.004, 0.05, 0.31]) {
          const [ax, av] = advance(x, v, p, t);
          const [bx, bv] = rk4(x, v, p, t);
          const scale = Math.max(1, Math.abs(x), Math.abs(v) / 50);
          expect(Math.abs(ax - bx), `${name} ${t}`).toBeLessThan(1e-4 * scale);
          expect(Math.abs(av - bv), `${name} ${t}`).toBeLessThan(1e-2 * scale);
        }
      }
    }
  });

  it("does not depend on the frame duration: any subdivision of the same time gives the same state", () => {
    for (const [name, p] of SPRINGS) {
      const whole = advance(1, 3, p, 0.25);
      for (const steps of [2, 5, 15, 60, 240]) {
        let state: readonly [number, number] = [1, 3];
        for (let i = 0; i < steps; i++) state = advance(state[0], state[1], p, 0.25 / steps);
        expect(state[0], `${name} ${steps}`).toBeCloseTo(whole[0], 9);
        expect(state[1], `${name} ${steps}`).toBeCloseTo(whole[1], 7);
      }
      // Uneven frames, as a busy page produces them.
      let uneven: readonly [number, number] = [1, 3];
      for (const dt of [0.001, 0.08, 0.016, 0.1, 0.003, 0.05]) uneven = advance(uneven[0], uneven[1], p, dt);
      expect(uneven[0], name).toBeCloseTo(whole[0], 9);
    }
  });

  it("is deterministic: the same inputs give exactly the same values", () => {
    const run = () => {
      const s = createSpring({ value: 0, parameters: springFromResponse(0.4, 0.6) });
      s.to(1);
      const out: number[] = [];
      for (let i = 0; i < 200; i++) {
        if (i === 40) s.to(-2, { velocity: 10 });
        s.step(1 / 60);
        out.push(s.value, s.velocity);
      }
      return out;
    };
    expect(run()).toEqual(run());
  });

  it("stays finite and bounded for long gaps and extreme parameters, and loses energy", () => {
    for (const p of [
      clampSpring({ stiffness: 1e9, damping: 0, mass: 1e-9 }),
      clampSpring({ stiffness: 0, damping: 1e9, mass: 1e9 }),
      clampSpring({ stiffness: Number.NaN, damping: Number.POSITIVE_INFINITY, mass: -1 }),
    ]) {
      for (const dt of [1e-6, 1 / 60, 1, 3600]) {
        const [x, v] = advance(100, 1000, p, dt);
        expect(Number.isFinite(x) && Number.isFinite(v)).toBe(true);
      }
      const energy = (x: number, v: number) => 0.5 * p.stiffness * x * x + 0.5 * p.mass * v * v;
      let [x, v] = [100, 0];
      let last = energy(x, v);
      for (let i = 0; i < 400; i++) {
        [x, v] = advance(x, v, p, 1 / 60);
        const e = energy(x, v);
        expect(e).toBeLessThanOrEqual(last * (1 + 1e-9) + 1e-9);
        last = e;
      }
    }
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -1, 0])
      expect(advance(1, 2, DEFAULT_SPRING, bad)).toEqual([1, 2]);
    expect(advance(Number.NaN, 0, DEFAULT_SPRING, 0.1)[0]).toBeNaN();
  });

  it("clamps parameters and never allows endless ringing", () => {
    const p = clampSpring({ stiffness: 400, damping: 0, mass: 1 });
    expect(p.damping).toBeCloseTo(MIN_DAMPING_RATIO * 2 * Math.sqrt(400), 12);
    expect(clampSpring({ stiffness: 1e9 }).stiffness).toBe(SPRING_LIMITS.stiffness[1]);
    const slow = clampSpring({ stiffness: 20, damping: 1000, mass: 5 });
    expect(slow.damping / (2 * Math.sqrt(slow.stiffness * slow.mass))).toBeCloseTo(MAX_DAMPING_RATIO, 12);
    expect(clampSpring({ mass: 0 }).mass).toBe(SPRING_LIMITS.mass[0]);
    expect(clampSpring({ stiffness: Number.NaN })).toEqual(clampSpring({}));
    expect(springFromResponse(0.3, 0.86)).toMatchObject({ mass: 1 });
  });

  it("comes to rest on the target, exactly, and then does nothing", () => {
    for (const [name, p] of SPRINGS) {
      const s = createSpring({ value: 0, parameters: p });
      s.to(1);
      expect(s.settled).toBe(false);
      let n = 0;
      while (!s.settled && n < 5000) {
        s.step(1 / 60);
        n++;
      }
      expect(s.settled, name).toBe(true);
      expect(s.value, name).toBe(1);
      expect(s.velocity, name).toBe(0);
      expect(s.step(1 / 60), name).toBe(false);
      expect(n, name).toBeLessThan(MAX_DURATION * 60 + 2);
    }
  });

  it("does not stop while crossing its target at speed", () => {
    const s = createSpring({ value: 0, parameters: springFromResponse(0.5, 0.3), restDelta: 0.01, restSpeed: 0.1 });
    s.to(1);
    let peak = 0;
    for (let i = 0; i < 600 && !s.settled; i++) {
      s.step(1 / 240);
      peak = Math.max(peak, s.value);
    }
    expect(peak).toBeGreaterThan(1.2);
  });

  it("critically damped and overdamped springs never overshoot", () => {
    for (const ratio of [1, 1.5, 4]) {
      const s = createSpring({ value: 0, parameters: springFromResponse(0.4, ratio) });
      s.to(1);
      let last = 0;
      while (!s.settled) {
        s.step(1 / 60);
        expect(s.value).toBeLessThanOrEqual(1 + 1e-9);
        expect(s.value).toBeGreaterThanOrEqual(last - 1e-9);
        last = s.value;
      }
    }
  });

  it("retargets without a jump in position or velocity; a given velocity replaces the current one", () => {
    const s = createSpring({ value: 0, parameters: springFromResponse(0.4, 0.7) });
    s.to(1);
    for (let i = 0; i < 6; i++) s.step(1 / 60);
    const before = [s.value, s.velocity];
    s.to(-3);
    expect([s.value, s.velocity]).toEqual(before);
    s.to(5, { velocity: 12 });
    expect(s.value).toBe(before[0]);
    expect(s.velocity).toBe(12);
    // Rapid retargeting every frame stays continuous and ends on the last target.
    let last = s.value;
    for (let i = 0; i < 120; i++) {
      s.to(i % 2 ? 1 : 0);
      s.step(1 / 60);
      expect(Math.abs(s.value - last)).toBeLessThan(1);
      last = s.value;
    }
    s.to(0.25);
    while (!s.settled) s.step(1 / 60);
    expect(s.value).toBe(0.25);
  });

  it("ignores non-finite targets and can be set and finished", () => {
    const s = createSpring({ value: 2 });
    s.to(Number.NaN);
    expect(s.settled).toBe(true);
    s.to(9);
    s.step(1 / 60);
    s.finish();
    expect([s.value, s.velocity, s.settled]).toEqual([9, 0, true]);
    s.set(Number.POSITIVE_INFINITY);
    expect(s.value).toBe(9);
    s.set(4);
    expect([s.value, s.settled]).toEqual([4, true]);
    s.to(4);
    expect(s.settled).toBe(true);
  });
});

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

describe("input helpers", () => {
  it("estimates release velocity from recent samples only, bounded, and 0 after a pause", () => {
    const samples = [
      { t: 0, x: 0, y: 0 },
      { t: 900, x: 10, y: 0 },
      { t: 940, x: 30, y: -8 },
      { t: 980, x: 50, y: -16 },
    ];
    const [vx, vy] = velocityOf(samples, 990);
    expect(vx).toBeCloseTo(500, 6);
    expect(vy).toBeCloseTo(-200, 6);
    expect(velocityOf(samples, 1200)).toEqual([0, 0]);
    expect(velocityOf([], 0)).toEqual([0, 0]);
    expect(velocityOf([{ t: 5, x: 1, y: 1 }], 6)).toEqual([0, 0]);
    expect(
      velocityOf(
        [
          { t: 0, x: 0, y: 0 },
          { t: 1, x: 900, y: 0 },
        ],
        1,
      )[0],
    ).toBe(4000);
  });

  it("limits a drag: follows at first, is monotonic and odd, and never reaches the limit", () => {
    expect(rubberBand(0, 64, 0.6)).toBe(0);
    expect(rubberBand(1, 64, 0.6)).toBeCloseTo(0.6, 1);
    let last = 0;
    for (let d = 1; d < 5000; d += 7) {
      const v = rubberBand(d, 64, 0.6);
      expect(v).toBeGreaterThan(last);
      expect(v).toBeLessThan(64);
      expect(rubberBand(-d, 64, 0.6)).toBe(-v);
      last = v;
    }
    for (const [d, l, e] of [
      [10, 0, 1],
      [10, 64, 0],
      [Number.NaN, 64, 1],
    ] as const)
      expect(rubberBand(d, l, e)).toBe(0);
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
