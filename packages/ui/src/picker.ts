// Picker: `<fieldset class="picker">` holding `.picker-wheel`s, each a group of `<label class="picker-item">` with a radio
// input. The stylesheet makes every wheel scroll and snap. This makes the wheels pick: the row that stops on the band is
// checked and fires `input` and `change`, as a click on it would; a row you click, or reach with the arrow keys, turns its
// wheel until it sits on the band; a mouse can drag a wheel and throw it; and a wheel never stops on a row whose radio is
// disabled. When a checked row becomes disabled, such as the 31st after you pick a shorter month, the wheel rolls back to
// the nearest row you can choose, as a phone does.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Set on each mounted picker, and on a wheel with `dragging` while a mouse turns it. */
export const PICKER_ATTRIBUTE = "data-abgin-picker";

/** A mouse must move this far, in CSS pixels, before a press becomes a drag. */
const SLOP = 4;
/** After a throw the wheel goes on as far as it would move in this many milliseconds at the speed you let go. */
const THROW = 250;
/** Movements of a drag this recent tell its speed, in milliseconds. */
const RECENT = 80;
/** The longest a wheel takes to arrive, in milliseconds, where the browser does not say when it ends. */
const SETTLE = 800;
/** A wheel that has not moved for this long has stopped, in milliseconds, where the browser does not say so. */
const QUIET = 120;

interface Drag {
  readonly id: number;
  readonly y: number;
  readonly top: number;
  moving: boolean;
  /** Recent positions of the wheel and when, to tell the speed you let go at. */
  readonly trail: { at: number; top: number }[];
}

function classes(node: Element): { wheel: string; item: string } {
  const prefix = readPrefix(node.ownerDocument.documentElement);
  return { wheel: `${prefix}picker-wheel`, item: `${prefix}picker-item` };
}

function wheelOf(node: Element): HTMLElement | null {
  return node.closest<HTMLElement>(`.${classes(node).wheel}`);
}

function itemsOf(wheel: HTMLElement): HTMLElement[] {
  const { item } = classes(wheel);
  return ([...wheel.children] as HTMLElement[]).filter((child) => child.classList.contains(item));
}

function radioOf(item: Element): HTMLInputElement | null {
  return item.querySelector<HTMLInputElement>(":scope > input[type='radio']");
}

const usable = (item: Element): boolean => radioOf(item)?.matches(":enabled") === true;

/** How far to scroll `wheel` to put `item` on the band. */
function offsetOf(wheel: HTMLElement, item: HTMLElement): number {
  return item.offsetTop + item.offsetHeight / 2 - wheel.clientHeight / 2;
}

/** The usable row nearest to where the wheel is scrolled, or would be scrolled with `top`. */
function nearest(wheel: HTMLElement, top = wheel.scrollTop, any = false): HTMLElement | undefined {
  let best: HTMLElement | undefined;
  let gap = Infinity;
  for (const item of itemsOf(wheel)) {
    if (!any && !usable(item)) continue;
    const distance = Math.abs(offsetOf(wheel, item) - top);
    if (distance < gap) [best, gap] = [item, distance];
  }
  return best;
}

/** Smooth, unless reduced motion turned `--ab-motion-scale` to 0. Read here so the module needs no motion engine. */
function scrollBehavior(wheel: HTMLElement, smooth: boolean): ScrollBehavior {
  const scale = Number.parseFloat(getComputedStyle(wheel).getPropertyValue("--ab-motion-scale"));
  return smooth && scale !== 0 ? "smooth" : "instant";
}

/** Rows each wheel is on its way to, so a stop on the way does not count as a choice. */
const heading = new WeakMap<HTMLElement, HTMLElement>();
/** The fallback that finishes each wheel's last smooth turn. */
const finishing = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** Turns the wheel until `item` sits on the band; returns whether it moves smoothly, so there is an end to wait for. */
function turn(wheel: HTMLElement, item: HTMLElement, smooth: boolean): boolean {
  const top = offsetOf(wheel, item);
  if (Math.abs(top - wheel.scrollTop) <= 0.5) {
    heading.delete(wheel);
    return false;
  }
  const behavior = scrollBehavior(wheel, smooth);
  // Safari stops a smooth scroll halfway when a second one starts, even to the same place, so that one is left out.
  if (behavior === "smooth" && heading.get(wheel) === item) return true;
  if (behavior === "smooth") heading.set(wheel, item);
  else heading.delete(wheel);
  // Only the last turn may finish the job, or an old one could jump a wheel that is gliding to the same row again.
  clearTimeout(finishing.get(wheel));
  finishing.delete(wheel);
  wheel.scrollTo({ top, behavior });
  if (behavior !== "smooth") return false;
  // Safari can also stop one early without a word. The wheel then goes the rest of the way at once.
  finishing.set(
    wheel,
    setTimeout(() => {
      finishing.delete(wheel);
      if (heading.get(wheel) === item && Math.abs(offsetOf(wheel, item) - wheel.scrollTop) > 1)
        wheel.scrollTo({ top: offsetOf(wheel, item), behavior: "instant" });
    }, SETTLE),
  );
  return true;
}

