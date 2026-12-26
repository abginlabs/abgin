// Dock: the icon under the pointer grows, and the ones beside it with it, as one wave. The wave follows the pointer
// exactly: what lies under the pointer stays under it while everything around it grows. With the keyboard it goes from
// icon to icon on the style's own spring. The arrow keys, Home and End are the toolbar's (./toolbar.ts).
//
// A press sends abgin:dock from the icon, with its value in detail.app. Pass the work to detail.waitUntil() and the icon
// shows that its app is starting until the work is done. The page opens the app and writes data-running and aria-current;
// the windows of @abgin/move write them by themselves (data-move-dock).
//
// The stylesheet does the growing from one number for each icon, --ab-private-dock-near.

import { advance, animate, motionScale, readSpring } from "@abgin/core/motion";
import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Sent on an icon when someone presses it. */
export const DOCK_EVENT = "abgin:dock";

export interface DockDetail {
  /** The value of the icon that was pressed. */
  readonly app: string;
  /** Whether its app is open already, as data-running on the icon says. */
  readonly running: boolean;
  /** Shows the icon as starting until the work is done. */
  readonly waitUntil: (work: Promise<unknown>) => void;
}

/** How far the wave reaches to each side, in icons. With a half, all of them together stay as wide as they are. */
const REACH = 2.5;
const NEAR = "--ab-private-dock-near";
const FIT = "--ab-private-dock-fit";
/** The smallest an icon gets where the bar has no room, in CSS pixels. Past it the bar scrolls. */
const SMALLEST = 32;

const px = (value: string): number => Number.parseFloat(value) || 0;

/** An icon or a line between them: where it begins at rest, how wide it is, and whether it grows. */
interface Part {
  readonly element: HTMLElement;
  readonly start: number;
  readonly size: number;
  readonly grows: boolean;
}

