// Masonry: puts each item of a `masonry` close under the one above it. A browser with grid lanes does that by itself, and
// this script follows the same rules in the others: the column with the most room, and of those that are about equal the
// next one in turn. Every item stays where it is in the page, and stands in the first row of the grid, in its column, with
// its distance from the top as a margin. So the columns stay CSS: they follow the window and the direction of the text,
// and the grid is as tall as its longest column.
// In every browser it lets the items glide when some come, go, or are hidden by a filter.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { enterTogether, glideFrom } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "./behavior.ts";

const TWO = "--ab-private-masonry-two";

/** Mount it on each `masonry`, or let `@abgin/ui/auto` do it. */
export const masonry: Behavior = /* @__PURE__ */ defineBehavior({
  name: "masonry",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    if (!view) return;
    const name = `${readPrefix(doc.documentElement)}masonry`;
    /** The items and their heights. One that is hidden, or that the browser hasn't laid out yet, has none. */
    let items = new Map<HTMLElement, number | undefined>();
    /** Where each item stood at last. */
    const stood = new Map<HTMLElement, readonly [x: number, y: number]>();
    /** How many columns there are; 0 before anyone saw the grid, and while it is in a closed panel. */
    let columns = 0;
    /** The places are the script's. In a browser with grid lanes they never are. */
    let drawn = false;

    const clear = (item: HTMLElement): void => {
      item.style.gridArea = "";
      item.style.marginBlockStart = "";
    };
    const clearAll = (): void => {
      if (drawn) for (const item of items.keys()) clear(item);
      drawn = false;
    };

    /** Gives every item its column and its distance from the top. Says whether one of them is new. */
    const place = (style: CSSStyleDeclaration): boolean => {
      const gap = Number.parseFloat(style.rowGap) || 0;
      const near = style.getPropertyValue("--ab-private-masonry-tolerance").trim() === "infinite" ? Infinity : gap;
      const ends = Array.from({ length: columns }, () => 0);
      let turn = 0;
      let wrote = false;
      for (const [item, height] of items) {
        if (height === undefined) continue;
        const { classList } = item;
        const full = classList.contains(`${name}-full`);
        const span = full ? columns : classList.contains(`${name}-two`) ? Math.min(2, columns) : 1;
        // Where it would begin in each column it can start in.
        const tops = ends.slice(0, columns - span + 1).map((_, i) => Math.max(...ends.slice(i, i + span)));
        const most = Math.min(...tops) + near;
        let column = tops.findIndex((top, i) => i >= turn && top <= most);
        if (column < 0) column = tops.findIndex((top) => top <= most);
        const top = tops[column] ?? 0;
        ends.fill(top + height + gap, column, column + span);
        // One across all columns took no turn.
        if (!full) turn = column + span;
        const area = `1 / ${String(column + 1)} / auto / span ${String(span)}`;
        // In the steps browsers lay out in, so the same place is the same text.
        const margin = `${String(Math.round(top * 64) / 64)}px`;
        if (item.style.gridArea === area && item.style.marginBlockStart === margin) continue;
        item.style.gridArea = area;
        item.style.marginBlockStart = margin;
        wrote = true;
      }
      drawn = true;
      return wrote;
    };

    const two = (): void => {
      element.style.setProperty(TWO, String(Math.min(2, columns)));
    };
    /**
     * Lays them out, with the heights that `told` has, and lets them glide when some of them came or went. Says whether it
     * wrote something that may change a size.
     */
    const update = (told: readonly ResizeObserverEntry[], glide: boolean): boolean => {
      if (!element.offsetWidth) {
        columns = 0;
        return false;
      }
      const style = view.getComputedStyle(element);
      const count = style.gridTemplateColumns.split(" ").filter((track) => track !== "0px").length;
      const first = !columns;
      let wrote = count !== columns;
      if (wrote) {
        // In other columns the heights were not the real ones: measure them all where they fit.
        columns = count;
        two();
        clearAll();
        for (const item of items.keys())
          items.set(item, item.offsetWidth ? Number.parseFloat(view.getComputedStyle(item).height) : undefined);
      } else
        for (const { target, borderBoxSize } of told) {
          const item = target as HTMLElement;
          if (!items.has(item)) continue;
          const [box] = borderBoxSize;
          const height = box?.inlineSize ? box.blockSize : undefined;
          glide ||= (height === undefined) !== (items.get(item) === undefined);
          items.set(item, height);
        }
      if (style.display === "grid") wrote = place(style) || wrote;
      else clearAll();

      const seen = [...items].filter(([, height]) => height !== undefined).map(([item]) => item);
      const now = seen.map((item) => [item, item.offsetLeft, item.offsetTop] as const);
      if (glide && !first) {
        // Back to where they stood, for a moment nobody sees, so that a glide on its way goes on from where it is.
        const moved = now.flatMap(([item, x, y]) => {
          const [wasX, wasY] = stood.get(item) ?? [x, y];
          return x === wasX && y === wasY ? [] : [[item, item.style.translate, wasX - x, wasY - y] as const];
        });
        for (const [item, , x, y] of moved) item.style.translate = `${String(x)}px ${String(y)}px`;
        const go = glideFrom(moved.map(([item]) => item));
        for (const [item, own] of moved) item.style.translate = own;
        go();
        void enterTogether(seen.filter((item) => !stood.has(item)));
      }
      stood.clear();
      for (const [item, x, y] of now) stood.set(item, [x, y]);
      // What was written here is no news.
      changes.takeRecords();
      return wrote;
    };

    const sizes = scope.track(
      new view.ResizeObserver((entries) => {
        // The grid is as tall as its items make it, and a column may be a hair wider than the next. The browser would report
        // that as a loop, so it tells the sizes again from the next frame on.
        if (!update(entries, false)) return;
        sizes.disconnect();
        view.requestAnimationFrame(() => {
          if (!scope.disposed) for (const each of [element, ...items.keys()]) sizes.observe(each);
        });
      }),
    );
    /** Its own children, and what is written on each of them, but nothing inside them. */
    const changes = scope.track(
      new view.MutationObserver((records) => {
        // A framework that draws the page anew may take the places off.
        // So does a server that draws it anew.
        if (columns && !element.style.getPropertyValue(TWO)) two();
        const lost = records.some(
          ({ target, attributeName }) =>
            attributeName === "class" ||
            (attributeName === "style" &&
              drawn &&
              items.get(target as HTMLElement) !== undefined &&
              !(target as HTMLElement).style.gridArea),
        );
        if (collect() || lost) update([], true);
      }),
    );

    /** Takes the children as they are now. Says whether the ones it knew went away or changed their order. */
    const collect = (): boolean => {
      const known = items;
      const before = [...known.keys()];
      const now = [...element.children].filter((child): child is HTMLElement => child instanceof view.HTMLElement);
      items = new Map(now.map((item) => [item, known.get(item)]));
      const gone = before.filter((item) => !items.has(item));
      for (const item of gone) {
        sizes.unobserve(item);
        stood.delete(item);
        clear(item);
      }
      const fresh = now.filter((item) => !known.has(item));
      if (gone.length || fresh.length || !known.size) {
        changes.disconnect();
        changes.observe(element, { childList: true, attributeFilter: ["class", "style"] });
        for (const item of now) changes.observe(item, { attributeFilter: ["class", "style"] });
      }
      // The browser lays a new one out and tells its height, and then it gets its place, before anyone sees it.
      for (const item of fresh) sizes.observe(item);
      const stay = now.filter((item) => known.has(item));
      return gone.length > 0 || stay.some((item, i) => item !== before[i]);
    };

    collect();
    sizes.observe(element);
    // Paper is narrower than the window. A grid with rows fits any width.
    scope.listen(view, "beforeprint", () => {
      clearAll();
      changes.takeRecords();
    });
    scope.listen(view, "afterprint", () => {
      update([], false);
    });
    scope.onDispose(() => {
      clearAll();
      element.style.removeProperty(TWO);
    });
  },
});
