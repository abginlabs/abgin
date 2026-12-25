// Abgin Move, resizing: an object with data-move-resize gets four sides and four corners to pull, or only the ones the
// attribute names (start, end, top, bottom, top-start, top-end, bottom-start, bottom-end).
//
//   <article class="card" data-move="note" data-move-resize>…</article>
//   <article class="card" data-move="list" data-move-resize="end bottom bottom-end">…</article>
//
// The opposite side stays where it is. Shift keeps the shape, Alt pulls both sides from the middle, Ctrl or Cmd turns
// snapping off, Escape puts it back. The smallest and largest size come from the object's own min and max sizes in CSS,
// and from its content, which is never cut: a narrower card grows taller. The area's edges and its rule count too: in
// Block and Push a side stops at a neighbor, in Settle and Swap a size that covers a neighbor finds the nearest free place
// when it is let go. The size is kept in --ab-move-width and --ab-move-height.
//
// Without a pointer: Alt with an arrow key resizes the focused object (Shift for longer steps), and buttons with
// data-move-size="wider|narrower|taller|shorter" and data-move-for="<area id>" resize the picked ones. After each resize
// the area sends abgin:resize with the names, places and sizes.

import { animate } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import {
  clear,
  furthest,
  moved,
  nearestFree,
  overlaps,
  pulled,
  type Bounds,
  type Box,
  type Grip,
  type SizeLimits,
} from "./geometry.ts";
import {
  BUTTON_STEP,
  KEY_STEP,
  KEY_STEP_LONG,
  classOf,
  labelOf,
  moveArea,
  moveAreaOf,
  type MoveArea,
  type Guide,
  type MoveItem,
} from "./area.ts";
import { RESIZE_EVENT } from "./events.ts";
import { wordsOf, type MoveWords } from "./words.ts";

export { RESIZE_EVENT };

const RESIZE_WORDS: Pick<MoveWords, "noRoomForSize" | "cantResizeWay" | "sizeNow" | "cantResize" | "pickResizable"> = {
  noRoomForSize: "There is no free place for that size; it went back.",
  cantResizeWay: (name, larger) => `${name} can't get ${larger ? "larger" : "smaller"} that way.`,
  sizeNow: (name, width, height) => `${name} is now ${String(width)} by ${String(height)}.`,
  cantResize: (name) => `${name} can't be resized.`,
  pickResizable: "Pick an object that can be resized first.",
};

