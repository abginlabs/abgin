// Abgin Move, saving and loading: where every object is, as plain JSON, and putting it all back.
//
//   const saved = saveLayout(desk);              // the desk and every area inside it
//   localStorage.setItem("desk", JSON.stringify(saved));
//   loadLayout(desk, JSON.parse(localStorage.getItem("desk")));
//
// It keeps each object's place, its size when it has one of its own, its layer, whether it is locked, and the area it is
// in. Areas are known by their id and objects by their data-move name; what isn't on the page is left out. Into a
// smaller area, places come closer together across the width, objects that would then cover each other step aside
// (unless one was set on the other on purpose), and an area too short for them grows.

import { nearestFree, overlapArea, overlaps, type Box } from "./geometry.ts";
import { areaAround, moveAreaOf, moveAreas, type MoveArea, type MoveItem } from "./area.ts";

export interface SavedObject {
  readonly name: string;
  /** From the start and top of the room inside the area, in CSS pixels. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Whether the size is the object's own, from a resize; otherwise it takes its size from its content. */
  readonly sized: boolean;
  readonly layer: number;
  readonly locked: boolean;
  /** A window's state, from ./window.ts: its zone, whether it is minimized, and the place and size it goes back to. */
  readonly window?: {
    readonly zone: string | null;
    readonly minimized: boolean;
    readonly restore: string | null;
  };
}

export interface SavedArea {
  readonly id: string;
  /** The room inside the area when it was saved. */
  readonly width: number;
  readonly height: number;
  readonly objects: readonly SavedObject[];
}

export interface SavedLayout {
  readonly version: 1;
  readonly areas: readonly SavedArea[];
}

/** The area and every area inside it, outer ones first. */
function areasIn(root: HTMLElement): MoveArea[] {
  return moveAreas()
    .filter((a) => a.el === root || root.contains(a.el))
    .sort((a, b) => (a.el.contains(b.el) ? -1 : b.el.contains(a.el) ? 1 : 0));
}

const round = (n: number): number => Math.round(n * 10) / 10;

/** Where everything in an area, and in the areas inside it, is now. Areas without an id are left out. */
export function saveLayout(root: HTMLElement): SavedLayout {
  return {
    version: 1,
    areas: areasIn(root)
      .filter((a) => a.el.id)
      .map((ctrl) => {
        const { bounds } = ctrl.measure();
        return {
          id: ctrl.el.id,
          width: round(bounds.x1 - bounds.x0),
          height: round(bounds.y1 - bounds.y0),
          objects: ctrl.items().map((item) => {
            const rest = ctrl.restOf(item);
            return {
              name: item.name,
              x: round(rest.x - bounds.x0),
              y: round(rest.y - bounds.y0),
              width: round(item.w),
              height: round(item.h),
              sized: item.el.hasAttribute("data-move-sized"),
              layer: item.z,
              locked: ctrl.isLocked(item),
              ...(item.el.hasAttribute("data-move-window")
                ? {
                    window: {
                      zone: item.el.getAttribute("data-move-zone"),
                      minimized: item.el.hasAttribute("data-move-minimized"),
                      restore: item.el.getAttribute("data-move-restore"),
                    },
                  }
                : {}),
            };
          }),
        };
      }),
  };
}

/** Whether two layouts put everything in the same places, sizes, layers and areas. */
export function sameLayout(a: SavedLayout, b: SavedLayout): boolean {
  const key = (l: SavedLayout): string => JSON.stringify(l.areas.map((area) => [area.id, area.objects]));
  return key(a) === key(b);
}

function isLayout(data: unknown): data is SavedLayout {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { version?: unknown }).version === 1 &&
    Array.isArray((data as { areas?: unknown }).areas)
  );
}

export interface LoadOptions {
  /** Glide to the places; false puts them there at once (default). */
  readonly animate?: boolean;
}

/**
 * Puts everything back as saved, in this area and the areas inside it. Objects move into the area they were saved in
 * when both are on the page. Returns false when the data is not a saved layout.
 */
