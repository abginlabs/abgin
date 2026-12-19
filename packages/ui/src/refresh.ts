// Pull to refresh: a `.refresh` area at the top of something that scrolls, with a `.refresh-indicator` spinner. CSS
// draws the update: while the area has aria-busy="true", the content makes room and the spinner turns. This adds the
// pull of a finger at the top: the content follows it, harder the further it goes, as on iOS, and the spokes of the
// spinner appear one by one. Past the point where it updates, it sets aria-busy="true" and sends an `abgin:refresh`
// event. Pass the work to `event.detail.waitUntil()`, or set aria-busy="false" yourself when you are done.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Set on a refresh area while a finger pulls it: "pulling". */
export const REFRESH_ATTRIBUTE = "data-abgin-refresh";
/** Sent on the refresh area when it starts to update. */
export const REFRESH_EVENT = "abgin:refresh";

export interface RefreshDetail {
  /** Keeps the spinner turning until the work is done, then sets aria-busy="false". */
  waitUntil(work: Promise<unknown>): void;
}

/** How far a finger moves before the pull starts, so a tap or a sideways swipe stays what it is. */
const SLOP = 8;
/** The spinner turns at least this long, in milliseconds, so a quick update doesn't flash. */
const LEAST = 600;

/**
 * How far the content moves for a finger that has pulled `distance` pixels in a scroller `height` pixels tall: a
 * little more than half as far at first, then ever less, as at the top of a list on iPhone.
 */
export function pullOf(distance: number, height: number): number {
  if (!(distance > 0) || !(height > 0)) return 0;
  return height * (1 - 1 / ((distance * 0.55) / height + 1));
}

/** The element that scrolls the refresh area: the nearest one around it that scrolls, or the page. */
function scrollerOf(element: HTMLElement): Element {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const overflow = getComputedStyle(at).overflowY;
    if (overflow === "auto" || overflow === "scroll") return at;
  }
  const doc = element.ownerDocument;
  return doc.scrollingElement ?? doc.documentElement;
}

/** Starts an update as a pull would: for a Refresh button, or for the keyboard. */
export function startRefresh(element: HTMLElement): void {
  if (element.getAttribute("aria-busy") === "true") return;
  element.setAttribute("aria-busy", "true");
  const work: Promise<unknown>[] = [];
  const detail: RefreshDetail = {
    waitUntil(promise) {
      work.push(promise);
    },
  };
  element.dispatchEvent(new CustomEvent<RefreshDetail>(REFRESH_EVENT, { bubbles: true, detail }));
  if (!work.length) return;
  const least = new Promise((resolve) => setTimeout(resolve, LEAST));
  void Promise.allSettled([...work, least]).then(() => {
    element.setAttribute("aria-busy", "false");
  });
}

/** Mount it on each refresh area, or let `@abgin/ui/auto` do it. */
export const refresh: Behavior = /* @__PURE__ */ defineBehavior({
  name: "refresh",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    if (!element.classList.contains(`${prefix}refresh`)) return;
    const indicator = element.querySelector<HTMLElement>(`:scope > .${prefix}refresh-indicator`);

    let finger: { id: number; x: number; y: number; scroller: Element; height: number; at: number } | null = null;
    let pulling = false;
    const busy = (): boolean => element.getAttribute("aria-busy") === "true";
    const settle = (): void => {
      pulling = false;
      element.removeAttribute(REFRESH_ATTRIBUTE);
      element.style.removeProperty("--ab-refresh-pull");
      element.style.removeProperty("--ab-refresh-progress");
    };
    scope.onDispose(settle);

    scope.listen(
      element,
      "touchstart",
      (event) => {
        const e = event as TouchEvent;
        const f = finger;
        // Another finger comes down while one is pulling: the first one keeps the pull.
        if (f && [...e.touches].some((t) => t.identifier === f.id)) return;
        if (pulling) settle();
        const touch = e.touches[0];
        const scroller = scrollerOf(element);
        if (e.touches.length !== 1 || !touch || busy() || scroller.scrollTop > 0) {
          finger = null;
          return;
        }
        const view = element.ownerDocument.defaultView;
        const page = scroller === element.ownerDocument.scrollingElement;
        finger = {
          id: touch.identifier,
          x: touch.clientX,
          y: touch.clientY,
          scroller,
          height: page ? (view?.innerHeight ?? scroller.clientHeight) : scroller.clientHeight,
          // The pull that starts the update: as far as the spinner's room, or the default 56 px.
          at: indicator?.getBoundingClientRect().height || 56,
        };
      },
      { passive: true },
    );

    scope.listen(
      element,
      "touchmove",
      (event) => {
        const e = event as TouchEvent;
        const f = finger;
        const touch = f ? [...e.changedTouches].find((t) => t.identifier === f.id) : undefined;
        if (!f || !touch) return;
        const down = touch.clientY - f.y;
        if (!pulling) {
          const across = Math.abs(touch.clientX - f.x);
          // Up, sideways, or the list has scrolled: an ordinary scroll, not a pull.
          if (down < 0 || across > down || f.scroller.scrollTop > 0) {
            if (Math.abs(down) > SLOP || across > SLOP) finger = null;
            return;
          }
          if (down < SLOP) return;
          pulling = true;
          element.setAttribute(REFRESH_ATTRIBUTE, "pulling");
        }
        // The page would scroll or bounce, or the browser would reload it.
        if (e.cancelable) e.preventDefault();
        const pull = pullOf(down - SLOP, f.height);
        element.style.setProperty("--ab-refresh-pull", `${String(pull)}px`);
        element.style.setProperty("--ab-refresh-progress", String(Math.min(1, pull / f.at)));
        // As on iOS, the update starts as soon as the pull is far enough, with the finger still down.
        if (pull >= f.at) startRefresh(element);
      },
      { passive: false },
    );

    const lift = (event: Event): void => {
      const f = finger;
      if (!f || ![...(event as TouchEvent).changedTouches].some((t) => t.identifier === f.id)) return;
      finger = null;
      if (pulling) settle();
    };
    scope.listen(element, "touchend", lift, { passive: true });
    scope.listen(element, "touchcancel", lift, { passive: true });
  },
});
