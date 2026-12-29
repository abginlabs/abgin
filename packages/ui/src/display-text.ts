// Display text that changes (a clock, a counter), in Glass. The letters are a mask over the glass, and Chrome keeps the
// old mask when only the words change: the page says 05:50 and the screen still 02:40. A tiny move of the mask, over in
// one frame and with nothing left on the element, makes it draw the new letters.

import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Mount it on each `display-text` whose words change, or let `@abgin/ui/auto` do it. */
export const displayText: Behavior = /* @__PURE__ */ defineBehavior({
  name: "display-text",
  setup(element: HTMLElement, scope: Scope) {
    scope
      .track(
        new MutationObserver(() => {
          element.animate({ maskPosition: ["0 0.01px", "0 0.01px"] }, 40);
        }),
      )
      .observe(element, { characterData: true, childList: true, subtree: true });
  },
});
