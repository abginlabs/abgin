// Abgin Move, arranging: what a menu or a toolbar does with objects in an area. Every function takes the area and the
// objects (elements with data-move), works under the area's rule, animates, and tells a screen reader what happened.
//
//   import { align, bringToFront, tidy } from "./move/arrange.ts";
//   align(desk, picked, "left");
//
// In every rule but Overlap, an object that an arrangement would put on another goes to the nearest free place.

import type { Box } from "./geometry.ts";
import { moveAreaOf, nameList, type MoveArea, type MoveItem } from "./move.ts";

export type Edge = "left" | "center" | "right" | "top" | "middle" | "bottom";

function itemsOf(area: HTMLElement, elements: Iterable<Element>): { ctrl: MoveArea; items: MoveItem[] } | null {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return null;
  const items: MoveItem[] = [];
  for (const el of elements) {
    const item = ctrl.itemOf(el);
    if (item && item.el === el && !items.includes(item)) items.push(item);
  }
  return { ctrl, items };
}

/** Brings objects above the others, keeping their order among themselves. */
export function bringToFront(area: HTMLElement, elements: Iterable<Element>): void {
  const found = itemsOf(area, elements);
  if (!found?.items.length) return;
  found.ctrl.raise(found.items);
  found.ctrl.announce(`${nameList(found.items)} brought to the front.`);
}

/** Sends objects below the others; one with data-move-top still stays above them. */
export function sendToBack(area: HTMLElement, elements: Iterable<Element>): void {
  const found = itemsOf(area, elements);
  if (!found?.items.length) return;
  found.ctrl.lower(found.items);
  found.ctrl.announce(`${nameList(found.items)} sent to the back.`);
}

/** Locks objects, so they can't be moved or resized and stand as walls, or unlocks them. */
export function setLocked(area: HTMLElement, elements: Iterable<Element>, locked: boolean): void {
  const found = itemsOf(area, elements);
  if (!found?.items.length) return;
  for (const item of found.items) item.el.toggleAttribute("data-move-locked", locked);
  found.ctrl.announce(`${nameList(found.items)} ${locked ? "locked" : "unlocked"}.`);
}

/** Lines objects up on the edge or the middle of the space they take together. Left and right are as seen. */
export function align(area: HTMLElement, elements: Iterable<Element>, edge: Edge): void {
  const found = itemsOf(area, elements);
  if (!found || found.items.length < 2) return;
  const { ctrl, items } = found;
  const { sign } = ctrl.measure();
  ctrl.measureSizes();
  const boxes = items.map((i) => ctrl.restOf(i));
  const x0 = Math.min(...boxes.map((b) => b.x));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w));
  const y0 = Math.min(...boxes.map((b) => b.y));
  const y1 = Math.max(...boxes.map((b) => b.y + b.h));
  // x counts from the inline start: in right-to-left, the left as seen is the end.
  const start = (edge === "left" && sign === 1) || (edge === "right" && sign === -1);
  const end = (edge === "right" && sign === 1) || (edge === "left" && sign === -1);
  const places = items.map((item, index) => {
    const b = boxes[index] as Box;
    let { x, y } = b;
    if (start) x = x0;
    else if (end) x = x1 - b.w;
    else if (edge === "center") x = (x0 + x1) / 2 - b.w / 2;
    else if (edge === "top") y = y0;
    else if (edge === "bottom") y = y1 - b.h;
    else if (edge === "middle") y = (y0 + y1) / 2 - b.h / 2;
    return { item, x, y };
  });
  ctrl.place(places, "menu");
  const words: Record<Edge, string> = {
    left: "their left edges",
    center: "their centers",
    right: "their right edges",
    top: "their tops",
    middle: "their middles",
    bottom: "their bottoms",
  };
  ctrl.announce(`${nameList(items)} lined up on ${words[edge]}.`);
}

