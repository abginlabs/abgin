// Motion on surfaces (D-79): connects input intents (gestures.ts) and motion channels (motion.ts) to the glass scene. It
// decides which surfaces respond, turns channel values into geometry (a deformation of the surface's shape), light, and
// the individual `translate` and `scale` of the element, and reports to the controller what has to be redrawn or
// measured again. It owns no frame loop: the controller's pass calls `update()` and asks for another frame while
// `active` is true.
//
// Ownership (D-82): while the engine moves or scales an element, the inline `translate` and `scale` of that element hold
// the author's value plus the engine's. Values the author writes meanwhile become the new base and are what remains
// at rest. Authored transitions and animations of these two properties win: the engine then applies its target at once.

import type { Scope } from "@abgin/core/lifecycle";
import { MOTION_ATTRIBUTE } from "./dom.ts";
import { parseScale } from "./geometry.ts";
import { rubberBand, springFromResponse, type SpringParameters } from "@abgin/core/motion";
import { createGestures, type Gestures, type GestureTarget } from "./gestures.ts";
import {
  createMotion,
  MAX_STEP,
  REST_VALUE,
  type MotionChannel,
  type MotionEngine,
  type MotionOptions,
} from "./motion.ts";
import type { MotionConfig } from "./motion-config.ts";
import type { Deformation } from "./shape.ts";
import type {
  MotionAnimateOptions,
  MotionController,
  MotionInfo,
  MotionSpring,
  MotionSummary,
  MotionTargets,
} from "./types.ts";

/** What the motion scene reads and writes on a surface record. */
export interface MotionSurface {
  readonly element: HTMLElement;
  motion: MotionConfig;
  /** Deformation of the drawn shape, or `null` at rest. */
  deformation: Deformation | null;
  /** Light response, 0 to 1. */
  glow: number;
  /** Pointer in viewport px while it is over the surface. */
  pointer: Readonly<{ x: number; y: number }> | null;
}

/** A glass group as a motion target (its merge distance). */
export interface MotionGroup {
  readonly element: HTMLElement;
}

export interface MotionSceneHost<S extends MotionSurface, G extends MotionGroup> {
  readonly document: Document;
  readonly scope: Scope;
  surface(element: Element): S | null;
  group(element: Element): G | null;
  /** Whether the engine may move this surface at all (glass above `lite`, a ready backend, motion enabled). */
  eligible(s: S): boolean;
  /** Whether the engine draws this surface now, so it can deform and light it. */
  drawn(s: S): boolean;
  /** Whether the surface is a control, which responds to hover, press, and focus. */
  control(s: S): boolean;
  /** Viewport px per CSS px of the surface's `translate`. */
  translationScale(s: S): Readonly<{ x: number; y: number }>;
  /** The morph progress drawn now. */
  progress(s: S): number;
  /** Merge distance of a group from its token, in CSS px, and whether its changes are animated with which motion. */
  mergeConfig(g: G): { readonly distance: number; readonly motion: MotionConfig };
  /** The shape, the light, or the box of the surface changed; the morph progress or a merge distance changed. */
  reshape(s: S): void;
  relight(s: S): void;
  /** `settling`: an authored transition moves the element to its new box (D-82). */
  moved(s: S, settling: boolean): void;
  remorph(s: S): void;
  remerge(g: G): void;
  /** The engine wrote the element's `style`. */
  wrote(element: HTMLElement): void;
  request(): void;
}

export interface MotionScene<S extends MotionSurface, G extends MotionGroup> {
  readonly controller: MotionController;
  readonly active: boolean;
  /** Start of a pass: advances every channel and applies what changed. */
  update(time: number): void;
  /** End of a pass: which surfaces are managed now. */
  sync(surfaces: Iterable<S>): void;
  /** Animated values, or `undefined` when the token applies. */
  morph(s: S): number | undefined;
  merge(g: G): number | undefined;
  /** A morph token changed: move there from the value drawn now. */
  morphTo(s: S, from: number, to: number): void;
  mergeTo(g: G, from: number, to: number): void;
  /** Whether the element is moving (its box changes every frame). */
  moving(s: S): boolean;
  /** The author changed the element's inline style or class while the engine moves it. */
  authored(s: S): void;
  /** `controller.morph()` sets the progress itself: an animation of it ends. */
  stopMorph(s: S): void;
  release(target: S | G): void;
  /** Ends every motion on its target (the page is hidden). */
  finish(): void;
  dispose(): void;
}