export const dock: Behavior = /* @__PURE__ */ defineBehavior({
  name: "dock",
  setup(element: HTMLElement, scope: Scope) {
    const itemClass = `${readPrefix(element.ownerDocument.documentElement)}dock-item`;
    let parts: Part[] = [];
    /** At rest: the whole width between the first and the last, from one icon to the next, and the room to grow. */
    let whole = 0;
    let pitch = 1;
    let zoom = 1;

    // The wave: how high it is, and where its middle is, from the start of the row at rest.
    let height = 0;
    let rising = 0;
    let goal = 0;
    let middle = 0;
    let speed = 0;
    /** The pointer on the screen, or the icon the keyboard is on. */
    let pointer: number | null = null;
    let focused: HTMLElement | null = null;
    let running: (() => void) | null = null;

    const rtl = (): boolean => getComputedStyle(element).direction === "rtl";
    const items = (): HTMLElement[] =>
      [...element.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el.offsetWidth > 0);

    /** How wide the bar may be: a little less than what it stands in, or than the screen when it floats there. */
    const room = (style: CSSStyleDeclaration): number => {
      const parent = style.position === "fixed" ? null : element.parentElement;
      return (parent ?? element.ownerDocument.documentElement).clientWidth - px(style.columnGap) * 2;
    };

    function measure(): void {
      const scale = element.offsetWidth / (element.getBoundingClientRect().width || 1) || 1;
      const all = items();
      const box = element.getBoundingClientRect();
      const flip = rtl();
      const first = all[0]?.getBoundingClientRect();
      if (!first) return;
      const from = flip ? box.right - first.right : first.left - box.left;
      parts = all.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          element: el,
          start: ((flip ? box.right - r.right : r.left - box.left) - from) * scale,
          size: r.width * scale,
          grows: el.classList.contains(itemClass),
        };
      });
      const last = parts.at(-1);
      whole = last ? last.start + last.size : 0;
      const icons = parts.filter((p) => p.grows);
      const size = icons[0]?.size ?? 1;
      const style = getComputedStyle(element);
      pitch = size + px(style.columnGap);
      // It grows only as far as the room around it goes.
      const wanted = Math.max(1, px(style.getPropertyValue("--ab-dock-zoom")));
      zoom = Math.min(
        element.getAttribute("data-dock-fit") === "scroll" ? 1 : wanted,
        1 + Math.max(0, room(style) - element.offsetWidth) / (size * REACH),
      );
      if (zoom < wanted) element.style.setProperty("--ab-private-dock-zoom", zoom.toFixed(3));
      else element.style.removeProperty("--ab-private-dock-zoom");
    }

    /** Icons get smaller where the bar has no room for all of them. */
    function fit(): void {
      element.style.removeProperty(FIT);
      element.removeAttribute("data-dock-fit");
      const style = getComputedStyle(element);
      const all = items();
      const icons = all.filter((el) => el.classList.contains(itemClass));
      const first = icons[0];
      if (!first) return;
      const around = element.offsetWidth - element.clientWidth + px(style.paddingLeft) + px(style.paddingRight);
      const needed = all.reduce((sum, el) => sum + el.offsetWidth, 0) + px(style.columnGap) * (all.length - 1) + around;
      const space = room(style);
      if (space <= 0 || needed <= space) return;
      const size = Math.floor(first.offsetWidth - (needed - space) / icons.length);
      element.style.setProperty(FIT, `${String(Math.max(SMALLEST, size))}px`);
      element.setAttribute("data-dock-fit", size < SMALLEST ? "scroll" : "small");
    }

    /** How near `at` is to the middle of a part, from 0 to 1. */
    const near = (part: Part, at: number): number => {
      const far = Math.abs(part.start + part.size / 2 - at) / (pitch * REACH);
      return !part.grows || far >= 1 ? 0 : Math.cos((Math.PI / 2) * far) ** 2;
    };

    /** Where the point `at` of the row at rest is from the middle of the row, while the wave stands at `at`. */
    function grown(at: number): number {
      let more = 0;
      let here = 0;
      for (const part of parts) {
        const by = part.size * (zoom - 1) * near(part, at) * height;
        more += by;
        here += by * Math.min(1, Math.max(0, (at - part.start) / part.size));
      }
      return at + here - (whole + more) / 2;
    }

    /** The point of the row at rest that is under the pointer now. */
    function under(x: number): number {
      const box = element.getBoundingClientRect();
      const wanted = (x - (box.left + box.right) / 2) * (rtl() ? -1 : 1);
      let low = -pitch;
      let high = whole + pitch;
      for (let i = 0; i < 18; i++) {
        const mid = (low + high) / 2;
        if (grown(mid) < wanted) low = mid;
        else high = mid;
      }
      return (low + high) / 2;
    }

    const write = (): void => {
      for (const part of parts)
        if (part.grows) {
          const value = near(part, middle) * height;
          if (Math.abs(value) < 0.0005) part.element.style.removeProperty(NEAR);
          else part.element.style.setProperty(NEAR, value.toFixed(4));
        }
    };

    const step = (dt: number): boolean => {
      const scale = motionScale(element);
      const spring = readSpring(element, "snappy");
      if (!scale) {
        height = goal = 0;
        write();
        running = null;
        return false;
      }
      [height, rising] = advance(height - goal, rising, spring, dt / scale);
      height += goal;
      let there = true;
      if (pointer !== null) {
        middle = under(pointer);
        speed = 0;
      } else if (focused && goal) {
        const part = parts.find((p) => p.element === focused);
        const to = part ? part.start + part.size / 2 : middle;
        [middle, speed] = advance(middle - to, speed, spring, dt / scale);
        middle += to;
        there = Math.abs(middle - to) < 0.1 && Math.abs(speed) < 1;
        if (there) middle = to;
      }
      const still = Math.abs(height - goal) < 0.001 && Math.abs(rising) < 0.01;
      if (still) height = goal;
      write();
      if (!still || !there) return true;
      running = null;
      return false;
    };
    const run = (): void => {
      running ??= animate(step);
    };

    const rise = (): void => {
      if (!height && !goal) {
        measure();
        rising = 0;
      }
      goal = 1;
    };
    const fall = (): void => {
      goal = 0;
      run();
    };

    element.setAttribute("data-abgin-dock", "");
    scope.listen(element, "pointermove", (event) => {
      const e = event as PointerEvent;
      if (e.pointerType === "touch") return;
      pointer = e.clientX;
      rise();
      run();
    });
    scope.listen(element, "pointerleave", (event) => {
      if ((event as PointerEvent).pointerType === "touch") return;
      pointer = null;
      if (focused?.matches(":focus-visible")) run();
      else fall();
    });
    scope.listen(element, "focusin", (event) => {
      const item = (event.target as Element | null)?.closest<HTMLElement>(`.${itemClass}`) ?? null;
      focused = item?.matches(":focus-visible") ? item : null;
      if (!focused || pointer !== null) return;
      const fresh = !height && !goal;
      rise();
      const part = parts.find((p) => p.element === focused);
      if (fresh && part) middle = part.start + part.size / 2;
      run();
    });
    scope.listen(element, "focusout", () => {
      focused = null;
      if (pointer === null) fall();
    });

    scope.listen(element, "click", (event) => {
      const item = (event.target as Element | null)?.closest<HTMLElement>(`.${itemClass}`);
      if (!item || item.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]')) return;
      const work: Promise<unknown>[] = [];
      const detail: DockDetail = {
        app: item.getAttribute("value") ?? "",
        running: item.hasAttribute("data-running"),
        waitUntil: (promise) => {
          work.push(promise);
        },
      };
      item.dispatchEvent(new CustomEvent<DockDetail>(DOCK_EVENT, { bubbles: true, detail }));
      if (!work.length) return;
      item.setAttribute("aria-busy", "true");
      void Promise.allSettled(work).then(() => {
        item.removeAttribute("aria-busy");
      });
    });

    // Icons that come and go, and another width of the room: the row at rest is another one.
    const again = (): void => {
      for (const part of parts) part.element.style.removeProperty(NEAR);
      fit();
      if (!height && !goal) return;
      measure();
      write();
    };
    const seen = new MutationObserver(again);
    seen.observe(element, { childList: true, attributes: true, attributeFilter: ["class"] });
    let width = -1;
    const wide = new ResizeObserver(([entry]) => {
      const now = entry?.contentRect.width ?? 0;
      if (now === width) return;
      width = now;
      again();
    });
    wide.observe(element.parentElement ?? element.ownerDocument.documentElement);

    scope.onDispose(() => {
      seen.disconnect();
      wide.disconnect();
      running?.();
      for (const part of parts) part.element.style.removeProperty(NEAR);
      element.style.removeProperty("--ab-private-dock-zoom");
      element.style.removeProperty(FIT);
      element.removeAttribute("data-dock-fit");
      element.removeAttribute("data-abgin-dock");
    });
  },
});
