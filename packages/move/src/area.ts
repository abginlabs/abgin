// Abgin Move: objects that people move freely inside an area, with a mouse, a finger, a pen or the keyboard.
//
//   <div class="move-area" data-move-overlap="block" data-move-gap="0.5rem">
//     <article class="card" data-move="notes" style="--ab-move-x: 2rem; --ab-move-y: 1rem">…</article>
//     <article class="card" data-move="todo"><header data-move-handle>…</header>…</article>
//   </div>
//
// The area holds the rules. data-move-overlap says what happens when objects meet:
//   overlap (the default)  objects may cover each other;
//   block                  an object stops at a neighbor's edge and slides along it;
//   settle                 it may cover others while it moves, and lands on the nearest free place;
//   push                   it pushes the neighbors ahead of it, in a chain, and stops as in block when they can't go;
//   swap                   over an object of about its size the two change places; otherwise as in settle.
// An object may have a rule of its own in data-move-overlap: windows that always overlap on a desk whose icons settle. An
// object whose rule is overlap is no wall for the others, and the others are none for it.
// data-move-gap is the smallest gap between objects; objects always stay inside the area. An object has data-move with
// its name, and its place in --ab-move-x and --ab-move-y, so it stands there before any script runs. With a
// data-move-handle inside, only that part drags it. data-move-locked keeps it where it is (and makes it a wall for
// every rule but overlap); data-move-top keeps it above the others.
//
// A click picks an object, Ctrl, Cmd or Shift adds or removes one, a box drawn on the empty area picks several, Ctrl or
// Cmd with A picks all, and Escape or a click on the empty area clears the picks. Picked objects move together. Tab
// reaches an object; the arrow keys move it (Shift for longer steps), Space picks it, and buttons with
// data-move-by="left|right|up|down" and data-move-for="<area id>" move the picked objects with single clicks or taps.
// After each move the area sends abgin:move with the names and places of the objects that moved, and abgin:order with the
// names of all when they are in another order now.
//
// data-move-columns makes the area a grid of tiles, which tidy() of ./arrange.ts fills and then keeps filled.
//
// Areas may sit inside objects of other areas, as an open folder on a desk does; each keeps its own objects and rules,
// and the outer one leaves what happens inside the inner one alone.
//
// This is the part every page needs. The others load on their own and mount on the same area: ./resize.ts (pulling
// sides and corners), ./snap.ts (snapping to edges and steps), ./menu.ts (right click and long press), ./arrange.ts
// (front, back, lock, align, space, tidy), ./drop.ts (objects into objects and into other areas), ./layout.ts (saving and
// loading where everything is) and ./history.ts (undo and redo). They reach the area through moveAreaOf().
//
// This file is the engine, shared by the parts; ./index.ts says what of it an app may use.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import {
  animate,
  createSpring,
  motionScale,
  readSpring,
  velocityOf,
  type PointerSample,
  type Spring,
} from "@abgin/core/motion";
import { createAnnouncer } from "@abgin/ui/announce";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import { directionOf } from "@abgin/ui/direction";
import { CHANGE_EVENT, MOVE_EVENT, ORDER_EVENT } from "./events.ts";
import {
  clampGroup,
  moved,
  nearestFree,
  overlapArea,
  push,
  readingOrder,
  slide,
  type Bounds,
  type Box,
} from "./geometry.ts";
import { ENGLISH_LIST, wordsOf, type MoveWords, type WindowChange } from "./words.ts";

/** A window with data-move-keep that closed: it stays in the page, hidden, until the app takes it out or opens it again. */
export const isClosed = (el: HTMLElement): boolean => el.hidden && el.hasAttribute("data-move-keep");

export { CHANGE_EVENT, MOVE_EVENT, ORDER_EVENT };

export interface ChangeDetail {
  readonly what: "layer" | "lock" | "window";
  readonly objects: readonly string[];
  /** For a window: what happened to it. */
  readonly window?: WindowChange;
}

export type Overlap = "overlap" | "block" | "settle" | "push" | "swap";
/** What moved the objects: a drag, a key, a direction button, the area itself, a menu, or the app with moveTo(). */
export type MovedBy = "pointer" | "keyboard" | "button" | "area" | "menu" | "app";

/** Where each object comes to rest, from the start and top of the room inside the area, and what moved it. */
export interface MoveDetail {
  readonly moved: readonly { readonly name: string; readonly x: number; readonly y: number }[];
  readonly by: MovedBy;
}

/** The names of all objects in the order people read them, from the top and the start. Windows float and don't count. */
export interface OrderDetail {
  readonly order: readonly string[];
}

/** How far a pointer must move before a press becomes a drag, in CSS pixels, as in the Glass gestures. */
export const THRESHOLD = { mouse: 4, pen: 6, touch: 10 } as const;
/** How long a finger rests on an object without a handle, or on the empty area, before it drags, in milliseconds. */
const HOLD = 300;
/** Keyboard steps, and the step of a direction button, in CSS pixels. */
export const KEY_STEP = 8;
export const KEY_STEP_LONG = 40;
export const BUTTON_STEP = 40;
/** Parts of an object that keep their own clicks and never start a drag. */
const OWN_CLICKS =
  "a[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable='false']), [data-move-ignore]";
/** Parts the other modules draw, which the area leaves to them. */
const NOT_MINE = "[data-move-part], [data-move-grip]";
/** Layers start here; an object with data-move-top stays this many layers higher. */
const TOP = 100000;
/** What an area gave an object that the page hadn't, to take back when it is unmounted; it goes with the object. */
const givenTo = new WeakMap<HTMLElement, string[]>();
/** Two objects are about the same size, for Swap, when neither side differs by more than this factor. */
const SWAP_SIZE = 1.5;
/** How much of the smaller object must be covered before Swap offers to change places. */
const SWAP_COVER = 0.3;

export type PointerKind = keyof typeof THRESHOLD;

export interface MoveItem {
  readonly el: HTMLElement;
  readonly name: string;
  /** Where it stands now and where it was put last; the area may keep it elsewhere while it is too small. */
  x: number;
  y: number;
  wantX: number;
  wantY: number;
  w: number;
  h: number;
  /** The size it glides to while its size glides, as a window's into a zone: it counts, not the size on the way. */
  ends: { readonly w: number; readonly h: number } | null;
  z: number;
  sx: Spring;
  sy: Spring;
  lift: Spring;
  ghost: HTMLElement | null;
}

