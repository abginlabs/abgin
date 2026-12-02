import { describe, expect, it, vi } from "vitest";
import {
  clearFeatureCache,
  matchesMedia,
  supportsBackdropFilter,
  supportsCSS,
  supportsMediaFeature,
} from "../src/features.ts";
import { createFrameScheduler } from "../src/scheduler.ts";

function manualFrames(): {
  request: (cb: (t: number) => void) => number;
  cancel: (h: unknown) => void;
  requests: number;
  flush: (t?: number) => void;
} {
  let next: ((t: number) => void) | null = null;
  const state = {
    requests: 0,
    request(cb: (t: number) => void): number {
      state.requests++;
      next = cb;
      return state.requests;
    },
    cancel(): void {
      next = null;
    },
    flush(t = 16): void {
      const cb = next;
      next = null;
      cb?.(t);
    },
  };
  return state;
}

describe("frame scheduler", () => {
  it("requests no frame while idle and one frame for any number of tasks", () => {
    const frames = manualFrames();
    const scheduler = createFrameScheduler(frames);
    expect(frames.requests).toBe(0);
    const a = vi.fn();
    const b = vi.fn();
    scheduler.schedule(a);
    scheduler.schedule(a);
    scheduler.schedule(b);
    expect(frames.requests).toBe(1);
    expect(scheduler.pending).toBe(2);
    frames.flush(20);
    expect(a).toHaveBeenCalledExactlyOnceWith(20);
    expect(b).toHaveBeenCalledOnce();
    expect(scheduler.requested).toBe(false);
    frames.flush();
    expect(frames.requests).toBe(1);
  });

  it("defers tasks scheduled during a frame to the next frame", () => {
    const frames = manualFrames();
    const scheduler = createFrameScheduler(frames);
    const later = vi.fn();
    scheduler.schedule(() => scheduler.schedule(later));
    frames.flush();
    expect(later).not.toHaveBeenCalled();
    frames.flush();
    expect(later).toHaveBeenCalledOnce();
  });

  it("cancels the frame when the last task is removed, and ignores work after dispose", () => {
    const frames = manualFrames();
    const scheduler = createFrameScheduler(frames);
    const task = vi.fn();
    scheduler.schedule(task);
    scheduler.cancel(task);
    expect(scheduler.requested).toBe(false);
    scheduler.dispose();
    scheduler.dispose();
    expect(scheduler.schedule(task)).toBe(false);
    expect(frames.requests).toBe(1);
  });

  it("runs every task even if one throws, then reports the error", () => {
    const frames = manualFrames();
    const errors: unknown[] = [];
    const scheduler = createFrameScheduler({ ...frames, onError: (e) => errors.push(e) });
    const ok = vi.fn();
    scheduler.schedule(() => {
      throw new Error("x");
    });
    scheduler.schedule(ok);
    frames.flush();
    expect(ok).toHaveBeenCalled();
    expect(errors).toHaveLength(1);
  });
});

describe("feature detection outside a browser", () => {
  it("answers unsupported or no match without touching browser globals", () => {
    clearFeatureCache();
    expect(supportsCSS("backdrop-filter", "blur(1px)")).toBe(false);
    expect(supportsBackdropFilter()).toBe(false);
    expect(matchesMedia("(prefers-color-scheme: dark)")).toBe(false);
    expect(supportsMediaFeature("(prefers-reduced-transparency: reduce)")).toBe(false);
  });

  it("caches CSS.supports results", () => {
    clearFeatureCache();
    const supports = vi.fn(() => true);
    vi.stubGlobal("CSS", { supports });
    expect(supportsCSS("display", "grid")).toBe(true);
    expect(supportsCSS("display", "grid")).toBe(true);
    expect(supports).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    clearFeatureCache();
  });
});
