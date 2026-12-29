// Icon grid: `<ul class="icon-grid" data-icon-grid>`. People move app icons, folders, files and widgets: on the home
// screen of a phone, on a desktop, in a launcher and in the folder that holds them.
//
// The others make room while something is on its way. An app dropped on an app makes a folder, and what is dropped on a
// folder goes into it. A desktop (`icon-grid-columns`) has cells instead of an order, and an icon stays in the one it is
// put in. At the end the page is as it was for a moment, and the grid hears one event, `abgin:icon-grid`. Then this makes
// the change, or, when the event is canceled, the app does. So the script and a framework never pull at the same element.
//
// Grids give each other icons when they are pages of one `icon-grid-pages`, a folder and the grid it stands in, or stand
// in the same `data-grid-group`. Every icon is reached with the arrow keys; Space picks one up and puts it down. Where
// Space shows what is in a file (`data-icon-grid="look"`), Shift and Space pick it up.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { animate, glideFrom, motionScale, moveTogether } from "@abgin/core/motion";
import { createAnnouncer, type Announcer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { copyOf, edgeScroll, scrollersOf } from "./drag.ts";

/** The event at the end of every change people make, sent on the grid. Cancel it when your app makes the change. */
export const ICON_GRID_EVENT = "abgin:icon-grid";

export interface IconGridDetail {
  /** Moved, made a folder with `target`, went into the folder `target`, or was removed. */
  readonly action: "move" | "folder" | "into" | "remove";
  /** `data-icon-id` of each, or an empty text, and the elements themselves. */
  readonly ids: readonly string[];
  readonly items: readonly HTMLElement[];
  /** The grid they left, and the one they land in: null when they are in none anymore. */
  readonly from: HTMLElement;
  readonly to: HTMLElement | null;
  /** The new place of the first one, counted from 0. */
  readonly index: number;
  /** On a desktop the cell of each, column and row, counted from 1. */
  readonly cells: readonly (readonly [x: number, y: number])[];
  /** The item with the app or the folder they were dropped on. */
  readonly target: HTMLElement | null;
}

/** With `data-icon-grid="look"`, Space on an icon asks for a quick look at it, and Shift and Space pick it up. */
export const ICON_LOOK_EVENT = "abgin:icon-look";

export interface IconLookDetail {
  /** `data-icon-id` of the item, or an empty text. */
  readonly id: string;
  readonly item: HTMLElement;
}

/** How far a press moves before it is a drag, and how long a finger, or a mouse that holds still, rests. */
const SLOP = { mouse: 5, touch: 10 } as const;
const HOLD = { touch: 420, mouse: 600 } as const;
/** How long the hand rests at a place before the others make room, and at the side of the page before it turns. */
const REST = 220;
const TURN = [420, 1100] as const;
/** The strip at the side of a page that turns it, in CSS px. */
const SIDE = 26;
const LIFTED = "data-icon-lifted";
const TARGET = "data-icon-target";
const ARRANGING = "data-arranging";
const OWN = 'a, button, input, select, textarea, label, summary, [contenteditable=""], [contenteditable="true"]';
const WORDS = {
  "data-label-lift": "{name} picked up. The arrow keys move it, Space puts it down, Escape puts it back.",
  "data-label-place": "{place} of {count}",
  "data-label-cell": "Column {x}, row {y}",
  "data-label-drop": "{name} put down",
  "data-label-back": "{name} is back",
  "data-label-into": "{name} is in {folder}",
  "data-label-removed": "{name} removed",
  "data-label-chosen": "{count} chosen",
  "data-label-folder": "Folder",
};

type Cell = readonly [x: number, y: number];
interface Home {
  readonly item: HTMLElement;
  readonly grid: HTMLElement;
  readonly next: Element | null;
  readonly cell: Cell | null;
}
interface Trip {
  readonly item: HTMLElement;
  /** Everything on its way: the item, and on a desktop what was chosen with it. */
  readonly all: readonly HTMLElement[];
  readonly homes: readonly Home[];
  readonly from: HTMLElement;
  readonly hand: HTMLElement | null;
  readonly pointer: number | null;
  readonly scrolls: readonly Element[];
  readonly grab: readonly [number, number];
  /** On a desktop: how many columns and rows past the start of a widget the hand holds it. */
  readonly hold: Cell;
  x: number;
  y: number;
  panel: HTMLElement | null;
  target: HTMLElement | null;
  landing: Animation | null;
  /** Where the others would make room, and where the hand was when it began to rest there. */
  rest: { readonly grid: HTMLElement; readonly before: Element | null; readonly x: number; readonly y: number } | null;
  way: number;
  timer?: ReturnType<typeof setTimeout>;
  turn?: ReturnType<typeof setTimeout>;
  stop: () => void;
}

const grids = new Set<HTMLElement>();
/** The cell people gave an icon. On a smaller desktop it may stand in another one, and comes back when there is room. */
const wishes = new WeakMap<HTMLElement, Cell>();
let trip: Trip | null = null;
let folders = 0;

const cls = (el: Element, name: string): string => `${readPrefix(el.ownerDocument.documentElement)}${name}`;
const has = (el: Element, name: string): boolean => el.classList.contains(cls(el, name));
const within = (el: Element, name: string): HTMLElement | null => el.querySelector<HTMLElement>(`.${cls(el, name)}`);
const boxOf = (el: Element): DOMRect => el.getBoundingClientRect();
const inside = (r: DOMRect, x: number, y: number, room = 0): boolean =>
  x >= r.left - room && x <= r.right + room && y >= r.top - room && y <= r.bottom + room;

/** The icon or the widget of an item, which comes first in it. A heading has none. */
const partOf = (item: Element): HTMLElement | null => {
  const first = item.firstElementChild;
  return first instanceof HTMLElement && !has(item, "icon-grid-title") ? first : null;
};
const itemsOf = (grid: Element): HTMLElement[] =>
  [...grid.children].filter((item): item is HTMLElement => item instanceof HTMLElement && partOf(item) !== null);
const gridOf = (el: Element): HTMLElement | null => el.closest<HTMLElement>(`.${cls(el, "icon-grid")}`);
const isFree = (grid: Element): boolean => has(grid, "icon-grid-columns");
const says = (grid: Element, word: string): boolean =>
  (grid.getAttribute("data-icon-grid") ?? "").split(/\s+/).includes(word);

/** What an icon is, as its classes say. */
function kindOf(item: Element): "app" | "group" | "folder" | "file" | "widget" {
  const part = partOf(item);
  if (!part || !has(part, "app-icon")) return "widget";
  // Something that takes files as a folder does, but has a look of its own: a bin, a printer.
  if (part.hasAttribute("data-icon-takes")) return "folder";
  return has(part, "app-icon-group")
    ? "group"
    : has(part, "app-icon-folder")
      ? "folder"
      : has(part, "app-icon-file")
        ? "file"
        : "app";
}
const nameOf = (item: Element): string => {
  const part = partOf(item) ?? item;
  const said =
    part.getAttribute("aria-label") ?? (within(part, "app-icon-label") ?? within(part, "widget-title"))?.textContent;
  return (said ?? part.textContent).replace(/\s+/g, " ").trim().slice(0, 80);
};
const words = (grid: HTMLElement, key: keyof typeof WORDS, values: Record<string, string | number> = {}): string =>
  (grid.getAttribute(key) ?? WORDS[key]).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));