/** Whether the click is this script's own, on the row that came to the band. */
let picking = false;
/** Checks the radio as a click would, so listeners of the form hear it. */
function choose(radio: HTMLInputElement): void {
  if (radio.checked) return;
  const wheel = wheelOf(radio);
  const focused = wheel?.contains(radio.ownerDocument.activeElement) === true;
  // The arrow keys go on from the row on the band, not from one the wheel turned away from.
  if (focused) radio.focus({ preventScroll: true });
  // A real click: it fires `input` and `change`, and React listens to nothing else on a radio button.
  picking = true;
  radio.click();
  picking = false;
}

/** Checks `input` and turns its wheel until the row sits on the band, without events, as setting `checked` would. */
export function turnPicker(input: HTMLInputElement, smooth = true): void {
  const item = input.parentElement;
  const wheel = item ? wheelOf(item) : null;
  input.checked = true;
  if (item && wheel) turn(wheel, item, smooth);
}

/** Mount it on each picker, or let `@abgin/ui/auto` do it. */
export const picker: Behavior = /* @__PURE__ */ defineBehavior({
  name: "picker",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const { wheel: wheelClass } = classes(element);
    const wheels = [...element.querySelectorAll<HTMLElement>(`.${wheelClass}`)];
    if (!element.classList.contains(`${readPrefix(doc.documentElement)}picker`) || wheels.length === 0) return;
    element.setAttribute(PICKER_ATTRIBUTE, "");
    scope.onDispose(() => {
      element.removeAttribute(PICKER_ATTRIBUTE);
      for (const wheel of wheels) wheel.removeAttribute(PICKER_ATTRIBUTE);
    });
    // Firefox stops Tab on anything that scrolls, and a wheel scrolls. Its checked row is the one stop it needs.
    for (const wheel of wheels)
      if (!wheel.hasAttribute("tabindex")) {
        wheel.tabIndex = -1;
        scope.onDispose(() => {
          wheel.removeAttribute("tabindex");
        });
      }

    const drags = new Map<HTMLElement, Drag>();
    /** What ends the drag of a wheel once it arrives where the drag threw it. */
    const releases = new Map<HTMLElement, (force: boolean) => void>();
    const dragging = new Set<HTMLElement>();
    const mark = (wheel: HTMLElement, on: boolean): void => {
      if (on) {
        dragging.add(wheel);
        wheel.setAttribute(PICKER_ATTRIBUTE, "dragging");
      } else {
        dragging.delete(wheel);
        wheel.removeAttribute(PICKER_ATTRIBUTE);
      }
    };

    /** Puts the checked row on the band, or the nearest row you can choose when the checked one cannot be. */
    const align = (wheel: HTMLElement, smooth: boolean): void => {
      if (dragging.has(wheel)) return;
      const checked = itemsOf(wheel).find((item) => radioOf(item)?.checked);
      if (checked && usable(checked)) {
        turn(wheel, checked, smooth);
        return;
      }
      const place = checked ? offsetOf(wheel, checked) : wheel.scrollTop;
      const next = nearest(wheel, place);
      if (!next) return;
      const radio = radioOf(next);
      if (checked && radio) choose(radio);
      turn(wheel, next, smooth);
    };

    /** The wheel stopped: the row on the band is the value, or the wheel moves on to the nearest one you can choose. */
    const settle = (wheel: HTMLElement): void => {
      if (dragging.has(wheel) || element.matches(":disabled")) return;
      const going = heading.get(wheel);
      heading.delete(wheel);
      const here = nearest(wheel, wheel.scrollTop, true);
      if (!here) return;
      if (going && going !== here) {
        // Something stopped the wheel on its way, such as the size of the page changing: it goes on.
        turn(wheel, going, false);
        return;
      }
      const radio = radioOf(here);
      if (radio?.matches(":enabled")) choose(radio);
      else {
        const next = nearest(wheel, wheel.scrollTop);
        if (next) turn(wheel, next, true);
      }
    };

    /** The wheel stopped moving: a drag that threw it ends there, or the row on the band counts. */
    const stopped = (wheel: HTMLElement): void => {
      const release = releases.get(wheel);
      if (release) release(false);
      else settle(wheel);
    };
    const ends = "onscrollend" in element;
    for (const wheel of wheels) {
      if (ends)
        scope.listen(wheel, "scrollend", () => {
          stopped(wheel);
        });
      else {
        let timer: ReturnType<typeof setTimeout> | undefined;
        scope.listen(
          wheel,
          "scroll",
          () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
              stopped(wheel);
            }, QUIET);
          },
          { passive: true },
        );
        scope.onDispose(() => {
          clearTimeout(timer);
        });
      }

      // A finger or a mouse wheel takes over from a turn on its way.
      for (const type of ["wheel", "touchstart"])
        scope.listen(wheel, type, () => heading.delete(wheel), { passive: true });

      // The checked row starts on the band, and stays there when the wheel shows or changes size, such as a picker
      // that was in a closed popover.
      scope
        .track(
          new ResizeObserver(() => {
            if (!heading.has(wheel)) align(wheel, false);
          }),
        )
        .observe(wheel);
    }

    // A row you click, or reach with the arrow keys, turns its wheel to the band.
    scope.listen(element, "change", (event) => {
      const radio = event.target as HTMLInputElement;
      const wheel = wheelOf(radio);
      if (radio.checked && radio.parentElement && wheel && !dragging.has(wheel)) turn(wheel, radio.parentElement, true);
    });
    /** The click that ends a drag is not a choice. */
    let swallow = false;
    scope.listen(
      element,
      "click",
      (event) => {
        if (!swallow || picking) return;
        swallow = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true,
    );
    scope.listen(element, "click", (event) => {
      if (picking) return;
      const target = event.target as Element;
      const wheel = wheelOf(target);
      const item = wheel ? itemsOf(wheel).find((each) => each.contains(target)) : undefined;
      if (wheel && item && usable(item)) turn(wheel, item, true);
    });

    // Rows that turn disabled or enabled, or come and go, such as the days of a month.
    const observer = scope.track(
      new MutationObserver((records) => {
        const touched = new Set<HTMLElement>();
        for (const record of records) {
          const wheel = record.target instanceof Element ? wheelOf(record.target) : null;
          if (wheel) touched.add(wheel);
        }
        for (const wheel of touched) align(wheel, true);
      }),
    );
    for (const wheel of wheels)
      observer.observe(wheel, { subtree: true, childList: true, attributeFilter: ["disabled"] });

    // A mouse cannot turn a wheel by dragging, so the script turns it with the mouse, and throws it when you let go.
    scope.listen(element, "pointerdown", (event) => {
      const pointer = event as PointerEvent;
      swallow = false;
      const wheel = wheelOf(pointer.target as Element);
      if (pointer.pointerType !== "mouse" || pointer.button !== 0 || !wheel || drags.has(wheel)) return;
      if (element.matches(":disabled")) return;
      heading.delete(wheel);
      drags.set(wheel, { id: pointer.pointerId, y: pointer.clientY, top: wheel.scrollTop, moving: false, trail: [] });
    });
    const dragOf = (pointer: PointerEvent): [HTMLElement, Drag] | undefined =>
      [...drags].find(([, drag]) => drag.id === pointer.pointerId);
    scope.listen(doc, "pointermove", (event) => {
      const pointer = event as PointerEvent;
      const found = dragOf(pointer);
      if (!found) return;
      const [wheel, drag] = found;
      const dy = pointer.clientY - drag.y;
      if (!drag.moving) {
        if (Math.abs(dy) < SLOP) return;
        drag.moving = true;
        wheel.setPointerCapture(pointer.pointerId);
        mark(wheel, true);
      }
      wheel.scrollTop = drag.top - dy;
      drag.trail.push({ at: pointer.timeStamp, top: wheel.scrollTop });
      while (drag.trail.length > 2 && pointer.timeStamp - (drag.trail[0]?.at ?? 0) > RECENT) drag.trail.shift();
    });
    const end = (event: Event): void => {
      const pointer = event as PointerEvent;
      const found = dragOf(pointer);
      if (!found) return;
      const [wheel, drag] = found;
      drags.delete(wheel);
      if (!drag.moving) return;
      swallow = event.type === "pointerup";
      const first = drag.trail[0];
      const last = drag.trail.at(-1);
      const elapsed = first && last ? last.at - first.at : 0;
      const speed =
        first && last && elapsed > 0 && pointer.timeStamp - last.at < RECENT ? (last.top - first.top) / elapsed : 0;
      const target = nearest(wheel, wheel.scrollTop + speed * THROW);
      // Snapping stays off until the wheel arrives, or the browser would first snap it to wherever is nearest. Safari
      // may still report the end of the drag itself after this, so an end counts once the wheel is where it goes.
      const release = (force: boolean): void => {
        if (releases.get(wheel) !== release || drags.has(wheel)) return;
        if (!force && target && Math.abs(offsetOf(wheel, target) - wheel.scrollTop) > 1) return;
        releases.delete(wheel);
        mark(wheel, false);
        settle(wheel);
      };
      releases.set(wheel, release);
      if (target && turn(wheel, target, true)) {
        heading.delete(wheel);
        setTimeout(() => {
          release(true);
        }, SETTLE);
      } else release(true);
    };
    // On the document, so a drag ends even when the browser lets go of the pointer before the button comes up.
    scope.listen(doc, "pointerup", end);
    scope.listen(doc, "pointercancel", end);
  },
});
