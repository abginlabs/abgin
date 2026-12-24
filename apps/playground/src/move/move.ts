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
// data-move-gap is the smallest gap between objects; objects always stay inside the area. An object has data-move with
// its name, and its place in --ab-move-x and --ab-move-y, so it stands there before any script runs. With a
// data-move-handle inside, only that part drags it. data-move-locked keeps it where it is (and makes it a wall for
// every rule but overlap); data-move-top keeps it above the others.
//
// A click picks an object, Ctrl, Cmd or Shift adds or removes one, a box drawn on the empty area picks several, Ctrl or
// Cmd with A picks all, and Escape or a click on the empty area clears the picks. Picked objects move together. Tab
// reaches an object; the arrow keys move it (Shift for longer steps), Space picks it, and buttons with
// data-move-by="left|right|up|down" and data-move-for="<area id>" move the picked objects with single clicks or taps.
// After each move the area sends abgin:move with the names and places of the objects that moved.
//
// This is the part every page needs. The others load on their own and mount on the same area: ./resize.ts (pulling
// sides and corners), ./snap.ts (snapping to edges and steps), ./menu.ts (right click and long press) and ./arrange.ts
// (front, back, lock, align, space, tidy). They reach the area through moveAreaOf().
//
// This lives in the playground while it is tried; it is written to become packages/move later.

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
import { clampGroup, moved, nearestFree, overlapArea, push, slide, type Bounds, type Box } from "./geometry.ts";

/** Sent by the area after a move ends, with the objects that moved. */
export const MOVE_EVENT = "abgin:move";

export type Overlap = "overlap" | "block" | "settle" | "push" | "swap";
export type MovedBy = "pointer" | "keyboard" | "button" | "area" | "menu";

