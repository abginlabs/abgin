// Sortable: `<ul class="list sortable">`. People put the children in another order: with a mouse, a finger or the
// keyboard, in a column, a row or a grid, and from one list to another of the same `data-sort-group`.
//
// While something moves, the page itself stays as it is: a copy of the item floats in the top layer, a slot shows where
// it will land, and the others only slide aside. At the end the list hears one event, `abgin:sort`. Then this moves the
// element, or, when the event is canceled, waits for the app to draw the new order itself, as React and Vue do. So the
// script and a framework never pull at the same element.
//
// A `sortable-handle` in an item is the only part that drags it, and a button for everyone else: a press or a tap picks
// the item up, the arrow keys or a tap on another place move it, a second press drops it and Escape puts it back. With no
// handle the whole item drags, a finger rests on it first, and Space picks it up. A list that Livewire or Alpine sorts
// (`wire:sort`, `x-sort`) keeps their script; it only takes the look.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { animate, createSpring, motionScale, readSpring, velocityOf, type PointerSample } from "@abgin/core/motion";
import { createAnnouncer, type Announcer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";

/** Marks a mounted list: `sorting` while one of its group is on the way, `over` where it would land, `full` where not. */
export const SORTABLE_ATTRIBUTE = "data-abgin-sortable";
/** The event at the end, sent on the list the item lands in. Cancel it when your app draws the new order itself. */
export const SORT_EVENT = "abgin:sort";
const LIFTED = "data-sort-lifted";

export interface SortDetail {
  /** `data-sort-id` of the item, or an empty text. */
  readonly id: string;
  readonly item: HTMLElement;
  /** The list it left and the one it lands in: the same one when it only changed its place. */
  readonly from: HTMLElement;
  readonly to: HTMLElement;
  /** Its place before and after, counted from 0. */
  readonly oldIndex: number;
  readonly index: number;
}

/** How far a press moves before it is a drag, and how long a finger rests on an item that has no handle. */
const SLOP = { mouse: 4, pen: 6, touch: 10 } as const;
const HOLD = 260;
/** The strip at the edge of what scrolls where a drag scrolls it, in CSS px, and the most it scrolls in a second. */
const EDGE = 56;
const SCROLL = 1100;
/** How long the app may take to draw a new order it canceled the event for, in milliseconds. */
const WAIT = 1200;
const OWN = 'a, button, input, select, textarea, label, summary, [contenteditable=""], [contenteditable="true"]';
const WORDS = {
  "data-label-move": "Move {name}",
  "data-label-lift":
    "{name} picked up, {place} of {count}. The arrow keys move it, Space drops it, Escape puts it back.",
  "data-label-place": "{place} of {count}",
  "data-label-list": "{list}, {place} of {count}",
  "data-label-drop": "{name} dropped, {place} of {count}",
  "data-label-back": "{name} is back, {place} of {count}",
  "data-label-full": "{list} is full",
};

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
/** One list of the group while something moves. Places are measured from the corner of its content, so it may scroll. */
interface Lane {
  readonly list: HTMLElement;
  /** Its items without the moving one, and the places of all of them before anything moved. */
  readonly items: readonly HTMLElement[];
  readonly boxes: readonly Box[];
  readonly was: readonly Box[];
  readonly kind: "x" | "y" | "grid";
  readonly sign: 1 | -1;
  readonly gap: number;
  readonly columns: number;
  readonly start: Box;
  readonly full: boolean;
  readonly scrolls: readonly Element[];
}
interface Trip {
  readonly item: HTMLElement;
  readonly source: Lane;
  readonly lanes: readonly Lane[];
  readonly oldIndex: number;
  readonly size: Box;
  readonly name: string;
  readonly layer: HTMLElement;
  readonly ghost: HTMLElement;
  readonly slot: HTMLElement;
  readonly pointer: number | null;
  lane: Lane;
  index: number;
  /** The place under the pointer, and from there to the corner of the item. */
  x: number;
  y: number;
  readonly grab: readonly [number, number];
  samples: PointerSample[];
  landing: (() => Box | null) | null;
  waiting: boolean;
  done: () => void;
}

interface Press {
  readonly item: HTMLElement;
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly kind: keyof typeof SLOP;
  readonly hold: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

const lists = new Set<HTMLElement>();
const slots = new WeakMap<Lane, readonly Box[]>();
let trip: Trip | null = null;
/** What the keys moved last. A page that a server draws anew may replace it a moment later, and the focus with it. */
let kept: { readonly id: string; readonly until: number } | null = null;

const partOf = (list: Element, name: string): string =>
  `${readPrefix(list.ownerDocument.documentElement)}sortable${name}`;
const own = (list: HTMLElement): HTMLElement[] => {
  const empty = partOf(list, "-empty");
  return [...list.children].filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement &&
      !child.hidden &&
      !child.matches("template, script, style") &&
      !child.classList.contains(empty),
  );
};
const handleOf = (list: HTMLElement, item: Element): HTMLElement | null => {
  const [cls, inner] = [partOf(list, "-handle"), partOf(list, "")];
  for (const each of item.querySelectorAll<HTMLElement>(`.${cls}`)) if (each.closest(`.${inner}`) === list) return each;
  return null;
};
const words = (list: HTMLElement, key: keyof typeof WORDS, values: Record<string, string | number>): string =>
  (list.getAttribute(key) ?? WORDS[key]).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
const nameOf = (item: HTMLElement): string => {
  const said = item.getAttribute("data-sort-label") ?? item.getAttribute("aria-label");
  const title = item.querySelector('[class*="title"], h2, h3, h4, strong, b, th, td');
  return (said ?? title?.textContent ?? item.textContent).replace(/\s+/g, " ").trim().slice(0, 80);
};
const listName = (list: HTMLElement): string => {
  const by = list.getAttribute("aria-labelledby");
  const label = by ? list.ownerDocument.getElementById(by.split(" ")[0] ?? "")?.textContent : null;
  return (label ?? list.getAttribute("aria-label") ?? "").replace(/\s+/g, " ").trim();
};

/** The corner of a list's content on the screen. */
const corner = (list: HTMLElement): readonly [number, number] => {
  const box = list.getBoundingClientRect();
  return [box.left + list.clientLeft - list.scrollLeft, box.top + list.clientTop - list.scrollTop];
};

function scrollersOf(list: HTMLElement): Element[] {
  const found: Element[] = [];
  for (let each: Element | null = list; each; each = each.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(each);
    if (/auto|scroll/.test(overflowX + overflowY)) found.push(each);
  }
  const page = list.ownerDocument.scrollingElement;
  if (page && !found.includes(page)) found.push(page);
  return found;
}

function laneOf(list: HTMLElement, moving: HTMLElement): Lane {
  const all = own(list);
  const items = all.filter((item) => item !== moving);
  const [left, top] = corner(list);
  const boxOf = (item: HTMLElement): Box => {
    const r = item.getBoundingClientRect();
    return { x: r.left - left, y: r.top - top, w: r.width, h: r.height };
  };
  const was = all.map(boxOf);
  const style = getComputedStyle(list);
  const px = (value: string): number => Number.parseFloat(value) || 0;
  const [first, second] = was;
  const sign = style.direction === "rtl" ? -1 : 1;
  // How they stand: under each other, beside each other, or in rows of several.
  const tracks = style.display.includes("grid") ? style.gridTemplateColumns.split(" ").length : 0;
  const beside = first ? was.filter((box) => box.y < first.y + first.h / 2 && box.y + box.h / 2 > first.y).length : 0;
  const row = style.display.includes("flex") && !style.flexDirection.startsWith("column");
  const kind =
    beside > 1 || (row && was.length < 2)
      ? beside < was.length || tracks > 1 || (row && style.flexWrap !== "nowrap")
        ? "grid"
        : "x"
      : tracks > 1
        ? "grid"
        : "y";
  const between =
    first && second
      ? kind === "y"
        ? second.y - first.y - first.h
        : sign > 0
          ? second.x - first.x - first.w
          : first.x - second.x - second.w
      : 0;
  const limit = Number.parseInt(list.getAttribute("data-sort-limit") ?? "", 10);
  const width = list.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
  return {
    list,
    items,
    was,
    boxes: was.filter((_, i) => all[i] !== moving),
    kind,
    sign,
    gap:
      first && second && (kind !== "grid" || beside > 1) ? between : px(kind === "y" ? style.rowGap : style.columnGap),
    columns: Math.max(1, tracks, beside),
    start: first ?? { x: px(style.paddingLeft), y: px(style.paddingTop), w: kind === "y" ? width : 0, h: 0 },
    full: items.length === all.length && items.length >= limit,
    scrolls: scrollersOf(list),
  };
}

/** Where the moving item would land at each place of a list. Worked out once: nothing here changes while it moves. */
function slotsOf(lane: Lane, size: Box): readonly Box[] {
  const known = slots.get(lane);
  if (known) return known;
  const { kind, start, gap, sign, was, columns, boxes } = lane;
  const found: Box[] = [];
  let at = kind === "y" ? start.y : sign > 0 ? start.x : start.x + start.w;
  for (let n = 0; n <= boxes.length; n++) {
    const next = boxes[n];
    if (kind === "y") {
      found.push({ x: start.x, y: at, w: start.w, h: size.h });
      at += (next?.h ?? 0) + gap;
    } else if (kind === "x") {
      found.push({ x: sign > 0 ? at : at - size.w, y: start.y, w: size.w, h: size.h });
      at += sign * ((next?.w ?? 0) + gap);
    } else {
      // In a grid the places stay and the items change them. One that comes from another list adds a place at the end.
      const w = start.w || size.w;
      const down = was[columns] ? was[columns].y - start.y : (start.h || size.h) + gap;
      const [column, row] = [n % columns, Math.floor(n / columns)];
      const cell = was[n] ?? {
        x: was[column]?.x ?? start.x + sign * column * (w + gap),
        y: was[n - column]?.y ?? start.y + row * down,
        w,
      };
      found.push({ x: sign > 0 ? cell.x : cell.x + cell.w - size.w, y: cell.y, w: cell.w, h: size.h });
    }
  }
  slots.set(lane, found);
  return found;
}
const slotOf = (lane: Lane, size: Box, index: number): Box => slotsOf(lane, size)[index] ?? lane.start;

/** Where the other items stand with the moving one at `index`; -1 when it is not in this list. */
function placesOf(lane: Lane, size: Box, index: number): readonly Box[] {
  const { kind, boxes, was, sign, gap, start } = lane;
  if (kind === "grid") {
    const all = index < 0 ? was : slotsOf(lane, size);
    return boxes.map((box, i) => {
      const to = was[index >= 0 && i >= index ? i + 1 : i] ?? all[i + 1] ?? box;
      return { ...box, x: sign > 0 ? to.x : to.x + to.w - box.w, y: to.y };
    });
  }
  let at = kind === "y" ? start.y : sign > 0 ? start.x : start.x + start.w;
  return boxes.map((box, i) => {
    if (i === index) at += kind === "y" ? size.h + gap : sign * (size.w + gap);
    const place = kind === "y" ? { ...box, y: at } : { ...box, x: sign > 0 ? at : at - box.w };
    at += kind === "y" ? box.h + gap : sign * (box.w + gap);
    return place;
  });
}

/** The place whose slot is nearest to a point, given in the lane's own measure: the corner of the moving item. */
function nearest(lane: Lane, size: Box, x: number, y: number): number {
  let [best, least] = [0, Number.POSITIVE_INFINITY];
  slotsOf(lane, size).forEach((slot, n) => {
    const far = Math.hypot(lane.kind === "y" ? 0 : slot.x - x, lane.kind === "x" ? 0 : slot.y - y);
    if (far < least - 0.5) [best, least] = [n, far];
  });
  return best;
}

/** A copy to look at: no names, no ids, and what people typed or drew in it. */
function copyOf(item: HTMLElement): HTMLElement {
  const copy = item.cloneNode(true) as HTMLElement;
  const [from, to] = [item, copy].map((root) => [root, ...root.querySelectorAll<HTMLElement>("*")]) as [
    HTMLElement[],
    HTMLElement[],
  ];
  to.forEach((el, i) => {
    const real = from[i];
    for (const name of ["id", "name", "autofocus", "data-sort-id"]) el.removeAttribute(name);
    if (el instanceof HTMLInputElement && real instanceof HTMLInputElement) {
      if (el.type !== "file") el.value = real.value;
      el.checked = real.checked;
    } else if (
      (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) &&
      el.constructor === real?.constructor
    )
      el.value = (real as typeof el).value;
    else if (el instanceof HTMLCanvasElement && real instanceof HTMLCanvasElement && real.width)
      el.getContext("2d")?.drawImage(real, 0, 0);
  });
  return copy;
}

function shiftTo(item: HTMLElement, from: Box, to: Box): void {
  const [x, y] = [to.x - from.x, to.y - from.y];
  item.style.translate = Math.abs(x) < 0.5 && Math.abs(y) < 0.5 ? "" : `${x}px ${y}px`;
}

/** Shows the trip as it is now: the others make room, and the slot stands where the item will land. */
function arrange(t: Trip, jump = false): void {
  for (const lane of t.lanes) {
    const here = lane === t.lane;
    const foreign = lane !== t.source;
    const places = placesOf(lane, t.size, here ? t.index : -1);
    lane.items.forEach((item, i) => {
      const [from, to] = [lane.boxes[i], places[i]];
      if (from && to) shiftTo(item, from, to);
    });
    lane.list.setAttribute(SORTABLE_ATTRIBUTE, here ? "over" : "sorting");
    // A list that gets one more grows by it, so what is below it makes room too.
    if (!foreign) continue;
    const { style } = lane.list;
    style.minBlockSize = "";
    const css = getComputedStyle(lane.list);
    if (!here || /auto|scroll/.test(css.overflowY)) continue;
    const px = (value: string): number => Number.parseFloat(value) || 0;
    const end =
      Math.max(...[...places, slotOf(lane, t.size, t.index)].map((box) => box.y + box.h)) + px(css.paddingBottom);
    if (end > lane.list.clientHeight + 0.5)
      style.minBlockSize = `${end + (css.boxSizing === "border-box" ? px(css.borderTopWidth) * 2 : -px(css.paddingTop) - px(css.paddingBottom))}px`;
  }
  const slot = slotOf(t.lane, t.size, t.index);
  const { style } = t.slot;
  if (jump) t.slot.toggleAttribute("data-new", true);
  style.translate = `${slot.x}px ${slot.y}px`;
  style.width = `${slot.w}px`;
  style.height = `${slot.h}px`;
  if (jump) {
    t.slot.getBoundingClientRect();
    t.slot.removeAttribute("data-new");
  }
}

function moveTo(t: Trip, lane: Lane, index: number): boolean {
  if (lane === t.lane && index === t.index) return false;
  const jump = lane !== t.lane;
  t.lane = lane;
  t.index = index;
  arrange(t, jump);
  return true;
}

/** The lane next to this one, on the side a key points to. */
function beside(t: Trip, dx: number, dy: number): Lane | null {
  const box = t.lane.list.getBoundingClientRect();
  let [best, least]: [Lane | null, number] = [null, Number.POSITIVE_INFINITY];
  for (const lane of t.lanes) {
    if (lane === t.lane) continue;
    const other = lane.list.getBoundingClientRect();
    const [x, y] = [
      other.left + other.width / 2 - box.left - box.width / 2,
      other.top + other.height / 2 - box.top - box.height / 2,
    ];
    const ahead = x * dx + y * dy;
    const aside = dx
      ? Math.max(0, other.top - box.bottom, box.top - other.bottom)
      : Math.max(0, other.left - box.right, box.left - other.right);
    if (ahead > 1 && ahead + aside * 4 < least) [best, least] = [lane, ahead + aside * 4];
  }
  return best;
}

/** What a drag at this point scrolls, by how much in a second. */
function edgeScroll(t: Trip, dt: number): boolean {
  const view = t.item.ownerDocument.documentElement;
  for (const box of t.lane.scrolls) {
    const page = box === view || box === view.ownerDocument.scrollingElement;
    const r = page
      ? { left: 0, top: 0, right: view.clientWidth, bottom: view.clientHeight }
      : box.getBoundingClientRect();
    const pull = (at: number, from: number, to: number): number => {
      const edge = Math.min(EDGE, (to - from) / 4);
      const share = at < from + edge ? (at - from - edge) / edge : at > to - edge ? (at - to + edge) / edge : 0;
      return Math.max(-1, Math.min(1, share)) * Math.abs(share) ** 0.5;
    };
    const [x, y] = [pull(t.x, r.left, r.right), pull(t.y, r.top, r.bottom)];
    if (!x && !y) continue;
    const before = [box.scrollLeft, box.scrollTop];
    box.scrollBy({ left: x * SCROLL * dt, top: y * SCROLL * dt, behavior: "instant" });
    if (box.scrollLeft !== before[0] || box.scrollTop !== before[1]) return true;
  }
  return false;
}

/** Picks an item up. `at` is the pointer; without one the keys, a tap or your code move it. */
function pick(list: HTMLElement, item: HTMLElement, announcer: Announcer, at: PointerEvent | null): Trip | null {
  // One that is only on its last steps to its place is there now.
  if (trip?.landing) finish(trip);
  if (trip) return null;
  const doc = list.ownerDocument;
  const group = list.getAttribute("data-sort-group");
  const all = [...lists].filter(
    (each) =>
      each.isConnected &&
      each.ownerDocument === doc &&
      !item.contains(each) &&
      (each === list || (group !== null && each.getAttribute("data-sort-group") === group)),
  );
  const lanes = all.map((each) => laneOf(each, item));
  const source = lanes.find((lane) => lane.list === list);
  const oldIndex = own(list).indexOf(item);
  const size = source?.was[oldIndex];
  if (!source || !size) return null;

  const make = (part: string, parent?: HTMLElement): HTMLElement => {
    const el = doc.createElement("div");
    el.className = partOf(list, part);
    parent?.append(el);
    return el;
  };
  // The layer stands beside the list, so it has the same theme, style and direction, and floats over everything.
  const layer = make("-layer");
  for (const cls of list.classList) if (cls.startsWith(partOf(list, "-"))) layer.classList.add(cls);
  layer.setAttribute("popover", "manual");
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  const slot = make("-slot", make("-lane", layer));
  const ghost = make("-lift", layer);
  const looks = getComputedStyle(item);
  const color = getComputedStyle(list).getPropertyValue("--ab-sortable-color");
  if (color) layer.style.setProperty("--ab-sortable-color", color);
  layer.style.setProperty("--ab-private-sortable-radius", looks.borderRadius === "0px" ? "" : looks.borderRadius);
  ghost.toggleAttribute(
    "data-bare",
    looks.backgroundImage === "none" && /^(transparent|.*[,/] ?0\))$/.test(looks.backgroundColor),
  );

  // The copy keeps the parents its look comes from, a list or a table, but nothing is drawn for them.
  let inside: HTMLElement = ghost;
  const parents: HTMLElement[] = [list];
  if (item.localName === "tr" && list.parentElement) parents.unshift(list.closest("table") ?? list.parentElement);
  for (const parent of parents) {
    const shell = parent.cloneNode(false) as HTMLElement;
    for (const name of shell.getAttributeNames())
      if (name === "id" || name.startsWith("aria-") || name.startsWith("data-sort-") || name === SORTABLE_ATTRIBUTE)
        shell.removeAttribute(name);
    shell.style.display = "contents";
    inside.append(shell);
    inside = shell;
  }
  const copy = copyOf(item);
  [...item.children].forEach((cell, i) => {
    const mine = copy.children[i];
    if (item.localName === "tr" && mine instanceof HTMLElement) {
      mine.style.boxSizing = "border-box";
      mine.style.width = `${cell.getBoundingClientRect().width}px`;
    }
  });
  copy.style.boxSizing = "border-box";
  copy.style.margin = "0";
  if (item.localName !== "tr") copy.style.width = "100%";
  copy.style.height = `${size.h}px`;
  inside.append(copy);
  list.after(layer);
  layer.showPopover();

  const [left, top] = corner(list);
  const t: Trip = {
    item,
    source,
    lanes,
    oldIndex,
    size,
    name: nameOf(item),
    layer,
    ghost,
    slot,
    pointer: at?.pointerId ?? null,
    lane: source,
    index: oldIndex,
    x: at?.clientX ?? 0,
    y: at?.clientY ?? 0,
    grab: at ? [at.clientX - left - size.x, at.clientY - top - size.y] : [0, 0],
    samples: [],
    landing: null,
    waiting: false,
    done: () => {},
  };
  trip = t;
  item.setAttribute(LIFTED, "");
  for (const lane of lanes) if (lane.full) lane.list.setAttribute("data-sort-full", "");
  arrange(t, true);

  // The motion: where the lift is, how wide, and how it leans and stretches with the speed.
  const scale = motionScale(list);
  const bend = getComputedStyle(layer);
  const amount = (name: string): number => (Number.parseFloat(bend.getPropertyValue(name)) || 0) * Math.min(1, scale);
  // A wide row leans less than a card, so its far end stays near the hand.
  const [tilt, stretch] = [amount("--ab-sortable-tilt") * Math.min(1, 280 / size.w), amount("--ab-sortable-stretch")];
  const [snappy, bouncy] = [readSpring(list, "snappy"), readSpring(list, "bouncy")];
  const late = [createSpring({ restDelta: 0.2 }), createSpring({ restDelta: 0.2 })] as const;
  const wide = createSpring({ value: size.w, restDelta: 0.2, parameters: snappy });
  const bends = [createSpring(), createSpring(), createSpring()] as const;
  const [grabX, grabY] = [((t.grab[0] || size.w / 2) / size.w) * 100, ((t.grab[1] || size.h / 2) / size.h) * 100];
  ghost.style.transformOrigin = at ? `${grabX}% ${grabY}%` : "50% 50%";
  ghost.style.height = `${size.h}px`;
  ghost.style.setProperty("--ab-private-sortable-share", String(Math.min(1, 400 / size.w)));
  const lane = slot.parentElement as HTMLElement;
  let shown: readonly [number, number] = [left + size.x, top + size.y];
  let goal = shown;
  let mode = "";

  /** Null when what it lands on was drawn anew: then it is there. */
  const placeNow = (): readonly [number, number, number] | null => {
    if (t.landing) {
      const box = t.landing();
      return box && [box.x, box.y, box.w];
    }
    const [x, y] = corner(t.lane.list);
    const to = slotOf(t.lane, t.size, t.index);
    if (t.pointer !== null && !t.waiting) return [t.x - t.grab[0], t.y - t.grab[1], to.w];
    return [x + to.x, y + to.y, to.w];
  };
  const step = (dt: number): boolean => {
    if (trip !== t) return false;
    // The page was drawn anew and the list is gone: there is nothing to put back.
    if (!layer.isConnected || (!item.isConnected && !t.landing && !t.waiting)) {
      finish(t);
      return false;
    }
    const carried = t.pointer !== null && !t.landing && !t.waiting;
    if (!t.landing && !t.waiting && !item.hasAttribute(LIFTED)) {
      // The page was drawn anew under the hand. With the same items the drag goes on, else the item goes back.
      item.setAttribute(LIFTED, "");
      if (
        t.lanes.every((lane) =>
          own(lane.list)
            .filter((each) => each !== item)
            .every((each, i) => each === lane.items[i]),
        )
      )
        arrange(t);
      else drop(t, announcer, true);
    }
    if (carried) {
      edgeScroll(t, dt);
      follow(t);
    }
    const place = placeNow();
    if (!place) {
      finish(t);
      return false;
    }
    const [x, y, w] = place;
    const now = `${carried}${!!t.landing}${carried ? "" : `${t.index}${lanes.indexOf(t.lane)}`}`;
    if (now !== mode) {
      // It goes to its new place from where it is, as fast as it was.
      if (mode && scale > 0) {
        const speed = velocityOf(t.samples, performance.now());
        late.forEach((spring, i) => {
          const { velocity } = spring;
          spring.set((shown[i] ?? 0) - ([x, y][i] ?? 0));
          spring.to(0, {
            velocity: t.pointer !== null && !carried ? (speed[i] ?? 0) * 0.35 : velocity,
            parameters: snappy,
          });
        });
      }
      mode = now;
      t.samples = carried ? t.samples : [];
    }
    if (scale > 0) {
      for (const spring of [...late, wide, ...bends]) spring.step(dt / scale);
      if (Math.abs(w - wide.target) > 0.5) wide.to(w);
    } else {
      late.forEach((spring) => {
        spring.set(0);
      });
      wide.set(w);
    }
    goal = [x + late[0].value, y + late[1].value];
    if (tilt || stretch) {
      const [vx, vy] = dt > 0 ? [(goal[0] - shown[0]) / dt, (goal[1] - shown[1]) / dt] : [0, 0];
      const soft = (v: number, most: number): number => most * Math.tanh(v / 900);
      bends[0].to(soft(vx, tilt), { parameters: bouncy });
      bends[1].to(soft(Math.abs(vx), stretch), { parameters: bouncy });
      bends[2].to(soft(Math.abs(vy), stretch), { parameters: bouncy });
      const [r, sx, sy] = bends.map((spring) => spring.value) as [number, number, number];
      ghost.style.rotate = `${r.toFixed(3)}deg`;
      ghost.style.transform = stretch
        ? `scale(${(1 + sx - sy * 0.6).toFixed(4)}, ${(1 + sy - sx * 0.6).toFixed(4)})`
        : "";
    }
    shown = goal;
    ghost.style.translate = `${goal[0]}px ${goal[1]}px`;
    ghost.style.width = `${wide.value}px`;
    const [lx, ly] = corner(t.lane.list);
    lane.style.translate = `${lx}px ${ly}px`;
    if (t.landing && late.every((spring) => spring.settled) && wide.settled) {
      finish(t);
      return false;
    }
    return true;
  };
  const stop = animate(step);
  step(0);
  t.done = () => {
    stop();
    layer.remove();
  };
  ghost.toggleAttribute("data-up", true);
  ghost.toggleAttribute("data-keys", at === null);
  if (at === null)
    announcer.announce(
      words(list, "data-label-lift", { name: t.name, place: oldIndex + 1, count: source.was.length }),
      {
        assertive: true,
      },
    );
  return t;
}

