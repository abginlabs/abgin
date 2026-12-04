// Motion state and timing (D-79): named spring channels per target, advanced together once per frame by whoever owns the
// frame (the glass controller's pass). Independent of the DOM, of surfaces, and of rendering: a target is any object, and
// a change is reported to the host, which decides what it means. There is no loop here: the engine asks for a frame
// only while a channel is moving.

import { clampSpring, createSpring, DEFAULT_SPRING, type Spring, type SpringParameters } from "@abgin/core/motion";

/**
 * Channels: `press` and `glow` (0 to 1) respond to input; `x` and `y` (CSS px) and `scale` move the element; `morph` is
 * the morph progress; `merge` is a group's merge distance (CSS px).
 */
export type MotionChannel = "press" | "glow" | "x" | "y" | "scale" | "morph" | "merge";

/** Rest thresholds per channel, in its own unit: below what a pixel can show. */
const REST: Readonly<Record<MotionChannel, { delta: number; speed: number }>> = {
  press: { delta: 0.002, speed: 0.02 },
  glow: { delta: 0.004, speed: 0.04 },
  x: { delta: 0.02, speed: 0.5 },
  y: { delta: 0.02, speed: 0.5 },
  scale: { delta: 0.0005, speed: 0.005 },
  morph: { delta: 0.0005, speed: 0.005 },
  merge: { delta: 0.02, speed: 0.5 },
};

/** Value of a channel that was never moved. */
export const REST_VALUE: Readonly<Record<MotionChannel, number>> = Object.freeze({
  press: 0,
  glow: 0,
  x: 0,
  y: 0,
  scale: 1,
  morph: 1,
  merge: 0,
});

/**
 * Longest time one update advances, in seconds. After a suspended tab, a breakpoint, or a long task the motion continues
 * from where it was instead of jumping to its end.
 */
export const MAX_STEP: number = 1 / 15;
/** Duration of the first step after idling, when there is no previous frame to measure from. */
const FIRST_STEP = 1 / 60;

export interface MotionOptions {
  readonly spring?: Partial<SpringParameters>;
  /** Initial velocity in units per second; by default the channel's current velocity. */
  readonly velocity?: number;
  /** Start value; by default the channel's current value. */
  readonly from?: number;
  /** Ends on the target at once (reduced motion). */
  readonly instant?: boolean;
}

export interface MotionHost<T extends object> {
  /** Channels of `target` changed in this update (once per target and update). */
  changed(target: T, channels: ReadonlySet<MotionChannel>): void;
  /** A channel started moving: the host runs `update()` in the next frame. */
  request(): void;
}

export interface MotionStats {
  /** Targets and channels moving now. */
  readonly targets: number;
  readonly channels: number;
  /** Updates run since start, and the CPU time of the last and slowest one (spring steps and host callbacks). */
  readonly updates: number;
  readonly lastUpdateMs: number;
  readonly maxUpdateMs: number;
}

export interface MotionEngine<T extends object> {
  /** The channel's current value, or `undefined` if the target has no such channel. */
  value(target: T, channel: MotionChannel): number | undefined;
  velocity(target: T, channel: MotionChannel): number;
  /** Where the channel is going (its value when at rest), or `undefined`. */
  target(target: T, channel: MotionChannel): number | undefined;
  /** Whether any channel (or the given one) of the target is moving. */
  moving(target: T, channel?: MotionChannel): boolean;
  /**
   * Moves a channel toward `value`. Resolves `true` when it comes to rest there and `false` when it was retargeted,
   * cancelled, or released first. Non-finite targets are ignored (`false`).
   */
  to(target: T, channel: MotionChannel, value: number, options?: MotionOptions): Promise<boolean>;
  /** Places a channel at rest on `value` and reports the change in the next update. */
  set(target: T, channel: MotionChannel, value: number): void;
  /** Forgets a channel (or all of them): its motion ends where it is and is not reported. */
  release(target: T, channel?: MotionChannel): void;
  /** Ends every motion (of one target, or of all) on its target value; reported in the next update. */
  finish(target?: T): void;
  /** Advances every moving channel to `time` (milliseconds) and reports the changes. */
  update(time: number): void;
  /** Channels are moving, or changes wait to be reported: the host should schedule another update. */
  readonly active: boolean;
  stats(): MotionStats;
  /** Releases everything; later calls do nothing. Idempotent. */
  dispose(): void;
}

interface Channel {
  readonly spring: Spring;
  resolve: ((settled: boolean) => void) | null;
}

