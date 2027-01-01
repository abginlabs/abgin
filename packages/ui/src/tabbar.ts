// Tab bar: minimizes on scroll, as on iOS. Mounted on a .tabbar-dock with data-minimize="scroll": scrolling down shrinks
// the bar to the current tab and brings the accessory into the row; scrolling up, or reaching the top, restores it. A
// tap on the minimized bar restores it too, instead of following the link. The state is the tabbar-minimized class, so
// CSS, server templates, and other frameworks can set it as well.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { setState } from "./state-class.ts";

/** Detail of the `abgin:tabbar` event, dispatched on the dock after it minimized or expanded. */
export interface TabbarDetail {
  readonly minimized: boolean;
}

/** Distance in CSS pixels that the page must scroll in one direction before the bar changes. */
const THRESHOLD = 12;
/** Near the top the bar is always expanded. */
const TOP = 48;

/** Minimizes or expands a tab bar dock; `force` sets the state. Returns whether it is minimized now. */
export function setMinimized(dock: HTMLElement, force?: boolean): boolean {
  const cls = `${readPrefix(dock.ownerDocument.documentElement)}tabbar-minimized`;
  const minimized = force ?? !dock.classList.contains(cls);
  if (dock.classList.contains(cls) === minimized) return minimized;
  setState(dock, cls, minimized);
  dock.dispatchEvent(new CustomEvent<TabbarDetail>("abgin:tabbar", { bubbles: true, detail: { minimized } }));
  return minimized;
}

export const tabbar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "tabbar",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    const prefix = readPrefix(doc.documentElement);
    if (!view || element.getAttribute(`data-${prefix}minimize`) !== "scroll") return;
    const bar = `.${prefix}tabbar`;

    let anchor = view.scrollY;
    scope.listen(
      view,
      "scroll",
      () => {
        const y = view.scrollY;
        if (y <= TOP) {
          setMinimized(element, false);
          anchor = y;
          return;
        }
        const delta = y - anchor;
        if (Math.abs(delta) < THRESHOLD) return;
        setMinimized(element, delta > 0);
        anchor = y;
      },
      { passive: true },
    );
    // The minimized bar shows the current tab only; a tap brings the other tabs back.
    scope.listen(element, "click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(bar) || !element.classList.contains(`${prefix}tabbar-minimized`)) return;
      event.preventDefault();
      setMinimized(element, false);
    });
  },
});
