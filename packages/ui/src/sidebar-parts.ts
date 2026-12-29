// The parts of the open page in a sidebar: `<ol class="sidebar-parts">` of `<a class="sidebar-part" href="#prices">` links
// under the item of the page. This marks the part one is reading with aria-current="location" while the page scrolls, in
// the page or in a box of its own, and keeps the mark in sight in a long list. Without it the links still go to their parts.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** How far down the window, as a share of its height, a part must have come to be the one that is read. */
const LINE = 0.3;

/** Mount it on each `sidebar-parts` list, or let `@abgin/ui/auto` do it. */
export const sidebarParts: Behavior = /* @__PURE__ */ defineBehavior({
  name: "sidebar-parts",
  setup(list: HTMLElement, scope: Scope) {
    const doc = list.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    const links = (): HTMLAnchorElement[] => [
      ...list.querySelectorAll<HTMLAnchorElement>(`a.${readPrefix(doc.documentElement)}sidebar-part[href*="#"]`),
    ];
    let frame = 0;
    let last: Element | undefined;

    const mark = (): void => {
      frame = 0;
      const all = links();
      const parts = all.flatMap((link) => {
        const part = doc.getElementById(decodeURIComponent(link.hash.slice(1)));
        return part?.getClientRects().length ? [{ link, part }] : [];
      });
      if (!parts.length) return;
      let box = parts[0]?.part.parentElement ?? null;
      while (box && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 1))
        box = box.parentElement;
      const page = !box || box === doc.body || box === doc.documentElement;
      const scroller = page || !box ? (doc.scrollingElement ?? doc.documentElement) : box;
      const top = page ? 0 : scroller.getBoundingClientRect().top;
      const line = top + scroller.clientHeight * LINE;
      // The last part may be too short to come up to the line, so at the end of the page it is the one.
      const end = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      let now = parts[0];
      for (const one of parts) if (end || one.part.getBoundingClientRect().top <= line) now = one;
      for (const link of all)
        if (link === now?.link) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      if (!now || now.link === last) return;
      last = now.link;
      // The sidebar follows, by itself only: `scrollIntoView` could move the page too.
      const side = list.closest<HTMLElement>(`.${readPrefix(doc.documentElement)}sidebar`);
      if (!side || side.contains(doc.activeElement)) return;
      const [inner, outer] = [now.link.getBoundingClientRect(), side.getBoundingClientRect()];
      if (inner.top < outer.top) side.scrollTop += inner.top - outer.top - inner.height;
      else if (inner.bottom > outer.bottom) side.scrollTop += inner.bottom - outer.bottom + inner.height;
    };
    const soon = (): void => {
      frame ||= view.requestAnimationFrame(mark);
    };
    // Scrolling does not bubble, so it is heard on its way down: any box of the page may hold the parts.
    scope.listen(doc, "scroll", soon, { capture: true, passive: true });
    scope.listen(view, "resize", soon);
    // Links come and go with the page a framework shows.
    scope.track(new MutationObserver(soon)).observe(list, { childList: true, subtree: true });
    scope.onDispose(() => {
      view.cancelAnimationFrame(frame);
    });
    soon();
  },
});