export interface MoveDetail {
  readonly moved: readonly { readonly name: string; readonly x: number; readonly y: number }[];
  readonly by: MovedBy;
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
const NOT_MINE = ".move-ghost, .move-box, .move-probe, .move-guide, [data-move-grip]";
/** Layers start here; an object with data-move-top stays this many layers higher. */
const TOP = 100000;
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

/** What the other modules may hook into. */
export interface MoveHooks {
  snap: Snapper | null;
  /** A finger held an object, or the empty area, and let go without moving: true if a menu opened for it. */
  held: ((item: MoveItem | null, at: { readonly x: number; readonly y: number }) => boolean) | null;
}

export interface Room {
  readonly bounds: Bounds;
  readonly gap: number;
  readonly sign: 1 | -1;
}

/** One area, for the other modules and for pages. */
export interface MoveArea {
  readonly el: HTMLElement;
  readonly hooks: MoveHooks;
  items(): readonly MoveItem[];
  picked(): readonly MoveItem[];
  pick(items: Iterable<MoveItem>): void;
  itemOf(target: EventTarget | null): MoveItem | null;
  rule(): Overlap;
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
  /** Sends an object to a place with a spring, or at once with reduced motion. */
  glide(item: MoveItem, x: number, y: number, velocity?: readonly [number, number]): void;
  /** Writes where an object stands, and how far it is lifted, now. */
  write(item: MoveItem): void;
  lift(items: readonly MoveItem[], up: boolean): void;
  announce(text: string): void;
  /** Keeps the area from moving objects by itself, while another module changes one; call the result to let go. */
  pause(): () => void;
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
}

const RULES: readonly Overlap[] = ["overlap", "block", "settle", "push", "swap"];
const isOverlap = (value: string | null): value is Overlap => RULES.includes(value as Overlap);

export const labelOf = (item: MoveItem): string =>
  item.el.getAttribute("aria-label") ?? item.el.dataset["moveLabel"] ?? item.name;

export function nameList(items: readonly MoveItem[]): string {
  const names = items.map(labelOf);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const areas = new WeakMap<HTMLElement, MoveArea>();

/** The area an element was mounted on, for the other modules and for pages. */
export function moveAreaOf(el: HTMLElement): MoveArea | null {
  return areas.get(el) ?? null;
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
  const hooks: MoveHooks = { snap: null, held: null };
  let layer = 0;
  let low = 0;
  let paused = 0;
  let bounds: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  let gap = 0;
  let sign: 1 | -1 = 1;
  let suppressClick = false;

  const probe = area.ownerDocument.createElement("div");
  probe.className = "move-probe";
  probe.setAttribute("aria-hidden", "true");
  area.append(probe);
  scope.onDispose(() => {
    probe.remove();
  });

  const rule = (): Overlap => {
    const value = area.dataset["moveOverlap"] ?? null;
    return isOverlap(value) ? value : "overlap";
  };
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

  function measureSizes(): void {
    for (const item of items.values()) {
      item.w = item.el.offsetWidth;
      item.h = item.el.offsetHeight;
    }
  }

  /** The place of an element from the area's inline start, as the browser shows it now. */
  function placeOf(el: HTMLElement): readonly [number, number] {
    const a = area.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const borderEnd = a.width - area.clientWidth - area.clientLeft;
    const x = sign === 1 ? r.left - a.left - area.clientLeft : a.right - borderEnd - r.right;
    return [x, r.top - a.top - area.clientTop];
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

  function adopt(el: HTMLElement): void {
    const [x, y] = placeOf(el);
    const item: MoveItem = {
      el,
      name: el.dataset["move"] || `object-${items.size + 1}`,
      x,
      y,
      wantX: x,
      wantY: y,
      w: el.offsetWidth,
      h: el.offsetHeight,
      z: ++layer,
      sx: createSpring({ value: x, restDelta: 0.1 }),
      sy: createSpring({ value: y, restDelta: 0.1 }),
      lift: createSpring({ value: 0, restDelta: 0.002 }),
      ghost: null,
    };
    items.set(el, item);
    if (!el.hasAttribute("tabindex")) el.tabIndex = 0;
    if (!el.hasAttribute("role")) el.setAttribute("role", "group");
    el.setAttribute("aria-roledescription", "movable");
    setLayer(item);
    write(item);
    sizes.observe(el);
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
      if (child instanceof HTMLElement && child.hasAttribute("data-move")) present.add(child);
    }
    for (const item of [...items.values()]) if (!present.has(item.el)) release(item);
    for (const el of present) if (!items.has(el)) adopt(el);
  }

  // ---- The room changes: objects that no longer fit come inside, nearest free place first, and go back to where they
  // were put once there is room again.

  function relayout(by: MovedBy | null): void {
    if (sessions.size || paused) return;
    measureArea();
    measureSizes();
    const mode = rule();
    const placed: MoveItem[] = [];
    const changed: MoveItem[] = [];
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
      if ((dx || dy) && mode !== "overlap") {
        const walls = placed.map((p) => boxOf(p));
        const free = nearestFree([moved(want, dx, dy)], walls, bounds, gap);
        if (free) {
          dx += free[0];
          dy += free[1];
        }
      }
      const x = want.x + dx;
      const y = want.y + dy;
      if (x !== item.x || y !== item.y) {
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

  function send(group: readonly MoveItem[], by: MovedBy): void {
    const detail: MoveDetail = {
      by,
      moved: group.map((item) => ({ name: item.name, x: Math.round(item.wantX), y: Math.round(item.wantY) })),
    };
    area.dispatchEvent(new CustomEvent<MoveDetail>(MOVE_EVENT, { bubbles: true, detail }));
  }

  // ---- Placing objects where a page or a module asks, under the rule: in every rule but overlap, an object that would
  // cover another goes to the nearest free place, around the objects that stay and those placed before it.

  function place(
    places: readonly { readonly item: MoveItem; readonly x: number; readonly y: number }[],
    by: MovedBy,
  ): void {
    measureArea();
    measureSizes();
    const mode = rule();
    const moving = new Set(places.map((p) => p.item));
    const walls = [...items.values()].filter((i) => !moving.has(i)).map(restOf);
    const changed: MoveItem[] = [];
    for (const { item, x, y } of places) {
      if (isLocked(item)) continue;
      const box = boxOf(item, x, y);
      let [dx, dy] = clampGroup([box], bounds, 0, 0);
      if (mode !== "overlap") {
        const free = nearestFree([moved(box, dx, dy)], walls, bounds, gap);
        if (free) {
          dx += free[0];
          dy += free[1];
        }
      }
      const to = moved(box, dx, dy);
      walls.push(to);
      if (Math.abs(to.x - item.sx.target) < 0.5 && Math.abs(to.y - item.sy.target) < 0.5) continue;
      glide(item, to.x, to.y);
      changed.push(item);
    }
    if (changed.length) send(changed, by);
  }

  // ---- Moving by a step: the keyboard and the direction buttons. The same rules as a drag, then a short glide.

  function stepBy(group: readonly MoveItem[], dx: number, dy: number, by: MovedBy): void {
    const movable = group.filter((item) => !isLocked(item));
    if (!movable.length) {
      announcer.announce(group.length ? `${nameList(group)} is locked.` : "Pick an object first.");
      return;
    }
    measureArea();
    measureSizes();
    const boxes = movable.map(restOf);
    const others = [...items.values()].filter((i) => !movable.includes(i));
    const walls = others.map(restOf);
    const mode = rule();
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
      announcer.announce(`${nameList(movable)} can't move further that way.`);
      return;
    }
    raise(movable);
    for (const item of movable) glide(item, item.sx.target + ox, item.sy.target + oy);
    const first = movable[0];
    if (first) {
      const where = `${Math.round(first.wantX - bounds.x0)}, ${Math.round(first.wantY - bounds.y0)}`;
      const also = pushed.length ? ` It pushed ${nameList(pushed)}.` : "";
      announcer.announce(`${nameList(movable)} moved to ${where}.${also}`);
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
    measureSizes();
    session.group = group;
    session.from = new Map(group.map((g) => [g, [g.x, g.y] as const]));
    session.others = [...items.values()].filter((i) => !session.from.has(i));
    session.othersFrom = session.others.map(restOf);
    session.offset = [0, 0];
    session.state = "dragging";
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
    return [(session.lastX - session.startX) * sign, session.lastY - session.startY];
  }

  /** Objects another drag holds can't be pushed. */
  function heldElsewhere(session: Session, item: MoveItem): boolean {
    return [...sessions.values()].some((s) => s !== session && s.state === "dragging" && s.from.has(item));
  }

  function follow(session: Session): void {
    let [dx, dy] = asked(session);
    const start = session.group.map((g) => {
      const [x, y] = session.from.get(g) ?? [g.x, g.y];
      return boxOf(g, x, y);
    });
    const mode = rule();
    const walls = session.others.map(
      (i, index) => (mode === "push" ? session.othersFrom[index] : undefined) ?? boxOf(i),
    );
    const snap = session.free ? null : hooks.snap;
    let guides: readonly Guide[] = [];
    if (snap) {
      const snapped = snap.move(start, walls, dx, dy);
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
      if (!near(other.w, item.w) || !near(other.h, item.h)) continue;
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
    ghost.style.inlineSize = `${target.w}px`;
    ghost.style.blockSize = `${target.h}px`;
    ghost.style.borderRadius = getComputedStyle(target.el).borderRadius;
  }

  function ghostOf(item: MoveItem): HTMLElement {
    if (!item.ghost) {
      item.ghost = area.ownerDocument.createElement("div");
      item.ghost.className = "move-ghost";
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

  function drop(session: Session): void {
    const now = performance.now();
    const [vx, vy] = velocityOf(session.samples, now);
    const velocity = [vx * sign, vy] as const;
    const mode = rule();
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
        const free = nearestFree([box], walls, bounds, gap) ?? [0, 0];
        const at = moved(box, free[0], free[1]);
        placed.push(at);
        glide(pair.item, at.x, at.y, pair.v);
      }
      also.push(target);
      announcer.announce(`${labelOf(item)} and ${labelOf(target)} changed places.`);
    } else if (mode === "settle" || mode === "swap") {
      const room = session.room ?? null;
      for (const g of session.group) {
        const from = session.from.get(g);
        if (room) glide(g, g.x + room[0], g.y + room[1], velocity);
        else if (from) glide(g, from[0], from[1], velocity);
      }
      if (!room) announcer.announce("There is no free place there; it went back.");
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
    end(session);
    const changed = session.group.filter((g) => {
      const from = session.from.get(g);
      return from && (Math.abs(from[0] - g.wantX) > 0.5 || Math.abs(from[1] - g.wantY) > 0.5);
    });
    if (changed.length || also.length) send([...changed, ...also], "pointer");
  }

  function putBack(session: Session): void {
    for (const g of session.group) {
      const from = session.from.get(g);
      if (from) glide(g, from[0], from[1]);
    }
    // Pushed neighbors go back too.
    session.others.forEach((other, index) => {
      const was = session.othersFrom[index];
      if (was && rule() === "push") aim(other, was.x, was.y);
    });
    end(session);
  }

  function end(session: Session): void {
    clearTimeout(session.timer);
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
    const a = area.getBoundingClientRect();
    const borderEnd = a.width - area.clientWidth - area.clientLeft;
    const toLocal = (cx: number): number => (sign === 1 ? cx - a.left - area.clientLeft : a.right - borderEnd - cx);
    const x0 = toLocal(session.startX);
    const x1 = toLocal(session.lastX);
    const y0 = session.startY - a.top - area.clientTop;
    const y1 = session.lastY - a.top - area.clientTop;
    const box: Box = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    if (!session.box) {
      session.box = area.ownerDocument.createElement("div");
      session.box.className = "move-box";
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
      }
      el = el.parentElement;
    }
    return null;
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
    const item = itemOf(target);
    if (item) {
      raise([item]);
      const own = target?.closest(OWN_CLICKS);
      if (own && item.el.contains(own)) return;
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
    if (session.state === "dragging") drop(session);
    else if (session.state === "box") end(session);
    else {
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
    if (sessions.get((event as PointerEvent).pointerId)?.state === "dragging") cancel(event);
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
  // No picture is dragged away by the browser, and a drag ends without a click on what it was dropped on.
  scope.listen(area, "dragstart", (event) => {
    event.preventDefault();
  });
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
      if (target?.closest(OWN_CLICKS)) return;
      e.preventDefault();
      setPicked(items.values());
      announcer.announce(`All ${items.size} objects picked.`);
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
      stepBy(group, arrow[0] * size * sign, arrow[1] * size, "keyboard");
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        const next = new Set(picked);
        if (next.has(item)) next.delete(item);
        else next.add(item);
        setPicked(next);
        announcer.announce(`${labelOf(item)} ${next.has(item) ? "picked" : "no longer picked"}. ${next.size} picked.`);
      } else {
        setPicked([item]);
        announcer.announce(`${labelOf(item)} picked.`);
      }
    }
  });

  scope.listen(area.ownerDocument, "keydown", (event) => {
    const e = event as KeyboardEvent;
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
    stepBy([...picked], direction[0] * size * sign, direction[1] * size, "button");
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
      attributeFilter: ["dir", "data-move-overlap", "data-move-gap"],
    });

  scope.onDispose(() => {
    cancelAll();
    for (const item of items.values()) release(item);
    area.removeAttribute("data-move-dragging");
  });

  sync();

  return {
    el: area,
    hooks,
    items: () => [...items.values()],
    picked: () => [...picked],
    pick: (next) => {
      setPicked(next);
    },
    itemOf,
    rule,
    measure: () => {
      measureArea();
      return { bounds, gap, sign };
    },
    room: () => ({ bounds, gap, sign }),
    measureSizes,
    isLocked,
    restOf,
    dragging,
    raise,
    lower,
    place,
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
  };
}
