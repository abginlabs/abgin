// The motion scene (motion-scene.ts) as a separate chunk (D-85). The engine loads it together with the backend when a
// surface with motion is drawn on the GPU; pages whose surfaces all have `data-glass-motion="none"`, or that never leave
// the CSS material, never load it. Until it is there, and if it cannot be loaded, nothing moves: morphs and merge
// distances take their token values at once, as they do with motion switched off.

import type { MotionGroup, MotionScene, MotionSceneHost, MotionSurface } from "./motion-scene.ts";
import type { MotionAnimateOptions, MotionInfo, MotionSummary, MotionTargets } from "./types.ts";

export interface LazyMotionScene<S extends MotionSurface, G extends MotionGroup> extends MotionScene<S, G> {
  /** Loads the scene; every call shares one import. Never rejects. */
  load(): Promise<void>;
}

const AT_REST: MotionSummary = Object.freeze({
  managed: 0,
  pressed: 0,
  listening: false,
  targets: 0,
  channels: 0,
  updates: 0,
  lastUpdateMs: 0,
  maxUpdateMs: 0,
});

export function createLazyMotionScene<S extends MotionSurface, G extends MotionGroup>(
  host: MotionSceneHost<S, G>,
  failed: (error: unknown) => void,
): LazyMotionScene<S, G> {
  let scene: MotionScene<S, G> | null = null;
  let loading: Promise<void> | null = null;
  let disposed = false;

  const load = (): Promise<void> =>
    (loading ??= import("./motion-scene.ts").then((module) => {
      if (disposed) return;
      scene = module.createMotionScene(host);
      host.request();
    }, failed));

  return {
    load,
    get active() {
      return scene?.active ?? false;
    },
    update(time) {
      scene?.update(time);
    },
    sync(surfaces) {
      if (scene) {
        scene.sync(surfaces);
        return;
      }
      if (disposed) return;
      for (const s of surfaces) {
        if (!host.eligible(s)) continue;
        void load();
        return;
      }
    },
    morph: (s) => scene?.morph(s),
    merge: (g) => scene?.merge(g),
    morphTo(s, from, to) {
      scene?.morphTo(s, from, to);
    },
    mergeTo(g, from, to) {
      scene?.mergeTo(g, from, to);
    },
    moving: (s) => scene?.moving(s) ?? false,
    authored(s) {
      scene?.authored(s);
    },
    stopMorph(s) {
      scene?.stopMorph(s);
    },
    release(target) {
      scene?.release(target);
    },
    finish() {
      scene?.finish();
    },
    dispose() {
      disposed = true;
      scene?.dispose();
    },
    controller: {
      async animate(element: Element, targets: MotionTargets, options?: MotionAnimateOptions): Promise<boolean> {
        if (!scene) {
          const s = disposed ? null : host.surface(element);
          if (!s || !host.eligible(s)) return false;
          await load();
        }
        return scene?.controller.animate(element, targets, options) ?? false;
      },
      async merge(element: Element, distance: number, options?: MotionAnimateOptions): Promise<boolean> {
        if (!scene) {
          if (disposed || !host.group(element)) return false;
          await load();
        }
        return scene?.controller.merge(element, distance, options) ?? false;
      },
      press(element, pressed) {
        scene?.controller.press(element, pressed);
      },
      pulse(element) {
        scene?.controller.pulse(element);
      },
      cancel(element) {
        scene?.controller.cancel(element);
      },
      inspect(element): MotionInfo | null {
        if (scene) return scene.controller.inspect(element);
        const s = host.surface(element);
        return (
          s && {
            enabled: s.motion.enabled,
            reduced: s.motion.reduced,
            managed: false,
            moving: false,
            pressed: false,
            hovered: false,
            focused: false,
            dragging: false,
            conflict: null,
            press: 0,
            glow: 0,
            x: 0,
            y: 0,
            scale: 1,
            morph: null,
            velocity: { x: 0, y: 0, scale: 0 },
          }
        );
      },
      stats: () => scene?.controller.stats() ?? AT_REST,
    },
  };
}