/** What holds this grid and those that give it icons: the group it is in, the pages, or the grid its folder stands in. */
function roomOf(grid: HTMLElement): HTMLElement {
  let top = grid;
  for (let up = grid.parentElement; up; up = up.parentElement) {
    const outer = gridOf(up);
    if (!outer) break;
    up = top = outer;
  }
  return (
    top.closest<HTMLElement>("[data-grid-group]") ?? top.closest<HTMLElement>(`.${cls(top, "icon-grid-pages")}`) ?? top
  );
}
const shares = (a: HTMLElement, b: HTMLElement): boolean => {
  const [one, two] = [roomOf(a), roomOf(b)];
  const name = one.getAttribute("data-grid-group");
  return one === two || (!!name && name === two.getAttribute("data-grid-group"));
};
const neighbors = (grid: HTMLElement): HTMLElement[] =>
  [...grids].filter((each) => each.isConnected && each.ownerDocument === grid.ownerDocument && shares(grid, each));
/** Where `data-arranging` stands: on the pages or the grid, so a folder in it follows. */
function arrangedOf(grid: HTMLElement): HTMLElement {
  const marked = grid.closest<HTMLElement>(`[${ARRANGING}]`);
  if (marked) return marked;
  const room = roomOf(grid);
  return room.hasAttribute("data-grid-group") && !has(room, "icon-grid-pages") ? grid : room;
}
const isArranging = (grid: Element): boolean => grid.closest(`[${ARRANGING}]`) !== null;

/** Whether what is dropped on this item goes together with it. */
function takes(target: HTMLElement, all: readonly HTMLElement[]): boolean {
  const [grid, part, kind] = [gridOf(target), partOf(target), kindOf(target)];
  if (!grid || !part || part.matches('[aria-disabled="true"], :disabled') || all.includes(target)) return false;
  if (kind === "folder") return all.every((item) => kindOf(item) !== "widget");
  if (kind === "group") return all.every((item) => kindOf(item) === "app");
  // Two apps make a folder, but not in a folder, and not where the grid says that it stays flat.
  return (
    kind === "app" &&
    !says(grid, "flat") &&
    !grid.closest(`.${cls(grid, "app-icon-panel")}`) &&
    all.every((item) => kindOf(item) === "app")
  );
}
/** The grid in the panel or the window a folder opens. */
function insideOf(folder: HTMLElement | null): HTMLElement | null {
  const id = folder?.getAttribute("popovertarget") ?? folder?.getAttribute("aria-controls");
  const opens = id ? folder?.ownerDocument.getElementById(id) : null;
  if (!opens) return null;
  return has(opens, "icon-grid") ? opens : within(opens, "icon-grid");
}
/** The item of the folder that a grid is in. */
function folderOf(grid: HTMLElement): HTMLElement | null {
  for (const each of neighbors(grid))
    for (const item of itemsOf(each)) if (insideOf(partOf(item)) === grid) return item;
  return null;
}

// A desktop: its cells, and which of them are free.

interface Room {
  readonly nx: number;
  readonly ny: number;
}
interface Cells extends Room {
  readonly at: (x: number, y: number) => Cell;
}
function cellsOf(grid: HTMLElement): Cells {
  const style = getComputedStyle(grid);
  const px = (value: string): number => Number.parseFloat(value) || 0;
  const r = boxOf(grid);
  const [w, h] = [px(style.gridTemplateColumns) || 1, px(style.gridTemplateRows) || 1];
  const [left, top] = [r.left + px(style.paddingLeft), r.top + px(style.paddingTop)];
  const [right, bottom] = [r.right - px(style.paddingRight), r.bottom - px(style.paddingBottom)];
  const [gapX, gapY] = [px(style.columnGap), px(style.rowGap)];
  const count = (size: number, one: number, gap: number): number =>
    Math.max(1, Math.floor((size + gap + 0.5) / (one + gap)));
  const [nx, ny] = [count(right - left, w, gapX), count(bottom - top, h, gapY)];
  const step = ny > 1 ? (bottom - top - h) / (ny - 1) : h;
  const keep = (n: number, most: number): number => Math.min(most, Math.max(1, n));
  return {
    nx,
    ny,
    at: (x, y) => [
      keep(Math.ceil((style.direction === "rtl" ? right - x : x - left) / (w + gapX)), nx),
      keep(Math.round((y - top - h / 2) / step) + 1, ny),
    ],
  };
}
function cellOf(item: HTMLElement): Cell | null {
  const read = (axis: string): number => Number.parseInt(item.style.getPropertyValue(`--ab-icon-grid-${axis}`), 10);
  const [x, y] = [read("x"), read("y")];
  return x > 0 && y > 0 ? [x, y] : null;
}
function putAt(item: HTMLElement, cell: Cell | null): void {
  for (const [i, axis] of ["x", "y"].entries())
    if (cell) item.style.setProperty(`--ab-icon-grid-${axis}`, String(cell[i]));
    else item.style.removeProperty(`--ab-icon-grid-${axis}`);
  if (item.getAttribute("style") === "") item.removeAttribute("style");
}
/** How many columns and rows an item takes: a widget more than one, and never more than there are. */
function spanOf(item: Element, { nx, ny }: Room = { nx: Infinity, ny: Infinity }): Cell {
  const [across = 1, down = 1] = (item.getAttribute("data-span") ?? "").split(" ").map((n) => Number.parseInt(n) || 1);
  return [Math.min(across, nx), Math.min(down, ny)];
}
/** All the cells an item covers that starts in this one. */
const under = ([x, y]: Cell, [across, down]: Cell): string[] =>
  Array.from({ length: across * down }, (_, i) => `${x + (i % across)},${y + Math.floor(i / across)}`);
const isIn = ({ nx, ny }: Room, [x, y]: Cell, [across, down]: Cell): boolean =>
  x > 0 && y > 0 && x + across - 1 <= nx && y + down - 1 <= ny;
/** The place nearest to this cell where all of an item is free. */
function nearest(room: Room, [x, y]: Cell, taken: ReadonlySet<string>, span: Cell): Cell {
  const last: Cell = [room.nx - span[0] + 1, room.ny - span[1] + 1];
  let [best, least]: [Cell, number] = [last, Number.POSITIVE_INFINITY];
  for (let i = 1; i <= last[0]; i++)
    for (let j = 1; j <= last[1]; j++) {
      const far = (i - x) ** 2 + (j - y) ** 2;
      if (far < least && !under([i, j], span).some((cell) => taken.has(cell))) [best, least] = [[i, j], far];
    }
  return best;
}
/** Each icon of a desktop in the cell it was given, or the nearest free one where the desktop is too small for it. */
function fit(grid: HTMLElement): void {
  if (!isFree(grid) || !boxOf(grid).height) return;
  const cells = cellsOf(grid);
  const taken = new Set<string>();
  const order: HTMLElement[] = [];
  const later: HTMLElement[] = [];
  for (const item of itemsOf(grid)) {
    const known = wishes.get(item) ?? cellOf(item);
    if (known) wishes.set(item, known);
    (known ? order : later).push(item);
  }
  for (const item of [...order, ...later]) {
    const span = spanOf(item, cells);
    let wish = wishes.get(item);
    if (!wish) {
      // One with no cell takes the first free one, from top to bottom, also past the end.
      const first = (n: number): Cell => [Math.floor(n / cells.ny) + 1, (n % cells.ny) + 1];
      const free = (cell: Cell): boolean =>
        isIn({ nx: Infinity, ny: cells.ny }, cell, span) && !under(cell, span).some((each) => taken.has(each));
      let next = 0;
      while (!free(first(next))) next++;
      wish = first(next);
      wishes.set(item, wish);
    }
    const cell = nearest(cells, wish, taken, span);
    for (const each of under(cell, span)) taken.add(each);
    if (cellOf(item)?.join() !== cell.join()) putAt(item, cell);
  }
}
const takenIn = (grid: HTMLElement, except: readonly HTMLElement[]): Set<string> =>
  new Set(
    itemsOf(grid)
      .filter((item) => !except.includes(item))
      .flatMap((item) => under(cellOf(item) ?? [0, 0], spanOf(item))),
  );