/** How long an activation without a press (Enter, assistive technology) shows the pressed state, in milliseconds. */
const PULSE = 90;
/** A pressed edge moves at most this far, in CSS px, so large surfaces stay subtle. */
const MAX_PRESS_INSET = 4;
const GLOW = { hover: 0.65, focus: 0.5, press: 1 } as const;
const PRESETS: Readonly<Record<string, SpringParameters>> = Object.freeze({
  snappy: springFromResponse(0.3, 0.86),
  smooth: springFromResponse(0.45, 1),
  bouncy: springFromResponse(0.5, 0.7),
});

interface State {
  managed: boolean;
  attribute: string;
  hover: boolean;
  pressed: boolean;
  focused: boolean;
  /** Animation time left and the last frame that advanced it. */
  pulse: { remaining: number; last: number | null } | null;
  dragging: boolean;
  /** Displacement from a drag stretches the shape until it is back at rest. */
  elastic: boolean;
  dragX: number;
  dragY: number;
  /** The author animates `translate` or `scale` of the element (D-82). */
  conflict: "transition" | "animation" | null;
  /** The author's inline values, the computed values the engine composes with, and what it wrote last. */
  saved: {
    translate: string;
    scale: string;
    hadStyle: boolean;
    baseTranslate: string[];
    baseScale: readonly [number, number];
    wroteTranslate: string;
    wroteScale: string;
  } | null;
}

/**
 * What the author animates on the properties the engine moves elements with, or `null` (D-82). Read before the engine
 * writes anything, so its own writes never count.
 */
function conflictOf(element: HTMLElement, style: CSSStyleDeclaration): "transition" | "animation" | null {
  const properties = style.transitionProperty.split(",").map((v) => v.trim());
  const seconds = (list: string): number[] =>
    list.split(",").map((v) => Number.parseFloat(v) * (v.trim().endsWith("ms") ? 0.001 : 1) || 0);
  const durations = seconds(style.transitionDuration);
  const delays = seconds(style.transitionDelay);
  for (const [i, property] of properties.entries()) {
    if (property !== "all" && property !== "translate" && property !== "scale") continue;
    const total = (durations[i % durations.length] ?? 0) + (delays[i % delays.length] ?? 0);
    if (total > 0) return "transition";
  }
  for (const animation of element.getAnimations()) {
    if (animation.playState !== "running" || "transitionProperty" in animation) continue;
    const effect = animation.effect as KeyframeEffect | null;
    for (const frame of typeof effect?.getKeyframes === "function" ? effect.getKeyframes() : [])
      if ("translate" in frame || "scale" in frame) return "animation";
  }
  return null;
}

/** Elements already reported, so a conflict is logged once. */
const warned = new WeakSet<Element>();

const round = (v: number): number => Math.round(v * 1000) / 1000;

/** Splits a computed `translate` at spaces outside parentheses. */
function splitTranslate(value: string): string[] {
  if (!value || value === "none") return ["0px", "0px"];
  const parts = value.match(/(?:[^\s(]|\([^)]*\))+/g) ?? ["0px"];
  return [parts[0], parts[1] ?? "0px", ...parts.slice(2)];
}

const sum = (base: string, v: number): string => (base === "0px" ? `${round(v)}px` : `calc(${base} + ${round(v)}px)`);

