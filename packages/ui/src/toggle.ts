// Toggle: `<input class="toggle" type="checkbox" role="switch" switch>`. The stylesheet already slides the knob; this makes it
// move like the switch on a phone. The knob follows your finger and stays inside the track, a flick decides as much as the
// place you let go, and a quick second tap turns it around mid-way without losing its speed. While you hold it the knob
// stretches (and in glass turns into a lens). The checkbox stays the source of truth: the script only moves the knob, and
// sets `checked` itself only after a drag, firing `input` and `change` as a click would. With reduced motion the knob jumps,
// and it still follows a drag.

import { readPrefix } from "@abgin/core/config";
import {
  animate,
  createSpring,
  motionScale,
  readSpring,
  rubberBand,
  velocityOf,
  type PointerSample,
} from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf, inlineSign } from "./direction.ts";

/** Marks what the script does to a toggle: `moving` (it places the knob), `pressed`, and `dragging`. */
export const TOGGLE_ATTRIBUTE = "data-abgin-toggle";

const AT = "--ab-private-toggle-at";
const GROW = "--ab-private-toggle-grow";
/** Distance a pointer moves before a press becomes a drag, in CSS px. */
const SLOP = { mouse: 3, pen: 5, touch: 6 } as const;
/** How far past its ends the knob follows a drag, as a share of its travel. */
const OVERDRAG = 0.06;
/** Seconds of the release speed that count toward where the knob lands, so a flick decides even before the middle. */
const PROJECTION = 0.12;
/** A click this long after a drag belongs to it, in milliseconds. */
const CLICK_AFTER_DRAG = 600;

interface Press {
  readonly id: number;
  readonly x: number;
  readonly from: number;
  /** Inline travel of the knob in CSS px, and the direction of "on". */
  readonly travel: number;
  readonly sign: 1 | -1;
  readonly slop: number;
  dragging: boolean;
  samples: PointerSample[];
}