// What is on its way.

/** Puts an item in a grid. Where the browser can move an element without taking it out, its focus and motion stay. */
function put(grid: Element, item: HTMLElement, before: Element | null): void {
  const at = before?.parentElement === grid ? before : null;
  if (item.isConnected && "moveBefore" in grid) (grid.moveBefore as Element["insertBefore"])(item, at);
  else {
    const active = item.ownerDocument.activeElement;
    grid.insertBefore(item, at);
    if (active instanceof HTMLElement && item.contains(active)) active.focus({ preventScroll: true });
  }
}
const standing = (around: readonly HTMLElement[]): HTMLElement[] =>
  around.flatMap((grid) => itemsOf(grid).filter((item) => !item.hasAttribute(LIFTED)));
/** Makes a change, and what stands in the grids glides to its new place. */
const glide = (around: readonly HTMLElement[], change: () => void): void => {
  moveTogether(standing(around), change);
};
/** The page as it was. Only the item in the hand has changed its place, of the others at most their cells. */
const goHome = (t: Trip): void => {
  const [first] = t.homes;
  if (first) put(first.grid, first.item, first.next);
  for (const { item, cell } of t.homes) putAt(item, cell);
};

function aim(t: Trip, target: HTMLElement | null): void {
  if (t.target === target) return;
  const mark = (item: HTMLElement | null, on: boolean): void => {
    if (!item) return;
    if (on) item.setAttribute(TARGET, "");
    else item.removeAttribute(TARGET);
    // A folder opens for what is over it, as it does for @abgin/move.
    if (kindOf(item) === "folder") partOf(item)?.toggleAttribute("data-move-over", on);
  };
  mark(t.target, false);
  mark((t.target = target), true);
}

/** Picks an item up. `at` is the pointer; without one the keys or taps move it, and nothing floats. */
function pick(item: HTMLElement, at: { id: number; x: number; y: number } | null): Trip | null {
  if (trip?.landing) trip.landing.finish();
  const from = gridOf(item);
  if (trip || !from) return null;
  const doc = item.ownerDocument;
  const others = says(from, "choose") ? chosenIn(from).filter((each) => each !== item) : [];
  const all = others.length && partOf(item)?.getAttribute("aria-pressed") === "true" ? [item, ...others] : [item];
  const r = boxOf(item);
  let hand: HTMLElement | null = null;
  if (at) {
    hand = doc.createElement("ul");
    hand.className = `${cls(item, "icon-grid")} ${cls(item, "icon-grid-hand")}`;
    hand.setAttribute("popover", "manual");
    hand.setAttribute("aria-hidden", "true");
    hand.inert = true;
    // It stands beside the grid, so what the grid gives its icons goes with it.
    for (const name of ["data-icon-shape", "data-icon-look"]) {
      const value = item.closest(`[${name}]`)?.getAttribute(name);
      if (value) hand.setAttribute(name, value);
    }
    const size = getComputedStyle(item).getPropertyValue("--ab-app-icon-size");
    if (size) hand.style.setProperty("--ab-app-icon-size", size);
    hand.style.inlineSize = `${r.width}px`;
    hand.style.blockSize = `${r.height}px`;
    const copy = copyOf(item, "data-icon-id");
    putAt(copy, null);
    for (const extra of copy.querySelectorAll(`[popover], .${cls(item, "icon-grid-remove")}`)) extra.remove();
    const face = all.length > 1 ? within(copy, "app-icon-face") : null;
    if (face) {
      within(face, "indicator-item")?.remove();
      const count = doc.createElement("span");
      count.className = cls(item, "indicator-item");
      count.textContent = String(all.length);
      face.append(count);
    }
    hand.append(copy);
    const room = roomOf(from);
    (has(room, "icon-grid-pages") ? room : (gridOf(room) ?? from)).after(hand);
    hand.showPopover();
  }
  const cell = cellOf(item);
  const [cx, cy] = at && cell && isFree(from) ? cellsOf(from).at(at.x, at.y) : [1, 1];
  const [across, down] = spanOf(item);
  const hold = (past: number, most: number): number => Math.max(0, Math.min(most - 1, past));
  const t: Trip = {
    item,
    all,
    homes: all.map((each) => ({
      item: each,
      grid: gridOf(each) ?? from,
      next: each.nextElementSibling,
      cell: cellOf(each),
    })),
    from,
    hand,
    pointer: at?.id ?? null,
    scrolls: scrollersOf(from).filter((box) => !has(box, "icon-grid-pages")),
    grab: at ? [at.x - r.left, at.y - r.top] : [0, 0],
    hold: [hold(cx - (cell?.[0] ?? cx), across), hold(cy - (cell?.[1] ?? cy), down)],
    x: at?.x ?? 0,
    y: at?.y ?? 0,
    panel: item.closest<HTMLElement>("[popover]"),
    target: null,
    landing: null,
    rest: null,
    way: 0,
    stop: () => {},
  };
  trip = t;
  for (const each of all) each.setAttribute(LIFTED, hand ? "" : "keys");
  if (hand) {
    doc.documentElement.setAttribute("data-icon-dragging", "");
    doc.getSelection()?.removeAllRanges();
    carry(t);
    hand.toggleAttribute("data-up", true);
    t.stop = animate((dt) => {
      if (trip !== t || t.landing) return false;
      // The page was drawn anew under the hand.
      if (!t.item.isConnected || !hand.isConnected) {
        finish(t);
        return false;
      }
      if (edgeScroll(t.scrolls, t.x, t.y, dt)) follow(t);
      return true;
    });
  }
  return t;
}
const carry = (t: Trip): void => {
  if (t.hand) t.hand.style.translate = `${t.x - t.grab[0]}px ${t.y - t.grab[1]}px`;
};

/** Holding something at the side of a page turns it, and again after a longer rest. */
function turnPage(t: Trip, pages: HTMLElement | null): boolean {
  const r = pages && boxOf(pages);
  const way = !r ? 0 : t.x < r.left + SIDE ? -1 : t.x > r.right - SIDE ? 1 : 0;
  if (way !== t.way) {
    clearTimeout(t.turn);
    t.way = way;
    const go = (): void => {
      pages?.scrollBy({ left: way * pages.clientWidth, behavior: motionScale(pages) ? "smooth" : "instant" });
      t.turn = setTimeout(go, TURN[1]);
    };
    if (way) t.turn = setTimeout(go, TURN[0]);
  }
  return way !== 0;
}

