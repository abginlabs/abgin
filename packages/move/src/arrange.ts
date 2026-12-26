// Abgin Move, arranging: what a menu or a toolbar does with objects in an area. Every function takes the area and the
// objects (elements with data-move), works under the area's rule, animates, and tells a screen reader what happened.
// They come from the entry @abgin/move/arrange:
//
//   align(desk, picked, "left");
//
// In every rule but Overlap, an object that an arrangement would put on another goes to the nearest free place.

import { nearestFree, overlaps, pack, type Bounds, type Box, type Cell } from "./geometry.ts";
import { moveAreaOf, nameList, type MoveArea, type MoveItem, type TileGrid } from "./area.ts";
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

export interface TidyOptions {
  /** Glide to the places (default). With false everything is there at once and nothing is said, as when a page starts. */
  readonly animate?: boolean;
}

/**
 * Puts every object that isn't locked into clean rows, in the order people read them, around the locked ones.
 *
 * With data-move-columns on the area it is a grid of tiles instead: they get the size of its cells and fill the whole
 * width. From then on the grid keeps itself: after a drag, a swap or a step with a key, when a tile comes or goes, and
 * when the area gets wider or narrower.
 */
export function tidy(area: HTMLElement, options: TidyOptions = {}): void {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  if (area.dataset["moveColumns"]) {
    ctrl.hooks.tiles ??= { fill: tilesOf(ctrl), step: stepOf(ctrl) };
    if (options.animate === false) {
      ctrl.hooks.tiles.fill("area");
      return;
    }
    ctrl.place([], "menu");
    ctrl.announce(say(area).tidied);
    return;
  }
  const { bounds, gap } = ctrl.measure();
  ctrl.measureSizes();
  // Windows float over the rest and keep their places.
  const all = ctrl.order();
  const locked = all.filter((i) => ctrl.isLocked(i)).map((i) => ctrl.restOf(i));
  const hits = (box: Box): Box | undefined => locked.find((l) => overlaps(box, l, gap));
  const places: { item: MoveItem; x: number; y: number }[] = [];
  let x = bounds.x0;
  let y = bounds.y0;
  let tallest = 0;
  for (const item of all.filter((i) => !ctrl.isLocked(i))) {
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

/** The numbers in data-move-span="2 1": how many columns and rows a tile takes. */
const spanOf = (el: HTMLElement, columns: number): readonly [number, number] => {
  const [cols = 1, rows = 1] = (el.dataset["moveSpan"] ?? "").match(/\d+/g)?.map(Number) ?? [];
  return [Math.min(columns, Math.max(1, cols)), Math.max(1, rows)];
};

/** What keeps a grid of tiles: each call puts every tile into its cells and returns those that changed. */
function tilesOf(ctrl: MoveArea): TileGrid["fill"] {
  const area = ctrl.el;
  /** The tiles in the order people gave them, each with its cell and the place it was put. */
  let kept = new Map<MoveItem, Cell & { x: number; y: number }>();
  let columns = 0;
  /** The area's own least height, from when it first got too short for its tiles. */
  let least: string | null = null;

  return (by, saved) => {
    const wanted = area.dataset["moveColumns"];
    if (!wanted) {
      ctrl.hooks.tiles = null;
      return [];
    }
    const all = ctrl.order();
    if (all.some((item) => ctrl.dragging(item))) return [];
    const { bounds, gap } = ctrl.measure();
    ctrl.measureSizes();

    // The columns: so many, or as many as fit when each is at least so wide. Their edges are whole pixels, so the last
    // one ends where the area does.
    const wide = Math.floor(bounds.x1 - bounds.x0) + gap;
    const fit = /^\d+$/.test(wanted) ? Number(wanted) : Math.floor(wide / (ctrl.lengthOf(wanted) + gap));
    const count = Math.max(1, fit);
    const edge = (col: number): number => Math.round((col * wide) / count);
    const widthOf = (col: number, cols: number): number => edge(col + cols) - edge(col) - gap;

    // The order is read anew once a tile isn't where it was put, or one came from elsewhere by hand. Else it stays, or is
    // the one of a layout: fewer columns for a while change nothing in it, and a tile that the page adds comes last.
    const before = all.filter((item) => kept.has(item)).length;
    const there = [...kept.keys()].filter((item) => {
      const put = kept.get(item);
      const rest = ctrl.restOf(item);
      return all.includes(item) && put && near(rest.x, put.x) && near(rest.y, put.y);
    });
    const same = !!saved || (there.length === before && (by === null || by === "area" || before === all.length));
    const first = (saved ?? there).filter((item) => all.includes(item));
    const tiles = [...new Set(same ? [...first, ...all] : all)].map((item): Tile => {
      const [cols, rows] = spanOf(item.el, count);
      return { item, cols, rows, col: 0, row: 0 };
    });

    // The rows: as tall as the page says, or as the tile that needs the most.
    const given = area.dataset["moveRow"];
    const height = given ? ctrl.lengthOf(given) : rowHeight(tiles, (tile) => widthOf(0, tile.cols), gap);
    const step = height + gap;

    // A locked tile stays in its cell while there are as many columns; so does one that a layout put into a cell.
    const stays = (tile: Tile): boolean => {
      if (!ctrl.isLocked(tile.item)) return false;
      const rest = ctrl.restOf(tile.item);
      const put = count === columns && there.includes(tile.item) ? kept.get(tile.item) : undefined;
      tile.col = put?.col ?? Math.round(((rest.x - bounds.x0) * count) / wide);
      tile.row = put?.row ?? Math.round((rest.y - bounds.y0) / step);
      return (
        !!put ||
        (near(rest.x, bounds.x0 + edge(tile.col)) &&
          near(rest.y, bounds.y0 + tile.row * step) &&
          near(rest.w, widthOf(tile.col, tile.cols)) &&
          near(rest.h, tile.rows * step - gap))
      );
    };
    const fixed = tiles.filter(stays);
    const taken = (col: number, row: number): boolean =>
      fixed.some((t) => col >= t.col && col < t.col + t.cols && row >= t.row && row < t.row + t.rows);
    // A small tile that fills a hole comes earlier than it did. Packed in that order the tiles may close up more, so an
    // order read anew is one that stays when it is read again.
    for (let tries = 0; tries < 4; tries++) {
      pack(
        tiles.filter((tile) => !fixed.includes(tile)),
        count,
        taken,
      );
      const packed = [...tiles];
      if (!same) tiles.sort((a, b) => a.row - b.row || a.col - b.col);
      if (tiles.every((tile, i) => tile === packed[i])) break;
    }

    // An area too short for them grows by its own min-block-size, and gets lower again when fewer rows are enough.
    const need = Math.max(0, ...tiles.map((t) => t.row + t.rows)) * step - gap;
    if (least !== null || need > bounds.y1 - bounds.y0 + 0.5) {
      least ??= area.style.minBlockSize;
      const tall = `${String(Math.ceil(bounds.y0 + need + area.offsetHeight - bounds.y1))}px`;
      area.style.minBlockSize = least ? `max(${least}, ${tall})` : tall;
      ctrl.measure();
    }

    const changed: MoveItem[] = [];
    columns = count;
    kept = new Map();
    for (const { item, ...cell } of tiles) {
      const x = bounds.x0 + edge(cell.col);
      const y = bounds.y0 + cell.row * step;
      const w = widthOf(cell.col, cell.cols);
      const h = cell.rows * step - gap;
      kept.set(item, { ...cell, x, y });
      const rest = ctrl.restOf(item);
      const sized = near(rest.w, w) && near(rest.h, h);
      if (!sized || !item.el.hasAttribute("data-move-sized")) {
        item.el.setAttribute("data-move-sized", "");
        item.el.style.setProperty("--ab-move-width", `${String(w)}px`);
        item.el.style.setProperty("--ab-move-height", `${String(h)}px`);
        item.w = w;
        item.h = h;
        if (by !== "area") glideSize(item, w, h);
      }
      if (sized && near(rest.x, x) && near(rest.y, y)) continue;
      changed.push(item);
      if (by === "area") {
        item.x = x;
        item.y = y;
        item.sx.set(x);
        item.sy.set(y);
        ctrl.write(item);
      }
      ctrl.glide(item, x, y);
    }
    return changed;
  };
}

/** What moves tiles by a whole tile: each changes places with the next or the one before, or the one above or below. */
function stepOf(ctrl: MoveArea): TileGrid["step"] {
  return (group, dx, dy) => {
    const forward = dx + dy > 0;
    const all = ctrl.order();
    const mine = all.filter((i) => group.includes(i));
    const others = all.filter((i) => !group.includes(i) && !ctrl.isLocked(i));
    const boxes = new Map(all.map((i) => [i, ctrl.restOf(i)]));
    const boxOf = (item: MoveItem): Box => boxes.get(item) ?? ctrl.restOf(item);
    const swapped = new Set<MoveItem>();
    // Of several the one ahead goes first, so the others follow it into the place it leaves.
    for (const item of forward ? [...mine].reverse() : mine) {
      const from = boxOf(item);
      const ahead = others.filter((other) => {
        const to = boxOf(other);
        if (!dy) return all.indexOf(other) > all.indexOf(item) === forward;
        return (
          (forward ? to.y >= from.y + from.h : to.y + to.h <= from.y) && to.x < from.x + from.w && from.x < to.x + to.w
        );
      });
      // The nearest is the first or the last of those that way, of a row the one at its start.
      const row = forward ? ahead[0] : ahead.at(-1);
      const near = dy ? ahead.find((other) => row && boxOf(other).y === boxOf(row).y) : row;
      if (!near) continue;
      boxes.set(item, boxOf(near)).set(near, from);
      swapped.add(near);
    }
    return swapped.size ? [...mine, ...swapped].map((item) => ({ item, ...boxOf(item) })) : [];
  };
}

/** Lets the size glide with the place, which the CSS does; until then it is read as what it ends at. */
function glideSize(item: MoveItem, w: number, h: number): void {
  const ends = { w, h };
  item.ends = ends;
  item.el.setAttribute("data-move-tiling", "");
  void Promise.allSettled(item.el.getAnimations().map((run) => run.finished)).then(() => {
    if (item.ends !== ends) return;
    item.ends = null;
    item.el.removeAttribute("data-move-tiling");
  });
}

type Tile = Cell & { readonly item: MoveItem };

/** The same place or length, but for the rounding. */
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.5;

/** The least height of a row in which every tile shows all of its content, each at the width it gets. */
function rowHeight(tiles: readonly Tile[], widthOf: (tile: Tile) => number, gap: number): number {
  // All are changed, then all are read: the browser lays the page out once.
  const back = tiles.map((tile) => {
    const { el } = tile.item;
    const sized = el.hasAttribute("data-move-sized");
    const own = [el.style.getPropertyValue("inline-size"), el.style.getPropertyPriority("inline-size")] as const;
    el.removeAttribute("data-move-sized");
    el.removeAttribute("data-move-tiling");
    el.style.setProperty("inline-size", `${String(widthOf(tile))}px`, "important");
    return () => {
      el.toggleAttribute("data-move-sized", sized);
      el.style.setProperty("inline-size", ...own);
    };
  });
  const heights = tiles.map(({ item, rows }) => (item.el.offsetHeight - (rows - 1) * gap) / rows);
  for (const undo of back) undo();
  // Seen once at their sizes until now, so these are what the new ones glide from.
  tiles[0]?.item.el.getBoundingClientRect();
  return Math.ceil(Math.max(0, ...heights));
}

/** Picks every object in the area. */
export function pickAll(area: HTMLElement): void {
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  ctrl.pick(ctrl.items());
  ctrl.announce(say(area).allPicked(ctrl.items().length));
}
