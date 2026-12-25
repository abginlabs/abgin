// Abgin Move, arranging: what a menu or a toolbar does with objects in an area. Every function takes the area and the
// objects (elements with data-move), works under the area's rule, animates, and tells a screen reader what happened.
// They come from the entry @abgin/move/arrange:
//
//   align(desk, picked, "left");
//
// In every rule but Overlap, an object that an arrangement would put on another goes to the nearest free place.

import { nearestFree, overlaps, type Bounds, type Box } from "./geometry.ts";
import { moveAreaOf, nameList, type MoveArea, type MoveItem } from "./area.ts";
import { wordsOf, type LineEdge, type MoveWords } from "./words.ts";

export type Edge = LineEdge;

const ARRANGE_WORDS: Pick<
  MoveWords,
  "front" | "back" | "lockChanged" | "linedUp" | "spaceNeedsThree" | "spaced" | "tidied" | "allPicked"
> = {
  front: (names) => `${names} brought to the front.`,
  back: (names) => `${names} sent to the back.`,
  lockChanged: (names, locked) => `${names} ${locked ? "locked" : "unlocked"}.`,
  linedUp: (names, edge) =>
    `${names} lined up on ${
      {
        left: "their left edges",
        center: "their centers",
        right: "their right edges",
        top: "their tops",
        middle: "their middles",
        bottom: "their bottoms",
      }[edge]
    }.`,
  spaceNeedsThree: "Pick three or more objects to space them evenly.",
  spaced: (names) => `${names} spaced evenly.`,
  tidied: "Tidied up.",
  allPicked: (count) => `All ${String(count)} objects picked.`,
};
const say = (area: HTMLElement): typeof ARRANGE_WORDS => wordsOf(area, ARRANGE_WORDS);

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
  found.ctrl.changed("layer", found.items);
  found.ctrl.announce(say(area).front(nameList(found.items)));
}

/** Sends objects below the others; one with data-move-top still stays above them. */
export function sendToBack(area: HTMLElement, elements: Iterable<Element>): void {
  const found = itemsOf(area, elements);
  if (!found?.items.length) return;
  found.ctrl.lower(found.items);
  found.ctrl.changed("layer", found.items);
  found.ctrl.announce(say(area).back(nameList(found.items)));
}

/** Locks objects, so they can't be moved or resized and stand as walls, or unlocks them. */
export function setLocked(area: HTMLElement, elements: Iterable<Element>, locked: boolean): void {
  const found = itemsOf(area, elements);
  if (!found?.items.length) return;
  for (const item of found.items) item.el.toggleAttribute("data-move-locked", locked);
  found.ctrl.changed("lock", found.items);
  found.ctrl.announce(say(area).lockChanged(nameList(found.items), locked));
}

/**
 * Lines objects up on the edge or the middle of the space they take together. Left and right are as seen. Objects that
 * would then cover each other keep their order across and stand apart by the area's gap.
 */
export function align(area: HTMLElement, elements: Iterable<Element>, edge: Edge): void {
  const found = itemsOf(area, elements);
  if (!found || found.items.length < 2) return;
  const { ctrl, items } = found;
  const { sign, gap, bounds } = ctrl.measure();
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
  apart(places, edge === "top" || edge === "middle" || edge === "bottom" ? "x" : "y", gap, bounds);
  clearOfOthers(ctrl, places, edge === "top" || edge === "middle" || edge === "bottom" ? "x" : "y");
  ctrl.place(places, "menu");
  ctrl.announce(say(area).linedUp(nameList(items), edge));
}

/**
 * Sets places that cover each other apart along an axis, in the order they stand, by the gap; a row that would leave the
 * area starts further back.
 */