/** What is under the pointer, and what that means. */
function follow(t: Trip): void {
  const { x, y, item, all } = t;
  if (t.panel && !inside(boxOf(t.panel), x, y, 12)) {
    t.panel.hidePopover();
    t.panel = null;
  }
  const under = item.ownerDocument.elementFromPoint(x, y);
  const pages = under?.closest<HTMLElement>(`.${cls(item, "icon-grid-pages")}`) ?? null;
  if (turnPage(t, pages)) {
    rest(t, null);
    aim(t, null);
    return;
  }
  const grid = under && gridOf(under);
  const home = gridOf(item);
  if (!grid || !home || !grids.has(grid) || !shares(t.from, grid)) {
    rest(t, null);
    aim(t, null);
    return;
  }
  if (t.panel && !t.panel.contains(grid)) {
    t.panel.hidePopover();
    t.panel = null;
  }
  const over = itemsOf(grid).find((each) => !all.includes(each) && inside(boxOf(each), x, y)) ?? null;
  if (over && takes(over, all)) {
    // Near the middle of an icon they go together, near its side it makes room.
    const f = boxOf(within(over, "app-icon-face") ?? over);
    if (inside(f, x, y, -f.width * (kindOf(over) === "folder" ? 0.1 : 0.2))) {
      rest(t, null);
      aim(t, over);
      return;
    }
  }
  aim(t, null);
  const limit = Number.parseInt(grid.getAttribute("data-icon-limit") ?? "", 10);
  if (grid !== home && itemsOf(grid).length + all.length > limit) {
    rest(t, null);
    return;
  }
  if (isFree(grid)) {
    rest(t, null);
    const cells = cellsOf(grid);
    const [cx, cy] = cells.at(x, y);
    const cell = nearest(cells, [cx - t.hold[0], cy - t.hold[1]], takenIn(grid, all), spanOf(item, cells));
    if (home !== grid) put(grid, item, null);
    if (cellOf(item)?.join() !== cell.join()) putAt(item, cell);
    return;
  }
  // Over its own place, or between two others: nothing changes.
  if (home === grid && (over ? false : inside(boxOf(item), x, y))) {
    rest(t, null);
    return;
  }
  let before: Element | null;
  if (over) {
    const r = boxOf(over);
    before = x < r.left + r.width / 2 !== (directionOf(grid) === "rtl") ? over : over.nextElementSibling;
  } else {
    if (home === grid && under !== grid) return;
    const rtl = directionOf(grid) === "rtl";
    before =
      itemsOf(grid).find((each) => {
        const r = boxOf(each);
        return each !== item && (r.top > y || (r.bottom > y && (rtl ? r.right < x : r.left > x)));
      }) ?? null;
  }
  rest(t, grid, before);
}
/** The others make room once the hand rests, so a drag across the grid doesn't stir all of them. */
function rest(t: Trip, grid: HTMLElement | null, before: Element | null = null): void {
  const { rest: last, x, y } = t;
  if (grid && last?.grid === grid && last.before === before && Math.hypot(x - last.x, y - last.y) < 24) return;
  clearTimeout(t.timer);
  t.rest = grid && { grid, before, x, y };
  if (!grid) return;
  t.timer = setTimeout(() => {
    const home = gridOf(t.item);
    if (trip !== t || t.landing || !home || before === t.item) return;
    if (home === grid && t.item.nextElementSibling === before) return;
    glide([...new Set([home, grid])], () => {
      putAt(t.item, null);
      put(grid, t.item, before);
    });
  }, REST);
}

const chosenIn = (grid: HTMLElement): HTMLElement[] =>
  itemsOf(grid).filter((item) => partOf(item)?.getAttribute("aria-pressed") === "true");
function choose(grid: HTMLElement, which: (item: HTMLElement) => boolean): void {
  for (const item of itemsOf(grid)) {
    const part = partOf(item);
    if (part?.localName !== "button") continue;
    const now = String(which(item));
    if (part.getAttribute("aria-pressed") !== now) part.setAttribute("aria-pressed", now);
  }
}

/** Everything as the page has it. */
function finish(t: Trip): void {
  if (trip !== t) return;
  trip = null;
  t.stop();
  clearTimeout(t.timer);
  clearTimeout(t.turn);
  aim(t, null);
  t.hand?.remove();
  t.item.ownerDocument.documentElement.removeAttribute("data-icon-dragging");
  for (const item of t.item.ownerDocument.querySelectorAll(`[${LIFTED}]`)) item.removeAttribute(LIFTED);
}

function send(grid: HTMLElement, detail: Omit<IconGridDetail, "ids">): boolean {
  const ids = detail.items.map((item) => item.getAttribute("data-icon-id") ?? "");
  const event = new CustomEvent<IconGridDetail>(ICON_GRID_EVENT, {
    detail: { ...detail, ids },
    bubbles: true,
    cancelable: true,
  });
  return grid.dispatchEvent(event);
}

