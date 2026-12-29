// Motion (D-79, D-109): the spring solver, the arithmetic of a drag, and one frame loop, shared by the Glass engine and the
// component behaviors of @abgin/ui. A spring is a damped harmonic oscillator, m x'' + c x' + k (x - target) = 0, advanced
// with its closed-form solution: a step is exact for any duration, so the result does not depend on the frame rate, a long
// gap cannot make it unstable, and the same inputs give the same motion. The springs are the motion tokens of the
// stylesheets (`--ab-spring-snappy-response` and `-damping`), so CSS and script move alike. Nothing runs at import time.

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

// Drags: how fast a pointer moved when it let go, and how far past its end a dragged part may follow it.

/** Pointer samples older than this do not count toward the release velocity, in milliseconds. */
const VELOCITY_WINDOW = 100;
/** A pointer that rested this long before its release has no velocity, in milliseconds. */
const VELOCITY_PAUSE = 60;
/** Release velocity bound, CSS px per second. */
const MAX_VELOCITY = 4000;

export interface PointerSample {
  readonly t: number;
  readonly x: number;
  readonly y: number;
}

/** Velocity (px per second) at time `now` from recent pointer samples, oldest first; 0 after a pause. */
export function velocityOf(samples: readonly PointerSample[], now: number): readonly [number, number] {
  const recent = samples.filter((s) => now - s.t <= VELOCITY_WINDOW);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last || now - last.t > VELOCITY_PAUSE) return [0, 0];
  const dt = (last.t - first.t) / 1000;
  if (!(dt > 0)) return [0, 0];
  const bound = (v: number): number => Math.min(MAX_VELOCITY, Math.max(-MAX_VELOCITY, v));
  return [bound((last.x - first.x) / dt), bound((last.y - first.y) / dt)];
}

/**
 * Displacement of a dragged surface for a pointer distance: it follows the pointer by `elasticity` (0 to 1) at first and
 * approaches, but never reaches, `limit`.
 */
export function rubberBand(distance: number, limit: number, elasticity: number): number {
  if (!(limit > 0) || !(elasticity > 0) || !Number.isFinite(distance)) return 0;
  const d = Math.abs(distance) * elasticity;
  return Math.sign(distance) * limit * (1 - 1 / (d / limit + 1));
}

// Tokens: the springs and the motion scale of an element, as its stylesheet sees them.

