// Input (D-79): pointer, keyboard, and focus events become hover, press, focus, activation, and drag intents. One set of
// delegated listeners per document, whatever the number of surfaces; `pointermove` is listened to only while a pointer
// is over or on a managed surface. Every listener is passive except the two that must be able to prevent a default: the
// click after a drag, and a native drag of a surface that the engine drags. Nothing else is prevented, so activation,
// focus, scrolling, text selection, and form input keep their native behavior.

import type { Scope } from "@abgin/core/lifecycle";
import { isElement } from "./dom.ts";

export type DragAxis = "x" | "y" | "both";

/** What the input layer needs to know about a managed surface. */
export interface GestureTarget {
  readonly element: HTMLElement;
  /** Responds to hover, press, and focus. */
  readonly interactive: boolean;
  readonly drag: DragAxis | null;
}

export interface GestureHost {
  /** The managed surface of an element, or `null`. */
  find(element: Element): GestureTarget | null;
  /** The pointer is over the surface (`x`, `y` in viewport px), or left it (`null`). */
  hover(target: GestureTarget, point: Readonly<{ x: number; y: number }> | null): void;
  /** Pressed by a pointer (with its position) or a key, or released. `cancelled`: not by lifting the pointer or key. */
  press(target: GestureTarget, pressed: boolean, point: Readonly<{ x: number; y: number }> | null): void;
  /** Keyboard focus that should be visible (`:focus-visible`) arrived or left. */
  focus(target: GestureTarget, focused: boolean): void;
  /** Activated without a press: Enter, assistive technology, or `element.click()`. */
  activate(target: GestureTarget): void;
  dragStart(target: GestureTarget): void;
  /** Distance from the start of the drag, in viewport px, limited to the allowed axis. */
  dragMove(target: GestureTarget, dx: number, dy: number): void;
  /** Released with a velocity (viewport px per second), or cancelled (velocity 0). */
  dragEnd(target: GestureTarget, vx: number, vy: number, cancelled: boolean): void;
}

export interface Gestures {
  /** Ends every press, hover, and drag on a surface (all of them without one) as cancelled. */
  cancel(element?: Element): void;
  /** Whether a drag of the surface is in progress. */
  dragging(element: Element): boolean;
  dispose(): void;
}

/** Distance a pointer moves before a press becomes a drag, in CSS px. */
const DRAG_THRESHOLD = { mouse: 4, pen: 6, touch: 10 } as const;
/** A press is released when its pointer is this far outside the surface, in CSS px. */
const PRESS_MARGIN = 12;
/** Pointer samples older than this do not count toward the release velocity, in milliseconds. */
const VELOCITY_WINDOW = 100;
/** A pointer that rested this long before its release has no velocity, in milliseconds. */
const VELOCITY_PAUSE = 60;
/** A pointer click this long after a drag belongs to it, in milliseconds. */
const CLICK_AFTER_DRAG = 500;
/** Release velocity bound, CSS px per second. */
const MAX_VELOCITY = 4000;

/** Controls that keep their own pointer behavior inside a draggable surface. */
const OWN_POINTER = 'input, textarea, select, option, [contenteditable=""], [contenteditable="true"], video, audio';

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

interface Press {
  readonly id: number;
  readonly target: GestureTarget;
  readonly x: number;
  readonly y: number;
  readonly type: keyof typeof DRAG_THRESHOLD;
  readonly draggable: boolean;
  down: boolean;
  dragging: boolean;
  samples: PointerSample[];
}