/** Ends a trip: the page is as it was, hears what people did, and changes. */
function drop(t: Trip, announcer: Announcer, back = false): void {
  if (trip !== t || t.landing) return;
  clearTimeout(t.timer);
  clearTimeout(t.turn);
  const { item, all, from, hand } = t;
  const target = back ? null : t.target;
  const say = (key: keyof typeof WORDS, values: Record<string, string> = {}): void => {
    announcer.announce(words(from, key, { name: all.map(nameOf).join(", "), ...values }), { assertive: true });
  };
  const change = (): void => {
    // Seen from here on: where everything stands now, and where it stands in the end.
    const around = neighbors(from);
    const to = gridOf(item) ?? from;
    const free = !target && isFree(to);
    let cells: Cell[] = [];
    if (free) cells = block(t, to);
    let next = item.nextElementSibling;
    while (next instanceof HTMLElement && all.includes(next)) next = next.nextElementSibling;
    const index = itemsOf(to)
      .filter((each) => each === item || !all.includes(each))
      .indexOf(item);
    const [first] = t.homes;
    const still =
      !target &&
      to === from &&
      (free ? cells[0]?.join() === first?.cell?.join() : item.nextElementSibling === first?.next);
    const settle = glideFrom(standing(around));
    goHome(t);
    if (!back && !still) {
      const folder = target && partOf(target);
      const makes = target !== null && kindOf(target) === "app";
      const into = target && !makes ? insideOf(folder) : null;
      const agreed = send(target ? (gridOf(target) ?? from) : to, {
        action: makes ? "folder" : target ? "into" : "move",
        items: all,
        from,
        to: target ? into : to,
        index: target ? (into ? itemsOf(into).length : 0) : index,
        cells,
        target,
      });
      if (agreed) {
        if (makes) makeFolder(target, all);
        else if (target) {
          for (const each of all) moveInto(each, into);
          paint(target);
        } else {
          all.forEach((each, i) => {
            const cell = cells[i] ?? null;
            if (cell) wishes.set(each, cell);
            else wishes.delete(each);
            if (to !== gridOf(each) || !free) put(to, each, next);
            putAt(each, cell);
          });
        }
        tidy(from, around);
        fit(from);
        if (to !== from) {
          fit(to);
          const holder = folderOf(to);
          if (holder) paint(holder);
        }
      }
      // An app draws it itself now, or, as React and Vue do, right after this.
      if (agreed) settle();
      else queueMicrotask(settle);
    } else settle();
    if (back) say("data-label-back");
    else if (target) say("data-label-into", { folder: nameOf(target) });
    else say("data-label-drop");
  };
  if (!hand) {
    const focus = partOf(item);
    change();
    finish(t);
    // What went into a closed folder leaves the focus on it.
    const inView = (el: HTMLElement | null): boolean => !!el?.isConnected && boxOf(el).width > 0;
    const holder = target && (inView(target) ? target : folderOf(gridOf(target) ?? from));
    (inView(focus) ? focus : holder && partOf(holder))?.focus({ preventScroll: true });
    return;
  }

  const ms = 300 * motionScale(from);
  hand.removeAttribute("data-up");
  const [hx, hy] = [t.x - t.grab[0], t.y - t.grab[1]];
  const fly = (x: number, y: number, small: boolean): Animation => {
    hand.style.transformOrigin = "50% 40%";
    return hand.animate(
      [
        { translate: `${hx}px ${hy}px` },
        small ? { translate: `${x}px ${y}px`, scale: 0.3, opacity: 0.4 } : { translate: `${x}px ${y}px` },
      ],
      {
        duration: ms,
        easing: small ? "cubic-bezier(0.4, 0, 0.6, 1)" : "cubic-bezier(0.2, 0.9, 0.3, 1)",
        fill: "forwards",
      },
    );
  };
  if (target) {
    // It goes into the folder, and then the page changes.
    const [f, h] = [boxOf(within(target, "app-icon-face") ?? target), boxOf(hand)];
    t.landing = fly(
      hx + f.left + f.width / 2 - h.left - h.width / 2,
      hy + f.top + f.height / 2 - h.top - h.height * 0.4,
      true,
    );
    t.landing.onfinish = () => {
      change();
      finish(t);
    };
    return;
  }
  // An app that draws its own order does so now, or a moment later.
  change();
  queueMicrotask(() => {
    if (trip !== t) return;
    const id = item.getAttribute("data-icon-id");
    const same =
      !item.isConnected && id
        ? item.ownerDocument.querySelector<HTMLElement>(`[data-icon-id="${CSS.escape(id)}"]`)
        : item;
    same?.setAttribute(LIFTED, "");
    let r = boxOf(same ?? item);
    // It went back into a folder that is closed.
    const shut = !r.width && folderOf(gridOf(item) ?? from);
    if (shut) r = boxOf(shut);
    if (!r.width) {
      finish(t);
      return;
    }
    t.landing = fly(r.left, r.top, !!shut);
    t.landing.onfinish = () => {
      finish(t);
    };
  });
}

/** The cells of everything that moves together. They keep their places to each other, and near an edge move in as one. */
function block(t: Trip, grid: HTMLElement): Cell[] {
  const cells = cellsOf(grid);
  const [x, y] = cellOf(t.item) ?? [1, 1];
  const was = t.homes.map(({ cell }) => cell ?? ([x, y] as const));
  const [first] = was;
  if (!first || was.length < 2) return [[x, y]];
  const into = (from: number, to: number, all: readonly number[], most: number): number => {
    const by = to - from;
    return by + Math.max(0, 1 - Math.min(...all) - by) - Math.max(0, Math.max(...all) + by - most);
  };
  const dx = into(first[0], x, was.map(([cx]) => cx), cells.nx); // prettier-ignore
  const dy = into(first[1], y, was.map(([, cy]) => cy), cells.ny); // prettier-ignore
  const taken = takenIn(grid, t.all);
  return was.map(([cx, cy], i) => {
    const span = spanOf(t.all[i] ?? t.item, cells);
    const cell = nearest(cells, [cx + dx, cy + dy], taken, span);
    for (const each of under(cell, span)) taken.add(each);
    return cell;
  });
}

// Folders of apps.

function moveInto(item: HTMLElement, grid: HTMLElement | null): void {
  wishes.delete(item);
  putAt(item, null);
  const part = partOf(item);
  if (part?.hasAttribute("aria-pressed")) part.setAttribute("aria-pressed", "false");
  if (grid) put(grid, item, null);
  else item.remove();
}

/** Draws the apps of a folder small on its face, from what its panel holds. */
function paint(item: HTMLElement): void {
  const [part, grid] = [partOf(item), insideOf(partOf(item))];
  const face = part && has(part, "app-icon-group") ? within(part, "app-icon-face") : null;
  if (!face || !grid) return;
  const minis = itemsOf(grid)
    .slice(0, 9)
    .map((each) => {
      const mini = item.ownerDocument.createElement("span");
      mini.className = cls(item, "app-icon-mini");
      const [app, picture] = [partOf(each), within(each, "app-icon-face")];
      const color = app && getComputedStyle(app).getPropertyValue("--ab-app-icon-color");
      if (color) mini.style.setProperty("--ab-app-icon-color", color);
      const drawn = picture?.querySelector(
        ":scope > :is(svg, img, picture), :scope > [class*='icon']:not([class*='app-icon'])",
      );
      if (drawn) mini.append(copyOf(drawn as HTMLElement, "data-icon-id"));
      return mini;
    });
  const rest = [...face.children].filter((child) => !has(child, "app-icon-mini"));
  face.replaceChildren(...minis, ...rest);
}

/** Two apps, or more, become a folder in the place of the first one. */
function makeFolder(target: HTMLElement, items: readonly HTMLElement[]): void {
  const [doc, grid, app] = [target.ownerDocument, gridOf(target), partOf(target)];
  if (!grid || !app) return;
  const name = words(grid, "data-label-folder");
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text = ""): HTMLElementTagNameMap[K] => {
    const el = doc.createElement(tag);
    if (part) el.className = cls(target, part);
    el.textContent = text;
    return el;
  };
  let id: string;
  do id = `${cls(target, "icon-folder")}-${++folders}`;
  while (doc.getElementById(id));

  const item = target.cloneNode(false) as HTMLElement;
  for (const each of ["id", "data-icon-id", TARGET]) item.removeAttribute(each);
  const button = make("button", "app-icon");
  button.type = "button";
  // It has the size, the shape and the look of the app it takes the place of.
  for (const each of app.classList)
    if (/app-icon-(?:xs|sm|md|lg|xl|squircle|circle|arch|square|dark|tinted|clear)$/.test(each))
      button.classList.add(each);
  button.classList.add(cls(target, "app-icon-group"));
  button.setAttribute("popovertarget", id);
  button.append(make("span", "app-icon-face"), make("span", "app-icon-label", name));

  const panel = make("div", "popover");
  panel.classList.add(cls(target, "app-icon-panel"));
  panel.id = id;
  panel.setAttribute("popover", "");
  panel.setAttribute("aria-labelledby", `${id}-title`);
  const title = make("h2", "app-icon-title", name);
  title.id = `${id}-title`;
  const list = make("ul", "icon-grid");
  list.setAttribute("data-icon-grid", "");
  list.setAttribute("aria-labelledby", title.id);
  panel.append(title, list);
  item.append(button);
  const remove = [...target.children].find((each) => has(each, "icon-grid-remove"));
  if (remove) {
    const copy = remove.cloneNode(true) as HTMLElement;
    copy.setAttribute("aria-label", (remove.getAttribute("aria-label") ?? "").replace(nameOf(target), name));
    item.append(copy);
  }
  item.append(panel);
  const cell = wishes.get(target);
  if (cell) wishes.set(item, cell);
  target.before(item);
  for (const each of [target, ...items]) moveInto(each, list);
  iconGrid.mount(list);
  paint(item);
}