function apart(places: { item: MoveItem; x: number; y: number }[], axis: "x" | "y", gap: number, bounds: Bounds): void {
  const pos = (p: { x: number; y: number }): number => (axis === "x" ? p.x : p.y);
  const size = (p: { item: MoveItem }): number => (axis === "x" ? p.item.w : p.item.h);
  const across = (p: { x: number; y: number; item: MoveItem }): readonly [number, number] =>
    axis === "x" ? [p.y, p.y + p.item.h] : [p.x, p.x + p.item.w];
  const meet = (a: (typeof places)[number], b: (typeof places)[number]): boolean => {
    const [a0, a1] = across(a);
    const [b0, b1] = across(b);
    return a0 < b1 + gap && b0 < a1 + gap && pos(a) < pos(b) + size(b) + gap && pos(b) < pos(a) + size(a) + gap;
  };
  const sorted = [...places].sort((a, b) => pos(a) - pos(b));
  const set = (p: (typeof places)[number], value: number): void => {
    if (axis === "x") p.x = value;
    else p.y = value;
  };
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i];
    if (!p) continue;
    for (const q of sorted.slice(0, i)) if (meet(p, q)) set(p, Math.max(pos(p), pos(q) + size(q) + gap));
  }
  // Too far for the area: the whole row comes back, as far as it must.
  const end = axis === "x" ? bounds.x1 : bounds.y1;
  const start = axis === "x" ? bounds.x0 : bounds.y0;
  const over = Math.max(0, ...sorted.map((p) => pos(p) + size(p) - end));
  if (over > 0) for (const p of sorted) set(p, Math.max(start, pos(p) - over));
}

/**
 * Keeps arranged objects off the others, in every rule: one that would cover another object, or one placed before it,
 * moves along the axis to the nearest place that is free, so the line stays; failing that, to the nearest free place.
 */
function clearOfOthers(ctrl: MoveArea, places: { item: MoveItem; x: number; y: number }[], axis: "x" | "y"): void {
  const { bounds, gap } = ctrl.room();
  const moving = new Set(places.map((p) => p.item));
  const walls = ctrl
    .items()
    .filter((i) => !moving.has(i))
    .map((i) => ctrl.restOf(i));
  const sorted = [...places].sort((a, b) => (axis === "x" ? a.x - b.x : a.y - b.y));
  for (const p of sorted) {
    if (ctrl.isLocked(p.item)) continue;
    const box: Box = { x: p.x, y: p.y, w: p.item.w, h: p.item.h };
    const free = (b: Box): boolean =>
      b.x >= bounds.x0 - 0.5 &&
      b.y >= bounds.y0 - 0.5 &&
      b.x + b.w <= bounds.x1 + 0.5 &&
      b.y + b.h <= bounds.y1 + 0.5 &&
      !walls.some((w) => overlaps(b, w, gap));
    if (!free(box)) {
      const at = axis === "x" ? box.x : box.y;
      const size = axis === "x" ? box.w : box.h;
      const tries = [
        at,
        ...walls.flatMap((w) =>
          axis === "x" ? [w.x + w.w + gap, w.x - gap - size] : [w.y + w.h + gap, w.y - gap - size],
        ),
      ];
      const along = tries
        .sort((a, b) => Math.abs(a - at) - Math.abs(b - at))
        .map((v) => (axis === "x" ? { ...box, x: v } : { ...box, y: v }))
        .find(free);
      if (along) {
        p.x = along.x;
        p.y = along.y;
      } else {
        const room = nearestFree([box], walls, bounds, gap);
        if (room) {
          p.x = box.x + room[0];
          p.y = box.y + room[1];
        }
      }
    }
    walls.push({ x: p.x, y: p.y, w: p.item.w, h: p.item.h });
  }
}

/** Spaces objects evenly between the first and the last, along the way they are spread most. */
export function spaceEvenly(area: HTMLElement, elements: Iterable<Element>): void {
  const found = itemsOf(area, elements);
  if (!found) return;
  const { ctrl, items } = found;
  if (items.length < 3) {
    ctrl.announce(say(area).spaceNeedsThree);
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
  clearOfOthers(ctrl, places, axis);
  ctrl.place(places, "menu");
  ctrl.announce(say(area).spaced(nameList(sorted)));
}

/** Puts every object that isn't locked into clean rows, in the order people read them, around the locked ones. */
export function tidy(area: HTMLElement): void {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  const { bounds, gap } = ctrl.measure();
  ctrl.measureSizes();
  // Windows float over the rest and keep their places.
  const all = ctrl.items().filter((i) => !i.el.hasAttribute("data-move-window"));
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
  ctrl.announce(say(area).tidied);
}

/** Picks every object in the area. */
export function pickAll(area: HTMLElement): void {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  ctrl.pick(ctrl.items());
  ctrl.announce(say(area).allPicked(ctrl.items().length));
}
