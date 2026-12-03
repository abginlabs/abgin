// App bar: tells the bar when content is under it. Without a large title the bar is scrolled as soon as the page is;
// with a .appbar-large-title on the page, once that title has gone under the bar, so the small title takes over at the
// moment the large one disappears. The state is the appbar-scrolled class; CSS shows the scroll edge and the title.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";

export const appbar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "appbar",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    const prefix = readPrefix(doc.documentElement);
    const cls = `${prefix}appbar-scrolled`;
    const set = (scrolled: boolean): void => {
      element.classList.toggle(cls, scrolled);
    };

    const title = doc.querySelector<HTMLElement>(`.${prefix}appbar-large-title`);
    if (title && typeof IntersectionObserver === "function") {
      const observer = scope.track(
        new IntersectionObserver(
          ([entry]) => {
            if (entry) set(!entry.isIntersecting && entry.boundingClientRect.top < element.offsetHeight);
          },
          { rootMargin: `${String(-element.offsetHeight)}px 0px 0px 0px` },
        ),
      );
      observer.observe(title);
      return;
    }
    const update = (): void => {
      set(view.scrollY > 1);
    };
    update();
    scope.listen(view, "scroll", update, { passive: true });
  },
});
