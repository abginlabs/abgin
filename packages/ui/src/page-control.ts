// Page control: `<nav class="page-control">` with one `<a class="page-control-dot" href="#page">` for each page of a row
// that scrolls sideways. The links work without a script. This adds what a phone does: the dot of the page on show
// lights up as the row scrolls, a dot glides the row to its page without touching the address, and the dots are one Tab
// stop, where the arrow keys go to the page before or after, and Home and End to the first and the last. With more dots
// than fit, the row of dots keeps the lit one in the middle.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";

/** Set on each mounted page control. */
export const PAGE_CONTROL_ATTRIBUTE = "data-abgin-page-control";

/** The longest a glide to a page takes, in milliseconds, where the browser does not say when it ends. */
const SETTLE = 800;

/** Smooth, unless reduced motion turned `--ab-motion-scale` to 0. */
function smooth(element: Element): ScrollBehavior {
  return Number.parseFloat(getComputedStyle(element).getPropertyValue("--ab-motion-scale")) === 0
    ? "instant"
    : "smooth";
}

/** Mount it on each page control, or let `@abgin/ui/auto` do it. */
export const pageControl: Behavior = /* @__PURE__ */ defineBehavior({
  name: "page-control",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    if (!element.classList.contains(`${prefix}page-control`)) return;
    const dots = [...element.querySelectorAll<HTMLAnchorElement>(`a.${prefix}page-control-dot`)];
    const pages = dots.map((dot) => (dot.hash ? doc.getElementById(decodeURIComponent(dot.hash.slice(1))) : null));
    const row = pages[0]?.parentElement;
    if (!row || pages.some((page) => page?.parentElement !== row)) return;
    const found = pages as HTMLElement[];

    element.setAttribute(PAGE_CONTROL_ATTRIBUTE, "");
    const before = dots.map((dot) => [dot.getAttribute("aria-current"), dot.getAttribute("tabindex")] as const);
    scope.onDispose(() => {
      element.removeAttribute(PAGE_CONTROL_ATTRIBUTE);
      dots.forEach((dot, i) => {
        const [current, tabindex] = before[i] ?? [null, null];
        if (current === null) dot.removeAttribute("aria-current");
        else dot.setAttribute("aria-current", current);
        if (tabindex === null) dot.removeAttribute("tabindex");
        else dot.setAttribute("tabindex", tabindex);
      });
    });

    /** The page that shows the most of itself in the row. */
    const showing = (): number => {
      const box = row.getBoundingClientRect();
      let best = 0;
      let most = -1;
      found.forEach((page, i) => {
        const own = page.getBoundingClientRect();
        const seen = (Math.min(own.right, box.right) - Math.max(own.left, box.left)) / Math.max(1, own.width);
        if (seen > most + 0.01) {
          most = seen;
          best = i;
        }
      });
      return best;
    };

    let lit = -1;
    /** Lights a dot, makes it the Tab stop, and keeps it in the middle of a row of dots that does not fit. */
    const light = (index: number): void => {
      if (index !== lit) {
        lit = index;
        dots.forEach((dot, i) => {
          if (i === index) dot.setAttribute("aria-current", "true");
          else dot.removeAttribute("aria-current");
          dot.tabIndex = i === index ? 0 : -1;
        });
      }
      const dot = dots[index];
      if (!dot || element.scrollWidth <= element.clientWidth) return;
      const own = dot.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      const by = own.left + own.width / 2 - (box.left + box.width / 2);
      if (Math.abs(by) > 1) element.scrollTo({ left: element.scrollLeft + by, behavior: smooth(element) });
    };

    /** The page a glide is on its way to; the dots wait for it instead of lighting each page it passes. */
    let heading: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    scope.onDispose(() => {
      clearTimeout(timer);
    });
    const arrive = (): void => {
      clearTimeout(timer);
      heading = null;
      light(showing());
    };

    /** Glides the row to a page and lights its dot at once, as on a phone. */
    const go = (index: number): void => {
      const page = found[index];
      if (!page || heading === index || (heading === null && index === lit && showing() === index)) return;
      light(index);
      clearTimeout(timer);
      // Safari stops a glide halfway when a second one starts, so the row goes to one page at a time.
      heading = index;
      const align = getComputedStyle(page).scrollSnapAlign.split(" ").at(-1);
      const inline = align === "start" || align === "center" || align === "end" ? align : "nearest";
      page.scrollIntoView({ behavior: smooth(element), block: "nearest", inline });
      timer = setTimeout(() => {
        if (heading !== index) return;
        // Safari can also stop a glide early without a word: the row goes the rest of the way at once.
        if (showing() !== index) page.scrollIntoView({ behavior: "instant", block: "nearest", inline });
        arrive();
      }, SETTLE);
    };

    let frame = 0;
    scope.listen(
      row,
      "scroll",
      () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const now = showing();
          if (heading === null) light(now);
          else if (now === heading) arrive();
        });
      },
      { passive: true },
    );
    scope.onDispose(() => {
      cancelAnimationFrame(frame);
    });
    scope.listen(row, "scrollend", () => {
      if (heading === null || showing() === heading) arrive();
    });
    // A finger or a trackpad takes over from a glide.
    for (const type of ["touchstart", "wheel"])
      scope.listen(
        row,
        type,
        () => {
          clearTimeout(timer);
          heading = null;
        },
        { passive: true },
      );

    scope.listen(element, "click", (event) => {
      const index = dots.indexOf((event.target as Element).closest("a") as HTMLAnchorElement);
      if (index < 0) return;
      event.preventDefault();
      go(index);
    });
    scope.listen(element, "keydown", (event) => {
      const key = event as KeyboardEvent;
      if (key.altKey || key.ctrlKey || key.metaKey) return;
      const from = heading ?? lit;
      const rtl = directionOf(element) === "rtl";
      const to = {
        ArrowLeft: rtl ? from + 1 : from - 1,
        ArrowRight: rtl ? from - 1 : from + 1,
        Home: 0,
        End: dots.length - 1,
      }[key.key];
      if (to === undefined) return;
      event.preventDefault();
      const index = Math.max(0, Math.min(dots.length - 1, to));
      go(index);
      dots[index]?.focus({ preventScroll: true });
    });

    scope
      .track(
        new ResizeObserver(() => {
          if (heading === null) light(showing());
        }),
      )
      .observe(row);
    light(showing());
  },
});
