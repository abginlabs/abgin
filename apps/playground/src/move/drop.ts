// Abgin Move, dropping: objects into other objects, such as a file into a folder, and from one area into another, such
// as out of an open folder onto the desk and back.
//
//   <div class="move-area" id="desk" data-move-accepts="*">
//     <div class="tile" data-move="projects" data-move-kind="folder" data-move-accepts="file picture" data-move-opens>…
//     <div class="tile" data-move="report" data-move-kind="file">…
//
// data-move-kind says what an object is; data-move-accepts on an object or an area lists the kinds it takes, or * for
// all. An object without data-move-accepts is no target, and an area without it takes nothing from other areas.
//
// While a drag is over a target, the pointer decides, not the edge of the object: over the middle of an object that
// takes everything dragged, it lights up and the area's rule rests, so a folder can still be pushed or swapped by its
// rim. Over one that doesn't, it shows a "no" sign, and on release the objects go back. Over another area that takes
// them, the objects go into it with the pointer still holding them where it did, and that area's rule counts. Ctrl or
// Alt copies instead of moving, shown by a plus sign.
//
// Before anything happens the target sends abgin:drop, which the page may cancel: the objects then go back. The engine
// never takes an element away or copies one itself. When an object takes the objects, they shrink into it and the
// target sends abgin:dropped: the page then moves or removes the elements. Into an area, the elements are there
// already; with a copy they go back and the page makes the copies. Resting over an object with data-move-opens for a
// moment sends abgin:open, with a filling sign before it, so the page can show what is inside while the drag goes on.
//
// Without dragging: targetsFor() lists what takes some objects, dropInto() moves them there, and moveOut() moves them
// out of the area they are in into the one around it.

import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import { nearestFree, type Box } from "./geometry.ts";
import { areaAround, moveArea, moveAreaOf, type Drag, type MoveArea, type MoveItem } from "./move.ts";

/** Sent by the target before objects go into it; cancel it and they go back. */
export const DROP_EVENT = "abgin:drop";
/**
 * Sent by the target after objects went into it: the page moves, removes or copies the elements now. A page that tells
 * people itself, with a toast, cancels it, and the area says nothing, so a screen reader hears it once.
 */
export const DROPPED_EVENT = "abgin:dropped";
/** Sent by an object with data-move-opens that a drag rested on. */
export const OPEN_EVENT = "abgin:open";

export interface DropDetail {
  readonly objects: readonly HTMLElement[];
  /** The object or the area they go into. */
  readonly target: HTMLElement;
  readonly into: "object" | "area";
  readonly mode: "move" | "copy";
  /** The area they came from. */
  readonly from: HTMLElement;
  /** Where each stood before, in that area, from its start and top. */
  readonly home: readonly { readonly el: HTMLElement; readonly x: number; readonly y: number }[];
  /** Into an area: where each landed there, from its start and top. */
  readonly places: readonly { readonly el: HTMLElement; readonly x: number; readonly y: number }[];
  readonly by: "pointer" | "menu";
}

export interface OpenDetail {
  readonly target: HTMLElement;
  readonly objects: readonly HTMLElement[];
}

/** How long a drag rests on an object that opens before it opens, in milliseconds. */
const OPEN_AFTER = 600;
/** The rim of an object that is still the rule's, not the target's: this part of its width and height on each side. */
const RIM = 0.2;

const kindOf = (el: Element): string | null => el.getAttribute("data-move-kind");
const labelOfEl = (el: Element): string =>
  el.getAttribute("aria-label") ?? el.getAttribute("data-move-label") ?? el.getAttribute("data-move") ?? "";