/** The lane and the place under the pointer. */
function follow(t: Trip): void {
  const [x, y] = [t.x - t.grab[0], t.y - t.grab[1]];
  const [cx, cy] = [x + t.size.w / 2, y + t.size.h / 2];
  let over = t.lane;
  const holds = (lane: Lane, px: number, py: number): boolean => {
    const r = lane.list.getBoundingClientRect();
    return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
  };
  const hit = t.lanes.find((lane) => holds(lane, t.x, t.y)) ?? t.lanes.find((lane) => holds(lane, cx, cy));
  for (const lane of t.lanes) lane.list.toggleAttribute("data-sort-refused", lane === hit && lane.full);
  if (hit && !hit.full) over = hit;
  const [left, top] = corner(over.list);
  moveTo(t, over, nearest(over, t.size, x - left, y - top));
}

/** Everything as the page has it, and the item in sight again. */
function finish(t: Trip): void {
  if (trip !== t) return;
  trip = null;
  t.done();
  for (const el of t.item.ownerDocument.querySelectorAll(`[${LIFTED}]`)) el.removeAttribute(LIFTED);
}

/** Lets go of the page's own elements: they stand where the page puts them, and glide there from where they were seen. */
function settle(t: Trip, seen: ReadonlyMap<HTMLElement, DOMRect>): void {
  for (const { list, items } of t.lanes) {
    list.setAttribute(SORTABLE_ATTRIBUTE, "");
    list.removeAttribute("data-sort-full");
    list.removeAttribute("data-sort-refused");
    list.style.minBlockSize = "";
    for (const item of items) {
      item.style.translate = "";
      if (item.getAttribute("style") === "") item.removeAttribute("style");
    }
    if (list.getAttribute("style") === "") list.removeAttribute("style");
  }
  const scale = motionScale(t.source.list);
  if (!scale) return;
  const style = getComputedStyle(t.source.list);
  const easing = style.getPropertyValue("--ab-spring-snappy").trim() || "ease-out";
  const time = Number.parseFloat(style.getPropertyValue("--ab-spring-snappy-duration")) || 0.4;
  const moves: [HTMLElement, number, number][] = [];
  for (const [item, box] of seen) {
    if (!item.isConnected) continue;
    const now = item.getBoundingClientRect();
    const [x, y] = [box.left - now.left, box.top - now.top];
    if (Math.hypot(x, y) > 1) moves.push([item, x, y]);
  }
  for (const [item, x, y] of moves)
    item.animate([{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }], {
      duration: (time < 10 ? time * 1000 : time) * scale,
      easing: CSS.supports("transition-timing-function", easing) ? easing : "ease-out",
    });
}