export function createGestures(doc: Document, parent: Scope, host: GestureHost): Gestures {
  const view = doc.defaultView as Window & typeof globalThis;
  const scope = parent.child();
  const presses = new Map<number, Press>();
  let hovered: GestureTarget | null = null;
  let focused: GestureTarget | null = null;
  let keyed: GestureTarget | null = null;
  /** The click that the browser sends after a Space press must not count again. */
  let ignoreClick: Element | null = null;
  /** The pointer click that the browser may send after a drag is not an activation. */
  let blockClick: { readonly element: Element; readonly time: number } | null = null;
  let stopMoves: (() => void) | null = null;

  const pathOf = (event: Event): Element[] => event.composedPath().filter(isElement);
  const find = (event: Event): GestureTarget | null => {
    for (const el of pathOf(event)) {
      const target = host.find(el);
      if (target) return target;
    }
    return null;
  };
  const disabled = (element: Element): boolean => element.matches(':disabled, [aria-disabled="true"]');
  const point = (event: PointerEvent | MouseEvent) => ({ x: event.clientX, y: event.clientY });

  function setHover(next: GestureTarget | null, at: { x: number; y: number } | null): void {
    if (hovered && hovered.element !== next?.element) {
      const previous = hovered;
      hovered = null;
      host.hover(previous, null);
    }
    hovered = next;
    if (next) host.hover(next, at);
    watchMoves();
  }

  /** `pointermove` is needed only while a pointer is over or on a managed surface. */
  function watchMoves(): void {
    const needed = hovered !== null || presses.size > 0;
    if (needed && !stopMoves) stopMoves = scope.listen(doc, "pointermove", onMove, { capture: true, passive: true });
    else if (!needed && stopMoves) {
      stopMoves();
      stopMoves = null;
    }
  }

  function setDown(press: Press, down: boolean, at: { x: number; y: number } | null): void {
    if (press.down === down) return;
    press.down = down;
    if (press.target.interactive) host.press(press.target, down, at);
  }

  function endPress(press: Press, cancelled: boolean, at: { x: number; y: number } | null, time: number): void {
    presses.delete(press.id);
    if (press.dragging) {
      press.dragging = false;
      blockClick = cancelled ? null : { element: press.target.element, time };
      const [vx, vy] = cancelled ? [0, 0] : velocityOf(press.samples, time);
      const axis = press.target.drag;
      host.dragEnd(press.target, axis === "y" ? 0 : vx, axis === "x" ? 0 : vy, cancelled);
      try {
        press.target.element.releasePointerCapture(press.id);
      } catch {
        // The browser released it already.
      }
    }
    setDown(press, false, at);
    watchMoves();
  }

  function startDrag(press: Press): void {
    press.dragging = true;
    // A drag is not a press: the surface springs back while it moves.
    setDown(press, false, null);
    try {
      press.target.element.setPointerCapture(press.id);
    } catch {
      // The pointer is gone; the next event ends the press.
    }
    const selection = doc.getSelection();
    if (selection?.anchorNode && press.target.element.contains(selection.anchorNode)) selection.removeAllRanges();
    host.dragStart(press.target);
  }

  function onMove(event: Event): void {
    const e = event as PointerEvent;
    const press = presses.get(e.pointerId);
    if (press) {
      const dx = e.clientX - press.x;
      const dy = e.clientY - press.y;
      press.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      if (press.samples.length > 32) press.samples.shift();
      const axis = press.target.drag;
      if (press.draggable && axis && !press.dragging) {
        const along = axis === "x" ? Math.abs(dx) : axis === "y" ? Math.abs(dy) : Math.hypot(dx, dy);
        if (along >= DRAG_THRESHOLD[press.type]) startDrag(press);
      }
      if (press.dragging) host.dragMove(press.target, axis === "y" ? 0 : dx, axis === "x" ? 0 : dy);
      else {
        const r = press.target.element.getBoundingClientRect();
        const inside =
          e.clientX >= r.left - PRESS_MARGIN &&
          e.clientX <= r.right + PRESS_MARGIN &&
          e.clientY >= r.top - PRESS_MARGIN &&
          e.clientY <= r.bottom + PRESS_MARGIN;
        setDown(press, inside, point(e));
      }
    }
    if (hovered && e.pointerType !== "touch") host.hover(hovered, point(e));
  }

  scope.listen(
    doc,
    "pointerover",
    (event) => {
      const e = event as PointerEvent;
      if (e.pointerType === "touch") return;
      const target = find(e);
      setHover(target?.interactive && !disabled(target.element) ? target : null, point(e));
    },
    { capture: true, passive: true },
  );
  scope.listen(
    doc,
    "pointerout",
    (event) => {
      // The pointer left the document.
      if ((event as PointerEvent).relatedTarget === null && hovered) setHover(null, null);
    },
    { capture: true, passive: true },
  );
  scope.listen(
    doc,
    "pointerdown",
    (event) => {
      const e = event as PointerEvent;
      blockClick = null;
      if (e.button !== 0 || !e.isPrimary) return;
      const target = find(e);
      if (!target || disabled(target.element)) return;
      const stale = presses.get(e.pointerId);
      if (stale) endPress(stale, true, null, e.timeStamp);
      // Controls inside a draggable surface keep their own pointer behavior, and so do links and buttons in it.
      let own = false;
      for (const el of pathOf(e)) {
        if (el === target.element) break;
        if (el.matches(`${OWN_POINTER}, a[href], button`)) own = true;
      }
      const press: Press = {
        id: e.pointerId,
        target,
        x: e.clientX,
        y: e.clientY,
        type: e.pointerType === "touch" || e.pointerType === "pen" ? e.pointerType : "mouse",
        draggable: target.drag !== null && !own && !target.element.matches(OWN_POINTER),
        down: false,
        dragging: false,
        samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
      };
      presses.set(e.pointerId, press);
      setDown(press, true, point(e));
      watchMoves();
    },
    { capture: true, passive: true },
  );
  const up = (cancelled: boolean) => (event: Event) => {
    const e = event as PointerEvent;
    const press = presses.get(e.pointerId);
    if (!press) return;
    if (!cancelled) press.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    endPress(press, cancelled, cancelled ? null : point(e), e.timeStamp);
  };
  scope.listen(doc, "pointerup", up(false), { capture: true, passive: true });
  scope.listen(doc, "pointercancel", up(true), { capture: true, passive: true });
  // Capture can be lost without an up event (the element was removed, or a dialog took it). A touch is captured by the
  // element it started on; a drag moves the capture to the surface, and that element losing it ends nothing.
  scope.listen(
    doc,
    "lostpointercapture",
    (event) => {
      const press = presses.get((event as PointerEvent).pointerId);
      if (press?.dragging && event.target !== press.target.element) return;
      up(true)(event);
    },
    { capture: true, passive: true },
  );
  scope.listen(
    doc,
    "contextmenu",
    () => {
      for (const press of [...presses.values()]) if (!press.dragging) endPress(press, true, null, 0);
    },
    { capture: true, passive: true },
  );
  scope.listen(
    doc,
    "dragstart",
    (event) => {
      // The browser's own drag and drop would cancel the pointer.
      for (const press of presses.values())
        if (press.draggable && press.target.element.contains(event.target as Node)) event.preventDefault();
    },
    { capture: true },
  );
  scope.listen(
    doc,
    "keydown",
    (event) => {
      const e = event as KeyboardEvent;
      if (e.key === "Escape") {
        for (const press of [...presses.values()]) if (press.dragging) endPress(press, true, null, e.timeStamp);
        return;
      }
      if (e.key !== " " || e.repeat || keyed) return;
      const el = pathOf(e)[0];
      const target = el ? host.find(el) : null;
      // Only a native button presses on Space; everything else keeps its own meaning of the key.
      if (!target?.interactive || disabled(target.element) || !target.element.matches("button, [role=button], summary"))
        return;
      keyed = target;
      host.press(target, true, null);
    },
    { capture: true, passive: true },
  );
  const releaseKey = (activated: boolean): void => {
    const target = keyed;
    keyed = null;
    if (!target) return;
    ignoreClick = activated ? target.element : null;
    host.press(target, false, null);
  };
  scope.listen(
    doc,
    "keyup",
    (event) => {
      if ((event as KeyboardEvent).key === " ") releaseKey(true);
    },
    { capture: true, passive: true },
  );
  scope.listen(
    doc,
    "click",
    (event) => {
      const e = event as MouseEvent;
      // Pointer clicks have a press already (`detail` counts them); Space had one, too.
      if (e.detail !== 0) {
        // The end of a drag is not an activation. Many drags end without a click (every touch), so this covers only a
        // pointer click that follows at once: never the keyboard, assistive technology, or `element.click()`.
        const blocked = blockClick;
        blockClick = null;
        if (!blocked || e.timeStamp - blocked.time > CLICK_AFTER_DRAG || !pathOf(e).includes(blocked.element)) return;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const target = find(e);
      if (!target) return;
      if (ignoreClick === target.element) ignoreClick = null;
      else if (target.interactive && !disabled(target.element)) host.activate(target);
    },
    { capture: true },
  );
  scope.listen(
    doc,
    "focusin",
    (event) => {
      const el = pathOf(event)[0];
      const target = el ? host.find(el) : null;
      if (!target?.interactive || !target.element.matches(":focus-visible")) return;
      focused = target;
      host.focus(target, true);
    },
    { capture: true, passive: true },
  );
  scope.listen(
    doc,
    "focusout",
    () => {
      const previous = focused;
      focused = null;
      if (previous) host.focus(previous, false);
      releaseKey(false);
    },
    { capture: true, passive: true },
  );

  const gestures: Gestures = {
    cancel(element) {
      for (const press of [...presses.values()])
        if (!element || press.target.element === element) endPress(press, true, null, 0);
      if (keyed && (!element || keyed.element === element)) releaseKey(false);
      if (hovered && (!element || hovered.element === element)) setHover(null, null);
      if (focused && (!element || focused.element === element)) {
        const previous = focused;
        focused = null;
        host.focus(previous, false);
      }
    },
    dragging(element) {
      for (const press of presses.values()) if (press.dragging && press.target.element === element) return true;
      return false;
    },
    dispose() {
      gestures.cancel();
      scope.dispose();
    },
  };
  // No pressed state may outlive the interaction: the window lost focus, or the page was hidden.
  scope.listen(view, "blur", () => {
    for (const press of [...presses.values()]) endPress(press, true, null, 0);
    releaseKey(false);
  });
  scope.listen(doc, "visibilitychange", () => {
    if (doc.hidden) gestures.cancel();
  });
  return gestures;
}