/** A line a snap lines objects up on, in the area's own coordinates. */
export interface Guide {
  readonly axis: "x" | "y";
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

/** What ./snap.ts gives the area. */
export interface Snapper {
  /** The offset a group snaps to, near `dx, dy`, and the lines it lines up on. */
  move(group: readonly Box[], others: readonly Box[], dx: number, dy: number): Snapped;
  /** A box whose `x` side (-1 start, 1 end) and `y` side (-1 top, 1 bottom) are pulled, snapped: how far each moves. */
  edges(box: Box, sideX: -1 | 0 | 1, sideY: -1 | 0 | 1, others: readonly Box[]): Snapped;
  show(guides: readonly Guide[]): void;
  hide(): void;
}
export interface Snapped {
  readonly dx: number;
  readonly dy: number;
  readonly guides: readonly Guide[];
}

/** A drag, as the other modules see it. */
export interface Drag {
  readonly id: number;
  readonly area: MoveArea;
  /** The objects that move, the one under the pointer first. */
  readonly group: readonly MoveItem[];
  /** The pointer, in the window. */
  readonly clientX: number;
  readonly clientY: number;
  /** The pointer, in the area's own coordinates. */
  readonly x: number;
  readonly y: number;
  /** Ctrl or Alt is held: the objects are copied, not moved, where that means something. */
  readonly copy: boolean;
  /** Where another object stood when the drag began here (Push moves them while it goes on). */
  startOf(item: MoveItem): Box;
  /** Where an object of the group stood before the drag, and in which area. */
  homeOf(item: MoveItem): { readonly area: HTMLElement; readonly x: number; readonly y: number };
  /** The area the drag came from, when it came from another one. */
  readonly origin: HTMLElement | null;
}

/** What a drag is over that is not a free place: an object or an area that takes it, or one that doesn't. */
export interface Target {
  readonly el: HTMLElement;
  readonly accepted: boolean;
}

/** What ./drop.ts tells the area each frame of a drag: go into another area, or what the pointer is over. */
export type Aim = { readonly into: MoveArea } | { readonly target: Target } | null;

/** What ./drop.ts does when a drag is let go over a target. */
export type Dropped = "taken" | "back";

/** What keeps a grid of tiles: ./arrange.ts brings it, so only an area that is one pays for it. */
export interface TileGrid {
  /**
   * Puts each tile into its cells and returns those that went elsewhere. After people moved one the order is read anew;
   * when only the room changed (`by` null or "area") the tiles keep the order they had. A layout brings its own.
   */
  fill(by: MovedBy | null, order?: readonly MoveItem[]): readonly MoveItem[];
  /** Where tiles go by a step of a whole tile, and the ones they change places with. How far it is doesn't count. */
  step(
    group: readonly MoveItem[],
    dx: number,
    dy: number,
  ): readonly { readonly item: MoveItem; readonly x: number; readonly y: number }[];
}

/** What the other modules may hook into. */
export interface MoveHooks {
  snap: Snapper | null;
  /** A finger held an object, or the empty area, and let go without moving: true if a menu opened for it. */
  held: ((item: MoveItem | null, at: { readonly x: number; readonly y: number }) => boolean) | null;
  /** Each frame of a drag, before the rule: another area to go into, or a target the pointer is over. */
  aim: ((drag: Drag) => Aim) | null;
  /** A drag let go over a target: "taken" leaves the objects to it, "back" sends them back. */
  drop: ((drag: Drag, target: Target) => Dropped) | null;
  /** A drag from another area let go here, after the rule placed it: false sends the objects back. */
  arrive: ((drag: Drag) => boolean) | null;
  /** A drag ended, however: signs can go. */
  ended: ((drag: Drag) => void) | null;
  /** A drag is about to begin, at a point in the area: an object may change its size and place first. */
  starting: ((group: readonly MoveItem[], x: number, y: number) => void) | null;
  /** Each frame of a drag, after the objects moved. */
  moving: ((drag: Drag) => void) | null;
  /** A drag was let go on a free place and the rule placed the objects: they may still go elsewhere. */
  landed: ((drag: Drag) => void) | null;
  /** The area is a grid of tiles, which tidy() of ./arrange.ts keeps. */
  tiles: TileGrid | null;
}

/** A drag that comes from another area, with the pointer still down. */
export interface Incoming {
  readonly id: number;
  readonly kind: PointerKind;
  readonly els: readonly HTMLElement[];
  /** Where the pointer held each object, from its inline-start and top edges. */
  readonly grab: ReadonlyMap<HTMLElement, readonly [number, number]>;
  readonly clientX: number;
  readonly clientY: number;
  readonly copy: boolean;
  readonly free: boolean;
  readonly samples: PointerSample[];
  readonly origin: Origin;
  /** The pointer is up already: the objects land in the new area at once. */
  readonly letGo: boolean;
}

/** The area a drag began in, and where its objects stood there. */
export interface Origin {
  readonly area: HTMLElement;
  readonly places: ReadonlyMap<HTMLElement, readonly [number, number]>;
}

export interface Room {
  readonly bounds: Bounds;
  readonly gap: number;
  readonly sign: 1 | -1;
  /** Pixels of the screen to one CSS pixel of the area: more than 1 on a zoomed page or in a scaled parent. */
  readonly zoom: number;
}

/** One area, for the other modules and for pages. */
export interface MoveArea {
  readonly el: HTMLElement;
  readonly hooks: MoveHooks;
  items(): readonly MoveItem[];
  picked(): readonly MoveItem[];
  pick(items: Iterable<MoveItem>): void;
  itemOf(target: EventTarget | null): MoveItem | null;
  /** The area's rule, or an object's own when it has one. */
  rule(item?: MoveItem | null): Overlap;
  /** Whether an object stands in the way of the others: it does unless its own rule is overlap. */
  meets(item: MoveItem): boolean;
  /** Where objects may stand, the gap and the direction, measured now. */
  measure(): Room;
  /** The same, as last measured, for work done every frame. */
  room(): Room;
  /** The size and place of each object as the browser shows it now. */
  measureSizes(): void;
  isLocked(item: MoveItem): boolean;
  /** Where an object is going, or stands when it is still. */
  restOf(item: MoveItem): Box;
  /** Whether an object is in the middle of a drag. */
  dragging(item: MoveItem): boolean;
  raise(items: readonly MoveItem[]): void;
  lower(items: readonly MoveItem[]): void;
  /** Moves objects to places under the area's rule, as one move, and tells the page. */
  place(places: readonly { readonly item: MoveItem; readonly x: number; readonly y: number }[], by: MovedBy): void;
  /** The objects as people read them, windows aside. */
  order(): readonly MoveItem[];
  /**
   * A layout was put back, with the objects in this order: a grid fills its columns again, at once for "area", and the
   * page hears of another order.
   */
  arranged(order: readonly MoveItem[], by: MovedBy): void;
  /** How long a CSS length is here, in CSS pixels. */
  lengthOf(length: string): number;
  /** Sends an object to a place with a spring, or at once with reduced motion. */
  glide(item: MoveItem, x: number, y: number, velocity?: readonly [number, number]): void;
  /** Writes where an object stands, and how far it is lifted, now. */
  write(item: MoveItem): void;
  lift(items: readonly MoveItem[], up: boolean): void;
  announce(text: string): void;
  /** Keeps the area from moving objects by itself, while another module changes one; call the result to let go. */
  pause(): () => void;
  /** A point in the window, in the area's own coordinates. */
  toLocal(clientX: number, clientY: number): readonly [number, number];
  /**
   * Brings an element into this area from wherever it is, from where it shows now when it shows, and sends it to a place
   * with a glide. Sends no event.
   */
  take(el: HTMLElement, x: number, y: number): MoveItem | null;
  /** Lets an object go without taking it away: another area has it now. */
  forget(el: HTMLElement): void;
  /** Puts an object on a layer, as saved. */
  layer(item: MoveItem, z: number): void;
  /** Shows where an object will land, or that it has no place (`room` false); null hides it. */
  outline(item: MoveItem, box: Box | null, room?: boolean): void;
  /** Tells the page an object's layer or lock changed, or what happened to a window. */
  changed(what: ChangeDetail["what"], items: readonly MoveItem[], window?: WindowChange): void;
  /** Takes over a drag that comes from another area. */
  receive(incoming: Incoming): void;
}

interface Session {
  readonly id: number;
  readonly kind: PointerKind;
  readonly item: MoveItem | null;
  readonly canDrag: boolean;
  readonly hold: boolean;
  readonly additive: boolean;
  state: "pending" | "ready" | "dragging" | "box";
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  /** Ctrl or Cmd held during the drag: no snapping. */
  free: boolean;
  samples: PointerSample[];
  timer: ReturnType<typeof setTimeout> | undefined;
  group: MoveItem[];
  /** Where each object of the group stood when the drag began. */
  from: Map<MoveItem, readonly [number, number]>;
  /** The other objects and where they stood, for the push rule, which moves them from there. */
  others: MoveItem[];
  othersFrom: Box[];
  /** How far the group has moved, in the block rule, where it moves step by step. */
  offset: [number, number];
  /** The nearest free place, as an offset from where the group stands, in the settle and swap rules. */
  room: readonly [number, number] | null;
  /** The object it would change places with, in the swap rule. */
  swap: MoveItem | null;
  /** The picks before a box began, and the box. */
  before: Set<MoveItem>;
  box: HTMLElement | null;
  /** Ctrl or Alt held: copy. */
  copy: boolean;
  /** Where the pointer held each object, so it holds them there in another area too. */
  grab: Map<HTMLElement, readonly [number, number]>;
  /** The area the drag began in, when it is now in another one. */
  origin: Origin | null;
  /** Where the objects stood before the drag, when that differs from where it began here: it came back home. */
  home: Map<MoveItem, readonly [number, number]> | null;
  /** What the pointer is over that isn't a free place. */
  target: Target | null;
}

const RULES: readonly Overlap[] = ["overlap", "block", "settle", "push", "swap"];
const isOverlap = (value: string | null): value is Overlap => RULES.includes(value as Overlap);

export const labelOf = (item: MoveItem): string =>
  item.el.getAttribute("aria-label") ?? item.el.dataset["moveLabel"] ?? item.name;

/** What an area is called: its own name, else that of the object it is in, as an open folder's window. */
export function areaLabel(el: Element): string | null {
  const named = (e: Element): string | null =>
    e.getAttribute("aria-label") ?? e.getAttribute("data-move-label") ?? e.getAttribute("data-move");
  const holder = el.parentElement?.closest("[data-move]");
  return named(el) ?? (holder ? named(holder) : null);
}

export function nameList(items: readonly MoveItem[]): string {
  const first = items[0];
  return first ? wordsOf(first.el, { list: ENGLISH_LIST }).list(items.map(labelOf)) : "";
}

/** A class of Abgin's, or of Move's own, with the prefix of the page's build (`ab-` makes `.btn` `.ab-btn`). */
export const classOf = (el: Element, names: string): string => {
  const prefix = readPrefix(el.ownerDocument.documentElement);
  return prefix ? names.replace(/\S+/g, (name) => prefix + name) : names;
};

/** A part an area or a module draws in the area, which the area leaves alone. */
export function part(el: Element, tag: keyof HTMLElementTagNameMap, name: string): HTMLElement {
  const made = el.ownerDocument.createElement(tag);
  made.className = classOf(el, name);
  made.dataset["movePart"] = "";
  return made;
}

/** What the area says, in English unless the app gave words of its own. */
const AREA_WORDS: Pick<
  MoveWords,
  | "movable"
  | "locked"
  | "pickFirst"
  | "cantMove"
  | "movedTo"
  | "pushed"
  | "swapped"
  | "noRoom"
  | "allPicked"
  | "picked"
  | "pickedToo"
  | "unpicked"
> = {
  movable: "movable",
  locked: (names) => `${names} is locked.`,
  pickFirst: "Pick an object first.",
  cantMove: (names) => `${names} can't move further that way.`,
  movedTo: (names, x, y) => `${names} moved to ${String(x)}, ${String(y)}.`,
  pushed: (names) => `It pushed ${names}.`,
  swapped: (one, other) => `${one} and ${other} changed places.`,
  noRoom: "There is no free place there; it went back.",
  allPicked: (count) => `All ${String(count)} objects picked.`,
  picked: (name) => `${name} picked.`,
  pickedToo: (name, count) => `${name} picked. ${String(count)} picked.`,
  unpicked: (name, count) => `${name} no longer picked. ${String(count)} picked.`,
};

const areas = new Map<HTMLElement, MoveArea>();

/** The area an element was mounted on, for the other modules and for pages. */
export function moveAreaOf(el: Element | null): MoveArea | null {
  return el instanceof HTMLElement ? (areas.get(el) ?? null) : null;
}

/** Every area mounted now. */
export function moveAreas(): readonly MoveArea[] {
  return [...areas.values()];
}

/** The area a node is in: the nearest mounted area around it, or the node itself when it is one. */
export function areaAround(node: Node | null): HTMLElement | null {
  let el: Element | null = node instanceof Element ? node : (node?.parentElement ?? null);
  while (el) {
    if (el instanceof HTMLElement && areas.has(el)) return el;
    el = el.parentElement;
  }
  return null;
}

/** A free place for a box of this size in an area, as near its start and top as there is one. */
export function freePlace(ctrl: MoveArea, w: number, h: number, taken: readonly Box[]): readonly [number, number] {
  const { bounds, gap } = ctrl.measure();
  ctrl.measureSizes();
  const walls = [...ctrl.items().map((i) => ctrl.restOf(i)), ...taken];
  const box: Box = { x: bounds.x0, y: bounds.y0, w, h };
  const free = nearestFree([box], walls, bounds, gap);
  return free ? [box.x + free[0], box.y + free[1]] : [bounds.x0, bounds.y0];
}

/** Mount it on each .move-area; one mount serves the whole area. */
export const moveArea: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-area",
  setup(area, scope) {
    areas.set(area, startArea(area, scope));
    scope.onDispose(() => areas.delete(area));
  },
});