export function createMotion<T extends object>(host: MotionHost<T>): MotionEngine<T> {
  const targets = new Map<T, Map<MotionChannel, Channel>>();
  /** Changes made outside an update (`set`, `finish`), reported by the next one. */
  const dirty = new Map<T, Set<MotionChannel>>();
  let last: number | null = null;
  let disposed = false;
  const counters = { updates: 0, lastUpdateMs: 0, maxUpdateMs: 0 };

  const channelOf = (target: T, name: MotionChannel, create: boolean): Channel | undefined => {
    let channels = targets.get(target);
    if (!channels) {
      if (!create) return undefined;
      targets.set(target, (channels = new Map<MotionChannel, Channel>()));
    }
    let channel = channels.get(name);
    if (!channel && create) {
      const rest = REST[name];
      channel = {
        spring: createSpring({ value: REST_VALUE[name], restDelta: rest.delta, restSpeed: rest.speed }),
        resolve: null,
      };
      channels.set(name, channel);
    }
    return channel;
  };
  const mark = (target: T, name: MotionChannel): void => {
    const set = dirty.get(target) ?? new Set<MotionChannel>();
    set.add(name);
    dirty.set(target, set);
  };
  const end = (channel: Channel, settled: boolean): void => {
    const { resolve } = channel;
    channel.resolve = null;
    resolve?.(settled);
  };
  const isSettled = (channel: Channel): boolean => channel.spring.settled;
  const isMoving = (): boolean => {
    for (const channels of targets.values()) for (const c of channels.values()) if (!c.spring.settled) return true;
    return false;
  };

  return {
    value: (target, name) => channelOf(target, name, false)?.spring.value,
    velocity: (target, name) => channelOf(target, name, false)?.spring.velocity ?? 0,
    target: (target, name) => channelOf(target, name, false)?.spring.target,
    moving(target, name) {
      const channels = targets.get(target);
      if (!channels) return false;
      if (name) return channels.get(name)?.spring.settled === false;
      for (const c of channels.values()) if (!c.spring.settled) return true;
      return false;
    },
    to(target, name, value, options = {}) {
      if (disposed || !Number.isFinite(value)) return Promise.resolve(false);
      const channel = channelOf(target, name, true) as Channel;
      end(channel, false);
      if (options.from !== undefined && Number.isFinite(options.from)) {
        channel.spring.set(options.from);
        mark(target, name);
      }
      if (options.instant) {
        channel.spring.set(value);
        mark(target, name);
        host.request();
        return Promise.resolve(true);
      }
      const parameters = clampSpring(options.spring ?? {}, DEFAULT_SPRING);
      channel.spring.to(value, {
        parameters,
        ...(options.velocity !== undefined ? { velocity: options.velocity } : {}),
      });
      if (channel.spring.settled) {
        mark(target, name);
        host.request();
        return Promise.resolve(true);
      }
      host.request();
      return new Promise<boolean>((resolve) => {
        channel.resolve = resolve;
      });
    },
    set(target, name, value) {
      if (disposed || !Number.isFinite(value)) return;
      const channel = channelOf(target, name, true) as Channel;
      end(channel, false);
      channel.spring.set(value);
      mark(target, name);
      host.request();
    },
    release(target, name) {
      const channels = targets.get(target);
      if (!channels) return;
      for (const [key, channel] of [...channels]) {
        if (name && key !== name) continue;
        channels.delete(key);
        dirty.get(target)?.delete(key);
        end(channel, false);
      }
      if (!channels.size) {
        targets.delete(target);
        dirty.delete(target);
      }
    },
    finish(only) {
      if (disposed) return;
      let any = false;
      for (const [target, channels] of targets) {
        if (only && target !== only) continue;
        for (const [name, channel] of channels) {
          if (channel.spring.settled) continue;
          channel.spring.finish();
          mark(target, name);
          end(channel, true);
          any = true;
        }
      }
      if (any) host.request();
    },
    update(time) {
      if (disposed) return;
      if (!isMoving() && !dirty.size) {
        last = null;
        return;
      }
      const started = performance.now();
      counters.updates++;
      const elapsed = last === null ? FIRST_STEP : (time - last) / 1000;
      // Timestamps of different clocks can step back a little: no time passes then.
      const dt = Math.min(MAX_STEP, Math.max(0, Number.isFinite(elapsed) ? elapsed : 0));
      last = Number.isFinite(time) ? time : last;
      const changes = new Map<T, Set<MotionChannel>>();
      for (const [target, set] of dirty) changes.set(target, new Set(set));
      dirty.clear();
      const finished: Channel[] = [];
      for (const [target, channels] of targets) {
        for (const [name, channel] of channels) {
          if (channel.spring.settled || !channel.spring.step(dt)) continue;
          const set = changes.get(target) ?? new Set<MotionChannel>();
          set.add(name);
          changes.set(target, set);
          // Read through a function: `step()` changes it, which control-flow narrowing ignores.
          if (isSettled(channel)) finished.push(channel);
        }
      }
      const errors: unknown[] = [];
      for (const [target, set] of changes) {
        // A callback may release targets: those are skipped.
        if (!set.size || !targets.has(target)) continue;
        try {
          host.changed(target, set);
        } catch (error) {
          errors.push(error);
        }
      }
      for (const channel of finished) end(channel, true);
      if (!isMoving()) last = null;
      counters.lastUpdateMs = performance.now() - started;
      counters.maxUpdateMs = Math.max(counters.maxUpdateMs, counters.lastUpdateMs);
      if (errors.length) throw errors[0];
    },
    get active() {
      return !disposed && (isMoving() || dirty.size > 0);
    },
    stats() {
      let channels = 0;
      let moving = 0;
      for (const set of targets.values()) {
        let n = 0;
        for (const c of set.values()) if (!c.spring.settled) n++;
        channels += n;
        if (n) moving++;
      }
      return { targets: moving, channels, ...counters };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const channels of targets.values()) for (const channel of channels.values()) end(channel, false);
      targets.clear();
      dirty.clear();
      last = null;
    },
  };
}
