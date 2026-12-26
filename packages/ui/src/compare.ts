// Compare: `<div class="compare">` around two versions of the same thing (`compare-item`) and a range input
// (`compare-range`). The stylesheet lays the versions on each other and cuts them at a line; this moves the line. The range
// input stays the source of truth: the value, the keyboard and what a screen reader hears are its own. The value goes to the
// stylesheet as `--ab-compare-at`, from 0 to 1. You drag the line or its handle; a version that is a picture you can press
// anywhere, and the line comes to you. A drag fires `input` as it goes and one `change` at the end, as a slider does. While
// you drag, the line follows the pointer itself, not the steps of the slider. When the keyboard reaches something the line
// covers, the line makes room for it. With reduced motion it jumps where it would glide.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { animate, createSpring, motionScale, readSpring } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { fractionOf, turnTo } from "./fraction.ts";

/** Marks a mounted compare; `dragging` while the line is held. */
export const COMPARE_ATTRIBUTE = "data-abgin-compare";
/** The custom property that holds where the line is, from 0 (the start) to 1 (the end). */
export const COMPARE_PROPERTY = "--ab-compare-at";

/** How far a finger moves on a picture before it is a drag and not a tap, in CSS px. */
const SLOP = 6;
/** The room the line leaves beside something the keyboard reached, as a share of the way. */
const CLEAR = 0.04;
const WATCHED = ["min", "max", "step", "value"];

interface Press {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** From the pointer to the line when the line was taken, so it doesn't jump under the hand; 0 on a picture. */
  readonly away: number;
  dragging: boolean;
  changed: boolean;
}