function namesOf(els: readonly Element[]): string {
  const names = els.map(labelOfEl);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Whether a target takes every one of the objects; never one of them, nor something inside one of them. */
export function accepts(target: Element, objects: readonly Element[]): boolean {
  const list = target.getAttribute("data-move-accepts");
  if (list === null || !objects.length) return false;
  if (objects.some((o) => o === target || o.contains(target))) return false;
  const kinds = list.trim().split(/\s+/);
  if (kinds.includes("*")) return true;
  return objects.every((o) => {
    const kind = kindOf(o);
    return kind !== null && kinds.includes(kind);
  });
}

/** Everything that takes these objects: objects and areas, but not the area they are in. */
export function targetsFor(objects: readonly HTMLElement[]): HTMLElement[] {
  const first = objects[0];
  if (!first) return [];
  const doc = first.ownerDocument;
  const own = areaAround(first.parentElement);
  return [...doc.querySelectorAll<HTMLElement>("[data-move-accepts]")].filter(
    (el) =>
      el !== own &&
      (el.hasAttribute("data-move") || moveAreaOf(el) !== null) &&
      !el.closest("[hidden], [inert]") &&
      accepts(el, objects),
  );
}

function send(target: HTMLElement, type: string, detail: DropDetail): boolean {
  return target.dispatchEvent(new CustomEvent<DropDetail>(type, { bubbles: true, cancelable: true, detail }));
}

/** Where objects stand, from the start and top of the room inside their area. */
function placesIn(ctrl: MoveArea, items: readonly MoveItem[]): DropDetail["places"] {
  const { bounds } = ctrl.room();
  return items.map((i) => ({ el: i.el, x: Math.round(i.wantX - bounds.x0), y: Math.round(i.wantY - bounds.y0) }));
}

/**
 * The objects shrink into the target and fade; with reduced motion they only fade. Resolves when they are gone from
 * sight, so the page can take them away.
 */
function shrinkInto(els: readonly HTMLElement[], target: HTMLElement): Promise<void> {
  const t = target.getBoundingClientRect();
  const scale = motionScale(target);
  const runs = els.map((el) => {
    const r = el.getBoundingClientRect();
    const dx = t.left + t.width / 2 - (r.left + r.width / 2);
    const dy = t.top + t.height / 2 - (r.top + r.height / 2);
    const travel = scale > 0;
    const frames: Keyframe[] = travel
      ? [
          { transform: "none", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 },
        ]
      : [{ opacity: 1 }, { opacity: 0 }];
    const duration = travel ? 220 * scale : 120;
    return el.animate(frames, { duration, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }).finished;
  });
  return Promise.all(runs).then(
    () => undefined,
    () => undefined,
  );
}

function intoWords(target: HTMLElement, from: HTMLElement | null, mode: "move" | "copy"): string {
  const done = mode === "copy" ? "copied" : "moved";
  // Out of an area into the one around it: "moved out of Projects".
  if (from && moveAreaOf(target) && target.contains(from)) return `${done} out of ${labelOfEl(from)}`;
  return `${done} into ${labelOfEl(target)}`;
}

/** Mount it on each area whose objects can go into others; it mounts moveArea if that isn't mounted yet. */
export const moveDrop: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-drop",
  setup(area, scope) {
    moveArea.mount(area);
    const found = moveAreaOf(area);
    if (!found) return;
    const ctrl: MoveArea = found;
    const doc = area.ownerDocument;

    /** The signs one drag shows. */
    interface Signs {
      target: HTMLElement | null;
      badge: HTMLElement | null;
      copyBadge: HTMLElement | null;
      fill: HTMLElement | null;
      timer: ReturnType<typeof setTimeout> | undefined;
      opened: Set<HTMLElement>;
      /** The objects being dragged, see-through while they are over a target. */
      over: HTMLElement[];
    }
    const signs = new Map<number, Signs>();
    const signsOf = (id: number): Signs => {
      let s = signs.get(id);
      if (!s) {
        s = { target: null, badge: null, copyBadge: null, fill: null, timer: undefined, opened: new Set(), over: [] };
        signs.set(id, s);
      }
      return s;
    };

    function badge(kind: "copy" | "no"): HTMLElement {
      const el = doc.createElement("span");
      el.className = `badge move-badge ${kind === "copy" ? "badge-primary" : "badge-error"}`;
      el.dataset["moveBadge"] = kind;
      el.setAttribute("aria-hidden", "true");
      el.textContent = kind === "copy" ? "+" : "×";
      return el;
    }

    function unmark(s: Signs): void {
      clearTimeout(s.timer);
      s.timer = undefined;
      s.target?.removeAttribute("data-move-target");
      for (const el of s.over) el.removeAttribute("data-move-over");
      s.over = [];
      s.badge?.remove();
      s.fill?.remove();
      s.target = null;
      s.badge = null;
      s.fill = null;
    }

    function mark(s: Signs, drag: Drag, el: HTMLElement, accepted: boolean): void {
      if (s.target !== el || (s.target.getAttribute("data-move-target") === "yes") !== accepted) {
        unmark(s);
        s.target = el;
        el.setAttribute("data-move-target", accepted ? "yes" : "no");
        // What is dragged covers the target: it lets the target's sign show through, and carries the "no" itself, on
        // top, where it is seen.
        s.over = drag.group.map((g) => g.el);
        for (const g of s.over) g.setAttribute("data-move-over", accepted ? "yes" : "no");
        const lead = drag.group[0]?.el;
        if (!accepted && lead) {
          s.badge = badge("no");
          lead.append(s.badge);
        } else if (el.hasAttribute("data-move-opens") && !s.opened.has(el)) {
          // A rest here opens it: a fill grows over it first, so the wait is seen.
          s.fill = doc.createElement("span");
          s.fill.className = "move-fill";
          s.fill.setAttribute("aria-hidden", "true");
          s.fill.style.setProperty("--ab-private-move-open", `${OPEN_AFTER}ms`);
          el.append(s.fill);
          s.timer = setTimeout(() => {
            s.fill?.remove();
            s.fill = null;
            s.opened.add(el);
            const detail: OpenDetail = { target: el, objects: drag.group.map((g) => g.el) };
            el.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { bubbles: true, detail }));
          }, OPEN_AFTER);
        }
      }
    }

    function showCopy(s: Signs, drag: Drag, on: boolean): void {
      const lead = drag.group[0]?.el;
      if (on && lead && s.copyBadge?.parentElement !== lead) {
        s.copyBadge?.remove();
        s.copyBadge = badge("copy");
        lead.append(s.copyBadge);
      } else if (!on) {
        s.copyBadge?.remove();
        s.copyBadge = null;
      }
    }

    /** The area under the pointer, past the objects being dragged and the signs. */
    function areaUnder(drag: Drag): HTMLElement | null {
      const els = drag.group.map((g) => g.el);
      for (const el of doc.elementsFromPoint(drag.clientX, drag.clientY)) {
        if (els.some((g) => g.contains(el))) continue;
        return areaAround(el);
      }
      return null;
    }

    /** The object whose middle the pointer is over, among those that are targets, the top one first. */
    function objectUnder(drag: Drag): MoveItem | null {
      let best: MoveItem | null = null;
      for (const item of ctrl.items()) {
        if (drag.group.includes(item) || !item.el.hasAttribute("data-move-accepts")) continue;
        if (drag.group.some((g) => g.el.contains(item.el))) continue;
        const b: Box = drag.startOf(item);
        const rx = b.w * RIM;
        const ry = b.h * RIM;
        const inside = drag.x > b.x + rx && drag.x < b.x + b.w - rx && drag.y > b.y + ry && drag.y < b.y + b.h - ry;
        if (inside && (!best || item.z > best.z)) best = item;
      }
      return best;
    }

    ctrl.hooks.aim = (drag) => {
      const s = signsOf(drag.id);
      const els = drag.group.map((g) => g.el);
      // A window is moved, never dropped into something.
      if (els.some((el) => el.hasAttribute("data-move-window"))) return null;
      const under = areaUnder(drag);
      if (under && under !== area) {
        const other = moveAreaOf(under);
        if (other && accepts(under, els)) {
          unmark(s);
          showCopy(s, drag, false);
          return { into: other };
        }
        mark(s, drag, under, false);
        showCopy(s, drag, false);
        return { target: { el: under, accepted: false } };
      }
      const item = under === area ? objectUnder(drag) : null;
      if (item) {
        const accepted = accepts(item.el, els);
        mark(s, drag, item.el, accepted);
        showCopy(s, drag, accepted && drag.copy);
        return { target: { el: item.el, accepted } };
      }
      unmark(s);
      showCopy(s, drag, drag.copy && drag.origin !== null);
      return null;
    };

    ctrl.hooks.ended = (drag) => {
      const s = signs.get(drag.id);
      if (!s) return;
      unmark(s);
      showCopy(s, drag, false);
      signs.delete(drag.id);
    };

    function detailOf(drag: Drag, target: HTMLElement, into: DropDetail["into"]): DropDetail {
      return {
        objects: drag.group.map((g) => g.el),
        target,
        into,
        mode: drag.copy ? "copy" : "move",
        from: drag.origin ?? area,
        home: drag.group.map((g) => {
          const h = drag.homeOf(g);
          const { bounds } = moveAreaOf(h.area)?.room() ?? ctrl.room();
          return { el: g.el, x: Math.round(h.x - bounds.x0), y: Math.round(h.y - bounds.y0) };
        }),
        places: into === "area" ? placesIn(ctrl, drag.group) : [],
        by: "pointer",
      };
    }

    ctrl.hooks.drop = (drag, target) => {
      const els = drag.group.map((g) => g.el);
      if (!target.accepted) {
        ctrl.announce(`${labelOfEl(target.el)} doesn't take ${namesOf(els)}; it went back.`);
        return "back";
      }
      const detail = detailOf(drag, target.el, "object");
      if (!send(target.el, DROP_EVENT, detail)) {
        ctrl.announce(`${namesOf(els)} went back.`);
        return "back";
      }
      if (detail.mode === "copy") {
        if (send(target.el, DROPPED_EVENT, detail))
          ctrl.announce(`${namesOf(els)} ${intoWords(target.el, null, "copy")}.`);
        return "back";
      }
      ctrl.pick([]);
      void shrinkInto(els, target.el).then(() => {
        const tell = send(target.el, DROPPED_EVENT, detail);
        // A page that kept an element here gets it back in sight.
        for (const el of els) {
          if (el.isConnected && areaAround(el.parentElement) === area) for (const a of el.getAnimations()) a.cancel();
        }
        if (tell) ctrl.announce(`${namesOf(els)} ${intoWords(target.el, null, "move")}.`);
      });
      return "taken";
    };

    ctrl.hooks.arrive = (drag) => {
      const els = drag.group.map((g) => g.el);
      const detail = detailOf(drag, area, "area");
      if (!send(area, DROP_EVENT, detail)) {
        ctrl.announce(`${namesOf(els)} went back.`);
        return false;
      }
      if (send(area, DROPPED_EVENT, detail))
        ctrl.announce(`${namesOf(els)} ${intoWords(area, drag.origin, detail.mode)}.`);
      return detail.mode === "move";
    };

    scope.onDispose(() => {
      for (const s of signs.values()) unmark(s);
      ctrl.hooks.aim = null;
      ctrl.hooks.drop = null;
      ctrl.hooks.arrive = null;
      ctrl.hooks.ended = null;
    });
  },
});