/** Spaces objects evenly between the first and the last, along the way they are spread most. */
export function spaceEvenly(area: HTMLElement, elements: Iterable<Element>): void {
  const found = itemsOf(area, elements);
  if (!found) return;
  const { ctrl, items } = found;
  if (items.length < 3) {
    ctrl.announce("Pick three or more objects to space them evenly.");
    return;
  }
  const { gap } = ctrl.measure();
  ctrl.measureSizes();
  const boxes = new Map(items.map((i) => [i, ctrl.restOf(i)] as const));
  const centers = (axis: "x" | "y"): number[] =>
    [...boxes.values()].map((b) => (axis === "x" ? b.x + b.w / 2 : b.y + b.h / 2));
  const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);
  const axis = spread(centers("x")) >= spread(centers("y")) ? "x" : "y";
  const pos = (b: Box): number => (axis === "x" ? b.x : b.y);
  const size = (b: Box): number => (axis === "x" ? b.w : b.h);
  const sorted = [...items].sort((a, b) => pos(boxes.get(a) as Box) - pos(boxes.get(b) as Box));
  const first = boxes.get(sorted[0] as MoveItem) as Box;
  const last = boxes.get(sorted[sorted.length - 1] as MoveItem) as Box;
  const total = sorted.reduce((sum, item) => sum + size(boxes.get(item) as Box), 0);
  // Objects that don't fit between the first and the last get the area's gap between them instead, and reach further.
  const space = Math.max(gap, (pos(last) + size(last) - pos(first) - total) / (sorted.length - 1));
  let at = pos(first);
  const places = sorted.map((item) => {
    const b = boxes.get(item) as Box;
    const place = axis === "x" ? { item, x: at, y: b.y } : { item, x: b.x, y: at };
    at += size(b) + space;
    return place;
  });
  ctrl.place(places, "menu");
  ctrl.announce(`${nameList(sorted)} spaced evenly.`);
}

/** Puts every object that isn't locked into clean rows, in the order people read them, around the locked ones. */
export function tidy(area: HTMLElement): void {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  const { bounds, gap } = ctrl.measure();
  ctrl.measureSizes();
  const all = ctrl.items();
  const locked = all.filter((i) => ctrl.isLocked(i)).map((i) => ctrl.restOf(i));
  const free = all.filter((i) => !ctrl.isLocked(i));
  // Reading order: rows from the top, an object joining a row when it starts above that row's middle.
  const byTop = [...free].sort((a, b) => ctrl.restOf(a).y - ctrl.restOf(b).y);
  const rows: MoveItem[][] = [];
  let rowEnd = -Infinity;
  for (const item of byTop) {
    const b = ctrl.restOf(item);
    const row = rows[rows.length - 1];
    if (row && b.y < rowEnd) row.push(item);
    else {
      rows.push([item]);
      rowEnd = b.y + b.h / 2;
    }
  }
  const order = rows.flatMap((row) => row.sort((a, b) => ctrl.restOf(a).x - ctrl.restOf(b).x));
  const hits = (box: Box): Box | undefined =>
    locked.find(
      (l) =>
        box.x < l.x + l.w + gap && l.x < box.x + box.w + gap && box.y < l.y + l.h + gap && l.y < box.y + box.h + gap,
    );
  const places: { item: MoveItem; x: number; y: number }[] = [];
  let x = bounds.x0;
  let y = bounds.y0;
  let tallest = 0;
  for (const item of order) {
    const { w, h } = item;
    for (let tries = 0; tries < all.length * 4 + 4; tries++) {
      if (x > bounds.x0 && x + w > bounds.x1) {
        x = bounds.x0;
        y += tallest + gap;
        tallest = 0;
      }
      const wall = hits({ x, y, w, h });
      if (!wall) break;
      x = wall.x + wall.w + gap;
    }
    places.push({ item, x, y });
    x += w + gap;
    tallest = Math.max(tallest, h);
  }
  ctrl.place(places, "menu");
  ctrl.announce("Tidied up.");
}

/** Picks every object in the area. */
export function pickAll(area: HTMLElement): void {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  ctrl.pick(ctrl.items());
  ctrl.announce(`All ${ctrl.items().length} objects picked.`);
}
