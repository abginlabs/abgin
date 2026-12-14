// Swipe actions: `<li class="swipe">` holding a row and a `.swipe-actions` with buttons, after the row, before it, or both.
// The stylesheet makes the row scroll sideways and snap, so a finger and a trackpad already open it, and Tab reaches the
// buttons. This adds the rest of what a phone does: a mouse can drag the row, one row is open at a time, a tap on the
// open row or anywhere else closes it instead of acting, so does Escape and pressing an action, and a row with actions
// at the start rests in place in every browser.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Set on each mounted swipe; holds `open` while its actions show and `dragging` while a mouse moves it. */
export const SWIPE_ATTRIBUTE = "data-abgin-swipe";

/** A mouse must move this far, in CSS pixels, before a press becomes a drag. */
const SLOP = 6;
/** The row counts as moved once it is this far from where it rests, in CSS pixels. */
const MOVED = 2;
/** Let go of a drag past this share of the actions and they open; a drag back closes them past the same share. */
const DECIDE = 0.3;
/** The longest a row takes to arrive after a drag, in milliseconds, where the browser does not say when it ends. */
const SETTLE = 800;
const FOCUSABLE = "a[href], button, input, select, textarea, [tabindex]";

/** Rows whose actions show now, across the page: opening one closes the others. */
const opened = new Set<HTMLElement>();

interface Parts {
  readonly row: HTMLElement;
  /** The actions before the row, shown at its start, and after it, shown at its end. */
  readonly start: HTMLElement | undefined;
  readonly end: HTMLElement | undefined;
}

function partsOf(swipe: HTMLElement): Parts | null {
  const cls = `${readPrefix(swipe.ownerDocument.documentElement)}swipe-actions`;
  const children = [...swipe.children] as HTMLElement[];
  const at = children.findIndex((child) => !child.classList.contains(cls));
  const row = children[at];
  if (!row) return null;
  return {
    row,
    start: children.slice(0, at).find((child) => child.classList.contains(cls)),
    end: children.slice(at + 1).find((child) => child.classList.contains(cls)),
  };
}

/** How far the row is from where it rests, in CSS pixels; positive when it moved to the left. */
function shift(swipe: HTMLElement, row: HTMLElement): number {
  return swipe.getBoundingClientRect().left + swipe.clientLeft - row.getBoundingClientRect().left;
}

/** Smooth, unless reduced motion turned `--ab-motion-scale` to 0. Read here so the module needs no motion engine. */
function scrollBehavior(swipe: HTMLElement, smooth: boolean): ScrollBehavior {
  const scale = Number.parseFloat(getComputedStyle(swipe).getPropertyValue("--ab-motion-scale"));
  return smooth && scale !== 0 ? "smooth" : "instant";
}

/** How far to scroll the swipe to show the actions on one side, or to put the row in place with `null`. */
function distance(swipe: HTMLElement, side: "start" | "end" | null): number {
  const parts = partsOf(swipe);
  if (!parts) return 0;
  const actions = side ? parts[side] : undefined;
  if (!actions) return -shift(swipe, parts.row);
  const box = swipe.getBoundingClientRect();
  const own = actions.getBoundingClientRect();
  // The actions show when their outer edge meets the edge of the swipe on their side.
  return own.left >= parts.row.getBoundingClientRect().right - 1 ? own.right - box.right : own.left - box.left;
}
/** Where each swipe glides to, while it glides. */
const gliding = new WeakMap<HTMLElement, { left: number; timer: ReturnType<typeof setTimeout> }>();
function stopGlide(swipe: HTMLElement): void {
  clearTimeout(gliding.get(swipe)?.timer);
  gliding.delete(swipe);
}
/** Scrolls by `by`; returns whether it moves smoothly, so there is an end to wait for. */
function scroll(swipe: HTMLElement, by: number, smooth: boolean): boolean {
  if (Math.abs(by) <= 0.5) return false;
  const left = swipe.scrollLeft + by;
  const behavior = scrollBehavior(swipe, smooth);
  const going = gliding.get(swipe);
  // Safari stops a glide halfway when a second one starts, even to the same place, so that one is left out.
  if (behavior === "smooth" && going && Math.abs(going.left - left) <= 1) return true;
  stopGlide(swipe);
  swipe.scrollTo({ left, behavior });
  if (behavior !== "smooth") return false;
  // Safari can also stop a glide early without a word. The row then goes the rest of the way at once.
  const timer = setTimeout(() => {
    if (gliding.get(swipe)?.timer !== timer) return;
    gliding.delete(swipe);
    if (Math.abs(swipe.scrollLeft - left) > 1) swipe.scrollTo({ left, behavior: "instant" });
  }, SETTLE);
  gliding.set(swipe, { left, timer });
  return true;
}

/** Puts the row back in place, hiding the actions. */
export function closeSwipe(swipe: HTMLElement, smooth = true): void {
  scroll(swipe, distance(swipe, null), smooth);
}