export function loadLayout(root: HTMLElement, data: unknown, options: LoadOptions = {}): boolean {
  if (!isLayout(data)) return false;
  const doc = root.ownerDocument;
  const inRoot = (el: Element | null): el is HTMLElement =>
    el instanceof HTMLElement && (el === root || root.contains(el));
  // Inner areas first: what is in a panel sets the panel's size, and the outer area places the panel by it.
  const depth = (id: string): number => {
    let n = 0;
    for (let el = doc.getElementById(id)?.parentElement; el; el = el.parentElement) n++;
    return n;
  };
  const order = [...data.areas].sort((a, b) => depth(b.id) - depth(a.id));
  for (const saved of order) {
    const areaEl = doc.getElementById(saved.id);
    const ctrl = moveAreaOf(areaEl);
    if (!ctrl || !inRoot(areaEl)) continue;
    const resume = ctrl.pause();
    const { bounds, gap } = ctrl.measure();
    const roomW = bounds.x1 - bounds.x0;
    // Sizes and locks first: places depend on sizes.
    const found: { saved: SavedObject; item: MoveItem }[] = [];
    for (const object of saved.objects) {
      const el = [...root.querySelectorAll<HTMLElement>("[data-move]")].find((e) => e.dataset["move"] === object.name);
      if (!el) continue;
      const item = areaAround(el.parentElement) === ctrl.el ? ctrl.itemOf(el) : ctrl.take(el, bounds.x0, bounds.y0);
      if (!item) continue;
      el.toggleAttribute("data-move-locked", object.locked);
      el.toggleAttribute("data-move-sized", object.sized);
      if (object.window) {
        const set = (name: string, value: string | null): void => {
          if (value === null) el.removeAttribute(name);
          else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
        };
        set("data-move-zone", object.window.zone);
        set("data-move-restore", object.window.restore);
        el.toggleAttribute("data-move-minimized", object.window.minimized);
      }
      if (object.sized) {
        el.style.setProperty("--ab-move-width", `${Math.min(object.width, roomW)}px`);
        el.style.setProperty("--ab-move-height", `${object.height}px`);
      } else {
        el.style.removeProperty("--ab-move-width");
        el.style.removeProperty("--ab-move-height");
      }
      found.push({ saved: object, item });
    }
    ctrl.measureSizes();
    // Places, top to bottom: across a narrower room they come closer, in proportion; then any that would now cover
    // one placed before it steps to the nearest free place, unless it was set on that one on purpose when it was saved,
    // covering at least half of the smaller of the two. Edges that only touched then come apart. An object whose own
    // rule is to overlap, as a window's, floats: it goes back to its place, and nothing steps aside for it.
    const tall = { ...bounds, y1: bounds.y0 + 1e6 };
    const placed: { saved: Box; now: Box }[] = [];
    const sorted = [...found].sort((a, b) => a.saved.y - b.saved.y || a.saved.x - b.saved.x);
    for (const { saved: object, item } of sorted) {
      const w = item.w;
      const h = item.h;
      let x = object.x;
      if (roomW < saved.width - 0.5) {
        const was = Math.max(1, saved.width - object.width);
        x = (object.x / was) * Math.max(0, roomW - w);
      }
      x = Math.min(Math.max(0, x), Math.max(0, roomW - w));
      let box: Box = { x: bounds.x0 + x, y: bounds.y0 + Math.max(0, object.y), w, h };
      const was: Box = { x: object.x, y: object.y, w: object.width, h: object.height };
      const stacked = (other: Box): boolean =>
        overlapArea(was, other) >= 0.5 * Math.min(was.w * was.h, other.w * other.h);
      const floats = item.el.getAttribute("data-move-overlap") === "overlap";
      const walls = floats ? [] : placed.filter((p) => !stacked(p.saved)).map((p) => p.now);
      if (walls.some((wall) => overlaps(box, wall, gap))) {
        const free = nearestFree([box], walls, tall, gap);
        if (free) box = { ...box, x: box.x + free[0], y: box.y + free[1] };
      }
      if (!floats) placed.push({ saved: was, now: box });
      ctrl.layer(item, object.layer);
      if (options.animate) ctrl.glide(item, box.x, box.y);
      else {
        item.x = box.x;
        item.y = box.y;
        item.sx.set(box.x);
        item.sy.set(box.y);
        ctrl.glide(item, box.x, box.y);
        ctrl.write(item);
      }
    }
    // An area too short for them grows, by its own min-block-size.
    const bottom = Math.max(0, ...placed.map((p) => p.now.y + p.now.h));
    const need = bottom + (ctrl.el.clientHeight - bounds.y1);
    if (need > ctrl.el.clientHeight + 0.5) ctrl.el.style.minBlockSize = `${Math.ceil(need)}px`;
    resume();
  }
  return true;
}
