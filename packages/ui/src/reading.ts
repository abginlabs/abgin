// Which part of a page is read, for lists of links to its parts (`sidebar-parts`, `toc`): it marks the link of that part
// with aria-current="location" while the page, or a box of its own, scrolls.

import type { Scope } from "@abgin/core/lifecycle";

/** How far down the window, as a share of its height, a part must have come to be the one that is read. */
const LINE = 0.3;

/** Marks the part that is read, now and as people scroll. Give it the links; `box` is what scrolls the list itself. */
export function followReading(
  list: HTMLElement,
  scope: Scope,
  links: () => readonly HTMLAnchorElement[],
  box: () => HTMLElement | null,
): void {
  const doc = list.ownerDocument;
  const view = doc.defaultView;
  if (!view) return;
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
    let outer = parts[0]?.part.parentElement ?? null;
    while (
      outer &&
      !(/auto|scroll/.test(getComputedStyle(outer).overflowY) && outer.scrollHeight > outer.clientHeight + 1)
    )
      outer = outer.parentElement;
    const page = !outer || outer === doc.body || outer === doc.documentElement;
    const scroller = page || !outer ? (doc.scrollingElement ?? doc.documentElement) : outer;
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
    // The list follows, by itself only: `scrollIntoView` could move the page too.
    const side = box();
    if (!side || side.contains(doc.activeElement)) return;
    const [inner, around] = [now.link.getBoundingClientRect(), side.getBoundingClientRect()];
    if (inner.top < around.top) side.scrollTop += inner.top - around.top - inner.height;
    else if (inner.bottom > around.bottom) side.scrollTop += inner.bottom - around.bottom + inner.height;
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
}