function startArea(area: HTMLElement, scope: Scope): MoveArea {
  const items = new Map<HTMLElement, MoveItem>();
  const picked = new Set<MoveItem>();
  const sessions = new Map<number, Session>();
  const announcer = createAnnouncer(scope);
  const say = (): typeof AREA_WORDS => wordsOf(area, AREA_WORDS);
  const hooks: MoveHooks = {
    snap: null,
    held: null,
    aim: null,
    drop: null,
    arrive: null,
    ended: null,
    starting: null,
    moving: null,
    landed: null,
    tiles: null,
  };
  let layer = 0;
  let low = 0;
  let paused = 0;
  let bounds: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let gap = 0;
  let sign: 1 | -1 = 1;
  let zoom = 1;
  let suppressClick = false;

  const probe = part(area, "div", "move-probe");
  probe.setAttribute("aria-hidden", "true");
  area.append(probe);
  scope.onDispose(() => {
    probe.remove();
  });

  const rule = (item?: MoveItem | null): Overlap => {
    const own = item?.el.dataset["moveOverlap"] ?? null;
    if (isOverlap(own)) return own;
    const value = area.dataset["moveOverlap"] ?? null;
    return isOverlap(value) ? value : "overlap";
  };
  /** Whether an object is a wall for the others: one that always overlaps floats over them, as a window does. */
  const meets = (item: MoveItem): boolean => rule(item) !== "overlap";
  const reduced = (): boolean => motionScale(area) === 0;
  const isLocked = (item: MoveItem): boolean => item.el.hasAttribute("data-move-locked");
  const boxOf = (item: MoveItem, x = item.x, y = item.y): Box => ({ x, y, w: item.w, h: item.h });
  const restOf = (item: MoveItem): Box => boxOf(item, item.sx.target, item.sy.target);
  const dragging = (item: MoveItem): boolean =>
    [...sessions.values()].some((s) => s.state === "dragging" && s.from.has(item));

  // ---- Measuring: the area's room, the gap, each object's size and place. Read at the start of a drag, when the area
  // or an object changes size, and when objects come or go; never while something moves.

  function measureArea(): void {
    sign = directionOf(area) === "rtl" ? -1 : 1;
    const shown = area.getBoundingClientRect().width;
    zoom = area.offsetWidth > 0 && shown > 0 ? shown / area.offsetWidth : 1;
    const style = getComputedStyle(area);
    const px = (value: string): number => Number.parseFloat(value) || 0;
    const start = px(sign === 1 ? style.paddingLeft : style.paddingRight);
    const end = px(sign === 1 ? style.paddingRight : style.paddingLeft);
    bounds = {
      x0: start,
      y0: px(style.paddingTop),
      x1: area.clientWidth - end,
      y1: area.clientHeight - px(style.paddingBottom),
    };
    const fromAttribute = area.dataset["moveGap"];
    if (fromAttribute) area.style.setProperty("--ab-move-gap", fromAttribute);
    gap = probe.offsetWidth;
  }

  function lengthOf(length: string): number {
    probe.style.inlineSize = length;
    const found = probe.offsetWidth;
    probe.style.inlineSize = "";
    return found;
  }

  function measureSizes(): void {
    for (const item of items.values()) {
      item.w = item.ends?.w ?? item.el.offsetWidth;
      item.h = item.ends?.h ?? item.el.offsetHeight;
    }
  }

  /** The place of an element from the area's inline start, as the browser shows it now. */
  function placeOf(el: HTMLElement): readonly [number, number] {
    const r = el.getBoundingClientRect();
    return toLocal(sign === 1 ? r.left : r.right, r.top);
  }

  // ---- Showing: a place, a layer and a lift per object, written once a frame.

  function write(item: MoveItem): void {
    item.el.style.setProperty("--ab-move-x", `${item.x}px`);
    item.el.style.setProperty("--ab-move-y", `${item.y}px`);
    const lifted = item.lift.value;
    item.el.style.setProperty("--ab-private-move-lift", `${Math.max(0, lifted)}`);
    if (lifted <= 0.001 && item.lift.target === 0) item.el.removeAttribute("data-move-lifted");
  }

  function setLayer(item: MoveItem): void {
    item.el.style.zIndex = String(TOP + item.z + (item.el.hasAttribute("data-move-top") ? TOP : 0));
  }

  /** Brings objects to the front, keeping their order among themselves. */
  function raise(group: readonly MoveItem[]): void {
    for (const item of [...group].sort((a, b) => a.z - b.z)) {
      item.z = ++layer;
      setLayer(item);
    }
  }

  /** Sends objects to the back, keeping their order among themselves. */
  function lower(group: readonly MoveItem[]): void {
    for (const item of [...group].sort((a, b) => b.z - a.z)) {
      item.z = --low;
      setLayer(item);
    }
  }

  function setPicked(next: Iterable<MoveItem>): void {
    const keep = new Set(next);
    for (const item of [...picked]) {
      if (keep.has(item)) continue;
      picked.delete(item);
      item.el.removeAttribute("data-move-picked");
    }
    for (const item of keep) {
      if (picked.has(item)) continue;
      picked.add(item);
      item.el.setAttribute("data-move-picked", "");
    }
  }

  // ---- Objects: found among the area's children, now and later.

  function adopt(el: HTMLElement, at?: readonly [number, number]): MoveItem {
    const [x, y] = at ?? placeOf(el);
    const item: MoveItem = {
      el,
      name: el.dataset["move"] || `object-${items.size + 1}`,
      x,
      y,
      wantX: x,
      wantY: y,
      w: el.offsetWidth,
      h: el.offsetHeight,
      ends: null,
      z: ++layer,
      sx: createSpring({ value: x, restDelta: 0.1 }),
      sy: createSpring({ value: y, restDelta: 0.1 }),
      lift: createSpring({ value: 0, restDelta: 0.002 }),
      ghost: null,
    };
    items.set(el, item);
    if (!el.hasAttribute("tabindex")) {
      el.tabIndex = 0;
      givenTo.set(el, [...(givenTo.get(el) ?? []), "tabindex"]);
    }
    if (!el.hasAttribute("role")) {
      el.setAttribute("role", "group");
      givenTo.set(el, [...(givenTo.get(el) ?? []), "role"]);
    }
    el.setAttribute("aria-roledescription", say().movable);
    setLayer(item);
    write(item);
    sizes.observe(el);
    return item;
  }

  function release(item: MoveItem): void {
    items.delete(item.el);
    picked.delete(item);
    item.ghost?.remove();
    sizes.unobserve(item.el);
  }

  function sync(): void {
    // A page that writes the area's content anew takes the probe away with it.
    if (probe.parentElement !== area) area.append(probe);
    measureArea();
    const present = new Set<HTMLElement>();
    for (const child of area.children) {
      if (child instanceof HTMLElement && child.hasAttribute("data-move") && !isClosed(child)) present.add(child);
    }
    for (const item of [...items.values()]) if (!present.has(item.el)) release(item);
    for (const el of present) if (!items.has(el)) adopt(el);
  }

  /** A point in the window, in the area's own coordinates: from its inline start, and from its top. */
  function toLocal(cx: number, cy: number): readonly [number, number] {
    const a = area.getBoundingClientRect();
    // The rectangle is in pixels of the screen, the borders and the room in the area's own.
    const borderEnd = area.offsetWidth - area.clientWidth - area.clientLeft;
    const x = sign === 1 ? (cx - a.left) / zoom - area.clientLeft : (a.right - cx) / zoom - borderEnd;
    return [x, (cy - a.top) / zoom - area.clientTop];
  }

  // ---- The room changes: objects that no longer fit come inside, nearest free place first, and go back to where they
  // were put once there is room again.

  let filled = 0;
  /** Lets a grid put its tiles into their cells. An area that only gets taller, as by one more row, changes none. */
  function fill(by: MovedBy | null): readonly MoveItem[] {
    const width = area.clientWidth;
    if (!hooks.tiles || (by === "area" && width === filled)) return [];
    filled = width;
    return hooks.tiles.fill(by);
  }

  function relayout(by: MovedBy | null): void {
    if (sessions.size || paused) return;
    const changed = [...fill(by)];
    measureArea();
    measureSizes();
    const placed: MoveItem[] = [];
    const all = [...items.values()];
    // Objects that fit where they were put keep their place; the others come in after them, so they move around them.
    const fitsWanted = (item: MoveItem): boolean =>
      item.wantX >= bounds.x0 &&
      item.wantY >= bounds.y0 &&
      item.wantX + item.w <= bounds.x1 &&
      item.wantY + item.h <= bounds.y1;
    for (const item of [...all.filter(fitsWanted), ...all.filter((i) => !fitsWanted(i))]) {
      const want = boxOf(item, item.wantX, item.wantY);
      let [dx, dy] = clampGroup([want], bounds, 0, 0);
      if ((dx || dy) && meets(item)) {
        const walls = placed.filter(meets).map((p) => boxOf(p));
        const free = nearestFree([moved(want, dx, dy)], walls, bounds, gap);
        if (free) {
          dx += free[0];
          dy += free[1];
        }
      }
      const x = want.x + dx;
      const y = want.y + dy;
      // An object still gliding to this place is left to arrive: only where it goes counts, not where it is now.
      if (Math.abs(x - item.sx.target) > 0.01 || Math.abs(y - item.sy.target) > 0.01) {
        item.x = x;
        item.y = y;
        item.sx.set(x);
        item.sy.set(y);
        write(item);
        if (by) changed.push(item);
      }
      placed.push(item);
    }
    if (changed.length && by) send(changed, by);
  }

  // ---- Motion: one loop for the area while anything moves, a drag or a spring.

  const step = (dt: number): boolean => {
    let moving = false;
    for (const session of sessions.values()) {
      if (session.state === "dragging") {
        follow(session);
        moving = true;
      } else if (session.state === "box") {
        drawBox(session);
        moving = true;
      } else if (session.state === "ready") moving = true;
    }
    for (const item of items.values()) {
      let changed = item.lift.step(dt);
      if (!dragging(item)) {
        const a = item.sx.step(dt);
        const b = item.sy.step(dt);
        if (a || b) {
          item.x = item.sx.value;
          item.y = item.sy.value;
          changed = true;
        }
      }
      if (changed || !item.lift.settled) write(item);
      if (!item.sx.settled || !item.sy.settled || !item.lift.settled) moving = true;
    }
    return moving;
  };
  let stopLoop: (() => void) | null = null;
  const run = (): void => {
    stopLoop = animate(step);
  };
  scope.onDispose(() => stopLoop?.());

  /** Sends an object toward a place with a spring, without making it the place it was put. */
  function aim(item: MoveItem, x: number, y: number, velocity: readonly [number, number] = [0, 0]): void {
    if (reduced()) {
      item.x = x;
      item.y = y;
      item.sx.set(x);
      item.sy.set(y);
      write(item);
      return;
    }
    if (Math.abs(item.sx.target - x) < 0.01 && Math.abs(item.sy.target - y) < 0.01) return;
    const parameters = readSpring(area, "snappy");
    item.sx.to(x, { velocity: velocity[0], parameters });
    item.sy.to(y, { velocity: velocity[1], parameters });
    run();
  }

  /** Sends an object to a place with a spring, from where it stands and at the speed it has; at once with reduced motion. */
  function glide(item: MoveItem, x: number, y: number, velocity: readonly [number, number] = [0, 0]): void {
    item.wantX = x;
    item.wantY = y;
    if (!reduced()) {
      item.sx.set(item.x);
      item.sy.set(item.y);
    }
    aim(item, x, y, velocity);
  }

  function lift(group: readonly MoveItem[], up: boolean): void {
    for (const item of group) {
      if (up) item.el.setAttribute("data-move-lifted", "");
      if (reduced()) {
        item.lift.set(up ? 1 : 0);
        write(item);
      } else item.lift.to(up ? 1 : 0, { parameters: readSpring(area, "snappy") });
    }
    run();
  }

  // ---- Telling: the event after a move, and words for a screen reader after a move from the keyboard or a button.

  const order = (): MoveItem[] =>
    readingOrder(
      [...items.values()].filter((i) => !i.el.hasAttribute("data-move-window")),
      restOf,
    );
  let told = "";
  /** Tells the page the order of the objects when it is another one than before; at the start it is only kept. */
  function tellOrder(quiet = false): void {
    const names = order().map((i) => i.name);
    const now = JSON.stringify(names);
    if (now === told) return;
    told = now;
    if (!quiet)
      area.dispatchEvent(new CustomEvent<OrderDetail>(ORDER_EVENT, { bubbles: true, detail: { order: names } }));
  }

  /** Tells the page where objects went: where each comes to rest, from the start and top of the room, as placeOf(). */
  function send(group: readonly MoveItem[], by: MovedBy): void {
    if (by !== "area") group = [...new Set([...group, ...fill(by)])];
    if (!group.length) return;
    const detail: MoveDetail = {
      by,
      moved: group.map((item) => {
        const rest = restOf(item);
        return { name: item.name, x: Math.round(rest.x - bounds.x0), y: Math.round(rest.y - bounds.y0) };
      }),
    };
    area.dispatchEvent(new CustomEvent<MoveDetail>(MOVE_EVENT, { bubbles: true, detail }));
    if (by !== "area") tellOrder();
  }

  // ---- Placing objects where a page or a module asks, under the rule: in every rule but overlap, an object that would
  // cover another goes to the nearest free place, around the objects that stay and those placed before it.

  function place(
    places: readonly { readonly item: MoveItem; readonly x: number; readonly y: number }[],
    by: MovedBy,
  ): void {
    measureArea();
    measureSizes();
    const moving = new Set(places.map((p) => p.item));
    const walls = [...items.values()].filter((i) => !moving.has(i) && meets(i)).map(restOf);
    const changed: MoveItem[] = [];
    for (const { item, x, y } of places) {
      if (isLocked(item)) continue;
      const box = boxOf(item, x, y);
      // A grid finds the cells by itself.
      let [dx, dy] = hooks.tiles ? [0, 0] : clampGroup([box], bounds, 0, 0);
      if (!hooks.tiles && meets(item)) {
        const free = nearestFree([moved(box, dx, dy)], walls, bounds, gap);
        if (free) {
          dx += free[0];
          dy += free[1];
        }
      }
      const to = moved(box, dx, dy);
      if (meets(item)) walls.push(to);
      if (Math.abs(to.x - item.sx.target) < 0.5 && Math.abs(to.y - item.sy.target) < 0.5) continue;
      glide(item, to.x, to.y);
      changed.push(item);
    }
    send(changed, by);
  }

  // ---- Moving by a step: the keyboard and the direction buttons. The same rules as a drag, then a short glide.

  function stepBy(group: readonly MoveItem[], dx: number, dy: number, by: MovedBy): void {
    const movable = group.filter((item) => !isLocked(item));
    if (!movable.length) {
      announcer.announce(group.length ? say().locked(nameList(group)) : say().pickFirst);
      return;
    }
    measureArea();
    measureSizes();
    // The page may have turned to right to left since it was measured last.
    dx *= sign;
    if (hooks.tiles) {
      const places = hooks.tiles.step(movable, dx, dy);
      const others = places.map((p) => p.item).filter((item) => !movable.includes(item));
      const names = nameList(movable);
      raise(movable);
      announcer.announce(others.length ? say().swapped(names, nameList(others)) : say().cantMove(names));
      place(places, by);
      return;
    }
    const boxes = movable.map(restOf);
    const others = [...items.values()].filter((i) => !movable.includes(i) && meets(i));
    const walls = others.map(restOf);
    const mode = rule(movable[0]);
    let ox: number;
    let oy: number;
    const pushed: MoveItem[] = [];
    if (mode === "block") [ox, oy] = slide(boxes, walls, bounds, dx, dy, gap);
    else if (mode === "push") {
      const result = push(boxes, walls, others.map(isLocked), bounds, dx, dy, gap);
      ox = result.dx;
      oy = result.dy;
      result.others.forEach((box, index) => {
        const other = others[index];
        const was = walls[index];
        if (!other || !was || (Math.abs(box.x - was.x) < 0.5 && Math.abs(box.y - was.y) < 0.5)) return;
        glide(other, box.x, box.y);
        pushed.push(other);
      });
    } else [ox, oy] = clampGroup(boxes, bounds, dx, dy);
    if (mode === "settle" || mode === "swap") {
      const free = nearestFree(
        boxes.map((b) => moved(b, ox, oy)),
        walls,
        bounds,
        gap,
      );
      if (free) {
        ox += free[0];
        oy += free[1];
      } else [ox, oy] = [0, 0];
    }
    if (Math.abs(ox) < 0.5 && Math.abs(oy) < 0.5) {
      announcer.announce(say().cantMove(nameList(movable)));
      return;
    }
    raise(movable);
    for (const item of movable) glide(item, item.sx.target + ox, item.sy.target + oy);
    const first = movable[0];
    if (first) {
      const words = say();
      const where = words.movedTo(
        nameList(movable),
        Math.round(first.wantX - bounds.x0),
        Math.round(first.wantY - bounds.y0),
      );
      announcer.announce(pushed.length ? `${where} ${words.pushed(nameList(pushed))}` : where);
    }
    send([...movable, ...pushed], by);
  }

  // ---- Dragging.

  function begin(session: Session): void {
    const item = session.item;
    if (!item) return;
    const others = new Set([...sessions.values()].flatMap((s) => (s === session ? [] : s.group)));
    if (!picked.has(item)) {
      const busy = [...picked].filter((p) => others.has(p));
      setPicked([...busy, item]);
    }
    // The object under the pointer comes first: snapping lines it up.
    const group = [item, ...[...picked].filter((p) => p !== item && !isLocked(p) && !others.has(p))];
    measureArea();
    hooks.starting?.(group, ...toLocal(session.startX, session.startY));
    measureSizes();
    session.group = group;
    session.from = new Map(group.map((g) => [g, [g.x, g.y] as const]));
    session.others = [...items.values()].filter((i) => !session.from.has(i) && meets(i));
    session.othersFrom = session.others.map(restOf);
    session.offset = [0, 0];
    session.state = "dragging";
    const [px, py] = toLocal(session.startX, session.startY);
    session.grab = new Map(group.map((g) => [g.el, [px - g.x, py - g.y] as const]));
    for (const g of group) {
      g.sx.set(g.x);
      g.sy.set(g.y);
    }
    raise(group);
    lift(group, true);
    area.setAttribute("data-move-dragging", "");
    area.ownerDocument.getSelection()?.removeAllRanges();
    run();
  }

  /** Where the pointer asks the group to be, from where it began, in the area's own direction. */
  function asked(session: Session): readonly [number, number] {
    return [((session.lastX - session.startX) * sign) / zoom, (session.lastY - session.startY) / zoom];
  }

  /** Where an object of a drag stood before it, here or in the area it came from. */
  function homeOf(session: Session, item: MoveItem): { area: HTMLElement; x: number; y: number } {
    const place = session.origin?.places.get(item.el);
    if (session.origin && place) return { area: session.origin.area, x: place[0], y: place[1] };
    const [x, y] = session.home?.get(item) ?? session.from.get(item) ?? [item.x, item.y];
    return { area, x, y };
  }

  function dragOf(session: Session): Drag {
    const [x, y] = toLocal(session.lastX, session.lastY);
    return {
      id: session.id,
      area: self,
      group: session.group,
      clientX: session.lastX,
      clientY: session.lastY,
      x,
      y,
      copy: session.copy,
      startOf: (item) => {
        const index = session.others.indexOf(item);
        return (rule(session.item) === "push" ? session.othersFrom[index] : undefined) ?? restOf(item);
      },
      homeOf: (item) => homeOf(session, item),
      origin: session.origin?.area ?? null,
    };
  }

  /** Objects another drag holds can't be pushed. */
  function heldElsewhere(session: Session, item: MoveItem): boolean {
    return [...sessions.values()].some((s) => s !== session && s.state === "dragging" && s.from.has(item));
  }

  function follow(session: Session): void {
    const aimed = hooks.aim?.(dragOf(session)) ?? null;
    if (aimed && "into" in aimed && aimed.into !== self) {
      handOver(session, aimed.into);
      return;
    }
    session.target = aimed && "target" in aimed ? aimed.target : null;
    let [dx, dy] = asked(session);
    const start = session.group.map((g) => {
      const [x, y] = session.from.get(g) ?? [g.x, g.y];
      return boxOf(g, x, y);
    });
    const mode = rule(session.item);
    if (session.target) {
      // Over a target the rule rests: the objects follow the pointer onto it, and neighbors a push moved go back.
      followFree(session, start, dx, dy);
      return;
    }
    const walls = session.others.map(
      (i, index) => (mode === "push" ? session.othersFrom[index] : undefined) ?? boxOf(i),
    );
    const snap = session.free ? null : hooks.snap;
    let guides: readonly Guide[] = [];
    if (snap) {
      // Lines come from every other object, also those that float over the rest.
      const near = [...items.values()].filter((i) => !session.from.has(i)).map((i) => boxOf(i));
      const snapped = snap.move(start, near, dx, dy);
      dx = snapped.dx;
      dy = snapped.dy;
      guides = snapped.guides;
    }
    let ox: number;
    let oy: number;
    if (mode === "block") {
      // Step by step from where the group is, so it slides along a wall and never jumps through one.
      const now = start.map((b) => moved(b, session.offset[0], session.offset[1]));
      const [sx, sy] = slide(now, walls, bounds, dx - session.offset[0], dy - session.offset[1], gap);
      ox = session.offset[0] + sx;
      oy = session.offset[1] + sy;
    } else if (mode === "push") {
      // From where everything stood at the start: neighbors come back when the pointer goes back.
      const fixed = session.others.map((i) => isLocked(i) || heldElsewhere(session, i));
      const result = push(start, walls, fixed, bounds, dx, dy, gap);
      ox = result.dx;
      oy = result.dy;
      result.others.forEach((box, index) => {
        const other = session.others[index];
        if (other && !fixed[index]) aim(other, box.x, box.y);
      });
    } else [ox, oy] = clampGroup(start, bounds, dx, dy);
    session.offset = [ox, oy];
    session.group.forEach((g, index) => {
      const b = start[index];
      if (!b) return;
      g.x = b.x + ox;
      g.y = b.y + oy;
      g.sx.set(g.x);
      g.sy.set(g.y);
      write(g);
    });
    // A snap that the rule didn't let happen shows no line.
    snap?.show(guides.filter((g) => (g.axis === "x" ? Math.abs(ox - dx) < 0.5 : Math.abs(oy - dy) < 0.5)));
    const target = mode === "swap" ? swapTarget(session) : null;
    if (target !== session.swap) {
      if (session.swap) unmarkSwap(session.swap);
      target?.el.setAttribute("data-move-swap", "");
      session.swap = target;
    }
    if (target) showSwap(session, target);
    else if (mode === "settle" || mode === "swap") {
      session.room = nearestFree(
        session.group.map((g) => boxOf(g)),
        walls,
        bounds,
        gap,
      );
      showGhosts(session);
    } else hideGhosts(session.group);
    hooks.moving?.(dragOf(session));
  }

  function followFree(session: Session, start: readonly Box[], dx: number, dy: number): void {
    const [ox, oy] = clampGroup(start, bounds, dx, dy);
    // Block starts again from where the drag began, along its walls, once the pointer leaves the target.
    session.offset = [0, 0];
    session.group.forEach((g, index) => {
      const b = start[index];
      if (!b) return;
      g.x = b.x + ox;
      g.y = b.y + oy;
      g.sx.set(g.x);
      g.sy.set(g.y);
      write(g);
    });
    if (rule(session.item) === "push") {
      session.others.forEach((other, index) => {
        const was = session.othersFrom[index];
        if (was && !isLocked(other) && !heldElsewhere(session, other)) aim(other, was.x, was.y);
      });
    }
    if (session.swap) unmarkSwap(session.swap);
    session.swap = null;
    session.room = null;
    hideGhosts(session.group);
    hooks.snap?.hide();
  }

  // ---- From one area to another: the drag goes on in the other area, the pointer holding each object where it held it.

  function handOver(session: Session, dest: MoveArea, letGo = false): void {
    if (rule(session.item) === "push") {
      session.others.forEach((other, index) => {
        const was = session.othersFrom[index];
        if (was) aim(other, was.x, was.y);
      });
    }
    const drag = dragOf(session);
    clearTimeout(session.timer);
    hideGhosts(session.group);
    if (session.swap) unmarkSwap(session.swap);
    hooks.snap?.hide();
    hooks.ended?.(drag);
    sessions.delete(session.id);
    if (![...sessions.values()].some((s) => s.state === "dragging")) area.removeAttribute("data-move-dragging");
    const origin: Origin = session.origin ?? {
      area,
      places: new Map(session.group.map((g) => [g.el, homeOf(session, g)] as const).map(([el, h]) => [el, [h.x, h.y]])),
    };
    const els = session.group.map((g) => g.el);
    for (const g of session.group) release(g);
    dest.receive({
      id: session.id,
      kind: session.kind,
      els,
      grab: session.grab,
      clientX: session.lastX,
      clientY: session.lastY,
      copy: session.copy,
      free: session.free,
      samples: session.samples,
      origin,
      letGo,
    });
  }

  function receive(incoming: Incoming): void {
    measureArea();
    const [px, py] = toLocal(incoming.clientX, incoming.clientY);
    const group: MoveItem[] = [];
    for (const el of incoming.els) {
      moveAreaOf(areaAround(el.parentElement))?.forget(el);
      const [gx, gy] = incoming.grab.get(el) ?? [0, 0];
      const x = px - gx;
      const y = py - gy;
      el.style.setProperty("--ab-move-x", `${x}px`);
      el.style.setProperty("--ab-move-y", `${y}px`);
      area.append(el);
      const item = items.get(el) ?? adopt(el, [x, y]);
      item.lift.set(1);
      el.setAttribute("data-move-lifted", "");
      write(item);
      group.push(item);
    }
    measureSizes();
    setPicked(group);
    const home = incoming.origin.area === area;
    const lead = group[0] ?? null;
    const session: Session = {
      id: incoming.id,
      kind: incoming.kind,
      item: lead,
      canDrag: true,
      hold: false,
      additive: false,
      state: "dragging",
      startX: incoming.clientX,
      startY: incoming.clientY,
      lastX: incoming.clientX,
      lastY: incoming.clientY,
      free: incoming.free,
      samples: incoming.samples,
      timer: undefined,
      group,
      from: new Map(group.map((g) => [g, [g.x, g.y] as const])),
      others: [...items.values()].filter((i) => !group.includes(i) && meets(i)),
      othersFrom: [],
      offset: [0, 0],
      room: null,
      swap: null,
      before: new Set(),
      box: null,
      copy: incoming.copy,
      grab: new Map(incoming.grab),
      origin: home ? null : incoming.origin,
      home: home
        ? new Map(
            group.flatMap((g) => {
              const place = incoming.origin.places.get(g.el);
              return place ? [[g, place] as const] : [];
            }),
          )
        : null,
      target: null,
    };
    session.othersFrom = session.others.map(restOf);
    sessions.set(session.id, session);
    raise(group);
    area.setAttribute("data-move-dragging", "");
    if (incoming.letGo) {
      letGo(session);
      return;
    }
    // The pointer stays with the objects: the element under it moved, so it is held again here.
    try {
      lead?.el.setPointerCapture(incoming.id);
    } catch {
      // The pointer may have been let go in the meantime; its pointerup ends the drag.
    }
    run();
  }

  /** Sends objects of a drag back to the area it came from, to where they stood. */
  function goHome(session: Session): void {
    const origin = session.origin;
    const back = origin ? moveAreaOf(origin.area) : null;
    for (const g of session.group) {
      const place = origin?.places.get(g.el);
      if (back && place) back.take(g.el, place[0], place[1]);
    }
  }

  function take(el: HTMLElement, x: number, y: number): MoveItem | null {
    if (items.has(el)) {
      const item = items.get(el) ?? null;
      if (item) glide(item, x, y);
      return item;
    }
    measureArea();
    let from: readonly [number, number] = [x, y];
    if (el.isConnected) {
      const r = el.getBoundingClientRect();
      const [lx, ly] = toLocal(sign === 1 ? r.left : r.right, r.top);
      from = [lx, ly];
    }
    moveAreaOf(areaAround(el.parentElement))?.forget(el);
    el.removeAttribute("data-move-picked");
    el.removeAttribute("data-move-lifted");
    el.style.setProperty("--ab-move-x", `${from[0]}px`);
    el.style.setProperty("--ab-move-y", `${from[1]}px`);
    area.append(el);
    const item = adopt(el, from);
    raise([item]);
    glide(item, x, y);
    return item;
  }

  /** In the swap rule: the object of about the same size that the dragged one covers most, if it covers enough. */
  function swapTarget(session: Session): MoveItem | null {
    const item = session.item;
    if (!item || session.group.length !== 1) return null;
    const box = boxOf(item);
    let best: MoveItem | null = null;
    let most = 0;
    for (const other of session.others) {
      if (isLocked(other) || heldElsewhere(session, other)) continue;
      const near = (a: number, b: number): boolean => Math.max(a, b) <= Math.min(a, b) * SWAP_SIZE;
      // In a grid the others make room, so a wide tile and a small one change places too.
      if (!hooks.tiles && (!near(other.w, item.w) || !near(other.h, item.h))) continue;
      const cover = overlapArea(box, restOf(other));
      if (cover > most && cover >= SWAP_COVER * Math.min(other.w * other.h, item.w * item.h)) {
        most = cover;
        best = other;
      }
    }
    return best;
  }

  /**
   * The sign for Swap: a dashed outline over the object it would change places with, above the dragged one so it shows,
   * and an outline at the place the dragged one came from, where the other will go.
   */
  function showSwap(session: Session, target: MoveItem): void {
    const item = session.item;
    const from = item ? session.from.get(item) : undefined;
    if (!item || !from) return;
    const mark = ghostOf(target);
    mark.setAttribute("data-move-swap-mark", "");
    const rest = restOf(target);
    mark.style.setProperty("--ab-move-x", `${rest.x}px`);
    mark.style.setProperty("--ab-move-y", `${rest.y}px`);
    mark.style.inlineSize = `${rest.w}px`;
    mark.style.blockSize = `${rest.h}px`;
    mark.style.borderRadius = getComputedStyle(target.el).borderRadius;
    const ghost = ghostOf(item);
    ghost.removeAttribute("data-move-no-room");
    ghost.style.setProperty("--ab-move-x", `${from[0]}px`);
    ghost.style.setProperty("--ab-move-y", `${from[1]}px`);
    // In a grid the other gets a new size by its cells, so there the outline shows the cell that becomes free.
    const { w, h } = hooks.tiles ? item : target;
    ghost.style.inlineSize = `${w}px`;
    ghost.style.blockSize = `${h}px`;
    ghost.style.borderRadius = getComputedStyle(target.el).borderRadius;
  }

  function ghostOf(item: MoveItem): HTMLElement {
    if (!item.ghost) {
      item.ghost = part(area, "div", "move-ghost");
      item.ghost.setAttribute("aria-hidden", "true");
      area.append(item.ghost);
    }
    return item.ghost;
  }

  function showGhosts(session: Session): void {
    // With no free place, the outline goes around the object itself, in the error color and dashed, and it will go back.
    const room = session.room;
    for (const g of session.group) {
      const ghost = ghostOf(g);
      ghost.toggleAttribute("data-move-no-room", !room);
      ghost.style.setProperty("--ab-move-x", `${g.x + (room?.[0] ?? 0)}px`);
      ghost.style.setProperty("--ab-move-y", `${g.y + (room?.[1] ?? 0)}px`);
      ghost.style.inlineSize = `${g.w}px`;
      ghost.style.blockSize = `${g.h}px`;
      ghost.style.borderRadius = getComputedStyle(g.el).borderRadius;
    }
  }

  function unmarkSwap(target: MoveItem): void {
    target.el.removeAttribute("data-move-swap");
    target.ghost?.remove();
    target.ghost = null;
  }

  function hideGhosts(group: readonly MoveItem[]): void {
    for (const g of group) {
      g.ghost?.remove();
      g.ghost = null;
    }
  }

  /**
   * Ends a drag where the pointer is now. A quick hand, or a slow device, lets go before the next frame: the objects
   * first catch up with the last move, also into another area.
   */
  function letGo(session: Session): void {
    const aimed = hooks.aim?.(dragOf(session)) ?? null;
    if (aimed && "into" in aimed && aimed.into !== self) {
      handOver(session, aimed.into, true);
      return;
    }
    follow(session);
    drop(session);
  }

  function drop(session: Session): void {
    const drag = dragOf(session);
    if (session.target) {
      const result = hooks.drop?.(drag, session.target) ?? "back";
      if (result === "taken") end(session);
      else putBack(session);
      return;
    }
    const now = performance.now();
    const [vx, vy] = velocityOf(session.samples, now);
    const velocity = [(vx * sign) / zoom, vy / zoom] as const;
    const mode = rule(session.item);
    const also: MoveItem[] = [];
    const target = session.swap;
    const item = session.item;
    const itemFrom = item ? session.from.get(item) : undefined;
    if (target && item && itemFrom) {
      // The two change places; one that then covers a neighbor goes to the nearest free place.
      const to = restOf(target);
      const pairs = [
        { item, x: to.x, y: to.y, v: velocity },
        { item: target, x: itemFrom[0], y: itemFrom[1], v: [0, 0] as const },
      ];
      const placed: Box[] = [];
      for (const pair of pairs) {
        const walls = [...[...items.values()].filter((i) => i !== item && i !== target).map(restOf), ...placed];
        const box = boxOf(pair.item, pair.x, pair.y);
        const free = (hooks.tiles ? null : nearestFree([box], walls, bounds, gap)) ?? [0, 0];
        const at = moved(box, free[0], free[1]);
        placed.push(at);
        glide(pair.item, at.x, at.y, pair.v);
      }
      also.push(target);
      announcer.announce(say().swapped(labelOf(item), labelOf(target)));
    } else if (mode === "settle" || mode === "swap") {
      const room = session.room ?? null;
      for (const g of session.group) {
        const from = session.from.get(g);
        if (room) glide(g, g.x + room[0], g.y + room[1], velocity);
        else if (from) glide(g, from[0], from[1], velocity);
      }
      if (!room) announcer.announce(say().noRoom);
    } else {
      for (const g of session.group) {
        g.wantX = g.x;
        g.wantY = g.y;
      }
      if (mode === "push") {
        session.others.forEach((other, index) => {
          const was = session.othersFrom[index];
          if (!was) return;
          if (Math.abs(other.sx.target - was.x) < 0.5 && Math.abs(other.sy.target - was.y) < 0.5) return;
          other.wantX = other.sx.target;
          other.wantY = other.sy.target;
          also.push(other);
        });
      }
    }
    hooks.landed?.(drag);
    end(session);
    if (session.origin && !(hooks.arrive?.(drag) ?? true)) {
      goHome(session);
      return;
    }
    const changed = session.origin
      ? session.group
      : session.group.filter((g) => {
          const from = homeOf(session, g);
          return Math.abs(from.x - g.wantX) > 0.5 || Math.abs(from.y - g.wantY) > 0.5;
        });
    if (changed.length || also.length) send([...changed, ...also], "pointer");
  }

  function putBack(session: Session): void {
    if (session.origin) goHome(session);
    else {
      for (const g of session.group) {
        const from = homeOf(session, g);
        glide(g, from.x, from.y);
      }
    }
    // Pushed neighbors go back too.
    session.others.forEach((other, index) => {
      const was = session.othersFrom[index];
      if (was && rule(session.item) === "push") aim(other, was.x, was.y);
    });
    end(session);
  }

  function end(session: Session): void {
    clearTimeout(session.timer);
    if (session.state === "dragging") hooks.ended?.(dragOf(session));
    session.box?.remove();
    hideGhosts(session.group);
    if (session.swap) unmarkSwap(session.swap);
    hooks.snap?.hide();
    if (session.state === "dragging" || session.state === "ready") {
      lift(session.state === "dragging" ? session.group : session.item ? [session.item] : [], false);
    }
    if (session.state === "dragging") {
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);
    }
    sessions.delete(session.id);
    if (![...sessions.values()].some((s) => s.state === "dragging")) area.removeAttribute("data-move-dragging");
    const target = session.item?.el ?? area;
    if (target.hasPointerCapture(session.id)) target.releasePointerCapture(session.id);
  }

  function cancelAll(): void {
    for (const session of [...sessions.values()]) {
      if (session.state === "dragging") putBack(session);
      else {
        if (session.state === "box") setPicked(session.before);
        end(session);
      }
    }
  }

  // ---- The box that picks several, drawn on the empty area.

  function drawBox(session: Session): void {
    const [x0, y0] = toLocal(session.startX, session.startY);
    const [x1, y1] = toLocal(session.lastX, session.lastY);
    const box: Box = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    if (!session.box) {
      session.box = part(area, "div", "move-box");
      session.box.setAttribute("aria-hidden", "true");
      area.append(session.box);
    }
    session.box.style.setProperty("--ab-move-x", `${box.x}px`);
    session.box.style.setProperty("--ab-move-y", `${box.y}px`);
    session.box.style.inlineSize = `${box.w}px`;
    session.box.style.blockSize = `${box.h}px`;
    const inside = [...items.values()].filter((i) => overlapArea(box, boxOf(i)) > 0);
    setPicked(session.additive ? [...session.before, ...inside] : inside);
  }

  // ---- Pointers.

  function itemOf(target: EventTarget | null): MoveItem | null {
    let el = target instanceof Element ? target : null;
    while (el && el !== area) {
      if (el instanceof HTMLElement) {
        const item = items.get(el);
        if (item) return item;
        // Inside an area of its own: its objects are not ours.
        if (areas.has(el)) return null;
      }
      el = el.parentElement;
    }
    return null;
  }

  /** Whether a part of an object is one the page lets people drag, with draggable="true", as a row in a list they sort. */
  function dragsItself(target: Element | null, item: MoveItem | null): boolean {
    const part = target?.closest('[draggable="true"]');
    return Boolean(part && part !== item?.el && area.contains(part));
  }

  /** A press that didn't become a drag: a click, or a finger that rested and let go. */
  function tap(session: Session): void {
    if (session.state === "ready" && hooks.held?.(session.item, { x: session.lastX, y: session.lastY })) return;
    const item = session.item;
    if (item) {
      if (session.additive) {
        const next = new Set(picked);
        if (next.has(item)) next.delete(item);
        else next.add(item);
        setPicked(next);
      } else setPicked([item]);
    } else if (!session.additive) setPicked([]);
  }

  scope.listen(area, "pointerdown", (event) => {
    const e = event as PointerEvent;
    if (e.button !== 0) {
      // A right click or another button in the middle of a drag ends it, and everything goes back.
      if (sessions.size) cancelAll();
      return;
    }
    if (sessions.has(e.pointerId)) return;
    const kind: PointerKind = e.pointerType === "touch" || e.pointerType === "pen" ? e.pointerType : "mouse";
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest(NOT_MINE)) return;
    const inner = areaAround(target);
    if (inner && inner !== area) {
      // An area inside one of ours has its own objects; the object that holds it comes to the front.
      const holder = [...items.values()].find((i) => i.el.contains(inner));
      if (holder) raise([holder]);
      return;
    }
    const item = itemOf(target);
    if (item) {
      raise([item]);
      const own = target?.closest(OWN_CLICKS);
      if ((own && item.el.contains(own)) || dragsItself(target, item)) return;
    } else if (target !== area) return;
    const handle = item?.el.querySelector("[data-move-handle]");
    const onHandle = Boolean(handle && target && handle.contains(target));
    const canDrag = item ? !isLocked(item) && (!handle || onHandle) : true;
    const session: Session = {
      id: e.pointerId,
      kind,
      item,
      canDrag,
      // A finger needs a moment of rest before it drags, so a swipe still scrolls the page; on a handle it drags at once.
      hold: kind === "touch" && !onHandle,
      additive: e.ctrlKey || e.metaKey || e.shiftKey,
      state: "pending",
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      free: false,
      samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
      timer: undefined,
      group: [],
      from: new Map(),
      others: [],
      othersFrom: [],
      offset: [0, 0],
      room: null,
      swap: null,
      before: new Set(picked),
      box: null,
      copy: e.ctrlKey || e.altKey,
      grab: new Map(),
      origin: null,
      home: null,
      target: null,
    };
    sessions.set(e.pointerId, session);
    if (session.hold) {
      // After the rest it is ready: moving drags it (or draws a box), letting go opens its menu, where there is one.
      session.timer = setTimeout(() => {
        if (session.state !== "pending") return;
        session.state = "ready";
        if (item && canDrag) lift([item], true);
        run();
      }, HOLD);
    }
    if (kind !== "touch") (item?.el ?? area).setPointerCapture(e.pointerId);
  });

  // Shift, Ctrl or Cmd with a click picks more; it doesn't select the text of the page as well.
  scope.listen(area, "mousedown", (event) => {
    const e = event as MouseEvent;
    const target = e.target instanceof Element ? e.target : null;
    if (!(e.shiftKey || e.ctrlKey || e.metaKey) || target?.closest(OWN_CLICKS)) return;
    if (target === area || itemOf(target)) e.preventDefault();
  });

  scope.listen(area, "pointermove", (event) => {
    const e = event as PointerEvent;
    const session = sessions.get(e.pointerId);
    if (!session) return;
    session.lastX = e.clientX;
    session.lastY = e.clientY;
    session.free = e.ctrlKey || e.metaKey;
    session.copy = e.ctrlKey || e.altKey;
    session.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (session.samples.length > 20) session.samples.shift();
    if (session.state !== "pending" && session.state !== "ready") return;
    const far = Math.hypot(e.clientX - session.startX, e.clientY - session.startY) > THRESHOLD[session.kind];
    if (!far) return;
    if ((session.hold && session.state === "pending") || !session.canDrag) {
      // A finger that moved before its rest scrolls the page; a press that can't drag is not a click either.
      end(session);
      return;
    }
    if (session.item) begin(session);
    else {
      session.state = "box";
      run();
    }
  });

  scope.listen(area, "pointerup", (event) => {
    const e = event as PointerEvent;
    const session = sessions.get(e.pointerId);
    if (!session) return;
    if (session.state === "dragging") letGo(session);
    else if (session.state === "box") {
      drawBox(session);
      end(session);
    } else {
      const state = session.state;
      end(session);
      session.state = state;
      tap(session);
    }
  });

  const cancel = (event: Event): void => {
    const session = sessions.get((event as PointerEvent).pointerId);
    if (!session) return;
    if (session.state === "dragging") putBack(session);
    else {
      if (session.state === "box") setPicked(session.before);
      end(session);
    }
  };
  scope.listen(area, "pointercancel", cancel);
  scope.listen(area, "lostpointercapture", (event) => {
    const id = (event as PointerEvent).pointerId;
    const session = sessions.get(id);
    // An object that came from another area is held again here: the capture it lost on the way is not an end.
    if (session?.state !== "dragging" || session.item?.el.hasPointerCapture(id)) return;
    cancel(event);
  });

  // While a finger drags or draws a box, the page doesn't scroll and no long-press menu opens.
  scope.listen(
    area,
    "touchmove",
    (event) => {
      if ([...sessions.values()].some((s) => s.state === "dragging" || s.state === "box")) event.preventDefault();
    },
    { passive: false },
  );
  scope.listen(area, "contextmenu", (event) => {
    if ([...sessions.values()].some((s) => s.state !== "pending")) event.preventDefault();
  });
  // The browser drags no picture and no link away from an object that moves. What the area doesn't move itself keeps the
  // browser's own drag: a part with draggable="true", and everything below the title bar of a window.
  scope.listen(area, "dragstart", (event) => {
    const node = event.target as Node | null;
    const target = node instanceof Element ? node : (node?.parentElement ?? null);
    // An area inside this one decides for its own objects.
    if (areaAround(target) !== area) return;
    const item = itemOf(target);
    const handle = item?.el.querySelector("[data-move-handle]");
    if (dragsItself(target, item) || (handle && !handle.contains(target))) return;
    event.preventDefault();
  });
  // A drag ends without a click on what it was dropped on.
  scope.listen(
    area,
    "click",
    (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );

  // ---- Keys: on an object, the arrows move it and Space picks it; Ctrl or Cmd with A picks all; Escape puts a drag
  // back, or clears the picks. Alt with an arrow is ./resize.ts's.

  scope.listen(area, "keydown", (event) => {
    const e = event as KeyboardEvent;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "a") {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(OWN_CLICKS) || areaAround(target) !== area) return;
      e.preventDefault();
      setPicked(items.values());
      announcer.announce(say().allPicked(items.size));
      return;
    }
    const item = e.target instanceof HTMLElement ? items.get(e.target) : undefined;
    if (!item || e.altKey) return;
    const arrows: Record<string, readonly [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[e.key];
    if (arrow) {
      e.preventDefault();
      const size = e.shiftKey ? KEY_STEP_LONG : KEY_STEP;
      const group = picked.has(item) ? [...picked] : [item];
      stepBy(group, arrow[0] * size, arrow[1] * size, "keyboard");
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        const next = new Set(picked);
        if (next.has(item)) next.delete(item);
        else next.add(item);
        setPicked(next);
        announcer.announce(
          next.has(item) ? say().pickedToo(labelOf(item), next.size) : say().unpicked(labelOf(item), next.size),
        );
      } else {
        setPicked([item]);
        announcer.announce(say().picked(labelOf(item)));
      }
    }
  });

  // Ctrl, Cmd or Alt pressed or let go while the pointer rests: snapping and copying follow.
  const modifiers = (event: Event): void => {
    const e = event as KeyboardEvent;
    for (const session of sessions.values()) {
      if (session.state !== "dragging") continue;
      session.free = e.ctrlKey || e.metaKey;
      session.copy = e.ctrlKey || e.altKey;
      // Alt alone would move the focus to the browser's menu.
      if (e.key === "Alt") e.preventDefault();
    }
  };
  scope.listen(area.ownerDocument, "keyup", modifiers);

  scope.listen(area.ownerDocument, "keydown", (event) => {
    const e = event as KeyboardEvent;
    modifiers(event);
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (sessions.size) {
      e.preventDefault();
      cancelAll();
      return;
    }
    const focus = area.ownerDocument.activeElement;
    if (picked.size && (focus === area.ownerDocument.body || (focus && area.contains(focus)))) setPicked([]);
  });

  // ---- The direction buttons: single clicks or taps move the picked objects, for people who can't drag.

  scope.listen(area.ownerDocument, "click", (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-move-by]") : null;
    if (!button || !area.id || button.dataset["moveFor"] !== area.id) return;
    const directions: Record<string, readonly [number, number]> = {
      left: [-1, 0],
      right: [1, 0],
      up: [0, -1],
      down: [0, 1],
    };
    const direction = directions[button.dataset["moveBy"] ?? ""];
    if (!direction) return;
    const size = Number.parseFloat(button.dataset["moveStep"] ?? "") || BUTTON_STEP;
    stepBy([...picked], direction[0] * size, direction[1] * size, "button");
  });

  // ---- Changes around it: objects that come or go, the rule, the direction, the sizes.

  const sizes = scope.track(
    new ResizeObserver(() => {
      relayout("area");
    }),
  );
  sizes.observe(area);
  scope
    .track(
      new MutationObserver((records) => {
        if (records.some((r) => r.type === "childList")) {
          sync();
          relayout(null);
        }
        if (records.some((r) => r.type === "attributes")) relayout(null);
      }),
    )
    .observe(area, {
      childList: true,
      attributes: true,
      attributeFilter: ["dir", "data-move-overlap", "data-move-gap", "data-move-columns", "data-move-row"],
    });

  scope.onDispose(() => {
    cancelAll();
    for (const item of items.values()) {
      release(item);
      // Unmounted, an object is an ordinary element again; it keeps its place, for when the area comes back.
      const el = item.el;
      for (const name of ["aria-roledescription", "data-move-picked", "data-move-lifted", ...(givenTo.get(el) ?? [])])
        el.removeAttribute(name);
      givenTo.delete(el);
      el.style.removeProperty("z-index");
      el.style.removeProperty("--ab-private-move-lift");
    }
    area.removeAttribute("data-move-dragging");
  });

  sync();
  tellOrder(true);

  const self: MoveArea = {
    el: area,
    hooks,
    items: () => [...items.values()],
    picked: () => [...picked],
    pick: (next) => {
      setPicked(next);
    },
    itemOf,
    rule,
    meets,
    measure: () => {
      measureArea();
      return { bounds, gap, sign, zoom };
    },
    room: () => ({ bounds, gap, sign, zoom }),
    measureSizes,
    isLocked,
    restOf,
    dragging,
    raise,
    lower,
    place,
    order,
    arranged(order, by) {
      hooks.tiles?.fill(by, order);
      tellOrder();
    },
    lengthOf,
    glide,
    write,
    lift,
    announce: (text) => {
      announcer.announce(text);
    },
    pause: () => {
      paused++;
      let done = false;
      return () => {
        if (done) return;
        done = true;
        paused--;
      };
    },
    toLocal: (cx, cy) => {
      measureArea();
      return toLocal(cx, cy);
    },
    take,
    forget: (el) => {
      const item = items.get(el);
      if (!item) return;
      for (const session of [...sessions.values()]) if (session.group.includes(item)) end(session);
      release(item);
    },
    layer: (item, z) => {
      item.z = z;
      layer = Math.max(layer, z);
      low = Math.min(low, z);
      setLayer(item);
    },
    outline: (item, box, room = true) => {
      if (!box) {
        hideGhosts([item]);
        return;
      }
      const ghost = ghostOf(item);
      ghost.toggleAttribute("data-move-no-room", !room);
      ghost.style.setProperty("--ab-move-x", `${box.x}px`);
      ghost.style.setProperty("--ab-move-y", `${box.y}px`);
      ghost.style.inlineSize = `${box.w}px`;
      ghost.style.blockSize = `${box.h}px`;
      ghost.style.borderRadius = getComputedStyle(item.el).borderRadius;
    },
    changed: (what, changedItems, window) => {
      const detail: ChangeDetail = { what, objects: changedItems.map((i) => i.name), ...(window ? { window } : {}) };
      area.dispatchEvent(new CustomEvent<ChangeDetail>(CHANGE_EVENT, { bubbles: true, detail }));
    },
    receive,
  };
  return self;
}
