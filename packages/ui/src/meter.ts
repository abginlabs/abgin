// Meter: the ring of `meter-circle`, on a `<meter>` or a `<progress>`, needs its value as a number in CSS. Chromium reads
// it from the attributes by itself. Other browsers can't yet, so this passes it on, as `--ab-meter-value` from 0 to 1 on
// the element, and keeps it up to date when `value`, `min`, or `max` change. A `<progress>` without a value spins and
// gets nothing. Where the browser reads the attributes, this does nothing.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** The custom property that holds how full the ring is, from 0 to 1. */
export const METER_PROPERTY = "--ab-meter-value";

/** Whether the browser reads typed attributes in CSS, so the stylesheet fills the ring by itself. */
function readsAttributes(view: (Window & typeof globalThis) | null): boolean {
  // No window (server rendering), or a test window without CSS, counts as no.
  const css = view?.CSS;
  return css?.supports("z-index", "attr(x type(<integer>), 0)") ?? false;
}

/** How full a meter or a progress bar is, from 0 to 1, or null for a progress bar with no value yet. */
export function fractionOf(element: HTMLElement): number | null {
  if (element.localName === "progress") {
    const position = (element as HTMLProgressElement).position;
    return position < 0 ? null : position;
  }
  if (element.localName !== "meter") return null;
  const { min, max, value } = element as HTMLMeterElement;
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
}

/** Mount it on each `meter-circle`, or let `@abgin/ui/auto` do it. */
export const meter: Behavior = /* @__PURE__ */ defineBehavior({
  name: "meter",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    if (!element.classList.contains(`${prefix}meter-circle`)) return;
    if (element.localName !== "meter" && element.localName !== "progress") return;
    if (readsAttributes(doc.defaultView)) return;

    const before = element.style.getPropertyValue(METER_PROPERTY);
    const update = (): void => {
      const fraction = fractionOf(element);
      if (fraction === null) element.style.removeProperty(METER_PROPERTY);
      else element.style.setProperty(METER_PROPERTY, String(fraction));
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(element, { attributes: true, attributeFilter: ["value", "min", "max"] });
    scope.onDispose(() => {
      observer.disconnect();
      if (before) element.style.setProperty(METER_PROPERTY, before);
      else element.style.removeProperty(METER_PROPERTY);
    });
  },
});
