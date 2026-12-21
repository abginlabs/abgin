// Carousel: a `<section class="carousel">` around a `.carousel-track` of items that scrolls sideways and stops at each
// item, with `.carousel-previous` and `.carousel-next` buttons. The track works without a script. This makes the buttons
// work: each glides the track a page on or back, a page being as many items as fit, and the one that can go no further
// turns off. The buttons show only while the track has more than fits.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { together } from "./together.ts";

/** Set on each mounted carousel: "fits" while every item fits in the track, so there is nowhere to go. */
export const CAROUSEL_ATTRIBUTE = "data-abgin-carousel";

/** The longest a glide takes, in milliseconds, where the browser does not say when it ends. */
const SETTLE = 800;

/** Where the items of a track are, as scroll offsets in the reading direction. */
export interface Track {
  /** The offset that lines up each item with the start of the track. */
  starts: readonly number[];
  /** The offset that lines up the end of each item with the start of the track. */
  ends: readonly number[];
  /** How much of the track shows. */
  width: number;
  /** The last offset the track can scroll to. */
  max: number;
  /** Whether each item stops in the middle of the track, instead of at its start. */
  center: boolean;
}

/**
 * The offset a button glides to from offset `at`. Next goes to the first item that does not fully show, so it comes
 * first; previous goes back as many items as fit before the first one that fully shows. With items that stop in the
 * middle, each button goes one item.
 */
export function pageTo(track: Track, at: number, direction: 1 | -1): number {
  const { starts, ends, width, max } = track;
  const clamp = (offset: number): number => Math.max(0, Math.min(max, offset));
  if (!starts.length) return at;
  if (track.center) {
    const middles = starts.map((start, i) => (start + (ends[i] ?? start)) / 2 - width / 2);
    let now = 0;
    middles.forEach((middle, i) => {
      if (Math.abs(middle - at) < Math.abs((middles[now] ?? 0) - at)) now = i;
    });
    return clamp(middles[Math.max(0, Math.min(middles.length - 1, now + direction))] ?? at);
  }
  if (direction === 1) {
    const next = ends.findIndex((end) => end > at + width + 1);
    if (next < 0) return clamp(max);
    const start = starts[next] ?? max;
    return clamp(start > at + 1 ? start : at + width);
  }
  const first = starts.findIndex((start) => start >= at - 1);
  const before = (first < 0 ? starts.length : first) - 1;
  if (before < 0) return 0;
  const end = ends[before] ?? 0;
  let to = before;
  while (to > 0 && end - (starts[to - 1] ?? 0) <= width + 1) to -= 1;
  return clamp(starts[to] ?? 0);
}

/** Smooth, unless reduced motion turned `--ab-motion-scale` to 0. */
function smooth(element: Element): ScrollBehavior {
  return Number.parseFloat(getComputedStyle(element).getPropertyValue("--ab-motion-scale")) === 0
    ? "instant"
    : "smooth";
}