/** Mount it on each toggle, or let `@abgin/ui/auto` do it. */
export const toggle: Behavior<HTMLInputElement> = /* @__PURE__ */ defineBehavior<HTMLInputElement>({
  name: "toggle",
  setup(input, scope) {
    const prefix = readPrefix(input.ownerDocument.documentElement);
    if (!input.classList.contains(`${prefix}toggle`)) return;
    const at = createSpring({ value: input.checked ? 1 : 0 });
    const grow = createSpring({ value: 0 });
    const marks = new Set<string>();
    let stop: (() => void) | null = null;
    let scale = 1;
    let press: Press | null = null;
    /** Where a drag put the knob, until the click that may follow it has come or the wait is over. */
    let intent: { readonly checked: boolean; readonly until: number } | null = null;
    /** A drag chose a state that the checkbox does not have yet. */
    let awaiting = false;
    let wait: ReturnType<typeof setTimeout> | undefined;

    const mark = (word: string, on: boolean): void => {
      if (on) marks.add(word);
      else marks.delete(word);
      if (marks.size) input.setAttribute(TOGGLE_ATTRIBUTE, [...marks].join(" "));
      else input.removeAttribute(TOGGLE_ATTRIBUTE);
    };
    const write = (): void => {
      input.style.setProperty(AT, String(Math.round(at.value * 1e4) / 1e4));
      input.style.setProperty(GROW, String(Math.round(grow.value * 1e4) / 1e4));
    };
    /** Hands the knob back to the stylesheet, which draws it in the same place. */
    const release = (): void => {
      stop?.();
      stop = null;
      input.style.removeProperty(AT);
      input.style.removeProperty(GROW);
      if (input.getAttribute("style") === "") input.removeAttribute("style");
      mark("moving", false);
    };
    /** The knob stays the script's while you hold it, and until the state a drag chose is the checkbox's. */
    const held = (): boolean => press !== null || awaiting;
    const step = (dt: number): boolean => {
      at.step(dt / scale);
      grow.step(dt / scale);
      write();
      if (!at.settled || !grow.settled) return true;
      stop = null;
      if (!held()) release();
      return false;
    };
    /** Takes the knob over from the stylesheet, which shows it at `checked`, unless the script places it already. */
    const take = (checked: boolean): void => {
      if (marks.has("moving")) return;
      at.set(checked ? 1 : 0);
      grow.set(0);
      mark("moving", true);
    };
    /** Moves the knob on the springs of the motion tokens, or at once with reduced motion. */
    const run = (): void => {
      scale = motionScale(input);
      const parameters = readSpring(input, "snappy");
      at.to(at.target, { parameters });
      grow.to(grow.target, { parameters });
      if (scale === 0) {
        // A drag still follows the finger; nothing else moves, and the knob does not stretch.
        if (!press?.dragging) at.finish();
        grow.set(0);
      }
      write();
      if (scale > 0 && !(at.settled && grow.settled)) stop ??= animate(step);
      else if (!stop && !held()) release();
    };

    // Any change, by a click, a label, the keyboard, or a drag: the knob goes there from wherever it is, keeping its speed.
    scope.listen(input, "change", () => {
      awaiting = false;
      take(!input.checked);
      at.to(input.checked ? 1 : 0);
      run();
    });

    scope.listen(input, "pointerdown", (event) => {
      const e = event as PointerEvent;
      if (press || e.button !== 0 || input.disabled || input.ariaDisabled === "true") return;
      // A new press: a click that follows belongs to it, not to the last drag.
      intent = null;
      const box = input.getBoundingClientRect();
      take(input.checked);
      press = {
        id: e.pointerId,
        x: e.clientX,
        from: at.value,
        travel: Math.max(1, box.width - box.height),
        sign: inlineSign(directionOf(input)),
        slop: e.pointerType === "touch" ? SLOP.touch : e.pointerType === "pen" ? SLOP.pen : SLOP.mouse,
        dragging: false,
        samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
      };
      mark("pressed", true);
      watch(true);
      grow.to(1);
      run();
    });

    scope.listen(input, "pointermove", (event) => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      const dx = (e.clientX - press.x) * press.sign;
      if (!press.dragging) {
        if (Math.abs(dx) < press.slop) return;
        press.dragging = true;
        mark("dragging", true);
        try {
          input.setPointerCapture(e.pointerId);
        } catch {
          // The pointer is gone already; its pointerup or pointercancel ends the drag.
        }
      }
      press.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
      if (press.samples.length > 16) press.samples.shift();
      const raw = press.from + dx / press.travel;
      const over = raw < 0 ? raw : raw > 1 ? raw - 1 : 0;
      const place = Math.min(1, Math.max(0, raw)) + rubberBand(over, OVERDRAG, 1);
      at.set(place);
      write();
    });

    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      const { dragging, travel, sign, samples } = press;
      press = null;
      watch(false);
      mark("pressed", false);
      mark("dragging", false);
      grow.to(0);
      if (dragging && event.type === "pointerup") {
        // Where the knob lands: where you let go, carried on by the speed of the flick. It starts there at that speed.
        const speed = (velocityOf(samples, e.timeStamp)[0] * sign) / travel;
        const checked = at.value + speed * PROJECTION >= 0.5;
        at.to(checked ? 1 : 0, { velocity: speed });
        // The click that may follow decides nothing; the drag did. If none comes, the drag sets the state itself.
        intent = { checked, until: e.timeStamp + CLICK_AFTER_DRAG };
        awaiting = input.checked !== checked;
        clearTimeout(wait);
        wait = setTimeout(() => {
          if (!awaiting || !input.isConnected) return;
          if (input.checked === checked) {
            awaiting = false;
            run();
            return;
          }
          input.checked = checked;
          input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }, 0);
      } else if (dragging) at.to(input.checked ? 1 : 0);
      run();
    };
    scope.listen(input, "pointerup", end);
    scope.listen(input, "pointercancel", end);
    scope.listen(input, "lostpointercapture", end);
    // A mouse let go outside the toggle sends its pointerup elsewhere (only touch and a drag capture the pointer), so
    // while you hold the knob the press also ends there. The click goes nowhere, so the state stays.
    const view = input.ownerDocument.defaultView;
    function watch(on: boolean): void {
      for (const type of ["pointerup", "pointercancel"]) {
        if (on) view?.addEventListener(type, end, true);
        else view?.removeEventListener(type, end, true);
      }
    }

    scope.listen(input, "click", (event) => {
      if (!intent) return;
      const { checked, until } = intent;
      intent = null;
      // The browser has flipped `checked` already: undo the flip when the drag decided otherwise. The knob is back with
      // the stylesheet once the browser has restored the state.
      if (event.timeStamp <= until && input.checked !== checked) {
        event.preventDefault();
        awaiting = false;
        clearTimeout(wait);
        wait = setTimeout(run, 0);
      }
    });

    scope.onDispose(() => {
      clearTimeout(wait);
      watch(false);
      press = null;
      marks.clear();
      release();
    });
  },
});