export interface ResizeDetail {
  readonly resized: readonly {
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[];
  readonly by: "pointer" | "keyboard" | "button";
}

const GRIPS: Readonly<Record<string, Grip>> = {
  "top-start": { x: -1, y: -1 },
  top: { x: 0, y: -1 },
  "top-end": { x: 1, y: -1 },
  end: { x: 1, y: 0 },
  "bottom-end": { x: 1, y: 1 },
  bottom: { x: 0, y: 1 },
  "bottom-start": { x: -1, y: 1 },
  start: { x: -1, y: 0 },
};
const ALL = /* @__PURE__ */ Object.keys(GRIPS);

interface Grab {
  readonly id: number;
  readonly item: MoveItem;
  readonly grip: Grip;
  readonly handle: HTMLElement;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
  keepShape: boolean;
  fromCenter: boolean;
  free: boolean;
  readonly from: Box;
  readonly before: Sized;
  readonly limits: SizeLimits;
  readonly others: readonly Box[];
  /** Every other object, for snapping: also those that are no wall, as in Overlap. */
  readonly near: readonly Box[];
  readonly resume: () => void;
  now: Box;
}

/** What an object's own style said about its size before a resize. */
interface Sized {
  readonly sized: boolean;
  readonly width: string;
  readonly height: string;
}

const px = (value: string, fallback: number): number => {
  const n = Number.parseFloat(value);
  return value.endsWith("px") && Number.isFinite(n) ? n : fallback;
};

/** Mount it on a .move-area, beside moveArea; it mounts moveArea if that isn't mounted yet. */
export const moveResize: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-resize",
  setup(area, scope) {
    moveArea.mount(area);
    const found = moveAreaOf(area);
    if (!found) return;
    const ctrl: MoveArea = found;
    const grabs = new Map<number, Grab>();
    const doc = area.ownerDocument;
    const say = (): typeof RESIZE_WORDS => wordsOf(area, RESIZE_WORDS);

    // ---- The grips: spans inside each object that can be resized, kept in step with the attribute.

    function equip(el: HTMLElement): void {
      const value = el.getAttribute("data-move-resize");
      const wanted = value === null ? [] : value.trim() ? value.trim().split(/\s+/) : ALL;
      for (const grip of [...el.querySelectorAll<HTMLElement>(":scope > [data-move-grip]")]) {
        if (!wanted.includes(grip.dataset["moveGrip"] ?? "")) grip.remove();
      }
      for (const name of wanted) {
        if (!GRIPS[name] || el.querySelector(`:scope > [data-move-grip="${name}"]`)) continue;
        const grip = doc.createElement("span");
        grip.className = classOf(area, "move-grip");
        grip.dataset["moveGrip"] = name;
        grip.setAttribute("aria-hidden", "true");
        el.append(grip);
      }
    }
    const equipAll = (): void => {
      for (const child of area.children)
        if (child instanceof HTMLElement && child.hasAttribute("data-move")) equip(child);
    };
    scope
      .track(
        new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === "childList") equipAll();
            else if (record.target instanceof HTMLElement && record.target.parentElement === area) equip(record.target);
          }
        }),
      )
      .observe(area, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-move-resize"] });
    equipAll();
    scope.onDispose(() => {
      for (const grip of area.querySelectorAll("[data-move-grip]")) grip.remove();
    });

    // ---- Sizes.

    const sizedOf = (el: HTMLElement): Sized => ({
      sized: el.hasAttribute("data-move-sized"),
      width: el.style.getPropertyValue("--ab-move-width"),
      height: el.style.getPropertyValue("--ab-move-height"),
    });

    function setSize(item: MoveItem, w: number, h: number): void {
      item.el.setAttribute("data-move-sized", "");
      item.el.style.setProperty("--ab-move-width", `${w}px`);
      item.el.style.setProperty("--ab-move-height", `${h}px`);
      item.w = w;
      item.h = h;
    }

    function restore(item: MoveItem, before: Sized): void {
      item.el.toggleAttribute("data-move-sized", before.sized);
      item.el.style.setProperty("--ab-move-width", before.width);
      item.el.style.setProperty("--ab-move-height", before.height);
      item.w = item.el.offsetWidth;
      item.h = item.el.offsetHeight;
    }

    /** Reads an object at another size for a moment. The size in its style attribute comes back after. */
    function readAt(el: HTMLElement, sizes: Record<string, string>, read: () => number): number {
      const own = Object.keys(sizes).map(
        (name) => [name, el.style.getPropertyValue(name), el.style.getPropertyPriority(name)] as const,
      );
      for (const [name, size] of Object.entries(sizes)) el.style.setProperty(name, size, "important");
      const found = read();
      for (const [name, size, priority] of own) el.style.setProperty(name, size, priority);
      return found;
    }

    /** The smallest and largest size: the object's own CSS, its content, and the room in the area. */
    function limitsOf(item: MoveItem, bounds: Bounds): SizeLimits {
      const el = item.el;
      const style = getComputedStyle(el);
      const content = readAt(el, { "inline-size": "min-content" }, () => el.offsetWidth);
      return {
        minW: Math.max(px(style.minInlineSize, 0), content),
        maxW: Math.min(px(style.maxInlineSize, Infinity), bounds.x1 - bounds.x0),
        minH: px(style.minBlockSize, 0),
        maxH: Math.min(px(style.maxBlockSize, Infinity), bounds.y1 - bounds.y0),
      };
    }

    /** How tall the content needs the object to be at a width. */
    const contentHeight = (el: HTMLElement, w: number): number =>
      readAt(el, { "inline-size": `${w}px`, "block-size": "auto" }, () => el.offsetHeight);

    /**
     * The box a resize ends at, from `from` toward `target`: inside the area, clear of the neighbors in Block and Push,
     * and tall enough for the content. Each axis goes as far as it can on its own, unless the shape is kept.
     */
    function settleSize(
      item: MoveItem,
      from: Box,
      target: Box,
      others: readonly Box[],
      keepShape: boolean,
      topPulled: boolean,
    ): Box {
      const { bounds, gap } = ctrl.room();
      const solid = ctrl.rule(item) === "block" || ctrl.rule(item) === "push";
      const walls = solid ? others : [];
      const ok = (box: Box): boolean => clear(box, from, walls, bounds, gap);
      let box: Box;
      if (keepShape) box = furthest(from, target, ok);
      else {
        const alongX = furthest(from, { x: target.x, w: target.w, y: from.y, h: from.h }, ok);
        box = furthest(alongX, { x: alongX.x, w: alongX.w, y: target.y, h: target.h }, ok);
      }
      // A window's content scrolls by itself, so a window may be shorter than it.
      const need = item.el.hasAttribute("data-move-window") ? 0 : contentHeight(item.el, box.w);
      if (box.h < need - 0.5) {
        // The content is never cut: the object grows down, or up when its top was pulled.
        box = { ...box, y: topPulled ? box.y + box.h - need : box.y, h: need };
      }
      return box;
    }

    function show(item: MoveItem, box: Box): void {
      setSize(item, box.w, box.h);
      item.x = box.x;
      item.y = box.y;
      item.sx.set(box.x);
      item.sy.set(box.y);
      ctrl.write(item);
    }

    function send(items: readonly MoveItem[], by: ResizeDetail["by"]): void {
      const detail: ResizeDetail = {
        by,
        resized: items.map((item) => {
          // From the start and top of the room, as abgin:move and placeOf() say it.
          const rest = ctrl.restOf(item);
          const { bounds } = ctrl.room();
          return {
            name: item.name,
            x: Math.round(rest.x - bounds.x0),
            y: Math.round(rest.y - bounds.y0),
            width: Math.round(item.w),
            height: Math.round(item.h),
          };
        }),
      };
      area.dispatchEvent(new CustomEvent<ResizeDetail>(RESIZE_EVENT, { bubbles: true, detail }));
    }

    /**
     * After a resize, in Settle and Swap: a size that covers a neighbor goes to the nearest free place, or back when
     * there is none. Returns false when it went back.
     */
    function land(item: MoveItem, box: Box, others: readonly Box[], from: Box, before: Sized): boolean {
      const rule = ctrl.rule(item);
      const { bounds, gap } = ctrl.measure();
      if ((rule === "settle" || rule === "swap") && others.some((o) => overlaps(box, o, gap))) {
        const free = nearestFree([box], others, bounds, gap);
        if (!free) {
          restore(item, before);
          ctrl.glide(item, from.x, from.y);
          ctrl.announce(say().noRoomForSize);
          return false;
        }
        const at = moved(box, free[0], free[1]);
        ctrl.glide(item, at.x, at.y);
        return true;
      }
      item.wantX = box.x;
      item.wantY = box.y;
      return true;
    }

    // ---- Pulling a grip.

    const frame = (): boolean => {
      for (const grab of grabs.values()) follow(grab);
      return grabs.size > 0;
    };

    function follow(grab: Grab): void {
      const { sign, zoom } = ctrl.room();
      let dx = ((grab.lastX - grab.startX) * sign) / zoom;
      let dy = (grab.lastY - grab.startY) / zoom;
      const snap = grab.free || grab.keepShape || grab.fromCenter ? null : ctrl.hooks.snap;
      let guides: readonly Guide[] = [];
      if (snap) {
        const rough = pulled(grab.from, grab.grip, dx, dy, grab.limits);
        const snapped = snap.edges(rough, grab.grip.x, grab.grip.y, grab.near);
        dx += snapped.dx;
        dy += snapped.dy;
        guides = snapped.guides;
      }
      const options = { keepShape: grab.keepShape, fromCenter: grab.fromCenter };
      const target = pulled(grab.from, grab.grip, dx, dy, grab.limits, options);
      const box = settleSize(grab.item, grab.from, target, grab.others, grab.keepShape, grab.grip.y === -1);
      grab.now = box;
      show(grab.item, box);
      outline(grab.item, box, grab.others);
      if (snap) {
        const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.5;
        snap.show(
          guides.filter((g) =>
            g.axis === "x"
              ? same(box.x, target.x) && same(box.w, target.w)
              : same(box.y, target.y) && same(box.h, target.h),
          ),
        );
      }
    }

    /** In Settle and Swap: while a size covers a neighbor, an outline shows where it will land, or that it can't. */
    function outline(item: MoveItem, box: Box, others: readonly Box[]): void {
      const rule = ctrl.rule(item);
      const { bounds, gap } = ctrl.room();
      if ((rule !== "settle" && rule !== "swap") || !others.some((o) => overlaps(box, o, gap))) {
        ctrl.outline(item, null);
        return;
      }
      const free = nearestFree([box], others, bounds, gap);
      ctrl.outline(item, free ? moved(box, free[0], free[1]) : box, Boolean(free));
    }

    function finish(grab: Grab, keep: boolean): void {
      grabs.delete(grab.id);
      ctrl.outline(grab.item, null);
      ctrl.hooks.snap?.hide();
      grab.resume();
      const item = grab.item;
      if (keep) {
        if (land(item, grab.now, grab.others, grab.from, grab.before)) send([item], "pointer");
      } else {
        restore(item, grab.before);
        show(item, { ...grab.from, w: item.w, h: item.h });
        item.wantX = grab.from.x;
        item.wantY = grab.from.y;
      }
      if (!grabs.size) area.removeAttribute("data-move-resizing");
      if (grab.handle.hasPointerCapture(grab.id)) grab.handle.releasePointerCapture(grab.id);
    }

    scope.listen(area, "pointerdown", (event) => {
      const e = event as PointerEvent;
      if (e.button !== 0 || grabs.has(e.pointerId)) return;
      const gripEl = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-move-grip]") : null;
      const grip = GRIPS[gripEl?.dataset["moveGrip"] ?? ""];
      const item = ctrl.itemOf(gripEl);
      if (!gripEl || !grip || !item || ctrl.isLocked(item) || ctrl.dragging(item)) return;
      e.preventDefault();
      if (!item.el.hasAttribute("data-move-picked")) ctrl.pick([item]);
      ctrl.raise([item]);
      const { bounds } = ctrl.measure();
      ctrl.measureSizes();
      // An object still settling after a glide, as a window that just took a half, may stand a fraction of a pixel
      // outside the area: the pull starts from where it comes to rest, or no size would fit.
      const from = ctrl.restOf(item);
      item.sx.set((item.x = from.x));
      item.sy.set((item.y = from.y));
      grabs.set(e.pointerId, {
        id: e.pointerId,
        item,
        grip,
        handle: gripEl,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        keepShape: e.shiftKey,
        fromCenter: e.altKey,
        free: e.ctrlKey || e.metaKey,
        from,
        before: sizedOf(item.el),
        limits: limitsOf(item, bounds),
        others: ctrl
          .items()
          .filter((i) => i !== item && ctrl.meets(i))
          .map((i) => ctrl.restOf(i)),
        near: ctrl
          .items()
          .filter((i) => i !== item)
          .map((i) => ctrl.restOf(i)),
        resume: ctrl.pause(),
        now: from,
      });
      gripEl.setPointerCapture(e.pointerId);
      area.setAttribute("data-move-resizing", "");
      doc.getSelection()?.removeAllRanges();
      animate(frame);
    });

    scope.listen(area, "pointermove", (event) => {
      const e = event as PointerEvent;
      const grab = grabs.get(e.pointerId);
      if (!grab) return;
      grab.lastX = e.clientX;
      grab.lastY = e.clientY;
      grab.keepShape = e.shiftKey;
      grab.fromCenter = e.altKey;
      grab.free = e.ctrlKey || e.metaKey;
    });
    scope.listen(area, "pointerup", (event) => {
      const grab = grabs.get((event as PointerEvent).pointerId);
      if (!grab) return;
      // A release can come before the next frame: the size first catches up with the last move.
      follow(grab);
      finish(grab, true);
    });
    const cancel = (event: Event): void => {
      const grab = grabs.get((event as PointerEvent).pointerId);
      if (grab) finish(grab, false);
    };
    scope.listen(area, "pointercancel", cancel);
    scope.listen(area, "lostpointercapture", cancel);
    // Shift and Alt pressed or let go while the pointer rests change the box too.
    const keys = (event: Event): void => {
      const e = event as KeyboardEvent;
      for (const grab of grabs.values()) {
        grab.keepShape = e.shiftKey;
        grab.fromCenter = e.altKey;
        grab.free = e.ctrlKey || e.metaKey;
      }
      if (grabs.size && e.key === "Alt") e.preventDefault();
    };
    scope.listen(doc, "keyup", keys);
    scope.listen(
      doc,
      "keydown",
      (event) => {
        const e = event as KeyboardEvent;
        if (e.key === "Escape" && grabs.size) {
          e.preventDefault();
          for (const grab of [...grabs.values()]) finish(grab, false);
          return;
        }
        keys(event);
      },
      true,
    );

    // ---- Without a pointer: Alt with an arrow on the focused object, and the size buttons on the picked ones.

    function resizeBy(targets: readonly MoveItem[], dw: number, dh: number, by: "keyboard" | "button"): void {
      const { bounds } = ctrl.measure();
      ctrl.measureSizes();
      const done: MoveItem[] = [];
      for (const item of targets) {
        const from = ctrl.restOf(item);
        const others = ctrl
          .items()
          .filter((i) => i !== item && ctrl.meets(i))
          .map((i) => ctrl.restOf(i));
        const before = sizedOf(item.el);
        const grip: Grip = { x: dw ? 1 : 0, y: dh ? 1 : 0 };
        const target = pulled(from, grip, dw, dh, limitsOf(item, bounds));
        const resume = ctrl.pause();
        const box = settleSize(item, from, target, others, false, false);
        resume();
        if (Math.abs(box.w - from.w) < 0.5 && Math.abs(box.h - from.h) < 0.5) {
          ctrl.announce(say().cantResizeWay(labelOf(item), dw > 0 || dh > 0));
          continue;
        }
        show(item, box);
        if (!land(item, box, others, from, before)) continue;
        ctrl.announce(say().sizeNow(labelOf(item), Math.round(box.w), Math.round(box.h)));
        done.push(item);
      }
      if (done.length) send(done, by);
    }

    const canResize = (item: MoveItem): boolean => item.el.hasAttribute("data-move-resize") && !ctrl.isLocked(item);

    scope.listen(area, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (!e.altKey) return;
      const item = e.target instanceof HTMLElement && e.target.hasAttribute("data-move") ? ctrl.itemOf(e.target) : null;
      const arrows: Record<string, readonly [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const arrow = arrows[e.key];
      if (!item || !arrow) return;
      // Alt with an arrow would go back or forward in the browser's history.
      e.preventDefault();
      if (!canResize(item)) {
        ctrl.announce(say().cantResize(labelOf(item)));
        return;
      }
      const { sign } = ctrl.measure();
      const size = e.shiftKey ? KEY_STEP_LONG : KEY_STEP;
      resizeBy([item], arrow[0] * size * sign, arrow[1] * size, "keyboard");
    });

    scope.listen(doc, "click", (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-move-size]") : null;
      if (!button || !area.id || button.dataset["moveFor"] !== area.id) return;
      const ways: Record<string, readonly [number, number]> = {
        wider: [1, 0],
        narrower: [-1, 0],
        taller: [0, 1],
        shorter: [0, -1],
      };
      const way = ways[button.dataset["moveSize"] ?? ""];
      if (!way) return;
      const targets = ctrl.picked().filter(canResize);
      if (!targets.length) {
        ctrl.announce(say().pickResizable);
        return;
      }
      const size = Number.parseFloat(button.dataset["moveStep"] ?? "") || BUTTON_STEP;
      resizeBy(targets, way[0] * size, way[1] * size, "button");
    });

    scope.onDispose(() => {
      for (const grab of [...grabs.values()]) finish(grab, false);
    });
  },
});
