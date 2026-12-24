// Stepper: `<div class="stepper">` with a − button, an `<input type="number">`, and a + button. The input keeps the value;
// this makes the buttons step it, by the input's own `step`, between its `min` and `max`. Holding a button keeps stepping,
// slowly at first and then faster, as on a phone. Every step fires `input`, and the end of a press fires one `change`, as a
// slider does. At either end of the range that button rests (`aria-disabled`), and both rest while the input is disabled or
// read-only. Without an input inside, the buttons step the input their `aria-controls` names. Screen readers hear the new
// value after a button changes it, because their focus stays on the button.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { createLiveAnnouncer } from "./live-region.ts";

/** Marks the button you hold: `pressed`. */
export const STEPPER_ATTRIBUTE = "data-abgin-stepper";

/** A press this long starts the repeat, in milliseconds. */
const HOLD = 400;
/** Milliseconds between steps while you hold a button: from `first` to `last`, over `ramp` milliseconds of holding. */
const REPEAT = { first: 150, last: 50, ramp: 2000 } as const;
/** A click this soon after a press ended belongs to it, in milliseconds. */
const CLICK_AFTER_PRESS = 1000;
const WATCHED = ["min", "max", "step", "value", "disabled", "readonly"];
/** How many characters the widest value takes: the input is that wide, so the digits never move under a unit. */
const CHARS = "--ab-private-stepper-chars";
/** Digits after the point of a number as written: 0.25, 1e-3. */
const places = (text: string): number => {
  const [, fraction = "", exponent = "0"] = /(?:\.(\d+))?(?:e-(\d+))?$/i.exec(text) ?? [];
  return fraction.length + Number(exponent);
};

interface Press {
  readonly id: number;
  readonly button: HTMLButtonElement;
  readonly up: boolean;
  /** When the repeat started, or 0 before. */
  since: number;
  /** A touch steps when you lift your finger, so a page that scrolls under it changes nothing. */
  stepped: boolean;
}

/** Steps the input, as one press of a stepper button would; false if the value did not change. Fires `input`. */
export function step(input: HTMLInputElement, up: boolean): boolean {
  if (input.disabled || input.readOnly) return false;
  const before = input.value;
  if (input.step === "any") {
    // No step to snap to: one at a time, inside the range, as the browser's own arrows do.
    const min = input.min === "" ? -Infinity : Number(input.min);
    const max = input.max === "" ? Infinity : Number(input.max);
    const now = Number.isNaN(input.valueAsNumber) ? 0 : input.valueAsNumber;
    input.valueAsNumber = Math.min(max, Math.max(min, now + (up ? 1 : -1)));
  } else {
    try {
      if (up) input.stepUp();
      else input.stepDown();
    } catch {
      // Not a number input, or a value the browser cannot step from.
      return false;
    }
  }
  if (input.value === before) return false;
  input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  return true;
}