/** Shows the actions at the end of the row, or at its start. */
export function openSwipe(swipe: HTMLElement, side: "start" | "end" = "end"): void {
  if (partsOf(swipe)?.[side]) scroll(swipe, distance(swipe, side), true);
}

/** A press anywhere outside the open rows closes them, as a tap elsewhere does on a phone. */
function onOutside(event: Event): void {
  const target = event.target as Node | null;
  for (const swipe of opened) if (!target || !swipe.contains(target)) closeSwipe(swipe);
}
const listening = new Set<Document>();
function follow(doc: Document): void {
  if (opened.size > 0) {
    if (listening.has(doc)) return;
    doc.addEventListener("pointerdown", onOutside, true);
    listening.add(doc);
  } else
    for (const each of listening) {
      each.removeEventListener("pointerdown", onOutside, true);
      listening.delete(each);
    }
}

interface Drag {
  readonly id: number;
  readonly x: number;
  readonly left: number;
  moving: boolean;
  /** The direction of the last movement, in the sense of `shift`. */
  toward: number;
}

/** Mount it on each swipe row, or let `@abgin/ui/auto` do it. */
export const swipe: Behavior = /* @__PURE__ */ defineBehavior({
  name: "swipe",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    if (!element.classList.contains(`${readPrefix(doc.documentElement)}swipe`) || !partsOf(element)) return;

    const tokens = new Set<string>();
    const mark = (token: string, on: boolean): void => {
      if (on) tokens.add(token);
      else tokens.delete(token);
      element.setAttribute(SWIPE_ATTRIBUTE, [...tokens].join(" "));
    };
    element.setAttribute(SWIPE_ATTRIBUTE, "");
    // Firefox stops Tab on anything that scrolls; the row and its actions are stops enough.
    if (!element.hasAttribute("tabindex")) {
      element.tabIndex = -1;
      scope.onDispose(() => {
        element.removeAttribute("tabindex");
      });
    }
    // The stylesheet shows actions at the start once the script is here: the row rests in place, now and whenever its
    // size changes while it is closed (a row that was hidden when the page loaded, a rotated phone).
    closeSwipe(element, false);
    scope
      .track(
        new ResizeObserver(() => {
          if (!opened.has(element)) closeSwipe(element, false);
        }),
      )
      .observe(element);

    const sync = (): void => {
      const parts = partsOf(element);
      const open = parts !== null && Math.abs(shift(element, parts.row)) > MOVED;
      if (open === opened.has(element)) return;
      if (open) {
        for (const other of opened) closeSwipe(other);
        opened.add(element);
      } else opened.delete(element);
      mark("open", open);
      follow(doc);
    };
    scope.listen(
      element,
      "scroll",
      () => {
        sync();
        // A glide that arrived is over, so its fallback must not pull the row back later, after focus or a finger moved it.
        const going = gliding.get(element);
        if (going && Math.abs(element.scrollLeft - going.left) <= 1) stopGlide(element);
      },
      { passive: true },
    );
    scope.onDispose(() => {
      opened.delete(element);
      follow(doc);
      element.removeAttribute(SWIPE_ATTRIBUTE);
    });

    /** The click that ends a drag, or that lands on an open row, only closes it. */
    let swallow = false;
    /** The row was open when the press began. Firefox focuses a link as you press it, which closes the row before the
     * click arrives. */
    let pressedOpen = false;
    scope.listen(
      element,
      "click",
      (event) => {
        const onRow = partsOf(element)?.row.contains(event.target as Node) === true;
        if (swallow || (onRow && (opened.has(element) || pressedOpen))) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!swallow) closeSwipe(element);
        }
        swallow = false;
        pressedOpen = false;
      },
      true,
    );
    // An action did its work (its own listeners ran first): the row closes behind it.
    scope.listen(element, "click", (event) => {
      if (opened.has(element) && partsOf(element)?.row.contains(event.target as Node) === false) closeSwipe(element);
    });

    scope.listen(element, "keydown", (event) => {
      if ((event as KeyboardEvent).key !== "Escape" || !opened.has(element)) return;
      event.preventDefault();
      event.stopPropagation();
      const row = partsOf(element)?.row;
      const focus = doc.activeElement;
      if (row && focus && !row.contains(focus)) {
        const target = row.matches(FOCUSABLE) ? row : row.querySelector<HTMLElement>(FOCUSABLE);
        target?.focus({ preventScroll: true });
      }
      closeSwipe(element);
    });

    // Focus that leaves the actions, for the row or for anything else, closes them, so Tab never leaves a row open
    // behind it.
    scope.listen(element, "focusout", (event) => {
      const next = (event as FocusEvent).relatedTarget as Node | null;
      if (next) {
        if (!element.contains(next) && opened.has(element)) closeSwipe(element);
        return;
      }
      // Focus went to the page itself, such as Shift+Tab in Safari, which skips links. When the window loses focus, the
      // focus stays where it was, and the row stays open.
      setTimeout(() => {
        const now = doc.activeElement;
        if (opened.has(element) && doc.hasFocus() && !(now && element.contains(now))) closeSwipe(element);
      });
    });
    scope.listen(element, "focusin", (event) => {
      const parts = partsOf(element);
      const target = event.target as Node;
      if (opened.has(element) && parts?.row.contains(target) === true) {
        closeSwipe(element);
        return;
      }
      // An action that takes the focus shows. The browser scrolls it into view by itself, unless the row is gliding
      // back: then Safari stops short and Firefox carries on, so the row glides to the action instead.
      const side = parts?.start?.contains(target) ? "start" : parts?.end?.contains(target) ? "end" : null;
      if (!side || !gliding.has(element)) return;
      if (Math.abs(distance(element, side)) > 0.5) openSwipe(element, side);
      else {
        // The browser brought it into view already: the glide is over, in the browser too.
        stopGlide(element);
        element.scrollTo({ left: element.scrollLeft, behavior: "instant" });
      }
    });

    // A mouse cannot scroll sideways by dragging, so the script moves the row with it.
    let drag: Drag | null = null;
    /** Drags so far; only the last one's arrival turns snapping back on. */
    let drags = 0;
    // A finger, a mouse, or a trackpad takes over from a glide.
    for (const type of ["touchstart", "wheel"])
      scope.listen(
        element,
        type,
        () => {
          stopGlide(element);
        },
        { passive: true },
      );
    scope.onDispose(() => {
      stopGlide(element);
    });
    scope.listen(element, "pointerdown", (event) => {
      const pointer = event as PointerEvent;
      swallow = false;
      if (partsOf(element)?.row.contains(pointer.target as Node) === true) stopGlide(element);
      pressedOpen = opened.has(element) && partsOf(element)?.row.contains(pointer.target as Node) === true;
      if (pointer.pointerType !== "mouse" || pointer.button !== 0 || drag) return;
      if (partsOf(element)?.row.contains(pointer.target as Node) !== true) return;
      drag = { id: pointer.pointerId, x: pointer.clientX, left: element.scrollLeft, moving: false, toward: 0 };
    });
    scope.listen(doc, "pointermove", (event) => {
      const pointer = event as PointerEvent;
      if (drag?.id !== pointer.pointerId) return;
      const dx = pointer.clientX - drag.x;
      if (!drag.moving) {
        if (Math.abs(dx) < SLOP) return;
        drag.moving = true;
        element.setPointerCapture(pointer.pointerId);
        mark("dragging", true);
      }
      const before = element.scrollLeft;
      element.scrollLeft = drag.left - dx;
      if (element.scrollLeft !== before) drag.toward = Math.sign(element.scrollLeft - before);
    });
    const end = (event: Event): void => {
      const pointer = event as PointerEvent;
      if (drag?.id !== pointer.pointerId) return;
      const { moving, toward } = drag;
      drag = null;
      if (!moving) return;
      swallow = event.type === "pointerup";
      const parts = partsOf(element);
      if (!parts) {
        mark("dragging", false);
        return;
      }
      const now = shift(element, parts.row);
      // The actions on the side that shows now, and how much of them shows.
      const ltr = getComputedStyle(element).direction !== "rtl";
      const side = now > 0 === ltr ? "end" : "start";
      const share = Math.abs(now) / Math.max(1, parts[side]?.offsetWidth ?? 1);
      const opening = toward === Math.sign(now);
      const open = Math.abs(now) > MOVED && (opening ? share > DECIDE : share > 1 - DECIDE);
      // Snapping stays off until the row arrives, or the browser would first snap it to wherever is nearest. Safari
      // may still report the end of the drag itself after this, so an end counts once the row is where it goes.
      const goal = open ? side : null;
      const round = ++drags;
      let stop = (): void => undefined;
      const release = (force: boolean): void => {
        if (drag || round !== drags || !tokens.has("dragging")) return;
        if (!force && Math.abs(distance(element, goal)) > 1) return;
        stop();
        mark("dragging", false);
        // Safari may snap to the side the drag went, rather than where the row is: it goes back where it belongs.
        requestAnimationFrame(() => {
          // Unless something sent it elsewhere meanwhile, such as Escape.
          if (!drag && round === drags && !tokens.has("dragging") && !gliding.has(element))
            scroll(element, distance(element, goal), false);
        });
      };
      if (scroll(element, distance(element, goal), true)) {
        stop = scope.listen(element, "scrollend", () => {
          release(false);
        });
        setTimeout(() => {
          release(true);
        }, SETTLE);
      } else release(true);
    };
    // On the document, so a drag ends even when the browser lets go of the pointer before the button comes up.
    scope.listen(doc, "pointerup", end);
    scope.listen(doc, "pointercancel", end);
    // A link or an image in the row would start the browser's own drag and drop instead.
    scope.listen(element, "dragstart", (event) => {
      if (drag) event.preventDefault();
    });
  },
});