/** Mount it on each carousel, or let `@abgin/ui/auto` do it. */
export const carousel: Behavior = /* @__PURE__ */ defineBehavior({
  name: "carousel",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    const row = element.querySelector<HTMLElement>(`:scope > .${prefix}carousel-track`);
    if (!element.classList.contains(`${prefix}carousel`) || !row) return;
    const outside = (button: HTMLElement): boolean => !row.contains(button);
    const previous = [...element.querySelectorAll<HTMLElement>(`.${prefix}carousel-previous`)].filter(outside);
    const next = [...element.querySelectorAll<HTMLElement>(`.${prefix}carousel-next`)].filter(outside);
    const buttons = [...previous, ...next];

    const before = buttons.map((button) => button.getAttribute("aria-disabled"));
    scope.onDispose(() => {
      element.removeAttribute(CAROUSEL_ATTRIBUTE);
      buttons.forEach((button, i) => {
        const value = before[i];
        if (value === null || value === undefined) button.removeAttribute("aria-disabled");
        else button.setAttribute("aria-disabled", value);
      });
    });

    const rtl = (): boolean => directionOf(row) === "rtl";
    /** How far the track has scrolled, in the reading direction. */
    const offset = (): number => Math.abs(row.scrollLeft);
    const max = (): number => Math.max(0, row.scrollWidth - row.clientWidth);

    const measure = (): Track => {
      const style = getComputedStyle(row);
      const padStart = Number.parseFloat(style.scrollPaddingInlineStart) || 0;
      const padEnd = Number.parseFloat(style.scrollPaddingInlineEnd) || 0;
      const box = row.getBoundingClientRect();
      const left = box.left + row.clientLeft;
      const backwards = rtl();
      const from = backwards ? left + row.clientWidth - padStart : left + padStart;
      const at = offset();
      const items = [...row.children].map((item) => item.getBoundingClientRect());
      const first = row.firstElementChild;
      return {
        starts: items.map((own) => at + (backwards ? from - own.right : own.left - from)),
        ends: items.map((own) => at + (backwards ? from - own.left : own.right - from)),
        width: row.clientWidth - padStart - padEnd,
        max: max(),
        center: first ? getComputedStyle(first).scrollSnapAlign.split(" ").at(-1) === "center" : false,
      };
    };

    /** Where a glide is going; the buttons answer for it, not for each place it passes. */
    let heading: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    scope.onDispose(() => {
      clearTimeout(timer);
    });

    /** Sets an attribute only when it changes, so nothing is styled again for no reason. */
    const set = (target: HTMLElement, name: string, value: string): void => {
      if (target.getAttribute(name) !== value) target.setAttribute(name, value);
    };
    /** Measures how far the track can go, and returns the change: which buttons work. */
    const measured = (): (() => void) => {
      const last = max();
      const at = heading ?? offset();
      const fits = last <= 1;
      return () => {
        set(element, CAROUSEL_ATTRIBUTE, fits ? "fits" : "");
        for (const button of previous) set(button, "aria-disabled", String(fits || at <= 1));
        for (const button of next) set(button, "aria-disabled", String(fits || at >= last - 1));
      };
    };
    const update = (): void => {
      measured()();
    };
    const arrive = (): void => {
      clearTimeout(timer);
      heading = null;
      update();
    };

    const go = (direction: 1 | -1): void => {
      const to = pageTo(measure(), heading ?? offset(), direction);
      if (Math.abs(to - (heading ?? offset())) < 1) return;
      heading = to;
      update();
      const left = rtl() ? -to : to;
      row.scrollTo({ left, behavior: smooth(element) });
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (heading !== to) return;
        // Safari can stop a glide early without a word: the track goes the rest of the way at once.
        if (Math.abs(offset() - to) > 1) row.scrollTo({ left, behavior: "instant" });
        arrive();
      }, SETTLE);
    };

    for (const [list, direction] of [
      [previous, -1],
      [next, 1],
    ] as const)
      for (const button of list)
        scope.listen(button, "click", (event) => {
          event.preventDefault();
          if (button.getAttribute("aria-disabled") !== "true") go(direction);
        });

    let frame = 0;
    scope.listen(
      row,
      "scroll",
      () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (heading === null) update();
          else if (Math.abs(offset() - heading) <= 1) arrive();
        });
      },
      { passive: true },
    );
    scope.onDispose(() => {
      cancelAnimationFrame(frame);
    });
    scope.listen(row, "scrollend", () => {
      if (heading === null || Math.abs(offset() - heading) <= 1) arrive();
    });
    // A finger or a trackpad takes over from a glide.
    for (const type of ["touchstart", "wheel"])
      scope.listen(
        row,
        type,
        () => {
          if (heading === null) return;
          clearTimeout(timer);
          heading = null;
        },
        { passive: true },
      );

    // Items that load or change size change how far the track can go.
    const resize = scope.track(
      new ResizeObserver(() => {
        if (heading === null) update();
      }),
    );
    resize.observe(row);
    for (const item of row.children) resize.observe(item);
    // So do items that come and go.
    scope
      .track(
        new MutationObserver((records) => {
          for (const record of records)
            for (const node of record.addedNodes) if (node instanceof Element) resize.observe(node);
          if (heading === null) update();
        }),
      )
      .observe(row, { childList: true });
    // Measured with the others the page starts with. The buttons show and turn off at one moment, so none fades.
    together(() => (scope.disposed ? undefined : measured()));
  },
});