/** Lands on an element of the page. */
function land(t: Trip, target: HTMLElement): void {
  t.item.removeAttribute(LIFTED);
  target.setAttribute(LIFTED, "");
  t.waiting = false;
  t.landing = () => {
    if (!target.isConnected) return null;
    const r = target.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  t.ghost.removeAttribute("data-up");
  t.slot.toggleAttribute("data-off", true);
  // A finger or a mouse that let go outside of the frame loop still gets its last steps.
}

function drop(t: Trip, announcer: Announcer, back = false): void {
  if (trip !== t || t.landing || t.waiting) return;
  const { item, source, oldIndex } = t;
  if (back) moveTo(t, source, oldIndex);
  const { lane, index } = t;
  const [from, to] = [source.list, lane.list];
  const active = item.ownerDocument.activeElement;
  const focused = active instanceof HTMLElement && item.contains(active) ? active : null;
  const seen = new Map<HTMLElement, DOMRect>();
  for (const each of t.lanes) for (const el of each.items) seen.set(el, el.getBoundingClientRect());
  const count = lane.items.length + 1;
  const say = (key: "data-label-drop" | "data-label-back", place: number, of: number): void => {
    if (t.pointer === null)
      announcer.announce(words(from, key, { name: t.name, place, count: of }), { assertive: true });
  };
  const same = lane === source && index === oldIndex;
  const putBack = (): void => {
    settle(t, seen);
    land(t, item);
    say(back ? "data-label-back" : same ? "data-label-drop" : "data-label-back", oldIndex + 1, source.was.length);
  };
  if (same) {
    putBack();
    return;
  }

  const detail: SortDetail = { id: item.getAttribute("data-sort-id") ?? "", item, from, to, oldIndex, index };
  const landed = (): void => {
    settle(t, seen);
    const all = own(to);
    kept = focused && detail.id ? { id: detail.id, until: performance.now() + 5000 } : null;
    const target =
      item.isConnected && item.parentElement === to
        ? item
        : (all.find((el) => detail.id && el.getAttribute("data-sort-id") === detail.id) ?? all[index] ?? item);
    land(t, target);
    if (focused && target.ownerDocument.activeElement !== focused)
      (target === item ? focused : (handleOf(to, target) ?? target)).focus({ preventScroll: true });
    say("data-label-drop", index + 1, count);
  };

  // The app may draw the new order: at once, in a moment, or after it asked a server. Until then everything stays as it
  // looks now. When nothing comes, the item goes back.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watch = new MutationObserver((records) => {
    if (
      !records.some((r) =>
        [...r.addedNodes, ...r.removedNodes].some((node) => node instanceof HTMLElement && !node.contains(t.layer)),
      )
    )
      return;
    over();
    landed();
  });
  const over = (): void => {
    clearTimeout(timer);
    watch.disconnect();
  };
  t.waiting = true;
  for (const { list } of t.lanes) watch.observe(list, { childList: true });
  const agreed = to.dispatchEvent(new CustomEvent<SortDetail>(SORT_EVENT, { detail, bubbles: true, cancelable: true }));
  if (agreed) {
    over();
    const next = lane.items[index];
    const last = lane.items[index - 1];
    if (next) to.insertBefore(item, next);
    else if (last) last.after(item);
    else to.prepend(item);
    landed();
  } else
    timer = setTimeout(() => {
      over();
      putBack();
    }, WAIT);
}

