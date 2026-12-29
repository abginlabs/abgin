// Range lens: tells a `range-lens` where its thumb is, as `--ab-range-at` from 0 to 1, so the picture in the thumb moves
// with it. Only for browsers whose stylesheet can't find that out by itself: in the others this does nothing. A value that
// a script sets is noticed at the next `input`, `change` or reset; an app that draws the range itself, such as in React,
// can write `--ab-range-at` too and needs no script.

import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Mount it on each `range-lens`, or let `@abgin/ui/auto` do it. */
export const rangeLens: Behavior = /* @__PURE__ */ defineBehavior({
  name: "range-lens",
  setup(element: HTMLElement, scope: Scope) {
    const view = element.ownerDocument.defaultView;
    if (!(element instanceof HTMLInputElement) || !view) return;
    // Firefox has the timelines too, but its thumb can't be one.
    const { CSS } = view;
    if (CSS.supports("timeline-scope: --a") && !CSS.supports("selector(::-moz-range-thumb)")) return;
    const before = element.style.getPropertyValue("--ab-range-at");
    const update = (): void => {
      const min = Number(element.min || 0);
      const max = Number(element.max || 100);
      element.style.setProperty("--ab-range-at", String(max > min ? (Number(element.value) - min) / (max - min) : 0));
    };
    scope.listen(element, "input", update);
    scope.listen(element, "change", update);
    // The form gives its fields their first values back after this event.
    if (element.form)
      scope.listen(element.form, "reset", () => {
        queueMicrotask(update);
      });
    update();
    scope.onDispose(() => {
      if (before) element.style.setProperty("--ab-range-at", before);
      else element.style.removeProperty("--ab-range-at");
    });
  },
});