/** Mount it on each stepper, or let `@abgin/ui/auto` do it. */
export const stepper: Behavior = /* @__PURE__ */ defineBehavior({
  name: "stepper",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    if (!element.classList.contains(`${prefix}stepper`)) return;
    const buttons = [...element.querySelectorAll<HTMLButtonElement>(`:scope > .${prefix}stepper-button`)];
    const [down, up] = buttons;
    const input =
      element.querySelector<HTMLInputElement>(`:scope > .${prefix}stepper-input`) ??
      (() => {
        const id = down?.getAttribute("aria-controls");
        const target = id ? (element.getRootNode() as Document | ShadowRoot).getElementById(id) : null;
        return target?.localName === "input" ? (target as HTMLInputElement) : null;
      })();
    if (!input || !down || !up) return;
    const announcer = createLiveAnnouncer(scope, element.closest("dialog") ?? doc.body);

    /** Buttons whose aria-disabled this script wrote, to take it away again on unmount. */
    const rested = new Set<HTMLButtonElement>();
    const rest = (button: HTMLButtonElement, on: boolean): void => {
      if (on) {
        button.setAttribute("aria-disabled", "true");
        rested.add(button);
      } else if (rested.delete(button)) button.removeAttribute("aria-disabled");
    };
    const sync = (): void => {
      // As wide as the widest value it can take, from min, max and step, or as the value now when there is no end.
      const digits = Math.max(places(input.step === "any" ? "" : input.step), places(input.min), places(input.value));
      const chars = Math.max(
        0,
        ...[input.min, input.max, input.value]
          .map(Number)
          .filter((n, i) => [input.min, input.max, input.value][i] !== "" && Number.isFinite(n) && Math.abs(n) < 1e15)
          .map((n) => n.toFixed(Math.min(digits, 20)).length),
      );
      if (chars) element.style.setProperty(CHARS, String(chars));
      const off = input.disabled || input.readOnly;
      const value = input.valueAsNumber;
      const known = !Number.isNaN(value);
      rest(down, off || (known && input.min !== "" && value <= Number(input.min)));
      rest(up, off || (known && input.max !== "" && value >= Number(input.max)));
    };
    const usable = (button: HTMLButtonElement): boolean =>
      !button.disabled && button.getAttribute("aria-disabled") !== "true";

    /** Steps since the last `change`. */
    let changed = false;
    const commit = (): void => {
      if (!changed) return;
      changed = false;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      // The focus is on the button, or nowhere: say the value. In the input, the screen reader reads it there.
      if (doc.activeElement !== input)
        announcer.announce(input.getAttribute("aria-valuetext") ?? input.value, {}, () => !scope.disposed);
    };
    const once = (isUp: boolean): void => {
      if (step(input, isUp)) changed = true;
      sync();
    };

    let press: Press | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** When the last press ended. The click that follows a press belongs to it, so it does not step again. */
    let ended = -Infinity;
    const mark = (button: HTMLButtonElement, on: boolean): void => {
      if (on) button.setAttribute(STEPPER_ATTRIBUTE, "pressed");
      else button.removeAttribute(STEPPER_ATTRIBUTE);
    };
    const repeat = (): void => {
      if (!press) return;
      const now = performance.now();
      if (!press.since) press.since = now;
      press.stepped = true;
      once(press.up);
      if (!usable(press.button)) return;
      const t = Math.min(1, (now - press.since) / REPEAT.ramp);
      timer = setTimeout(repeat, REPEAT.first + (REPEAT.last - REPEAT.first) * t);
    };
    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      clearTimeout(timer);
      const { button, up: isUp, stepped } = press;
      press = null;
      mark(button, false);
      if (event.type === "pointerup" && !stepped) once(isUp);
      ended = e.timeStamp;
      commit();
    };

    // A mouse steps when you press, a touch when you lift your finger; holding either keeps stepping.
    /** The button of the stepper that an event happened in, if any. */
    const buttonOf = (event: Event): HTMLButtonElement | null => {
      const button = (event.target as Element).closest(`.${prefix}stepper-button`);
      return button === down ? down : button === up ? up : null;
    };

    // A mouse steps when you press, a touch when you lift your finger; holding either keeps stepping.
    scope.listen(element, "pointerdown", (event) => {
      const e = event as PointerEvent;
      const button = buttonOf(e);
      if (press || e.button !== 0 || !button || !usable(button)) return;
      const now: Press = { id: e.pointerId, button, up: button === up, since: 0, stepped: false };
      press = now;
      mark(button, true);
      try {
        button.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is gone already; its pointerup or pointercancel ends the press.
      }
      if (e.pointerType !== "touch") {
        now.stepped = true;
        once(now.up);
      }
      timer = setTimeout(repeat, HOLD);
    });
    // The focus stays where it was, in the input for one, so typing goes on after a click.
    scope.listen(element, "mousedown", (event) => {
      if (buttonOf(event)) event.preventDefault();
    });
    // A long press on a touch screen keeps stepping; it opens no menu.
    scope.listen(element, "contextmenu", (event) => {
      if (press) event.preventDefault();
    });
    scope.listen(element, "pointerup", end);
    scope.listen(element, "pointercancel", end);
    scope.listen(element, "lostpointercapture", end);

    // A click without a press: the keyboard on a button, or a screen reader.
    scope.listen(element, "click", (event) => {
      const button = buttonOf(event);
      if (!button) return;
      // The keyboard clicks with a detail of 0; a pointer's click comes right after its press.
      if ((event as MouseEvent).detail > 0 && event.timeStamp - ended < CLICK_AFTER_PRESS) return;
      if (!usable(button)) return;
      once(button === up);
      commit();
    });

    // Typing, the arrow keys, a form reset, and scripts that change the range keep the buttons right.
    scope.listen(input, "input", sync);
    scope.listen(input, "change", sync);
    if (input.form)
      scope.listen(input.form, "reset", () => {
        setTimeout(sync, 0);
      });
    scope.track(new MutationObserver(sync)).observe(input, { attributes: true, attributeFilter: WATCHED });
    sync();

    scope.onDispose(() => {
      clearTimeout(timer);
      if (press) mark(press.button, false);
      press = null;
      for (const button of [...rested]) rest(button, false);
      element.style.removeProperty(CHARS);
      if (!element.getAttribute("style")) element.removeAttribute("style");
    });
  },
});