/** After something left a folder: its small apps, and an empty one goes. */
function tidy(from: HTMLElement, around: readonly HTMLElement[]): void {
  const item = folderOf(from);
  if (!item || kindOf(item) !== "group") return;
  if (itemsOf(from).length) {
    paint(item);
    return;
  }
  const grid = gridOf(item);
  const panel = from.closest<HTMLElement>("[popover]");
  if (panel?.matches(":popover-open")) panel.hidePopover();
  iconGrid.unmount(from);
  item.remove();
  if (grid && around.includes(grid)) fit(grid);
}

/** Starts or ends arranging: the icons rest loosely and show their remove buttons. `grid` may be the pages around it. */
export function arrangeIcons(grid: HTMLElement, on = true): void {
  const own = grid.closest<HTMLElement>(`[${ARRANGING}]`);
  const root = own ?? (has(grid, "icon-grid") ? arrangedOf(grid) : grid);
  root.toggleAttribute(ARRANGING, on);
  for (const each of grids) if (root.contains(each)) reach(each);
}

/** Removes an icon as if someone had pressed its button, with the event. */
export function removeIcon(item: HTMLElement): void {
  const grid = gridOf(item);
  if (!grid) return;
  const index = itemsOf(grid).indexOf(item);
  const detail = { action: "remove", items: [item], from: grid, to: null, index, cells: [], target: null } as const;
  if (!send(grid, detail)) return;
  const leave = (): void => {
    const around = neighbors(grid);
    glide(around, () => {
      item.remove();
      tidy(grid, around);
    });
    reach(grid);
  };
  const ms = 180 * motionScale(grid);
  if (ms)
    item.animate([{}, { scale: 0.3, opacity: 0 }], { duration: ms, easing: "ease-in", fill: "forwards" }).onfinish =
      leave;
  else leave();
}

/** Puts an icon together with another: into its folder, or into a new one with an app. For a menu, with the event. */
export function joinIcons(item: HTMLElement, target: HTMLElement): boolean {
  if (!takes(target, [item])) return false;
  const t = pick(item, null);
  if (!t) return false;
  aim(t, target);
  drop(t, SILENT);
  return true;
}
const SILENT: Announcer = { announce() {}, clear() {} };

/** One Tab stop for the whole grid. Widgets take part while people arrange, or when they are links. */
function reach(grid: HTMLElement, to?: Element | null): void {
  const all = itemsOf(grid).map((item) => partOf(item));
  const stops = all.filter((part): part is HTMLElement => {
    if (!part) return false;
    const own = part.matches("a[href], button");
    if (!own && !isArranging(grid)) {
      if (part.hasAttribute("data-icon-stop")) {
        part.removeAttribute("tabindex");
        part.removeAttribute("data-icon-stop");
      }
      return false;
    }
    if (!own) part.setAttribute("data-icon-stop", "");
    return !part.matches(":disabled");
  });
  const stop = stops.find((part) => part === to) ?? stops.find((part) => part.tabIndex === 0) ?? stops[0];
  for (const part of stops)
    if (part.getAttribute("tabindex") !== (part === stop ? "0" : "-1")) part.tabIndex = part === stop ? 0 : -1;
}

/** The item beside this one, on the side a key points to. */
function beside(from: HTMLElement, among: readonly HTMLElement[], dx: number, dy: number): HTMLElement | null {
  const a = boxOf(from);
  let [best, least]: [HTMLElement | null, number] = [null, Number.POSITIVE_INFINITY];
  for (const each of among) {
    if (each === from) continue;
    const b = boxOf(each);
    const [x, y] = [b.left + b.width / 2 - a.left - a.width / 2, b.top + b.height / 2 - a.top - a.height / 2];
    const ahead = x * dx + y * dy;
    const far = ahead + Math.abs(x * dy + y * dx) * 3;
    if (ahead >= 12 && far < least) [best, least] = [each, far];
  }
  return best;
}
/** The page after this one, or before it, on the side a key points to. */
function pageBeside(grid: HTMLElement, dx: number): HTMLElement | null {
  if (!dx || !grid.parentElement || !has(grid.parentElement, "icon-grid-pages")) return null;
  const ahead = dx > 0 !== (directionOf(grid) === "rtl");
  const next = ahead ? grid.nextElementSibling : grid.previousElementSibling;
  return next instanceof HTMLElement && has(next, "icon-grid") ? next : null;
}

/** How far or how fast a pull goes to turn the page: a share of its width, or pixels per millisecond. */
const PULL = { far: 0.3, fast: 0.3 } as const;

/** A mouse pulls the pages as a finger does; a finger scrolls them by itself. Returns what ends the pull. */
function pullPages(pages: HTMLElement, x: number): { move(x: number, now: number): void; end(now: number): void } {
  const from = pages.scrollLeft;
  const view = boxOf(pages);
  const sheets = [...pages.children].filter((page) => has(page, "icon-grid"));
  const middle = (page: Element): number => {
    const box = page.getBoundingClientRect();
    return box.left + box.width / 2 - view.left - view.width / 2;
  };
  const here = sheets.reduce((a, b) => (Math.abs(middle(b)) < Math.abs(middle(a)) ? b : a));
  let [last, at, speed] = [x, 0, 0];
  pages.style.scrollSnapType = "none";
  return {
    move(to, now) {
      if (at && now > at) speed = (to - last) / (now - at);
      [last, at] = [to, now];
      pages.scrollLeft = from + x - to;
    },
    end(now) {
      const pulled = last - x;
      // A hand that rests before it lets go gives no push.
      const push = now - at < 80 ? Math.abs(speed) : 0;
      const turns = Math.abs(pulled) > view.width * PULL.far || push > PULL.fast;
      const ahead = pulled < 0 !== (directionOf(pages) === "rtl");
      const next = turns ? sheets[sheets.indexOf(here) + (ahead ? 1 : -1)] : undefined;
      const still = pages.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rested = (): void => {
        clearTimeout(timer);
        pages.style.removeProperty("scroll-snap-type");
        if (pages.getAttribute("style") === "") pages.removeAttribute("style");
      };
      const timer = setTimeout(rested, 700);
      pages.addEventListener("scrollend", rested, { once: true });
      pages.scrollBy({ left: middle(next ?? here), behavior: still ? "instant" : "smooth" });
    },
  };
}

