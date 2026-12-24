// Abgin Move, step 1: objects that people move freely inside an area, with a mouse, a finger, a pen or the keyboard.
//
//   <div class="move-area" data-move-overlap="block" data-move-gap="0.5rem">
//     <article class="card" data-move="notes" style="--ab-move-x: 2rem; --ab-move-y: 1rem">…</article>
//     <article class="card" data-move="todo"><header data-move-handle>…</header>…</article>
//   </div>
//
// The area holds the rules: data-move-overlap is overlap (the default: objects may cover each other), block (an object
// stops at a neighbor's edge and slides along it) or settle (it may cover others while it moves, and lands on the nearest
// free place); data-move-gap is the smallest gap between objects; objects always stay inside the area. An object has
// data-move with its name, and its place in --ab-move-x and --ab-move-y, so it stands there before any script runs. With
// a data-move-handle inside, only that part drags it. data-move-locked keeps it where it is (and makes it a wall for
// block and settle); data-move-top keeps it above the others.
//
// A click picks an object, Ctrl, Cmd or Shift adds or removes one, a box drawn on the empty area picks several, and
// Escape or a click on the empty area clears the picks. Picked objects move together. Tab reaches an object; the arrow
// keys move it (Shift for longer steps), Space picks it, and buttons with data-move-by="left|right|up|down" and
// data-move-for="<area id>" move the picked objects with single clicks or taps. After each move the area sends
// abgin:move with the names and places of the objects that moved.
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
import { clampGroup, nearestFree, slide, type Bounds, type Box } from "./geometry.ts";

/** Sent by the area after a move ends, with the objects that moved. */
export const MOVE_EVENT = "abgin:move";

export type Overlap = "overlap" | "block" | "settle";
export type MovedBy = "pointer" | "keyboard" | "button" | "area";

export interface MoveDetail {
  readonly moved: readonly { readonly name: string; readonly x: number; readonly y: number }[];
  readonly by: MovedBy;
}

/** How far a pointer must move before a press becomes a drag, in CSS pixels, as in the Glass gestures. */
const THRESHOLD = { mouse: 4, pen: 6, touch: 10 } as const;
/** How long a finger rests on an object without a handle, or on the empty area, before it drags, in milliseconds. */
const HOLD = 300;
/** Keyboard steps, and the step of a direction button, in CSS pixels. */
const KEY_STEP = 8;
const KEY_STEP_LONG = 40;
const BUTTON_STEP = 40;
/** Parts of an object that keep their own clicks and never start a drag. */
const OWN_CLICKS =
  "a[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable='false']), [data-move-ignore]";
/** Layers start here; an object with data-move-top stays this many layers higher. */
const TOP = 100000;

type PointerKind = keyof typeof THRESHOLD;

interface Item {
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

interface Session {
  readonly id: number;
  readonly kind: PointerKind;
  readonly item: Item | null;
  readonly canDrag: boolean;
  readonly hold: boolean;
  readonly additive: boolean;
  state: "pending" | "holding" | "dragging" | "box";
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  samples: PointerSample[];
  timer: ReturnType<typeof setTimeout> | undefined;
  group: Item[];
  /** Where each object of the group stood when the drag began. */
  from: Map<Item, readonly [number, number]>;
  /** How far the group has moved, in the block rule, where it moves step by step. */
  offset: [number, number];
  /** The nearest free place, as an offset from where the group stands, in the settle rule. */
  free: readonly [number, number] | null;
  /** The picks before a box began, and the box. */
  before: Set<Item>;
  box: HTMLElement | null;
}

const isOverlap = (value: string | null): value is Overlap =>
  value === "overlap" || value === "block" || value === "settle";

const label = (item: Item): string => item.el.getAttribute("aria-label") ?? item.el.dataset["moveLabel"] ?? item.name;

function nameList(items: readonly Item[]): string {
  const names = items.map(label);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Mount it on each .move-area; one mount serves the whole area. */
export const moveArea: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-area",
  setup(area, scope) {
    startArea(area, scope);
  },
});

