// Adaptive quality (D-84): decides the level of surfaces with quality `auto` from what rendering costs while it runs.
// Pure: no DOM, no timers, no clock of its own. The controller reports every frame it draws; nothing is sampled, and
// nothing runs, while the scene is idle.
//
// A frame counts as overloaded when the engine itself cannot keep 60 frames per second: its CPU time takes most of a
// frame, the frame is late and its CPU time is a large part of it, or the GPU is several frames behind. A late frame
// alone is never enough: the rest of the page, or a display that runs at a lower rate, is not the engine's load. Frames
// that come slowly, whoever wants it so, may take a share of the time between them. A display with a higher rate does not
// lower the budget: the level is not reduced while 60 frames per second hold.

/** Levels of surfaces with quality `auto`, from the highest. */
export const LEVELS = ["balanced", "economy", "lite"] as const;
export type QualityLevel = (typeof LEVELS)[number];

export interface GovernorParameters {
  readonly window: number;
  readonly minFrames: number;
  readonly overloadShare: number;
  readonly windows: number;
  readonly gap: number;
  readonly budget: number;
  readonly late: number;
  readonly slow: number;
  readonly lateShare: number;
  readonly share: number;
  readonly backlog: number;
  readonly cooldown: number;
  readonly maxCooldown: number;
  readonly stable: number;
}

export const GOVERNOR: GovernorParameters = Object.freeze({
  /** Milliseconds and frames a window has at least, and the share of overloaded frames that makes it overloaded. */
  window: 500,
  minFrames: 6,
  overloadShare: 0.75,
  /** Overloaded windows in a row that lower the level. */
  windows: 2,
  /** Frames further apart than this do not belong to one animation: the window starts again. */
  gap: 250,
  /**
   * The frame budget in milliseconds. A frame is late when it comes `late` budgets after the last one; the time between
   * frames that are `slow` budgets apart is the budget instead.
   */
  budget: 1000 / 60,
  late: 1.5,
  slow: 2.5,
  /** Share of the budget the engine's CPU time may take: in late frames, and in any frame. */
  lateShare: 0.5,
  share: 0.75,
  /** Frames the GPU may be behind. */
  backlog: 3,
  /** Milliseconds before a lowered level is raised again, doubled whenever raising it failed, and its bound. */
  cooldown: 10_000,
  maxCooldown: 300_000,
  /** A raised level that lasts this long did not fail. */
  stable: 60_000,
});

export interface FrameSample {
  /** Start of the frame, in milliseconds. */
  readonly time: number;
  /** CPU time the engine took in it. */
  readonly cpu: number;
  /** The engine asked for this frame in the one before it, so it should have come after one display interval. */
  readonly consecutive: boolean;
  /** Frames submitted to the GPU that it has not finished. */
  readonly backlog: number;
}

export interface Governor {
  readonly level: QualityLevel;
  /** Level changes since start. */
  readonly changes: number;
  /** Why the level is what it is: `initial`, `cpu`, `gpu`, or `recovery`. */
  readonly reason: string;
  /** Time at which a lowered level may be raised, or `null`. */
  readonly raiseAt: number | null;
  /** Records a drawn frame; returns whether the level changed. */
  sample(frame: FrameSample): boolean;
  /** Raises the level if it may be raised at `time`; returns whether it changed. */
  raise(time: number): boolean;
}

/** `available`: whether `economy` draws fewer pixels than `balanced`; otherwise it is skipped. */
export function createGovernor(available: (level: QualityLevel) => boolean): Governor {
  let index = 0;
  let changes = 0;
  let reason = "initial";
  let raiseAt: number | null = null;
  let cooldown = GOVERNOR.cooldown;
  let raisedAt = -Infinity;
  let last = -Infinity;
  let opened = -Infinity;
  let frames = 0;
  let slow = 0;
  let behind = 0;
  let overloaded = 0;

  const restart = (time: number): void => {
    opened = time;
    frames = 0;
    slow = 0;
    behind = 0;
  };

  const step = (direction: 1 | -1): boolean => {
    let next = index + direction;
    while (next > 0 && next < LEVELS.length - 1 && !available(LEVELS[next] as QualityLevel)) next += direction;
    if (next < 0 || next >= LEVELS.length) return false;
    index = next;
    changes++;
    overloaded = 0;
    last = -Infinity;
    return true;
  };

  return {
    get level() {
      return LEVELS[index] as QualityLevel;
    },
    get changes() {
      return changes;
    },
    get reason() {
      return reason;
    },
    get raiseAt() {
      return raiseAt;
    },
    sample(frame) {
      const elapsed = frame.time - last;
      last = frame.time;
      if (!(elapsed > 0)) return false;
      if (elapsed > GOVERNOR.gap) {
        restart(frame.time);
        overloaded = 0;
        return false;
      }
      const late = frame.consecutive && elapsed > GOVERNOR.budget * GOVERNOR.late;
      const budget = elapsed > GOVERNOR.budget * GOVERNOR.slow ? elapsed : GOVERNOR.budget;
      frames++;
      if (frame.cpu > budget * (late ? GOVERNOR.lateShare : GOVERNOR.share)) slow++;
      else if (frame.backlog >= GOVERNOR.backlog) behind++;
      if (frames < GOVERNOR.minFrames || frame.time - opened < GOVERNOR.window) return false;
      const heavy = slow + behind >= frames * GOVERNOR.overloadShare;
      const cause = slow >= behind ? "cpu" : "gpu";
      restart(frame.time);
      overloaded = heavy ? overloaded + 1 : 0;
      if (overloaded < GOVERNOR.windows) return false;
      overloaded = 0;
      if (!step(1)) return false;
      reason = cause;
      // Raising it again failed soon: wait longer before the next attempt.
      cooldown =
        frame.time - raisedAt < GOVERNOR.stable ? Math.min(GOVERNOR.maxCooldown, cooldown * 2) : GOVERNOR.cooldown;
      raiseAt = frame.time + cooldown;
      return true;
    },
    raise(time) {
      if (raiseAt === null || time < raiseAt || !step(-1)) return false;
      reason = "recovery";
      raisedAt = time;
      raiseAt = index > 0 ? time + cooldown : null;
      return true;
    },
  };
}
