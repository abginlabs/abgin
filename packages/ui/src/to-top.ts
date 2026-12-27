// To top: says on each `to-top` when its button is there, with `data-seen`. After `--ab-to-top-after`, or when the part
// with `data-to-top-from` is gone; with `data-to-top="up"` only while people scroll back up. The stylesheet moves the button, and
// draws how far one has read without this script. In a box, with `to-top-inside`, it also scrolls the box alone, because a
// link would move the page around the box too.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** How far, in px, the page must go the other way before it counts: a finger is never quite still. */
const TURN = 12;
/** A pause of this long, in ms, ends a movement: the next one measures again, because the page may have changed. */
const PAUSE = 300;

/** Mount it on each `to-top`, or let `@abgin/ui/auto` do it. */
export const toTop: Behavior = /* @__PURE__ */ defineBehavior({
  name: "to-top",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const inside = element.classList.contains(`${readPrefix(doc.documentElement)}to-top-inside`)
      ? element.parentElement
      : null;
    const box = inside ?? doc.scrollingElement ?? doc.documentElement;

    /** Where the box is scrolled to when `edge`, a place on the screen, is at its top, under a bar that lies there. */
    const placeOf = (edge: number): number => {
      const start = inside ? inside.getBoundingClientRect().top + inside.clientTop : 0;
      return box.scrollTop + edge - start - (Number.parseFloat(getComputedStyle(box).scrollPaddingTop) || 0);
    };
    let from = 0;
    const measure = (): void => {
      const part = (inside ?? doc).querySelector("[data-to-top-from]");
      from = part
        ? placeOf(part.getBoundingClientRect().bottom)
        : Number.parseFloat(getComputedStyle(element).getPropertyValue("--ab-to-top-after")) || 0;
    };

    // The furthest point in the direction the page goes now.
    let far = box.scrollTop;
    let up = false;
    let last = 0;
    const update = (): void => {
      const at = box.scrollTop;
      if (up ? at < far : at > far) far = at;
      else if (Math.abs(at - far) >= TURN) {
        up = !up;
        far = at;
      }
      const seen = at > 0 && at >= from && (up || element.dataset["toTop"] !== "up");
      // Without the attribute it is out of sight already, so a new page starts without a motion.
      if (seen !== (element.dataset["seen"] === "true")) element.dataset["seen"] = String(seen);
    };
    const again = (): void => {
      measure();
      update();
    };
    again();
    element.setAttribute("data-abgin-to-top", "");
    scope.listen(
      inside ?? doc,
      "scroll",
      () => {
        const now = performance.now();
        if (now - last > PAUSE) measure();
        last = now;
        update();
      },
      { passive: true },
    );
    if (doc.defaultView) scope.listen(doc.defaultView, "resize", again);

    if (inside)
      scope.listen(element, "click", (event) => {
        const e = event as MouseEvent;
        const link = (e.target as Element).closest("a[href]");
        if (!link || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const part = doc.getElementById(link.getAttribute("href")?.split("#")[1] ?? "");
        inside.scrollTo({
          top: part && inside.contains(part) ? placeOf(part.getBoundingClientRect().top) : 0,
          behavior: motionScale(inside) ? "smooth" : "instant",
        });
        // The button goes out of sight: the keyboard stays with the box.
        inside.focus({ preventScroll: true });
      });
    scope.onDispose(() => {
      element.removeAttribute("data-abgin-to-top");
      element.removeAttribute("data-seen");
    });
  },
});