/** Moves an item as if someone had: for a button "Move to the top", a menu, or an undo. Sends the event too. */
export function sortTo(item: HTMLElement, index: number, list: HTMLElement | null = item.parentElement): void {
  const from = item.parentElement;
  if (!from || !list || !lists.has(from)) return;
  const quiet: Announcer = { announce() {}, clear() {} };
  const t = pick(from, item, quiet, null);
  const lane = t?.lanes.find((each) => each.list === list && !each.full);
  if (!t) return;
  if (lane) moveTo(t, lane, Math.max(0, Math.min(index, lane.items.length)));
  drop(t, quiet);
}

/** A copy of `list` with one entry at another place: the new order for the state of an app. */
export function reorder<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Mount it on each `sortable`, or let `@abgin/ui/auto` do it. */
export const sortable: Behavior = /* @__PURE__ */ defineBehavior({
  name: "sortable",
  setup(list: HTMLElement, scope: Scope) {
    const doc = list.ownerDocument;
    const ours = `.${partOf(list, "")}`;
    // The copy in the layer, and a list another script sorts already.
    if (list.closest(`.${partOf(list, "-layer")}`)) return;
    if (list.getAttributeNames().some((name) => /^(wire:sort|x-sort)(?![\w-])/.test(name))) return;
    const announcer = createAnnouncer(scope);
    lists.add(list);
    list.setAttribute(SORTABLE_ATTRIBUTE, "");

    // Each item has something the keyboard reaches: its handle, or itself.
    const made = new Map<HTMLElement, string>();
    const ready = (): void => {
      for (const item of own(list)) {
        if (item.hasAttribute("data-sort-locked")) continue;
        const handle = handleOf(list, item);
        if (handle && !handle.hasAttribute("aria-label") && !handle.textContent.trim()) {
          handle.setAttribute("aria-label", words(list, "data-label-move", { name: nameOf(item) }));
          made.set(handle, "aria-label");
        }
        const reach = handle ?? item;
        if (reach.tabIndex < 0 && !reach.hasAttribute("tabindex")) {
          reach.tabIndex = 0;
          made.set(reach, "tabindex");
        }
      }
    };
    ready();
    // A server that draws the page anew (a morph) adds and replaces items, and takes away what is not in its HTML.
    const observer = new MutationObserver(() => {
      ready();
      if (!list.hasAttribute(SORTABLE_ATTRIBUTE)) list.setAttribute(SORTABLE_ATTRIBUTE, "");
      if (!kept || (trip && !trip.landing) || doc.activeElement !== doc.body) return;
      const { id, until } = kept;
      if (performance.now() > until) return;
      const item = own(list).find((each) => each.getAttribute("data-sort-id") === id);
      if (item) (handleOf(list, item) ?? item).focus({ preventScroll: true });
    });
    observer.observe(list, {
      childList: true,
      subtree: true,
      attributeFilter: [SORTABLE_ATTRIBUTE, "aria-label", "tabindex"],
    });

    let press: Press | null = null;
    let swallow = false;
    /** The trip this list started. */
    const mine = (): Trip | null => (trip?.source.list === list ? trip : null);
    const itemAt = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element) || target.closest(ours) !== list) return null;
      return own(list).find((item) => item.contains(target)) ?? null;
    };
    const let_go = (): void => {
      clearTimeout(press?.timer);
      press = null;
    };
    const begin = (e: PointerEvent): void => {
      const held = press;
      if (!held) return;
      let_go();
      const t = pick(list, held.item, announcer, {
        pointerId: held.id,
        clientX: held.x,
        clientY: held.y,
      } as PointerEvent);
      if (!t) return;
      t.x = e.clientX;
      t.y = e.clientY;
      doc.getSelection()?.removeAllRanges();
      doc.documentElement.setAttribute("data-sort-dragging", "");
      try {
        held.item.setPointerCapture(held.id);
      } catch {
        // The pointer is gone already; its pointerup or pointercancel ends the drag.
      }
    };

    scope.listen(list, "pointerdown", (event) => {
      const e = event as PointerEvent;
      swallow = false;
      const item = itemAt(e.target);
      if (trip?.landing) finish(trip);
      if (trip || press || !item || e.button !== 0 || !e.isPrimary || item.hasAttribute("data-sort-locked")) return;
      const target = e.target as Element;
      const handle = handleOf(list, item);
      const inner = target.closest(`${OWN}, [data-sort-ignore]`);
      if (handle ? !handle.contains(target) : inner && inner !== item && item.contains(inner)) return;
      const kind = e.pointerType === "touch" || e.pointerType === "pen" ? e.pointerType : "mouse";
      // A finger rests on an item first, so a swipe still scrolls the page; on a handle it drags at once.
      const held: Press = {
        item,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        kind,
        hold: kind === "touch" && !handle,
      };
      press = held;
      if (held.hold)
        held.timer = setTimeout(() => {
          if (press === held) begin(e);
        }, HOLD);
    });
    scope.listen(doc, "pointermove", (event) => {
      const e = event as PointerEvent;
      const t = mine();
      if (t && t.pointer === e.pointerId) {
        t.x = e.clientX;
        t.y = e.clientY;
        t.samples.push({ t: performance.now(), x: e.clientX, y: e.clientY });
        if (t.samples.length > 20) t.samples.shift();
        return;
      }
      if (!press || press.id !== e.pointerId || Math.hypot(e.clientX - press.x, e.clientY - press.y) < SLOP[press.kind])
        return;
      if (press.hold) let_go();
      else begin(e);
    });
    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (press?.id === e.pointerId) let_go();
      const t = mine();
      if (!t || t.pointer !== e.pointerId) return;
      doc.documentElement.removeAttribute("data-sort-dragging");
      swallow = true;
      if (e.type === "pointerup" && !t.landing) follow(t);
      drop(t, announcer, e.type !== "pointerup");
    };
    scope.listen(doc, "pointerup", end);
    scope.listen(doc, "pointercancel", end);

    // While a finger drags, the page doesn't scroll, no menu opens, and the browser drags no picture or link itself.
    scope.listen(
      list,
      "touchmove",
      (event) => {
        if (mine()?.pointer != null && event.cancelable) event.preventDefault();
      },
      { passive: false },
    );
    scope.listen(list, "contextmenu", (event) => {
      if (mine()) event.preventDefault();
    });
    scope.listen(list, "dragstart", (event) => {
      if (press || mine()) event.preventDefault();
    });

    // A press on the handle, by a mouse, a finger, a key or a screen reader, picks up and drops.
    scope.listen(
      doc,
      "click",
      (event) => {
        const e = event as MouseEvent;
        const t = mine();
        if (swallow) {
          swallow = false;
          if (e.detail !== 0) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }
        const target = e.target as Element;
        if (t && t.pointer === null && !t.landing) {
          e.preventDefault();
          e.stopPropagation();
          // Picked up with a tap: a tap on another place takes it there.
          for (const lane of t.lanes) {
            if (lane.full || !lane.list.contains(target)) continue;
            const at = lane.items.findIndex((item) => item.contains(target));
            if (at >= 0) moveTo(t, lane, lane === t.lane && at >= t.index ? at + 1 : at);
            else if (target === lane.list) moveTo(t, lane, lane.items.length);
          }
          drop(t, announcer);
          return;
        }
        const item = itemAt(target);
        if (trip || !item || item.hasAttribute("data-sort-locked") || !handleOf(list, item)?.contains(target)) return;
        e.preventDefault();
        if (pick(list, item, announcer, null)) handleOf(list, item)?.focus({ preventScroll: true });
      },
      { capture: true },
    );

    scope.listen(
      doc,
      "keydown",
      (event) => {
        const e = event as KeyboardEvent;
        const t = mine();
        if (!t) {
          // With no handle the item itself is picked up; Enter stays what the item does.
          const item = itemAt(e.target);
          if (trip || e.key !== " " || e.target !== item || !item || item.hasAttribute("data-sort-locked")) return;
          if (handleOf(list, item) || item.matches("button, input")) return;
          e.preventDefault();
          pick(list, item, announcer, null);
          return;
        }
        if (t.landing || t.waiting) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          if (t.pointer !== null) swallow = true;
          doc.documentElement.removeAttribute("data-sort-dragging");
          drop(t, announcer, true);
          return;
        }
        if (t.pointer !== null) return;
        if (e.key === "Tab") {
          drop(t, announcer);
          return;
        }
        if (e.key === " " || e.key === "Enter") {
          // On a handle the click that follows drops it.
          if (handleOf(list, t.item)?.contains(e.target as Node)) return;
          e.preventDefault();
          drop(t, announcer);
          return;
        }
        const [dx, dy] = [
          Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
          Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp"),
        ];
        const { lane, index } = t;
        const most = lane.items.length;
        let to = index;
        if (e.key === "Home") to = 0;
        else if (e.key === "End") to = most;
        else if (dx || dy) {
          const ahead = dx * (directionOf(lane.list) === "rtl" ? -1 : 1);
          to += lane.kind === "y" ? dy : lane.kind === "x" ? ahead : ahead + dy * lane.columns;
        } else return;
        e.preventDefault();
        const crosses = (lane.kind === "y" && dx) || (lane.kind === "x" && dy);
        let moved = false;
        if (crosses || to < 0 || to > most) {
          const next = beside(t, dx, dy);
          if (next?.full) {
            announcer.announce(words(list, "data-label-full", { list: listName(next.list) }), { assertive: true });
            return;
          }
          if (next) {
            const [left, top] = corner(next.list);
            const [ox, oy] = corner(lane.list);
            const slot = slotOf(lane, t.size, index);
            moved = moveTo(t, next, nearest(next, t.size, ox + slot.x - left, oy + slot.y - top));
          }
        } else moved = moveTo(t, lane, to);
        if (!moved) return;
        // The slot stays in sight.
        const slot = slotOf(t.lane, t.size, t.index);
        for (const box of t.lane.scrolls) {
          const [left, top] = corner(t.lane.list);
          const page = box === doc.scrollingElement;
          const r = page
            ? { left: 0, top: 0, right: doc.documentElement.clientWidth, bottom: doc.documentElement.clientHeight }
            : box.getBoundingClientRect();
          const by = (a: number, b: number, from: number, till: number): number =>
            a < from + 12 ? a - from - 12 : b > till - 12 ? b - till + 12 : 0;
          const [x, y] = [
            by(left + slot.x, left + slot.x + slot.w, r.left, r.right),
            by(top + slot.y, top + slot.y + slot.h, r.top, r.bottom),
          ];
          if (x || y) box.scrollBy({ left: x, top: y, behavior: motionScale(list) ? "smooth" : "instant" });
        }
        const name = t.lane === t.source ? "" : listName(t.lane.list);
        announcer.announce(
          words(list, name ? "data-label-list" : "data-label-place", {
            list: name,
            place: t.index + 1,
            count: t.lane.items.length + 1,
            name: t.name,
          }),
          { assertive: true },
        );
      },
      { capture: true },
    );

    scope.onDispose(() => {
      const t = mine();
      if (t) {
        settle(t, new Map());
        finish(t);
      }
      let_go();
      observer.disconnect();
      lists.delete(list);
      for (const [el, name] of made) el.removeAttribute(name);
      list.removeAttribute(SORTABLE_ATTRIBUTE);
    });
  },
});