/** Mount it on each `icon-grid` whose icons people may move, or let `@abgin/ui/auto` find `data-icon-grid`. */
export const iconGrid: Behavior = /* @__PURE__ */ defineBehavior({
  name: "icon-grid",
  setup(grid: HTMLElement, scope: Scope) {
    const doc = grid.ownerDocument;
    if (has(grid, "icon-grid-hand")) return;
    const announcer = createAnnouncer(scope);
    const say = (key: keyof typeof WORDS, values?: Record<string, string | number>): void => {
      announcer.announce(words(grid, key, values), { assertive: true });
    };
    grids.add(grid);
    fit(grid);
    reach(grid);
    const seen = new MutationObserver(() => {
      if (trip) return;
      fit(grid);
      reach(grid);
    });
    seen.observe(grid, { childList: true });
    const sized = new ResizeObserver(() => {
      if (!trip) fit(grid);
    });
    if (isFree(grid)) sized.observe(grid);

    let press: { item: HTMLElement; id: number; x: number; y: number; touch: boolean; held: boolean; timer: ReturnType<typeof setTimeout> } | null = null; // prettier-ignore
    let swallow = false;
    const mine = (): Trip | null =>
      trip && gridOf(trip.homes[0]?.item ?? grid) !== null && trip.from === grid ? trip : null;
    const itemAt = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element) || gridOf(target) !== grid) return null;
      return itemsOf(grid).find((item) => partOf(item)?.contains(target)) ?? null;
    };
    const canArrange = (): boolean => within(grid, "icon-grid-remove") !== null;
    const release = (): void => {
      clearTimeout(press?.timer);
      press = null;
    };
    /** A mouse on a page of several: a quick pull to the side turns the page, and one that holds still first lifts. */
    let pull: { id: number; x: number; y: number; on: ReturnType<typeof pullPages> | null } | null = null;
    const mayPull = (e: PointerEvent): void => {
      const pages = grid.parentElement;
      const paged = pages && has(pages, "icon-grid-pages") && pages.scrollWidth > pages.clientWidth + 1;
      if (e.pointerType === "mouse" && paged && !isArranging(grid))
        pull = { id: e.pointerId, x: e.clientX, y: e.clientY, on: null };
    };

    scope.listen(grid, "pointerdown", (event) => {
      const e = event as PointerEvent;
      swallow = false;
      trip?.landing?.finish();
      if (trip || press || e.button !== 0 || !e.isPrimary || !(e.target instanceof Element)) return;
      const item = itemAt(e.target);
      const touch = e.pointerType === "touch";
      if (!item) {
        if (gridOf(e.target) === grid && !touch && says(grid, "choose") && !e.target.closest(OWN)) drawBox(e);
        else if (!e.target.closest(OWN)) mayPull(e);
        return;
      }
      const inner = e.target.closest(OWN);
      if (inner && inner !== partOf(item) && item.contains(inner)) return;
      const held = { item, id: e.pointerId, x: e.clientX, y: e.clientY, touch, held: false, timer: setTimeout(() => {
        if (press !== held) return;
        held.held = true;
        if (canArrange()) arrangeIcons(grid);
        if (touch) begin(held.x, held.y);
      }, touch ? HOLD.touch : HOLD.mouse) }; // prettier-ignore
      press = held;
      mayPull(e);
    });
    const begin = (x: number, y: number): void => {
      if (!press) return;
      const { item, id, x: fromX, y: fromY } = press;
      release();
      pull = null;
      const t = pick(item, { id, x: fromX, y: fromY });
      if (!t) return;
      [t.x, t.y] = [x, y];
      carry(t);
    };
    scope.listen(doc, "pointermove", (event) => {
      const e = event as PointerEvent;
      if (pull?.id === e.pointerId) {
        const [dx, dy] = [Math.abs(e.clientX - pull.x), Math.abs(e.clientY - pull.y)];
        if (!pull.on && !press?.held && dx > SLOP.mouse && dx > dy && grid.parentElement) {
          release();
          pull.on = pullPages(grid.parentElement, pull.x);
        }
        if (pull.on) {
          pull.on.move(e.clientX, e.timeStamp);
          return;
        }
      }
      if (
        press?.id === e.pointerId &&
        Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP[press.touch ? "touch" : "mouse"]
      ) {
        // A finger that moves at once scrolls, except while people arrange.
        if (press.touch && !isArranging(grid)) release();
        else begin(e.clientX, e.clientY);
      }
      const t = mine();
      if (!t || t.pointer !== e.pointerId || t.landing) return;
      [t.x, t.y] = [e.clientX, e.clientY];
      carry(t);
      follow(t);
    });
    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (pull?.id === e.pointerId) {
        const { on } = pull;
        pull = null;
        if (on) {
          on.end(e.timeStamp);
          swallow = true;
          return;
        }
      }
      if (press?.id === e.pointerId) {
        swallow = press.held;
        release();
      }
      const t = mine();
      if (!t || t.pointer !== e.pointerId) return;
      swallow = true;
      drop(t, announcer, e.type !== "pointerup");
    };
    scope.listen(doc, "pointerup", end);
    scope.listen(doc, "pointercancel", end);

    // While a finger drags, the page doesn't scroll, no menu opens, and the browser drags no picture or link itself.
    const hold = (event: Event): void => {
      if (trip?.pointer != null && event.cancelable) event.preventDefault();
    };
    scope.listen(grid, "touchmove", hold, { passive: false });
    scope.listen(grid, "contextmenu", (event) => {
      if (press?.touch || trip) event.preventDefault();
    });
    for (const type of ["dragstart", "selectstart"])
      scope.listen(grid, type, (event) => {
        if (pull ?? (type === "dragstart" && itemAt(event.target))) event.preventDefault();
      });

    /** A box people draw on an empty place chooses what it touches. */
    const drawBox = (down: PointerEvent): void => {
      const [x, y] = [down.clientX, down.clientY];
      const keep = down.ctrlKey || down.metaKey || down.shiftKey ? chosenIn(grid) : [];
      let box: HTMLElement | null = null;
      choose(grid, (item) => keep.includes(item));
      const draw = (event: Event): void => {
        const e = event as PointerEvent;
        if (e.pointerId !== down.pointerId) return;
        const r = new DOMRect(
          Math.min(x, e.clientX),
          Math.min(y, e.clientY),
          Math.abs(e.clientX - x),
          Math.abs(e.clientY - y),
        );
        if (!box) {
          if (r.width + r.height < SLOP.mouse) return;
          box = doc.createElement("div");
          box.className = cls(grid, "icon-grid-box");
          grid.after(box);
        }
        const { style } = box;
        style.translate = `${r.x}px ${r.y}px`;
        style.width = `${r.width}px`;
        style.height = `${r.height}px`;
        choose(grid, (item) => {
          const b = boxOf(partOf(item) ?? item);
          return keep.includes(item) || (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top);
        });
      };
      const stop = (): void => {
        off();
        box?.remove();
        const count = chosenIn(grid).length;
        if (count) say("data-label-chosen", { count });
      };
      const names = ["pointerup", "pointercancel"];
      const off = (): void => {
        doc.removeEventListener("pointermove", draw);
        for (const name of names) doc.removeEventListener(name, stop);
      };
      doc.addEventListener("pointermove", draw);
      for (const name of names) doc.addEventListener(name, stop);
      scope.onDispose(stop);
    };

    // A press opens what is pressed, as without this script. While people arrange it picks up, and where the grid says
    // `choose` the first one chooses and a double press opens. So the app only ever hears the press that opens.
    scope.listen(
      grid,
      "click",
      (event) => {
        const e = event as MouseEvent;
        const stop = (): void => {
          e.preventDefault();
          e.stopPropagation();
        };
        if (!(e.target instanceof Element) || gridOf(e.target) !== grid) return;
        if (swallow) {
          swallow = false;
          if (e.detail) {
            stop();
            return;
          }
        }
        const remove = e.target.closest<HTMLElement>(`.${cls(grid, "icon-grid-remove")}`);
        if (remove) {
          const item = itemsOf(grid).find((each) => each.contains(remove));
          if (!item) return;
          say("data-label-removed", { name: nameOf(item) });
          const all = itemsOf(grid);
          const next = all[all.indexOf(item) + 1] ?? all[all.indexOf(item) - 1];
          removeIcon(item);
          if (next) partOf(next)?.focus({ preventScroll: true });
          return;
        }
        const item = itemAt(e.target);
        const t = trip;
        if (t && t.pointer === null && !t.landing) {
          // Picked up with a tap or a key: a tap says where to.
          stop();
          if (item && item !== t.item) {
            if (kindOf(item) !== "app" && takes(item, t.all)) aim(t, item);
            else if (shares(t.from, grid)) step(t, item);
          }
          drop(t, announcer);
          return;
        }
        if (!item) {
          if (isArranging(grid) && e.target.closest(OWN) === null) arrangeIcons(grid, false);
          return;
        }
        if (isArranging(grid)) {
          if (kindOf(item) === "group" && e.detail) return;
          stop();
          lift(item);
        } else if (says(grid, "choose") && e.detail === 1 && (e as PointerEvent).pointerType !== "touch") {
          stop();
          const more = e.ctrlKey || e.metaKey || e.shiftKey;
          const was = chosenIn(grid);
          choose(grid, (each) => (each === item ? !more || !was.includes(item) : more && was.includes(each)));
        }
      },
      { capture: true },
    );
    const lift = (item: HTMLElement): void => {
      if (canArrange()) arrangeIcons(grid);
      if (pick(item, null)) say("data-label-lift", { name: nameOf(item) });
    };

    /** Puts what the keys carry in the place of another item, or in a cell. */
    const step = (t: Trip, other: HTMLElement): void => {
      const [home, to] = [gridOf(t.item), gridOf(other)];
      if (!home || !to) return;
      const all = itemsOf(home);
      const after = home === to && all.indexOf(other) > all.indexOf(t.item);
      glide([...new Set([home, to])], () => {
        if (isFree(to)) {
          if (home !== to) put(to, t.item, null);
          const cells = cellsOf(to);
          putAt(t.item, nearest(cells, cellOf(other) ?? [1, 1], takenIn(to, t.all), spanOf(t.item, cells)));
        } else {
          putAt(t.item, null);
          put(to, t.item, after ? other.nextElementSibling : other);
        }
      });
    };

    scope.listen(grid, "focusin", (event) => {
      if (event.target instanceof Element && gridOf(event.target) === grid) reach(grid, event.target);
    });
    scope.listen(
      doc,
      "keydown",
      (event) => {
        const e = event as KeyboardEvent;
        if (e.isComposing) return;
        const t = mine();
        const stop = (): void => {
          e.preventDefault();
          e.stopPropagation();
        };
        if (e.key === "Escape") {
          if (t && !t.landing) {
            stop();
            swallow = t.pointer !== null;
            drop(t, announcer, true);
          } else if (!trip && isArranging(grid) && !doc.querySelector(`.${cls(grid, "popover")}:popover-open`)) {
            stop();
            arrangeIcons(grid, false);
          }
          return;
        }
        if (t?.landing || (t && t.pointer !== null)) return;
        const item = t?.item ?? itemAt(e.target);
        const part = item && partOf(item);
        if (!item || (!t && e.target !== part)) return;
        if (t && e.key === "Tab") {
          drop(t, announcer);
          return;
        }
        if (e.key === " " || (t && e.key === "Enter")) {
          stop();
          if (t) drop(t, announcer);
          else if (says(grid, "look") && !e.shiftKey && !isArranging(grid)) {
            if (!e.repeat)
              item.dispatchEvent(
                new CustomEvent<IconLookDetail>(ICON_LOOK_EVENT, {
                  bubbles: true,
                  detail: { id: item.getAttribute("data-icon-id") ?? "", item },
                }),
              );
          } else if (!trip) lift(item);
          return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const [dx, dy] = [
          Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
          Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp"),
        ];
        const ends = e.key === "Home" || e.key === "End";
        if (!dx && !dy && !ends) return;
        const now = gridOf(item) ?? grid;
        const all = itemsOf(now);
        if (!t) {
          stop();
          const stops = all.filter(
            (each) => (partOf(each)?.tabIndex ?? -2) >= -1 && partOf(each)?.hasAttribute("tabindex"),
          );
          const other = pageBeside(now, dx);
          const next = ends
            ? stops.at(e.key === "Home" ? 0 : -1)
            : (beside(item, stops, dx, dy) ??
              (other &&
                beside(
                  item,
                  itemsOf(other).filter((each) => partOf(each)?.hasAttribute("tabindex")),
                  dx,
                  dy,
                )));
          if (next) partOf(next)?.focus();
          return;
        }
        stop();
        if (ends) return;
        // With Shift it goes together with the icon on that side.
        const near = beside(item, all, dx, dy);
        if (e.shiftKey) {
          if (!near || !takes(near, t.all)) return;
          aim(t, near);
          drop(t, announcer);
          return;
        }
        if (isFree(now)) {
          const cells = cellsOf(now);
          const [x, y] = cellOf(item) ?? [1, 1];
          const to: Cell = [x + dx * (directionOf(now) === "rtl" ? -1 : 1), y + dy];
          // Over one that stands there it goes on to the next free cell on that side.
          const taken = takenIn(now, t.all);
          const span = spanOf(item, cells);
          let [cx, cy] = to;
          while (isIn(cells, [cx, cy], span) && under([cx, cy], span).some((cell) => taken.has(cell)))
            [cx, cy] = [cx + to[0] - x, cy + to[1] - y];
          if (!isIn(cells, [cx, cy], span)) return;
          glide([now], () => {
            putAt(item, [cx, cy]);
          });
          say("data-label-cell", { x: cx, y: cy });
        } else {
          const other = near ? null : pageBeside(now, dx);
          if (near) step(t, near);
          else if (other && grids.has(other)) {
            const to = beside(item, itemsOf(other), dx, dy);
            glide([now, other], () => {
              put(other, item, to);
            });
          } else return;
          item.scrollIntoView({
            block: "nearest",
            inline: "nearest",
            behavior: motionScale(grid) ? "smooth" : "instant",
          });
          const list = itemsOf(gridOf(item) ?? grid);
          say("data-label-place", { place: list.indexOf(item) + 1, count: list.length });
        }
        part?.focus({ preventScroll: true });
      },
      { capture: true },
    );

    scope.onDispose(() => {
      const t = mine();
      if (t) {
        goHome(t);
        finish(t);
      }
      release();
      seen.disconnect();
      sized.disconnect();
      grids.delete(grid);
      for (const item of itemsOf(grid)) partOf(item)?.removeAttribute("tabindex");
    });
  },
});