/** A time token in seconds (`0.3s`, `300ms`), or `fallback`. */
function seconds(value: string, fallback: number): number {
  const match = /^\s*(-?[\d.]+)(ms|s)\s*$/.exec(value);
  const n = match ? Number(match[1]) / (match[2] === "ms" ? 1000 : 1) : Number.NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * The spring preset `name` (`snappy`, `smooth`, `bouncy`, or one of your own) as the element's style declares it:
 * `--ab-spring-<name>-response` and `--ab-spring-<name>-damping`. A missing or invalid token keeps the default.
 */
export function readSpring(element: Element, name: string): SpringParameters {
  const style = getComputedStyle(element);
  const response = seconds(style.getPropertyValue(`--ab-spring-${name}-response`), 0.3);
  const damping = Number.parseFloat(style.getPropertyValue(`--ab-spring-${name}-damping`));
  return clampSpring(springFromResponse(response, Number.isFinite(damping) ? damping : 0.86));
}

/**
 * `--ab-motion-scale` of the element: 1 normally, 0 with reduced motion. Durations are multiplied by it, so a script divides
 * the time of a step by it, and moves at once when it is 0.
 */
export function motionScale(element: Element): number {
  const scale = Number.parseFloat(getComputedStyle(element).getPropertyValue("--ab-motion-scale"));
  return Number.isFinite(scale) && scale >= 0 ? scale : 1;
}

// One frame loop for every moving part of a page: it asks for a frame only while something moves.

/** Advances a motion by `dt` seconds; returns whether it still moves. */
export type MotionStep = (dt: number) => boolean;

/** One step advances at most this much time, in seconds: a tab that was in the background continues instead of jumping. */
export const MAX_STEP: number = 1 / 15;

const steps = new Set<MotionStep>();
let frame: number | null = null;
let last = 0;

function tick(time: number): void {
  const dt = Math.min(MAX_STEP, Math.max(0, (time - last) / 1000));
  last = time;
  frame = null;
  for (const step of [...steps]) {
    let moving = false;
    try {
      moving = step(dt);
    } catch (error) {
      // One broken motion stops; the others keep moving.
      reportError(error);
    }
    if (!moving) steps.delete(step);
  }
  if (steps.size) frame = requestAnimationFrame(tick);
}

/**
 * Runs `step` in every frame until it returns false or the returned function is called. Starting a step that runs already
 * changes nothing.
 */
export function animate(step: MotionStep): () => void {
  if (!steps.has(step)) {
    steps.add(step);
    if (frame === null) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  return () => {
    steps.delete(step);
    if (!steps.size && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
}

// Groups: several things that move as one, so people see they belong together (COMPONENT_STANDARD.md, Motion).

/** Where a group comes from or goes to. The inline sides follow the direction of the text. */
export type GroupSide = "inline-start" | "inline-end" | "block-start" | "block-end";

export interface GroupOptions {
  /** Default: `block-start` for a group that comes in, `inline-end` for one that leaves. */
  readonly side?: GroupSide;
}

export interface LeaveOptions extends GroupOptions {
  /** Takes the items out of the page. Give it when a framework owns them; by default each is removed. */
  readonly remove?: () => void;
}

/**
 * When item `index` of `count` starts, in milliseconds: `step` after the one before it, or sooner in a long group, so the
 * last one starts within `room`.
 */
export function staggerOf(index: number, count: number, step: number, room: number): number {
  if (count < 2 || !(step > 0) || !(room > 0)) return 0;
  return index * Math.min(step, room / (count - 1));
}

/** How far a group travels, in pixels. */
const COMES = 8;
const LEAVES = 32;
/** The glides that run, so a new one takes over from where the item is. */
const glides = /* @__PURE__ */ new WeakMap<Element, Animation>();

/** Animates with the easing of a token, or with a plain one where the browser doesn't know it. */
function play(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, easing: string): Animation {
  try {
    return element.animate(frames, { ...options, easing: easing.trim() || "ease-out" });
  } catch {
    return element.animate(frames, { ...options, easing: "ease-out" });
  }
}

/** One fade and a short way, each item a moment after the one before it, all within `--ab-duration-slow`. */
function travel(
  items: readonly HTMLElement[],
  side: GroupSide,
  distance: number,
  out: boolean,
): Promise<readonly Animation[]> {
  const [first] = items;
  if (!first) return Promise.resolve([]);
  const style = getComputedStyle(first);
  const ms = (name: string, fallback: number): number => seconds(style.getPropertyValue(name), fallback / 1000) * 1000;
  const scale = motionScale(first);
  const slow = ms("--ab-duration-slow", 320);
  const duration = out ? ms("--ab-duration-fast", 120) : ms("--ab-duration-normal", 200);
  const step = ms("--ab-motion-stagger", 30);
  const sign = side.endsWith("start") ? -1 : 1;
  const rtl = style.direction === "rtl" ? -1 : 1;
  const way = scale === 0 ? 0 : sign * distance;
  const away = side.startsWith("inline") ? `${String(way * rtl)}px 0px` : `0px ${String(way)}px`;
  const gone = { opacity: 0, translate: away };
  const running = items.map((item, i) =>
    play(
      item,
      out ? [{}, gone] : [gone, {}],
      {
        // With reduced motion only a short fade stays, and all of them fade at once.
        duration: scale === 0 ? ms("--ab-duration-reduced", 80) : duration * scale,
        delay: staggerOf(i, items.length, step, slow - duration) * scale,
        fill: out ? "forwards" : "backwards",
      },
      style.getPropertyValue(out ? "--ab-ease-standard" : "--ab-ease-emphasized"),
    ),
  );
  return Promise.allSettled(running.map((one) => one.finished)).then(() => running);
}

/** Items that were just added come in one after another, as one group. Resolves when the last one is in place. */
export async function enterTogether(items: Iterable<HTMLElement>, options: GroupOptions = {}): Promise<void> {
  await travel([...items], options.side ?? "block-start", COMES, false);
}

/**
 * Items leave to the same side, one after another, and are then taken out of the page; what stays closes the gap as one.
 * They can't be used on their way out. Move the focus first when it is in one of them.
 */
export async function leaveTogether(items: Iterable<HTMLElement>, options: LeaveOptions = {}): Promise<void> {
  const leaving = [...items];
  for (const item of leaving) item.inert = true;
  const running = await travel(leaving, options.side ?? "inline-end", LEAVES, true);
  const stay = new Set<HTMLElement>();
  for (const parent of new Set(leaving.map((item) => item.parentElement)))
    for (const child of parent?.children ?? [])
      if (child instanceof HTMLElement && !leaving.includes(child)) stay.add(child);
  moveTogether(stay, () => {
    if (options.remove) options.remove();
    else for (const item of leaving) item.remove();
  });
  // An item the application kept is itself again.
  for (const one of running) one.cancel();
  for (const item of leaving) item.inert = false;
}

/**
 * Remembers where `items` are now. Call what it returns once the page has changed, at once or a moment later, and they
 * glide on one spring from there to where they are then.
 */
export function glideFrom(items: Iterable<HTMLElement>): () => void {
  const from = [...items].map((item) => [item, item.getBoundingClientRect()] as const);
  for (const [item] of from) glides.get(item)?.cancel();
  return () => {
    const first = from.find(([item]) => item.isConnected)?.[0];
    if (!first) return;
    const scale = motionScale(first);
    if (scale === 0) return;
    const style = getComputedStyle(first);
    const duration = seconds(style.getPropertyValue("--ab-spring-snappy-duration"), 0.4) * 1000 * scale;
    const easing = style.getPropertyValue("--ab-spring-snappy");
    const moved = from.map(([item, was]) => {
      const now = item.getBoundingClientRect();
      return [item, was.left - now.left, was.top - now.top] as const;
    });
    for (const [item, x, y] of moved) {
      if (!item.isConnected || Math.abs(x) + Math.abs(y) < 0.5) continue;
      const glide = play(
        item,
        [{ translate: `${String(x)}px ${String(y)}px` }, { translate: "0px 0px" }],
        { duration, composite: "add" },
        easing,
      );
      glides.set(item, glide);
    }
  };
}

/** Makes a change to the page, and lets `items` glide on one spring from where they were to where they are now. */
export function moveTogether(items: Iterable<HTMLElement>, change: () => void): void {
  const glide = glideFrom(items);
  change();
  glide();
}
