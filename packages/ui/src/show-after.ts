// Show after: `data-show-after` on a floating bar, a `toolbar-fixed`. The bar comes when the
// first screen is scrolled away, or, with an id as its value, when the part with that id has gone out at the top. It
// leaves when that part is back. While it is away it is `inert`, so nobody lands on it, and its stylesheet moves it.
//
//   <div class="toolbar toolbar-fixed" role="toolbar" aria-label="Your look" data-show-after="hero">

import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** Mount it on each element with `data-show-after`, or let `@abgin/ui/auto` do it. */
export const showAfter: Behavior = /* @__PURE__ */ defineBehavior({
  name: "show-after",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    let there = false;
    const show = (): void => {
      // The keyboard is in it: it stays until people leave it, or their place on the page would be lost.
      const held = !there && !element.inert && element.querySelector(":focus-visible") !== null;
      element.inert = !there && !held;
    };
    const part = doc.getElementById(element.dataset["showAfter"] ?? "");
    if (part) {
      // Everything below the top edge counts as in view, so a jump right past the part is noticed too.
      const watch = new view.IntersectionObserver(
        (entries) => {
          const last = entries.at(-1);
          if (!last) return;
          there = !last.isIntersecting && last.boundingClientRect.top < 0;
          show();
        },
        { root: doc, rootMargin: "0px 0px 1000000px" },
      );
      watch.observe(part);
      scope.onDispose(() => {
        watch.disconnect();
      });
    } else {
      const update = (): void => {
        const now = view.scrollY >= view.innerHeight;
        if (now === there) return;
        there = now;
        show();
      };
      there = view.scrollY >= view.innerHeight;
      scope.listen(view, "scroll", update, { passive: true });
      scope.listen(view, "resize", update);
    }
    show();
    element.setAttribute("data-abgin-show-after", "");
    scope.listen(element, "focusout", () => {
      queueMicrotask(show);
    });
    scope.onDispose(() => {
      element.removeAttribute("data-abgin-show-after");
      element.inert = false;
    });
  },
});
