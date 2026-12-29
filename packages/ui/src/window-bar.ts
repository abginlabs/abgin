// Window bar: `data-window-bar="auto"` on the page or a part of it gives every window bar in it the layout people know
// from their own computer: beads at the start on a Mac, flat keys at the end on Windows, and the plain bar everywhere
// else, on phones and tablets too. It writes the choice beside it, as data-window-bar-auto="dots" or "signs", and the
// stylesheet reads it (@abgin/css/components/window-bar.css). A layout you name yourself needs no script.
//
//   <html data-window-bar="auto">

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";

export type WindowBarLayout = "dots" | "signs" | "plain";

/** What the browser says about the computer it runs on. */
interface Computer {
  readonly platform?: string;
  readonly maxTouchPoints?: number;
  readonly userAgentData?: { readonly platform?: string };
}

/** The layout of the visitor's computer. */
export function windowBarLayout(computer: Computer = navigator): WindowBarLayout {
  const name = computer.userAgentData?.platform ?? computer.platform ?? "";
  if (/^win/i.test(name)) return "signs";
  // An iPad says it is a Mac, but no Mac has a touch screen.
  return /^mac/i.test(name) && !((computer.maxTouchPoints ?? 0) > 1) ? "dots" : "plain";
}

/** Mount it on each element with `data-window-bar="auto"`, or let `@abgin/ui/auto` do it. */
export const windowBar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "window-bar",
  setup(element, scope) {
    const name = `data-${readPrefix(element.ownerDocument.documentElement)}window-bar-auto`;
    const layout = windowBarLayout();
    if (layout === "plain") return;
    element.setAttribute(name, layout);
    scope.onDispose(() => {
      element.removeAttribute(name);
    });
  },
});