function startArea(area: HTMLElement, scope: Scope): void {
  const items = new Map<HTMLElement, Item>();
  const picked = new Set<Item>();
  const sessions = new Map<number, Session>();
  const announcer = createAnnouncer(scope);
  let layer = 0;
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

  const overlap = (): Overlap => {
    const value = area.dataset["moveOverlap"] ?? null;
    return isOverlap(value) ? value : "overlap";
  };
  const reduced = (): boolean => motionScale(area) === 0;
  const isLocked = (item: Item): boolean => item.el.hasAttribute("data-move-locked");
  const boxOf = (item: Item, x = item.x, y = item.y): Box => ({ x, y, w: item.w, h: item.h });
  /** Where an object is going, or stands when it is still. */
  const restOf = (item: Item): Box => boxOf(item, item.sx.target, item.sy.target);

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

  function write(item: Item): void {
    item.el.style.setProperty("--ab-move-x", `${item.x}px`);
    item.el.style.setProperty("--ab-move-y", `${item.y}px`);
    const lift = item.lift.value;
    item.el.style.setProperty("--ab-private-move-lift", `${Math.max(0, lift)}`);
    if (lift <= 0.001 && item.lift.target === 0) item.el.removeAttribute("data-move-lifted");
  }

  function setLayer(item: Item): void {
    item.el.style.zIndex = String(item.z + (item.el.hasAttribute("data-move-top") ? TOP : 0));
  }

  /** Brings objects to the front, keeping their order among themselves. */
  function raise(group: readonly Item[]): void {
    for (const item of [...group].sort((a, b) => a.z - b.z)) {
      item.z = ++layer;
      setLayer(item);
    }
  }

  function setPicked(next: Iterable<Item>): void {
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
    const item: Item = {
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

  function release(item: Item): void {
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
    if (sessions.size) return;
    measureArea();
    measureSizes();
    const mode = overlap();
    const placed: Item[] = [];
    const moved: Item[] = [];
    const all = [...items.values()];
    // Objects that fit where they were put keep their place; the others come in after them, so they move around them.
    const fitsWanted = (item: Item): boolean =>
      item.wantX >= bounds.x0 &&
      item.wantY >= bounds.y0 &&
      item.wantX + item.w <= bounds.x1 &&
      item.wantY + item.h <= bounds.y1;
    for (const item of [...all.filter(fitsWanted), ...all.filter((i) => !fitsWanted(i))]) {
      const want = boxOf(item, item.wantX, item.wantY);
      let [dx, dy] = clampGroup([want], bounds, 0, 0);
      if ((dx || dy) && mode !== "overlap") {
        const walls = placed.map((p) => boxOf(p));
        const free = nearestFree([{ ...want, x: want.x + dx, y: want.y + dy }], walls, bounds, gap);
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
        if (by) moved.push(item);
      }
      placed.push(item);
    }
    if (moved.length && by) send(moved, by);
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
      } else if (session.state === "holding") moving = true;
    }
    for (const item of items.values()) {
      const dragged = [...sessions.values()].some((s) => s.state === "dragging" && s.from.has(item));
      let changed = item.lift.step(dt);
      if (!dragged) {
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

  /** Sends an object to a place with a spring, from where it stands and at the speed it has; at once with reduced motion. */
  function glide(item: Item, x: number, y: number, velocity: readonly [number, number] = [0, 0]): void {
    item.wantX = x;
    item.wantY = y;
    if (reduced()) {
      item.x = x;
      item.y = y;
      item.sx.set(x);
      item.sy.set(y);
      write(item);
      return;
    }
    const parameters = readSpring(area, "snappy");
    item.sx.set(item.x);
    item.sy.set(item.y);
    item.sx.to(x, { velocity: velocity[0], parameters });
    item.sy.to(y, { velocity: velocity[1], parameters });
    run();
  }

  function lift(group: readonly Item[], up: boolean): void {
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

  function send(group: readonly Item[], by: MovedBy): void {
    const detail: MoveDetail = {
      by,
      moved: group.map((item) => ({ name: item.name, x: Math.round(item.wantX), y: Math.round(item.wantY) })),
    };
    area.dispatchEvent(new CustomEvent<MoveDetail>(MOVE_EVENT, { bubbles: true, detail }));
  }

  // ---- Moving by a step: the keyboard and the direction buttons. The same rules as a drag, then a short glide.

  function stepBy(group: readonly Item[], dx: number, dy: number, by: MovedBy): void {
    const movable = group.filter((item) => !isLocked(item));
    if (!movable.length) {
      announcer.announce(group.length ? `${nameList(group)} is locked.` : "Pick an object first.");
      return;
    }
    measureArea();
    measureSizes();
    const boxes = movable.map(restOf);
    const walls = [...items.values()].filter((i) => !movable.includes(i)).map(restOf);
    const mode = overlap();
    let [ox, oy] = mode === "block" ? slide(boxes, walls, bounds, dx, dy, gap) : clampGroup(boxes, bounds, dx, dy);
    if (mode === "settle") {
      const free = nearestFree(
        boxes.map((b) => ({ ...b, x: b.x + ox, y: b.y + oy })),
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
      announcer.announce(`${nameList(movable)} moved to ${where}.`);
    }
    send(movable, by);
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
    const group = [...picked].filter((p) => !isLocked(p) && !others.has(p));
    if (!group.includes(item)) group.push(item);
    measureArea();
    measureSizes();
    session.group = group;
    session.from = new Map(group.map((g) => [g, [g.x, g.y] as const]));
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

  function follow(session: Session): void {
    const [dx, dy] = asked(session);
    const start = session.group.map((g) => {
      const [x, y] = session.from.get(g) ?? [g.x, g.y];
      return boxOf(g, x, y);
    });
    const walls = [...items.values()].filter((i) => !session.from.has(i)).map((i) => boxOf(i));
    const mode = overlap();
    let ox: number;
    let oy: number;
    if (mode === "block") {
      // Step by step from where the group is, so it slides along a wall and never jumps through one.
      const now = start.map((b) => ({ ...b, x: b.x + session.offset[0], y: b.y + session.offset[1] }));
      const [sx, sy] = slide(now, walls, bounds, dx - session.offset[0], dy - session.offset[1], gap);
      ox = session.offset[0] + sx;
      oy = session.offset[1] + sy;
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
    if (mode === "settle") {
      session.free = nearestFree(
        session.group.map((g) => boxOf(g)),
        walls,
        bounds,
        gap,
      );
      showGhosts(session);
    } else hideGhosts(session.group);
  }

  function showGhosts(session: Session): void {
    // With no free place, the outline goes around the object itself, in the error color and dashed, and it will go back.
    const room = session.free;
    for (const g of session.group) {
      if (!g.ghost) {
        g.ghost = area.ownerDocument.createElement("div");
        g.ghost.className = "move-ghost";
        g.ghost.setAttribute("aria-hidden", "true");
        area.append(g.ghost);
      }
      g.ghost.toggleAttribute("data-move-no-room", !room);
      g.ghost.style.setProperty("--ab-move-x", `${g.x + (room?.[0] ?? 0)}px`);
      g.ghost.style.setProperty("--ab-move-y", `${g.y + (room?.[1] ?? 0)}px`);
      g.ghost.style.inlineSize = `${g.w}px`;
      g.ghost.style.blockSize = `${g.h}px`;
      g.ghost.style.borderRadius = getComputedStyle(g.el).borderRadius;
    }
  }

  function hideGhosts(group: readonly Item[]): void {
    for (const g of group) {
      g.ghost?.remove();
      g.ghost = null;
    }
  }

  function drop(session: Session): void {
    const now = performance.now();
    const [vx, vy] = velocityOf(session.samples, now);
    const velocity = [vx * sign, vy] as const;
    const mode = overlap();
    if (mode === "settle") {
      const free = session.free ?? null;
      for (const g of session.group) {
        const from = session.from.get(g);
        if (free) glide(g, g.x + free[0], g.y + free[1], velocity);
        else if (from) glide(g, from[0], from[1], velocity);
      }
      if (!free) announcer.announce("There is no free place there; it went back.");
    } else {
      for (const g of session.group) {
        g.wantX = g.x;
        g.wantY = g.y;
      }
    }
    end(session);
    const moved = session.group.filter((g) => {
      const from = session.from.get(g);
      return from && (Math.abs(from[0] - g.wantX) > 0.5 || Math.abs(from[1] - g.wantY) > 0.5);
    });
    if (moved.length) send(moved, "pointer");
  }

  function putBack(session: Session): void {
    for (const g of session.group) {
      const from = session.from.get(g);
      if (from) glide(g, from[0], from[1]);
    }
    end(session);
  }

  function end(session: Session): void {
    clearTimeout(session.timer);
    session.box?.remove();
    hideGhosts(session.group);
    if (session.state === "dragging") {
      lift(session.group, false);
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
    const inside = [...items.values()].filter(
      (i) => i.x < box.x + box.w && box.x < i.x + i.w && i.y < box.y + box.h && box.y < i.y + i.h,
    );
    setPicked(session.additive ? [...session.before, ...inside] : inside);
  }

  // ---- Pointers.

  function itemOf(target: EventTarget | null): Item | null {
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
    const item = itemOf(target);
    if (target?.closest(".move-ghost, .move-box, .move-probe")) return;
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
      samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
      timer: undefined,
      group: [],
      from: new Map(),
      offset: [0, 0],
      free: null,
      before: new Set(picked),
      box: null,
    };
    sessions.set(e.pointerId, session);
    if (session.hold && canDrag) {
      session.timer = setTimeout(() => {
        if (session.state !== "pending") return;
        if (item) begin(session);
        else {
          session.state = "box";
          run();
        }
      }, HOLD);
    }
    if (kind !== "touch") (item?.el ?? area).setPointerCapture(e.pointerId);
  });

  scope.listen(area, "pointermove", (event) => {
    const e = event as PointerEvent;
    const session = sessions.get(e.pointerId);
    if (!session) return;
    session.lastX = e.clientX;
    session.lastY = e.clientY;
    session.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (session.samples.length > 20) session.samples.shift();
    if (session.state !== "pending") return;
    const far = Math.hypot(e.clientX - session.startX, e.clientY - session.startY) > THRESHOLD[session.kind];
    if (!far) return;
    if (session.hold || !session.canDrag) {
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
      end(session);
      if (session.state === "pending") {
        if (session.item) {
          if (session.additive) {
            const next = new Set(picked);
            if (next.has(session.item)) next.delete(session.item);
            else next.add(session.item);
            setPicked(next);
          } else setPicked([session.item]);
        } else if (!session.additive) setPicked([]);
      }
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

  // ---- Keys: on an object, the arrows move it and Space picks it; Escape puts a drag back, or clears the picks.

  scope.listen(area, "keydown", (event) => {
    const e = event as KeyboardEvent;
    const item = e.target instanceof HTMLElement ? items.get(e.target) : undefined;
    if (!item) return;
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
        announcer.announce(`${label(item)} ${next.has(item) ? "picked" : "no longer picked"}. ${next.size} picked.`);
      } else {
        setPicked([item]);
        announcer.announce(`${label(item)} picked.`);
      }
    }
  });

  scope.listen(area.ownerDocument, "keydown", (event) => {
    const e = event as KeyboardEvent;
    if (e.key !== "Escape") return;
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
}