/** A free place for a box of this size in an area, as near its start and top as there is one. */
export function freePlace(ctrl: MoveArea, w: number, h: number, taken: readonly Box[]): readonly [number, number] {
  const { bounds, gap } = ctrl.measure();
  ctrl.measureSizes();
  const walls = [...ctrl.items().map((i) => ctrl.restOf(i)), ...taken];
  const box: Box = { x: bounds.x0, y: bounds.y0, w, h };
  const free = nearestFree([box], walls, bounds, gap);
  return free ? [box.x + free[0], box.y + free[1]] : [bounds.x0, bounds.y0];
}

/**
 * Moves (or, as asked, copies) objects into a target without dragging, as the menu's Move to does: the same event the
 * page can cancel, the same signs of what happened. Returns whether they went.
 */
export function dropInto(
  objects: readonly HTMLElement[],
  target: HTMLElement,
  mode: "move" | "copy" = "move",
): boolean {
  const fromEl = areaAround(objects[0]?.parentElement ?? null);
  const from = moveAreaOf(fromEl);
  if (!from || !fromEl || !accepts(target, objects)) return false;
  const items = objects.flatMap((el) => {
    const item = from.itemOf(el);
    return item ? [item] : [];
  });
  const { bounds } = from.room();
  const home = items.map((i) => {
    const r = from.restOf(i);
    return { el: i.el, x: Math.round(r.x - bounds.x0), y: Math.round(r.y - bounds.y0) };
  });
  const into = moveAreaOf(target);
  const words = (): string => `${namesOf(objects)} ${intoWords(target, fromEl, mode)}.`;
  if (into) {
    // Into an area: each to a free place there, near its start.
    const taken: Box[] = [];
    const places = items.map((i) => {
      const [x, y] = freePlace(into, i.w, i.h, taken);
      taken.push({ x, y, w: i.w, h: i.h });
      return { el: i.el, x, y };
    });
    const { bounds: there } = into.room();
    const detail: DropDetail = {
      objects,
      target,
      into: "area",
      mode,
      from: fromEl,
      home,
      places: places.map((p) => ({ el: p.el, x: Math.round(p.x - there.x0), y: Math.round(p.y - there.y0) })),
      by: "menu",
    };
    if (!send(target, DROP_EVENT, detail)) return false;
    if (mode === "move") for (const p of places) into.take(p.el, p.x, p.y);
    if (send(target, DROPPED_EVENT, detail)) into.announce(words());
    return true;
  }
  const detail: DropDetail = { objects, target, into: "object", mode, from: fromEl, home, places: [], by: "menu" };
  if (!send(target, DROP_EVENT, detail)) return false;
  if (mode === "copy") {
    if (send(target, DROPPED_EVENT, detail)) from.announce(words());
    return true;
  }
  from.pick([]);
  void shrinkInto(objects, target).then(() => {
    if (send(target, DROPPED_EVENT, detail)) from.announce(words());
  });
  return true;
}

/** The area around the one objects are in, such as the desk around an open folder; null when there is none. */
export function outerAreaOf(objects: readonly HTMLElement[]): HTMLElement | null {
  const own = areaAround(objects[0]?.parentElement ?? null);
  return own ? areaAround(own.parentElement) : null;
}

/** Moves objects out of the area they are in, into the one around it. */
export function moveOut(objects: readonly HTMLElement[]): boolean {
  const outer = outerAreaOf(objects);
  return outer ? dropInto(objects, outer) : false;
}

export { labelOfEl as targetLabel };
