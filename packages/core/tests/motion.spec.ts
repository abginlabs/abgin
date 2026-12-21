// The spring solver against an independent RK4 integration, and the arithmetic of a drag (D-79, D-109). Everything here
// is deterministic.

import { describe, expect, it } from "vitest";
import {
  advance,
  animate,
  clampSpring,
  createSpring,
  DEFAULT_SPRING,
  MAX_DAMPING_RATIO,
  MAX_DURATION,
  MAX_STEP,
  MIN_DAMPING_RATIO,
  motionScale,
  readSpring,
  rubberBand,
  staggerOf,
  SPRING_LIMITS,
  springFromResponse,
  velocityOf,
  type SpringParameters,
} from "../src/motion.ts";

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

describe("tokens and the frame loop", () => {
  const style = (values: Record<string, string>): void => {
    globalThis.getComputedStyle = (() => ({
      getPropertyValue: (name: string) => values[name] ?? "",
    })) as unknown as typeof getComputedStyle;
  };
  const element = {} as Element;

  it("reads a spring preset from its tokens, in seconds or milliseconds, and keeps the default otherwise", () => {
    style({ "--ab-spring-calm-response": "450ms", "--ab-spring-calm-damping": "1" });
    expect(readSpring(element, "calm")).toEqual(clampSpring(springFromResponse(0.45, 1)));
    style({ "--ab-spring-calm-response": " .3s ", "--ab-spring-calm-damping": "0.86" });
    expect(readSpring(element, "calm")).toEqual(clampSpring(springFromResponse(0.3, 0.86)));
    style({ "--ab-spring-calm-response": "fast", "--ab-spring-calm-damping": "" });
    expect(readSpring(element, "calm")).toEqual(clampSpring(DEFAULT_SPRING));
  });

  it("reads the motion scale: 1 by default, 0 with reduced motion", () => {
    style({});
    expect(motionScale(element)).toBe(1);
    style({ "--ab-motion-scale": "0" });
    expect(motionScale(element)).toBe(0);
    style({ "--ab-motion-scale": "-2" });
    expect(motionScale(element)).toBe(1);
  });

  it("runs every motion in one frame loop, bounds a step, and stops asking for frames when nothing moves", () => {
    const frames: FrameRequestCallback[] = [];
    let now = 1000;
    globalThis.requestAnimationFrame = (callback) => frames.push(callback);
    globalThis.cancelAnimationFrame = () => undefined;
    globalThis.performance = { now: () => now } as Performance;
    const seen: number[] = [];
    let left = 3;
    animate((dt) => {
      seen.push(dt);
      return --left > 0;
    });
    const stopOther = animate(() => true);
    expect(frames).toHaveLength(1);
    for (const gap of [16, 1000, 16]) {
      now += gap;
      frames.shift()?.(now);
    }
    expect(seen).toEqual([0.016, MAX_STEP, 0.016]);
    stopOther();
    // Nothing moves any more: even a frame that was already on its way asks for no other.
    now += 16;
    frames.shift()?.(now);
    expect(frames).toHaveLength(0);
  });
});

describe("staggerOf", () => {
  it("starts each item a step after the one before it", () => {
    expect([0, 1, 2].map((i) => staggerOf(i, 3, 30, 120))).toEqual([0, 30, 60]);
  });

  it("squeezes a long group so the last item starts within the room", () => {
    expect(staggerOf(39, 40, 30, 120)).toBeCloseTo(120);
    expect(staggerOf(1, 40, 30, 120)).toBeCloseTo(120 / 39);
  });

  it("is 0 for one item, and without a step or room", () => {
    expect([staggerOf(0, 1, 30, 120), staggerOf(2, 3, 0, 120), staggerOf(2, 3, 30, 0)]).toEqual([0, 0, 0]);
  });
});