/** Mount it on each `compare`, or let `@abgin/ui/auto` do it. */
export const compare: Behavior = /* @__PURE__ */ defineBehavior({
  name: "compare",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const range = element.querySelector<HTMLInputElement>(`:scope > input.${prefix}compare-range[type="range"]`);
    const [first] = element.querySelectorAll(`:scope > .${prefix}compare-item`);
    if (!element.classList.contains(`${prefix}compare`) || !range || !first) return;
    const vertical = element.classList.contains(`${prefix}compare-vertical`);

    const own = element.querySelector<HTMLElement>(`:scope > .${prefix}compare-handle`);
    const handle = own ?? doc.createElement("span");
    if (!own) {
      handle.className = ["btn", "btn-circle", "compare-handle"].map((name) => prefix + name).join(" ");
      // The slider says it all; this is for the eye and the hand.
      handle.setAttribute("aria-hidden", "true");
      element.append(handle);
    }

    // Where the line belongs, and how far it still is from there: a spring takes that to nothing.
    let at = fractionOf(range);
    const late = createSpring();
    let stop: (() => void) | null = null;
    let press: Press | null = null;
    const mark = (): void => {
      element.setAttribute(COMPARE_ATTRIBUTE, press?.dragging ? "dragging" : "");
    };
    const write = (): void => {
      const place = Math.min(1, Math.max(0, at + late.value));
      element.style.setProperty(COMPARE_PROPERTY, String(Math.round(place * 1e4) / 1e4));
    };
    let scale = 1;
    const step = (dt: number): boolean => {
      late.step(dt / scale);
      write();
      if (!late.settled) return true;
      stop = null;
      return false;
    };
    /** The line goes to `to`: on the snappy spring, or at once under the hand and with reduced motion. */
    const go = (to: number, glide: boolean): void => {
      const from = at + late.value;
      at = to;
      if (glide && (scale = motionScale(element)) > 0) {
        const { velocity } = late;
        late.set(from - to);
        late.to(0, { velocity, parameters: readSpring(element, "snappy") });
        stop ??= animate(step);
      } else if (glide) late.set(0);
      write();
    };
    mark();
    write();

    const usable = (): boolean => !range.disabled && range.getAttribute("aria-disabled") !== "true";
    const fire = (type: "input" | "change"): void => {
      range.dispatchEvent(new Event(type, { bubbles: true, composed: type === "input" }));
    };
    // While the slider hears of a move from here, the line has been there already.
    let telling = false;
    /** The value follows the line, snapped to the slider's step; the line stays where it is. */
    const tell = (): boolean => {
      if (!turnTo(range, at)) return false;
      telling = true;
      fire("input");
      telling = false;
      return true;
    };
    scope.listen(range, "input", () => {
      if (!telling) go(fractionOf(range), true);
    });
    const observer = new MutationObserver(() => {
      go(fractionOf(range), true);
    });
    observer.observe(range, { attributes: true, attributeFilter: WATCHED });

    /** The share of the way at a point of the page. The way ends short of the edges, where the handle does (compare.css). */
    const shareAt = (x: number, y: number): number => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const room = range.offsetWidth / 2 + (Number.parseFloat(style.columnGap) || 0);
      const [from, length] = vertical ? [y - box.top, box.height] : [x - box.left, box.width];
      const share = (from - room) / Math.max(1, length - room * 2);
      return !vertical && style.direction === "rtl" ? 1 - share : share;
    };
    const follow = (e: PointerEvent, held: Press, glide: boolean): void => {
      go(Math.min(1, Math.max(0, shareAt(e.clientX, e.clientY) - held.away)), glide);
      if (tell()) held.changed = true;
    };
    const take = (e: PointerEvent, held: Press): void => {
      held.dragging = true;
      mark();
      try {
        element.setPointerCapture(e.pointerId);
      } catch {
        // The pointer is gone already; its pointerup or pointercancel ends the drag.
      }
      range.focus({ preventScroll: true });
    };
    /** The version under the pointer, when it is a picture: nothing in it takes a press of its own. */
    const pictureOf = (target: Element): boolean => {
      const item = target.closest(`.${prefix}compare-item`);
      return (
        item?.parentElement === element &&
        target.matches('img, video, canvas, svg, svg *, [role="img"]') &&
        !target.closest("a, button")
      );
    };

    scope.listen(element, "pointerdown", (event) => {
      const e = event as PointerEvent;
      const target = e.target as Element;
      if (press || e.button !== 0 || !usable()) return;
      const finger = e.pointerType !== "mouse";
      // The strip around the line is the compare itself. A finger on one that lies across scrolls the page.
      const line = handle.contains(target) || (target === element && !(vertical && finger));
      if (!line && !pictureOf(target)) return;
      const away = line ? shareAt(e.clientX, e.clientY) - (at + late.value) : 0;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, away, dragging: false, changed: false };
      // On a picture a finger may only want to scroll the page, so there the line waits for its first move.
      if (!line && finger) return;
      take(e, press);
      if (!line) follow(e, press, true);
    });
    // The page keeps its selection, and a picture is not picked up.
    scope.listen(element, "mousedown", (event) => {
      if (press) event.preventDefault();
    });
    scope.listen(element, "pointermove", (event) => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      if (!press.dragging) {
        const [dx, dy] = [Math.abs(e.clientX - press.x), Math.abs(e.clientY - press.y)];
        if (Math.max(dx, dy) < SLOP) return;
        // Up and down is the way the page scrolls: a finger moves a line that lies across by its handle, or with a tap.
        if (vertical) {
          press = null;
          return;
        }
        if (dy > dx) return;
        take(e, press);
        follow(e, press, true);
        return;
      }
      follow(e, press, false);
    });
    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (!press || e.pointerId !== press.id) return;
      // A finger is held by the picture first. That it lets go when the line takes over is not the end.
      if (e.type === "lostpointercapture" && e.target !== element) return;
      const held = press;
      // A tap on a picture: the line comes.
      if (!held.dragging && e.type === "pointerup") follow(e, held, true);
      press = null;
      mark();
      if (held.changed) fire("change");
    };
    scope.listen(element, "pointerup", end);
    scope.listen(element, "pointercancel", end);
    scope.listen(element, "lostpointercapture", end);

    // What has the focus must be seen: the line steps aside for a control it covers.
    scope.listen(element, "focusin", (event) => {
      const target = event.target as Element;
      const item = target.closest(`.${prefix}compare-item`);
      if (press || !item || item.parentElement !== element || !usable() || !target.matches(":focus-visible")) return;
      const box = target.getBoundingClientRect();
      const ends = [shareAt(box.left, box.top), shareAt(box.right, box.bottom)];
      const to = item === first ? Math.max(...ends) + CLEAR : Math.min(...ends) - CLEAR;
      if (item === first ? to <= at : to >= at) return;
      go(Math.min(1, Math.max(0, to)), true);
      if (tell()) fire("change");
    });

    scope.onDispose(() => {
      stop?.();
      observer.disconnect();
      press = null;
      if (!own) handle.remove();
      element.removeAttribute(COMPARE_ATTRIBUTE);
      element.style.removeProperty(COMPARE_PROPERTY);
      if (element.getAttribute("style") === "") element.removeAttribute("style");
    });
  },
});