export function createMotionScene<S extends MotionSurface, G extends MotionGroup>(
  host: MotionSceneHost<S, G>,
): MotionScene<S, G> {
  const states = new Map<S, State>();
  /** Groups whose merge distance was animated. */
  const groups = new Set<G>();
  let gestures: Gestures | null = null;
  let disposed = false;

  const motion: MotionEngine<S | G> = createMotion<S | G>({
    changed(target, channels) {
      if (!("motion" in target)) {
        host.remerge(target);
        return;
      }
      apply(target, channels);
    },
    request: () => {
      host.request();
    },
  });

  const stateOf = (s: S): State => {
    let state = states.get(s);
    if (!state) {
      state = {
        managed: false,
        attribute: "",
        hover: false,
        pressed: false,
        focused: false,
        pulse: null,
        dragging: false,
        elastic: false,
        dragX: 0,
        dragY: 0,
        conflict: null,
        saved: null,
      };
      states.set(s, state);
    }
    return state;
  };
  const value = (s: S, channel: MotionChannel): number => motion.value(s, channel) ?? REST_VALUE[channel];
  const springOf = (spring: MotionSpring | undefined, config: MotionConfig): Partial<SpringParameters> =>
    spring === undefined
      ? config.spring
      : typeof spring === "string"
        ? (PRESETS[spring] ?? config.spring)
        : { ...config.spring, ...spring };

  // Channel values to geometry, light, and element position.

  function apply(s: S, channels: ReadonlySet<MotionChannel>): void {
    const state = stateOf(s);
    if (channels.has("x") || channels.has("y") || channels.has("scale")) {
      if (state.elastic && !state.dragging && !motion.moving(s, "x") && !motion.moving(s, "y")) state.elastic = false;
      writePosition(s, state);
      host.moved(s, state.conflict === "transition");
    }
    if (channels.has("press") || channels.has("x") || channels.has("y")) deform(s, state);
    if (channels.has("glow")) {
      s.glow = s.motion.glow * Math.max(0, value(s, "glow"));
      host.relight(s);
    }
    if (channels.has("morph")) host.remorph(s);
  }

  function deform(s: S, state: State): void {
    const press = s.motion.press * value(s, "press");
    let stretchX = 0;
    let stretchY = 0;
    if (state.elastic && s.motion.dragLimit > 0) {
      const x = value(s, "x") / s.motion.dragLimit;
      const y = value(s, "y") / s.motion.dragLimit;
      stretchX = s.motion.stretch * Math.min(1, Math.abs(x));
      stretchY = s.motion.stretch * Math.min(1, Math.abs(y));
    }
    const next: Deformation | null =
      Math.abs(press) < 1e-5 && stretchX < 1e-5 && stretchY < 1e-5
        ? null
        : { press, stretchX, stretchY, maxInset: MAX_PRESS_INSET };
    if (next === null && s.deformation === null) return;
    s.deformation = next;
    host.reshape(s);
  }

  /** Writes the element's individual `translate` and `scale`, composed with the author's; restores them at rest. */
  function writePosition(s: S, state: State): void {
    const { element } = s;
    const x = value(s, "x");
    const y = value(s, "y");
    const k = value(s, "scale");
    const rest = x === 0 && y === 0 && k === 1 && !state.dragging;
    if (rest) {
      restorePosition(s, state);
      return;
    }
    if (!state.saved) {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element);
      state.saved = {
        translate: element.style.translate,
        scale: element.style.scale,
        hadStyle: element.hasAttribute("style"),
        baseTranslate: splitTranslate(style?.translate ?? "none"),
        baseScale: parseScale(style?.scale ?? "none") ?? [1, 1],
        wroteTranslate: element.style.translate,
        wroteScale: element.style.scale,
      };
    } else adopt(s, state.saved);
    const { saved } = state;
    const [bx = "0px", by = "0px", ...rest3d] = saved.baseTranslate;
    element.style.translate = [sum(bx, x), sum(by, y), ...rest3d].join(" ");
    const [sx, sy] = saved.baseScale;
    if (k !== 1) element.style.scale = sx === sy ? `${round(sx * k)}` : `${round(sx * k)} ${round(sy * k)}`;
    else element.style.scale = saved.scale;
    // As the browser serializes them, to recognize values the author writes later.
    saved.wroteTranslate = element.style.translate;
    saved.wroteScale = element.style.scale;
    host.wrote(element);
  }

  /** Inline values that are not the engine's are the author's: they become the base (D-82). */
  function adopt(s: S, saved: NonNullable<State["saved"]>): void {
    const { element } = s;
    const translated = element.style.translate !== saved.wroteTranslate;
    const scaled = element.style.scale !== saved.wroteScale;
    if (!translated && !scaled) return;
    if (translated) saved.translate = element.style.translate;
    if (scaled) saved.scale = element.style.scale;
    saved.hadStyle = true;
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    if (!style) return;
    // With an authored transition the computed value is on its way; the inline one is where it goes.
    const transitions = states.get(s)?.conflict === "transition";
    if (translated)
      saved.baseTranslate = splitTranslate(transitions && saved.translate ? saved.translate : style.translate);
    if (scaled) saved.baseScale = parseScale(transitions && saved.scale ? saved.scale : style.scale) ?? [1, 1];
  }

  /** Reads the base again without the engine's values: a class may have changed it. */
  function rebase(s: S, saved: NonNullable<State["saved"]>): void {
    const { style } = s.element;
    style.translate = saved.translate;
    style.scale = saved.scale;
    const computed = s.element.ownerDocument.defaultView?.getComputedStyle(s.element);
    if (!computed) return;
    saved.baseTranslate = splitTranslate(computed.translate);
    saved.baseScale = parseScale(computed.scale) ?? [1, 1];
    saved.wroteTranslate = style.translate;
    saved.wroteScale = style.scale;
  }

  /** Whether the author animates what the engine would move (D-82); reported once per element. */
  function conflict(s: S, state: State): "transition" | "animation" | null {
    if (state.saved) return state.conflict;
    const { element } = s;
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    state.conflict = style ? conflictOf(element, style) : null;
    if (state.conflict && !warned.has(element)) {
      warned.add(element);
      console.warn(
        `Abgin: this element has a CSS ${state.conflict} of "translate" or "scale". The motion engine moves elements with ` +
          "these properties, so it applies its target at once instead of animating it. Animate other properties, or wrap " +
          "the element (see the motion documentation of @abgin/glass).",
        element,
      );
    }
    return state.conflict;
  }

  function restorePosition(s: S, state: State): void {
    const { saved } = state;
    if (!saved) return;
    adopt(s, saved);
    state.saved = null;
    const { style } = s.element;
    style.translate = saved.translate;
    style.scale = saved.scale;
    // Leave the markup as it was: no empty style attribute where there was none.
    if (!saved.hadStyle && style.length === 0) s.element.removeAttribute("style");
    host.wrote(s.element);
  }

  // Input.

  function light(s: S, state: State): void {
    const target = Math.max(
      state.pressed ? GLOW.press : 0,
      state.hover ? GLOW.hover : 0,
      state.focused ? GLOW.focus : 0,
    );
    const allowed = s.motion.reduced && !s.motion.reducedLight ? 0 : target;
    if (motion.target(s, "glow") === allowed) return;
    if (motion.value(s, "glow") === undefined && allowed === 0) return;
    void motion.to(s, "glow", allowed, { spring: s.motion.spring, instant: s.motion.reduced });
  }

  function press(s: S, on: boolean): void {
    const state = stateOf(s);
    state.pressed = on;
    if (!s.motion.reduced) {
      if (on || motion.value(s, "press") !== undefined)
        void motion.to(s, "press", on ? 1 : 0, { spring: s.motion.spring });
    }
    light(s, state);
  }

  const surfaceOf = (target: GestureTarget): S | null => {
    const s = host.surface(target.element);
    return s && states.get(s)?.managed ? s : null;
  };

  const input = {
    find(element: Element): GestureTarget | null {
      const s = host.surface(element);
      const state = s && states.get(s);
      if (!s || !state?.managed) return null;
      const interactive = host.drawn(s) && host.control(s);
      // Elastic drag is decorative movement: reduced motion disables it.
      const drag = s.motion.reduced ? null : s.motion.drag;
      return interactive || drag ? { element: s.element, interactive, drag } : null;
    },
    hover(target: GestureTarget, point: { x: number; y: number } | null): void {
      const s = surfaceOf(target);
      if (!s) return;
      const state = stateOf(s);
      state.hover = point !== null;
      // A light that follows the pointer is movement; without it the response is uniform.
      if (point && !s.motion.reduced) {
        s.pointer = point;
        if (s.glow > 0) host.relight(s);
      }
      light(s, state);
    },
    press(target: GestureTarget, pressed: boolean, point: { x: number; y: number } | null): void {
      const s = surfaceOf(target);
      if (!s) return;
      if (point && !s.motion.reduced) s.pointer = point;
      else if (pressed) s.pointer = null;
      press(s, pressed);
    },
    focus(target: GestureTarget, focused: boolean): void {
      const s = surfaceOf(target);
      if (!s) return;
      const state = stateOf(s);
      state.focused = focused;
      if (focused && !state.hover) s.pointer = null;
      light(s, state);
    },
    activate(target: GestureTarget): void {
      const s = surfaceOf(target);
      if (s) pulse(s);
    },
    dragStart(target: GestureTarget): void {
      const s = surfaceOf(target);
      if (!s) return;
      const state = stateOf(s);
      state.dragging = true;
      state.elastic = true;
      conflict(s, state);
      // Grabbed on its way back: continue from where it is.
      state.dragX = value(s, "x");
      state.dragY = value(s, "y");
      motion.set(s, "x", state.dragX);
      motion.set(s, "y", state.dragY);
      writeAttribute(s, state);
    },
    dragMove(target: GestureTarget, dx: number, dy: number): void {
      const s = surfaceOf(target);
      const state = s && stateOf(s);
      if (!s || !state?.dragging) return;
      const k = host.translationScale(s);
      const { dragLimit: limit, dragElasticity: elasticity } = s.motion;
      const place = (start: number, distance: number): number =>
        Math.min(limit, Math.max(-limit, start + rubberBand(distance, limit, elasticity)));
      motion.set(s, "x", place(state.dragX, dx / k.x));
      motion.set(s, "y", place(state.dragY, dy / k.y));
    },
    dragEnd(target: GestureTarget, vx: number, vy: number, cancelled: boolean): void {
      const s = host.surface(target.element);
      const state = s && states.get(s);
      if (!s || !state?.dragging) return;
      state.dragging = false;
      writeAttribute(s, state);
      const k = host.translationScale(s);
      const speed = (v: number): number => (cancelled ? 0 : v * s.motion.dragElasticity);
      const options = (v: number): MotionOptions => ({
        spring: s.motion.spring,
        velocity: speed(v),
        instant: s.motion.reduced || state.conflict !== null,
      });
      void motion.to(s, "x", 0, options(vx / k.x));
      void motion.to(s, "y", 0, options(vy / k.y));
    },
  };

  function pulse(s: S): void {
    if (s.motion.reduced) return;
    const state = stateOf(s);
    s.pointer = null;
    press(s, true);
    state.pulse = { remaining: PULSE, last: null };
    host.request();
  }

  // Which surfaces are managed.

  function writeAttribute(s: S, state: State): void {
    const parts: string[] = [];
    if (state.managed) {
      if (host.drawn(s) && host.control(s)) parts.push("press");
      if (s.motion.drag && !s.motion.reduced) parts.push(s.motion.drag === "both" ? "drag" : `drag-${s.motion.drag}`);
      if (state.dragging) parts.push("dragging");
    }
    const next = parts.join(" ");
    // Compared with the DOM as well: a library that morphs markup may have removed the attribute.
    if (next === state.attribute && (s.element.getAttribute(MOTION_ATTRIBUTE) ?? "") === next) return;
    state.attribute = next;
    if (next) s.element.setAttribute(MOTION_ATTRIBUTE, next);
    else s.element.removeAttribute(MOTION_ATTRIBUTE);
  }

  function unmanage(s: S, state: State): void {
    state.managed = false;
    gestures?.cancel(s.element);
    motion.release(s);
    restorePosition(s, state);
    state.hover = state.pressed = state.focused = state.dragging = state.elastic = false;
    state.pulse = null;
    writeAttribute(s, state);
    s.pointer = null;
    s.glow = 0;
    if (s.deformation) {
      s.deformation = null;
      host.reshape(s);
    }
  }

  const scene: MotionScene<S, G> = {
    get active() {
      if (disposed) return false;
      if (motion.active) return true;
      for (const state of states.values()) if (state.pulse !== null) return true;
      return false;
    },
    update(time) {
      if (disposed) return;
      for (const [s, state] of states) {
        const pulse = state.pulse;
        if (!pulse) continue;
        // Use the spring's frame-step limit so a long task cannot consume the pulse before it is drawn.
        if (pulse.last !== null) pulse.remaining -= Math.min(MAX_STEP * 1000, Math.max(0, time - pulse.last));
        pulse.last = time;
        if (pulse.remaining > 0) continue;
        state.pulse = null;
        press(s, false);
      }
      motion.update(time);
    },
    sync(surfaces) {
      if (disposed) return;
      for (const s of surfaces) {
        const known = states.get(s);
        const managed = host.eligible(s);
        if (!managed) {
          if (known?.managed) unmanage(s, known);
          continue;
        }
        const state = known ?? stateOf(s);
        if (!state.managed) {
          state.managed = true;
          gestures ??= createGestures(host.document, host.scope, input);
        }
        if (s.motion.reduced) {
          if (state.dragging) gestures?.cancel(s.element);
          if (motion.moving(s)) motion.finish(s);
          if (motion.value(s, "press")) motion.set(s, "press", 0);
        }
        writeAttribute(s, state);
      }
      for (const g of groups) if (motion.moving(g) && host.mergeConfig(g).motion.reduced) motion.finish(g);
    },
    morph: (s) => motion.value(s, "morph"),
    merge: (g) => motion.value(g, "merge"),
    morphTo(s, from, to) {
      void motion.to(s, "morph", to, {
        ...(motion.value(s, "morph") === undefined ? { from } : {}),
        spring: s.motion.spring,
        instant: s.motion.reduced,
      });
    },
    mergeTo(g, from, to) {
      const { motion: config } = host.mergeConfig(g);
      groups.add(g);
      void motion.to(g, "merge", to, {
        ...(motion.value(g, "merge") === undefined ? { from } : {}),
        spring: config.spring,
        instant: config.reduced,
      });
    },
    moving(s) {
      return (
        motion.moving(s, "x") || motion.moving(s, "y") || motion.moving(s, "scale") || states.get(s)?.dragging === true
      );
    },
    authored(s) {
      const state = states.get(s);
      if (!state?.saved) return;
      adopt(s, state.saved);
      // Without a transition the base can be read again at once; with one, that would start it.
      if (state.conflict === null) rebase(s, state.saved);
      writePosition(s, state);
      host.moved(s, state.conflict === "transition");
    },
    stopMorph(s) {
      motion.release(s, "morph");
    },
    release(target) {
      if ("motion" in target) {
        const state = states.get(target);
        if (state) unmanage(target, state);
        states.delete(target);
      } else groups.delete(target);
      motion.release(target);
    },
    finish() {
      motion.finish();
    },
    dispose() {
      if (disposed) return;
      for (const [s, state] of states) unmanage(s, state);
      disposed = true;
      gestures?.dispose();
      gestures = null;
      motion.dispose();
      states.clear();
      groups.clear();
    },
    controller: {
      async animate(element: Element, targets: MotionTargets, options: MotionAnimateOptions = {}): Promise<boolean> {
        const s = disposed ? null : host.surface(element);
        if (!s || !host.eligible(s)) return false;
        const state = stateOf(s);
        const rtl = element.ownerDocument.defaultView?.getComputedStyle(element).direction === "rtl";
        const x = targets.inline === undefined ? targets.x : targets.inline * (rtl ? -1 : 1);
        const wanted: [MotionChannel, number | undefined][] = [
          ["x", x],
          ["y", targets.y],
          ["scale", targets.scale === undefined ? undefined : Math.min(8, Math.max(0.05, targets.scale))],
          ["morph", targets.morph === undefined ? undefined : Math.min(1, Math.max(0, targets.morph))],
        ];
        const limit = 10000;
        const runs: Promise<boolean>[] = [];
        const places = wanted.some(([c, v]) => v !== undefined && (c === "x" || c === "y" || c === "scale"));
        const blocked = places && conflict(s, state) !== null;
        for (const [channel, target] of wanted) {
          if (target === undefined || !Number.isFinite(target)) continue;
          if (channel === "x" || channel === "y") {
            if (Math.abs(target) > limit) continue;
            // Programmatic movement is not a drag: it does not stretch the shape.
            if (!state.dragging) state.elastic = false;
          }
          runs.push(
            motion.to(s, channel, target, {
              ...(channel === "morph" && motion.value(s, "morph") === undefined ? { from: host.progress(s) } : {}),
              spring: springOf(options.spring, s.motion),
              ...(options.velocity !== undefined ? { velocity: options.velocity } : {}),
              instant: s.motion.reduced || options.instant === true || (blocked && channel !== "morph"),
            }),
          );
        }
        if (!runs.length) return false;
        return (await Promise.all(runs)).every(Boolean);
      },
      merge(element: Element, distance: number, options: MotionAnimateOptions = {}): Promise<boolean> {
        const g = disposed ? null : host.group(element);
        if (!g || !Number.isFinite(distance)) return Promise.resolve(false);
        const { distance: token, motion: config } = host.mergeConfig(g);
        groups.add(g);
        return motion.to(g, "merge", Math.min(128, Math.max(0, distance)), {
          ...(motion.value(g, "merge") === undefined ? { from: token } : {}),
          spring: springOf(options.spring, config),
          ...(options.velocity !== undefined ? { velocity: options.velocity } : {}),
          instant: config.reduced || options.instant === true || !config.enabled,
        });
      },
      press(element: Element, pressed: boolean): void {
        const s = disposed ? null : host.surface(element);
        if (!s || !states.get(s)?.managed || !host.drawn(s)) return;
        s.pointer = null;
        press(s, pressed);
      },
      pulse(element: Element): void {
        const s = disposed ? null : host.surface(element);
        if (s && states.get(s)?.managed && host.drawn(s)) pulse(s);
      },
      cancel(element?: Element): void {
        if (disposed) return;
        for (const [s, state] of states) {
          if (element && s.element !== element) continue;
          gestures?.cancel(s.element);
          state.pulse = null;
          state.pressed = false;
          for (const channel of ["x", "y", "scale", "press"] as const)
            if (motion.value(s, channel) !== undefined) motion.set(s, channel, REST_VALUE[channel]);
          if (motion.moving(s, "morph")) motion.finish(s);
          light(s, state);
        }
        for (const g of groups) if (!element || g.element === element) motion.finish(g);
      },
      inspect(element: Element): MotionInfo | null {
        const s = host.surface(element);
        const state = s && states.get(s);
        if (!s) return null;
        return {
          enabled: s.motion.enabled,
          reduced: s.motion.reduced,
          managed: state?.managed ?? false,
          moving: motion.moving(s),
          pressed: state?.pressed ?? false,
          hovered: state?.hover ?? false,
          focused: state?.focused ?? false,
          dragging: state?.dragging ?? false,
          conflict: state?.conflict ?? null,
          press: value(s, "press"),
          glow: value(s, "glow"),
          x: value(s, "x"),
          y: value(s, "y"),
          scale: value(s, "scale"),
          morph: motion.value(s, "morph") ?? null,
          velocity: { x: motion.velocity(s, "x"), y: motion.velocity(s, "y"), scale: motion.velocity(s, "scale") },
        };
      },
      stats(): MotionSummary {
        let managed = 0;
        let pressed = 0;
        for (const state of states.values()) {
          if (state.managed) managed++;
          if (state.pressed) pressed++;
        }
        return { managed, pressed, listening: gestures !== null, ...motion.stats() };
      },
    },
  };
  return scene;
}
