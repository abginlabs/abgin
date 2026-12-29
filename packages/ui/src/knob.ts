// Knob: `<div class="knob">` around an `<input class="knob-input" type="range">`, with an optional `.knob-value` and
// `.knob-label`. The stylesheet draws the dial from the first paint (a plain slider where scripts are off): the input is the
// cap, turned through 270 degrees from -135 (min) to +135 (max), and the wrapper draws the arc of the value. Clockwise is more,
// in both directions of writing. The range input stays the source of truth: the keyboard, the value, and what a screen
// reader hears are its own. This passes the value on as `--ab-knob-value` from 0 to 1 on the wrapper, on a spring, and lets
// you turn the knob by dragging up or down (or right or left), finer while you hold Shift, and with the mouse wheel while
// it has the focus. A drag fires `input` as it goes and one `change` at the end, as a slider does. With reduced motion the
// needle jumps.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { animate, createSpring, motionScale, readSpring } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { fractionOf, turnTo } from "./fraction.ts";

/** Marks a mounted knob, `dial`, and `dial dragging` while you turn it. */
export const KNOB_ATTRIBUTE = "data-abgin-knob";
/**
 * The custom property that holds where the needle points, from 0 (min) to 1 (max). A page can write it in its HTML too, so
 * the needle is right before this script has loaded.
 */
export const KNOB_PROPERTY = "--ab-knob-value";

/** CSS px of pointer travel for the whole range, and with Shift held. */
const TRAVEL = { normal: 200, fine: 1000 } as const;
/** Distance a pointer moves before a press becomes a drag, in CSS px. */
const SLOP = 3;
const WATCHED = ["min", "max", "step", "value", "disabled"];

interface Press {
  readonly id: number;
  /** Where the pointer was, and the knob's place then, when the drag started or Shift changed. */
  x: number;
  y: number;
  from: number;
  fine: boolean;
  dragging: boolean;
  changed: boolean;
}

/** Mount it on each knob, or let `@abgin/ui/auto` do it. */
export const knob: Behavior = /* @__PURE__ */ defineBehavior({
  name: "knob",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    if (!element.classList.contains(`${prefix}knob`)) return;
    const input = element.querySelector<HTMLInputElement>(`input.${prefix}knob-input[type="range"]`);
    if (!input) return;
    const shown = element.querySelector<HTMLElement>(`.${prefix}knob-value`);
    // A knob that writes its unit under the number shows the number alone.
    const unit = element.querySelector(`.${prefix}knob-unit`);
    const shownBefore = shown?.textContent ?? null;
    const valueBefore = element.style.getPropertyValue(KNOB_PROPERTY);

    const needle = createSpring({ value: fractionOf(input) });
    let stop: (() => void) | null = null;
    let press: Press | null = null;

    const mark = (): void => {
      element.setAttribute(KNOB_ATTRIBUTE, press?.dragging ? "dial dragging" : "dial");
    };
    const write = (): void => {
      element.style.setProperty(KNOB_PROPERTY, String(Math.round(needle.value * 1e4) / 1e4));
    };
    let scale = 1;
    const step = (dt: number): boolean => {
      needle.step(dt / scale);
      write();
      if (!needle.settled) return true;
      stop = null;
      return false;
    };
    /** The needle goes to the value: at once while you drag it or with reduced motion, on the snappy spring otherwise. */
    const update = (jump = false): void => {
      if (shown) shown.textContent = (unit ? null : input.getAttribute("aria-valuetext")) ?? input.value;
      const to = fractionOf(input);
      // A jump doesn't ask for the motion setting: after the write of the knob before it, that is a style pass of the page.
      if (jump || press?.dragging || (scale = motionScale(element)) === 0) {
        stop?.();
        stop = null;
        needle.set(to);
        write();
        return;
      }
      needle.to(to, { parameters: readSpring(element, "snappy") });
      stop ??= animate(step);
    };
    mark();
    update(true);

    scope.listen(input, "input", () => {
      update();
    });
    scope.listen(input, "change", () => {
      update();
    });
    const observer = new MutationObserver(() => {
      update();
    });
    observer.observe(input, { attributes: true, attributeFilter: WATCHED });

    const usable = (): boolean => !input.disabled && input.getAttribute("aria-disabled") !== "true";
    const fire = (type: "input" | "change"): void => {
      input.dispatchEvent(new Event(type, { bubbles: true, composed: type === "input" }));
    };

    // A drag anywhere on the dial turns it: up or right is more. The input itself takes no pointer, so the browser does not
    // move it as a flat slider.
    scope.listen(element, "pointerdown", (event) => {
      const e = event as PointerEvent;
      if (press || e.button !== 0 || !usable()) return;
      if ((e.target as Element).closest("a, button, label > input:not(.knob-input)")) return;
      e.preventDefault();
      input.focus({ preventScroll: true });
      press = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        from: fractionOf(input),
        fine: e.shiftKey,
        dragging: false,
        changed: false,
      };
    });
    scope.listen(element, "pointermove", (event) => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      const dx = e.clientX - press.x;
      const dy = press.y - e.clientY;
      if (!press.dragging) {
        if (Math.hypot(dx, dy) < SLOP) return;
        press.dragging = true;
        mark();
        try {
          element.setPointerCapture(e.pointerId);
        } catch {
          // The pointer is gone already; its pointerup or pointercancel ends the drag.
        }
      }
      // Pressing or letting go of Shift starts the drag again from here, so the knob never jumps.
      if (e.shiftKey !== press.fine) {
        Object.assign(press, { fine: e.shiftKey, x: e.clientX, y: e.clientY, from: fractionOf(input) });
        return;
      }
      if (turnTo(input, press.from + (dx + dy) / (press.fine ? TRAVEL.fine : TRAVEL.normal))) {
        press.changed = true;
        fire("input");
      }
    });
    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      const { changed } = press;
      press = null;
      mark();
      if (changed) fire("change");
      update();
    };
    scope.listen(element, "pointerup", end);
    scope.listen(element, "pointercancel", end);
    scope.listen(element, "lostpointercapture", end);

    // The wheel turns a knob that has the focus, so scrolling the page past a knob never turns it.
    scope.listen(
      element,
      "wheel",
      (event) => {
        const e = event as WheelEvent;
        if (input.ownerDocument.activeElement !== input || !usable() || e.deltaY === 0) return;
        e.preventDefault();
        try {
          if (e.deltaY < 0) input.stepUp();
          else input.stepDown();
        } catch {
          return;
        }
        fire("input");
        fire("change");
      },
      { passive: false },
    );

    scope.onDispose(() => {
      stop?.();
      observer.disconnect();
      press = null;
      element.removeAttribute(KNOB_ATTRIBUTE);
      element.style.setProperty(KNOB_PROPERTY, valueBefore);
      if (element.getAttribute("style") === "") element.removeAttribute("style");
      if (shown && shownBefore !== null) shown.textContent = shownBefore;
    });
  },
});
