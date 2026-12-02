// Frame scheduler (ARCHITECTURE.md section 2): runs tasks in the next animation frame and requests a frame
// only while a task is pending, so an idle page does no work (D-05, D-21). Nothing runs at import time.

export type FrameTask = (time: number) => void;

export interface FrameSchedulerOptions {
  /** Defaults to `requestAnimationFrame`, or a 16 ms timeout where it does not exist. */
  request?: (callback: (time: number) => void) => unknown;
  /** Cancels a value returned by `request`. */
  cancel?: (handle: unknown) => void;
  /** Receives errors thrown by tasks; defaults to rethrowing after every task of the frame ran. */
  onError?: (error: unknown) => void;
}

export interface FrameScheduler {
  /** Runs `task` once in the next frame (scheduling it again before then is a no-op); false after dispose. */
  schedule(task: FrameTask): boolean;
  /** Removes a pending task. */
  cancel(task: FrameTask): void;
  /** Number of tasks waiting for the next frame. */
  readonly pending: number;
  /** Whether a frame is currently requested. */
  readonly requested: boolean;
  readonly disposed: boolean;
  /** Cancels the pending frame and drops pending tasks. Idempotent. */
  dispose(): void;
}

function defaultRequest(callback: (time: number) => void): unknown {
  const raf = (globalThis as { requestAnimationFrame?: (cb: (t: number) => void) => number }).requestAnimationFrame;
  if (typeof raf === "function") return raf.call(globalThis, callback);
  return setTimeout(() => {
    callback(performance.now());
  }, 16);
}

function defaultCancel(handle: unknown): void {
  const caf = (globalThis as { cancelAnimationFrame?: (h: number) => void }).cancelAnimationFrame;
  if (typeof caf === "function" && typeof handle === "number") caf.call(globalThis, handle);
  else clearTimeout(handle as Parameters<typeof clearTimeout>[0]);
}

export function createFrameScheduler(options: FrameSchedulerOptions = {}): FrameScheduler {
  const request = options.request ?? defaultRequest;
  const cancel = options.cancel ?? defaultCancel;
  let tasks = new Set<FrameTask>();
  let handle: unknown = null;
  let disposed = false;

  const run = (time: number): void => {
    handle = null;
    const due = tasks;
    tasks = new Set(); // tasks scheduled while running go to the next frame
    const errors: unknown[] = [];
    for (const task of due) {
      try {
        task(time);
      } catch (error) {
        if (options.onError) options.onError(error);
        else errors.push(error);
      }
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Frame tasks failed.");
  };

  return {
    schedule(task) {
      if (disposed) return false;
      tasks.add(task);
      handle ??= request(run);
      return true;
    },
    cancel(task) {
      tasks.delete(task);
      if (tasks.size === 0 && handle !== null) {
        cancel(handle);
        handle = null;
      }
    },
    get pending() {
      return tasks.size;
    },
    get requested() {
      return handle !== null;
    },
    get disposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      tasks.clear();
      if (handle !== null) cancel(handle);
      handle = null;
    },
  };
}
