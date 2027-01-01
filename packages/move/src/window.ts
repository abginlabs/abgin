// Abgin Move, windows: an object with data-move-window is a window, with a title bar to move it by, buttons to minimize,
// maximize and close it, and content below that scrolls by itself. Mount moveWindows on the area beside the others:
//
//   <section class="card move-window" data-move="notes" data-move-window data-move-resize>
//     <header class="window-bar" data-move-handle><h2 class="window-bar-title">Notes</h2></header>
//     <div class="move-window-body">…</div>
//   </section>
//
// The bar is the window bar of @abgin/css (components/window-bar.css), in the layout its class or the page's data-window-bar
// gives it, and the buttons come into it, named in aria-label. Buttons the page writes itself stay as they are: a
// .window-bar-buttons with one, two or all three. An icon in the title stands for the window in the dock too. A window
// always overlaps, also on a desk whose icons settle, and a press or focus in it makes it the active one, in front: the
// others have data-inactive. Maximize fills the area (data-maximized), halves and quarters come from a drag to an edge or
// a corner (data-move-zones="off" on the area turns that off), and the old place and size come back on restore or when it
// is pulled away. A dock at the bottom of the area lists the windows; it lies over the area's lower edge and moves nothing
// there, and only a window in a zone leaves room for it. A window that closes and opens again comes back to its last place
// and size. Ctrl+Shift with the arrows takes halves, maximizes and restores the window the focus is in.
//
// openWindow() opens one, closeWindow() asks the page with abgin:close, which it may cancel, and the area sends
// abgin:closed once it is gone. The state is in attributes, so ./layout.ts keeps it and ./history.ts undoes it:
// data-move-zone (a name, such as max, start or end-third, or four lines from 0 to 1, as a pulled edge leaves them),
// data-move-minimized, and the old place and size in data-move-restore. Windows in zones that meet share that edge:
// pulling it moves them all, and each keeps its share when the room changes. ./snap-layouts.ts offers more zones at the
// maximize button.

import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import { toolbar } from "@abgin/ui/toolbar";
import {
  areaAround,
  classOf,
  isClosed,
  moveArea,
  moveAreaOf,
  type Drag,
  type MoveArea,
  type MoveItem,
} from "./area.ts";
import { CLOSE_EVENT, CLOSED_EVENT, MENU_EVENT, RESIZE_EVENT, WINDOW_EVENT } from "./events.ts";
import {
  boxShare,
  keepsSides,
  linesOf,
  pullShares,
  shareBox,
  shareOf,
  type Box,
  type Share,
  type Zone,
  type ZoneLines,
} from "./geometry.ts";
import type { MenuDetail } from "./menu.ts";
import type { ResizeDetail } from "./resize.ts";
import { ENGLISH_PART, seenAt, wordsOf, type MoveWords } from "./words.ts";
import { barDressers, iconOf, titleOf, zoneRooms } from "./window-parts.ts";

export { CLOSE_EVENT, CLOSED_EVENT, WINDOW_EVENT };

export type { Zone, ZoneLines };

export interface CloseDetail {
  readonly window: HTMLElement;
}
export interface WindowDetail {
  readonly window: HTMLElement;
  readonly state: Zone | ZoneLines | "normal" | "minimized";
}

/** How near an edge of the room the pointer brings a window into a half, a quarter or the whole, in CSS pixels. */
const EDGE = 24;
/** Under this width of the room, windows open maximized and the dock switches between them, in CSS pixels. */
const SMALL = 600;
/** The narrowest and the lowest a window may get when others share the edge that is pulled, in CSS pixels. */
const LEAST = [160, 120] as const;
const FIELDS = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

const WINDOW_WORDS: Pick<
  MoveWords,
  | "windowRole"
  | "window"
  | "minimize"
  | "maximize"
  | "restore"
  | "close"
  | "windowPlaced"
  | "minimized"
  | "shown"
  | "closed"
  | "dock"
  | "dockMinimized"
> = {
  windowRole: "window",
  window: "Window",
  minimize: (title) => `Minimize ${title}`,
  maximize: (title) => `Maximize ${title}`,
  restore: (title) => `Restore ${title}`,
  close: (title) => `Close ${title}`,
  windowPlaced: (title, place) =>
    `${title} ${
      place === "max"
        ? "maximized"
        : place === "normal"
          ? "restored"
          : place === "part"
            ? "in a part of the room"
            : `in the ${ENGLISH_PART(place)}`
    }.`,
  minimized: (title) => `${title} minimized.`,
  shown: (title) => `${title} shown.`,
  closed: (title) => `${title} closed.`,
  dock: "Windows",
  dockMinimized: "Minimized",
};
const say = (el: Element): typeof WINDOW_WORDS => wordsOf(el, WINDOW_WORDS);

/** What the buttons of a window bar do, by the end of their class. */
const ACTIONS = ["minimize", "maximize", "close"] as const;

let ids = 0;

/** The controller of an area's windows, for openWindow and closeWindow. */
interface Windows {
  open(win: HTMLElement, at?: { readonly x: number; readonly y: number }, opener?: HTMLElement | null): void;
  close(win: HTMLElement): boolean;
  zone(win: HTMLElement, zone: Zone | ZoneLines | null): void;
  minimize(win: HTMLElement): void;
  show(win: HTMLElement): void;
}
const controllers = new WeakMap<HTMLElement, Windows>();

/**
 * Opens a window in an area: it is added when it isn't there yet, at `at` (from the start and top of the room) or a
 * little below the last one, comes to the front and gets the focus. On a small area it opens maximized.
 */
export function openWindow(
  area: HTMLElement,
  win: HTMLElement,
  at?: { readonly x: number; readonly y: number },
  opener?: HTMLElement | null,
): void {
  controllers.get(area)?.open(win, at, opener);
}

/** Asks to close a window; false when the page kept it open. */
export function closeWindow(win: HTMLElement): boolean {
  const area = areaAround(win.parentElement);
  return area ? (controllers.get(area)?.close(win) ?? false) : false;
}

/** Sends a window to the dock, as its button does. openWindow() brings it back. */
export function minimizeWindow(win: HTMLElement): void {
  const area = areaAround(win.parentElement);
  if (area) controllers.get(area)?.minimize(win);
}

/**
 * Puts a window in a zone, or back to its own place and size with null. A zone is a name, such as "end-third", or its
 * four lines from 0 to 1: the start, the top, the end and the bottom, as in "0 0 0.4 1".
 */
export function setZone(win: HTMLElement, zone: Zone | ZoneLines | null): void {
  const area = areaAround(win.parentElement);
  if (area) controllers.get(area)?.zone(win, zone);
}

/** Mount it on a .move-area, beside moveArea; it mounts moveArea if it isn't mounted yet. */
export const moveWindows: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-windows",
  setup(area, scope) {
    moveArea.mount(area);
    const found = moveAreaOf(area);
    if (!found) return;
    const ctrl: MoveArea = found;
    const doc = area.ownerDocument;
    const openers = new WeakMap<HTMLElement, HTMLElement | null>();
    /** Where each window stood when it closed, by its name, from the start and top of the room. */
    interface Place {
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
      readonly sized: boolean;
      readonly zone: string | null;
      readonly restore: string | null;
    }
    const places = new Map<string, Place>();
    let active: HTMLElement | null = null;
    /** Windows this part changed this moment: its own changes need no fitting again. */
    const mine = new Set<HTMLElement>();
    /** Windows whose size glides now, and when that ends. */
    const glides = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    const windows = (): HTMLElement[] =>
      [...area.children].filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute("data-move-window") && !isClosed(el),
      );
    const windowOf = (node: EventTarget | null): HTMLElement | null => {
      const win = node instanceof Element ? node.closest<HTMLElement>("[data-move-window]") : null;
      return win && win.parentElement === area ? win : null;
    };
    const reduced = (): boolean => motionScale(area) === 0;
    const scale = (): number => motionScale(area) || 1;
    const small = (): boolean => {
      const { bounds } = ctrl.measure();
      return bounds.x1 - bounds.x0 < SMALL;
    };
    const tell = (win: HTMLElement, state: WindowDetail["state"]): void => {
      area.dispatchEvent(
        new CustomEvent<WindowDetail>(WINDOW_EVENT, { bubbles: true, detail: { window: win, state } }),
      );
    };

    // ---- Dressing: the buttons, the name and the rule of a window.

    /** Windows whose buttons are ours, and named after the title. */
    const named = new WeakSet<HTMLElement>();
    function dress(win: HTMLElement): void {
      if (!win.hasAttribute("data-move-overlap")) win.dataset["moveOverlap"] = "overlap";
      win.setAttribute("role", "dialog");
      win.setAttribute("aria-roledescription", say(area).windowRole);
      const title = win.querySelector<HTMLElement>(`.${classOf(area, "window-bar-title")}`);
      if (title) {
        if (!title.id) title.id = `move-window-title-${String(++ids)}`;
        win.setAttribute("aria-labelledby", title.id);
      }
      win.toggleAttribute("data-inactive", win !== active);
      const bar = win.querySelector<HTMLElement>(`.${classOf(area, "window-bar")}`);
      if (bar && !bar.querySelector(`.${classOf(area, "window-bar-buttons")}`)) {
        const group = doc.createElement("div");
        group.className = classOf(area, "window-bar-buttons");
        // The bar draws the signs.
        for (const action of ACTIONS) {
          const b = doc.createElement("button");
          b.type = "button";
          b.className = classOf(area, `btn btn-circle window-bar-${action}`);
          group.append(b);
        }
        bar.append(group);
        named.add(win);
      }
      if (named.has(win))
        for (const action of ACTIONS)
          bar
            ?.querySelector(`.${classOf(area, `window-bar-${action}`)}`)
            ?.setAttribute("aria-label", say(area)[action](titleOf(win)));
      barDressers.get(area)?.(win);
      showMaximized(win);
    }

    function showMaximized(win: HTMLElement): void {
      const max = win.querySelector<HTMLElement>(`.${classOf(area, "window-bar-maximize")}`);
      const on = win.getAttribute("data-move-zone") === "max";
      const { bounds } = room();
      win.toggleAttribute("data-maximized", on);
      // From edge to edge of the area it has no round corners.
      win.toggleAttribute(
        "data-move-flush",
        on && bounds.x0 < 1 && bounds.y0 < 1 && bounds.x1 > area.clientWidth - 1 && bounds.y1 > area.clientHeight - 1,
      );
      max?.setAttribute("aria-label", on ? say(area).restore(titleOf(win)) : say(area).maximize(titleOf(win)));
    }

    /** The room of the zones: the area's, above the dock while it shows. */
    function room(): { bounds: { x0: number; y0: number; x1: number; y1: number }; gap: number } {
      const { bounds, gap } = ctrl.measure();
      const bar = pageDock ?? dock;
      if (bar.hidden || bar.parentElement !== area) return { bounds, gap };
      const top =
        (bar.getBoundingClientRect().top - area.getBoundingClientRect().top) / ctrl.room().zoom - area.clientTop;
      return { bounds: { ...bounds, y1: Math.max(bounds.y0, Math.min(bounds.y1, top - gap)) }, gap };
    }

    // ---- The active window: in front, with a deeper shadow and its title at full strength, the others quieter.

    function activate(win: HTMLElement | null, raise = true): void {
      if (win === active) {
        if (win && raise) bringForward(win);
        return;
      }
      active?.removeAttribute("data-move-active");
      active?.setAttribute("data-inactive", "");
      active = win;
      if (win) {
        win.setAttribute("data-move-active", "");
        win.removeAttribute("data-inactive");
        if (raise) bringForward(win);
      }
      updateDock();
    }

    function bringForward(win: HTMLElement): void {
      const item = ctrl.itemOf(win);
      const top = Math.max(0, ...ctrl.items().map((i) => i.z));
      if (item && item.z < top) ctrl.raise([item]);
    }

    // ---- Sizes and places.

    function put(item: MoveItem, box: Box, now: boolean): void {
      setSize(item.el, box.w, box.h);
      item.ends = !now && glides.has(item.el) ? { w: box.w, h: box.h } : null;
      ctrl.measureSizes();
      if (now || reduced()) {
        item.x = item.wantX = box.x;
        item.y = item.wantY = box.y;
        item.sx.set(box.x);
        item.sy.set(box.y);
        ctrl.write(item);
      } else ctrl.glide(item, box.x, box.y);
    }

    function setSize(el: HTMLElement, w: number, h: number): void {
      el.setAttribute("data-move-sized", "");
      el.style.setProperty("--ab-move-width", `${w}px`);
      el.style.setProperty("--ab-move-height", `${h}px`);
    }

    /** A window of its own size takes it back, but never more than the area: then it keeps a size that fits. */
    function ownSize(win: HTMLElement): void {
      win.removeAttribute("data-move-sized");
      win.style.removeProperty("--ab-move-width");
      win.style.removeProperty("--ab-move-height");
      fitSize(win);
    }

    /** A window is never wider or taller than the area. */
    function fitSize(win: HTMLElement): void {
      const { bounds } = ctrl.measure();
      const w = bounds.x1 - bounds.x0;
      const h = bounds.y1 - bounds.y0;
      if (win.offsetWidth > w + 0.5 || win.offsetHeight > h + 0.5)
        setSize(win, Math.min(win.offsetWidth, w), Math.min(win.offsetHeight, h));
      ctrl.measureSizes();
    }

    /** Sizes glide for a moment, when a window takes a zone or leaves it. */
    function easeSize(win: HTMLElement): void {
      if (reduced()) return;
      win.setAttribute("data-move-zoning", "");
      clearTimeout(glides.get(win));
      glides.set(
        win,
        setTimeout(() => {
          glides.delete(win);
          const item = ctrl.itemOf(win);
          if (item) item.ends = null;
          win.removeAttribute("data-move-zoning");
          // A size read while it glided, as by a drag that began then, is the size it ends with now.
          ctrl.measureSizes();
        }, 260 * scale()),
      );
    }

    function restoreBox(win: HTMLElement): (Box & { sized: boolean }) | null {
      const parts = (win.dataset["moveRestore"] ?? "").split(" ").map(Number);
      if (parts.length < 5 || parts.some((n) => !Number.isFinite(n))) return null;
      const [x = 0, y = 0, w = 0, h = 0, sized = 0] = parts;
      const { bounds } = ctrl.measure();
      const width = Math.min(w, bounds.x1 - bounds.x0);
      const height = Math.min(h, bounds.y1 - bounds.y0);
      return {
        x: Math.min(Math.max(bounds.x0, bounds.x0 + x), bounds.x1 - width),
        y: Math.min(Math.max(bounds.y0, bounds.y0 + y), bounds.y1 - height),
        w: width,
        h: height,
        sized: sized === 1,
      };
    }

    function keepRestore(win: HTMLElement, item: MoveItem): void {
      if (win.hasAttribute("data-move-restore")) return;
      const { bounds } = ctrl.measure();
      const box = ctrl.restOf(item);
      const sized = win.hasAttribute("data-move-sized") ? 1 : 0;
      win.dataset["moveRestore"] = [box.x - bounds.x0, box.y - bounds.y0, box.w, box.h, sized]
        .map((n) => String(Math.round(n * 10) / 10))
        .join(" ");
    }

    function zone(win: HTMLElement, next: Zone | ZoneLines | null, now = false): void {
      const item = ctrl.itemOf(win);
      if (!item) return;
      const was = win.getAttribute("data-move-zone");
      const share = shareOf(next);
      if (next === was || (next ? !share : !was)) return;
      mine.add(win);
      const { bounds, gap } = room();
      easeSize(win);
      if (next && share) {
        // One that was minimized this moment has its size again.
        ctrl.measureSizes();
        keepRestore(win, item);
        win.setAttribute("data-move-zone", next);
        put(item, shareBox(share, bounds, gap), now);
      } else {
        const back = restoreBox(win);
        win.removeAttribute("data-move-zone");
        win.removeAttribute("data-move-restore");
        if (back) {
          put(item, back, now);
          if (!back.sized) ownSize(win);
          // Its own size is the one it had when it took the zone; it glides there.
          if (!now && glides.has(win)) {
            item.ends = { w: back.w, h: back.h };
            ctrl.measureSizes();
          }
        }
      }
      showMaximized(win);
      const place = seenAt(next, ctrl.measure().sign === 1);
      if (!now) ctrl.changed("window", [item], place);
      tell(win, next ?? "normal");
      if (!now) ctrl.announce(say(area).windowPlaced(titleOf(win), place));
    }

    /** Windows in a zone follow the room when it changes; on a small area every window fills it. */
    function fit(): void {
      if (small()) for (const win of windows()) if (!win.hasAttribute("data-move-zone")) zone(win, "max", true);
      const { bounds, gap } = room();
      for (const win of windows()) {
        const share = shareOf(win.getAttribute("data-move-zone"));
        const item = ctrl.itemOf(win);
        if (!item) continue;
        showMaximized(win);
        if (share) put(item, shareBox(share, bounds, gap), true);
        else fitSize(win);
      }
    }

    // ---- Minimizing, showing, closing: toward the dock and back, or a short fade with reduced motion.

    function flyTo(win: HTMLElement, to: Element | null, away: boolean): Promise<void> {
      const from = win.getBoundingClientRect();
      const target = to?.getBoundingClientRect();
      const fade = [{ opacity: 1 }, { opacity: 0 }];
      let frames: Keyframe[] = fade;
      if (!reduced() && target && from.width && from.height) {
        // A transform is in the window's own pixels, the rectangles in the screen's.
        const zoom = ctrl.room().zoom;
        const dx = (target.left + target.width / 2 - (from.left + from.width / 2)) / zoom;
        const dy = (target.top + target.height / 2 - (from.top + from.height / 2)) / zoom;
        const s = Math.max(0.08, Math.min(target.width / from.width, target.height / from.height));
        frames = [
          { transform: "none", opacity: 1 },
          { transform: `translate(${String(dx)}px, ${String(dy)}px) scale(${String(s)})`, opacity: 0 },
        ];
      }
      if (!away) frames = [...frames].reverse();
      const duration = reduced() ? 120 : 240 * scale();
      const run = win.animate(frames, { duration, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      return run.finished.then(
        () => undefined,
        () => undefined,
      );
    }

    function minimize(win: HTMLElement): void {
      if (win.hasAttribute("data-move-minimized")) return;
      const hadFocus = win.contains(doc.activeElement);
      const target = dockButtonOf(win);
      void flyTo(win, target, true).then(() => {
        win.setAttribute("data-move-minimized", "");
        const item = ctrl.itemOf(win);
        if (item) ctrl.changed("window", [item], "minimized");
        if (active === win) activate(null);
        updateDock();
        if (hadFocus) dockButtonOf(win)?.focus();
      });
      tell(win, "minimized");
      ctrl.announce(say(area).minimized(titleOf(win)));
    }

    function show(win: HTMLElement): void {
      if (win.hasAttribute("data-move-minimized")) {
        win.removeAttribute("data-move-minimized");
        const item = ctrl.itemOf(win);
        if (item) ctrl.changed("window", [item], "shown");
        void flyTo(win, dockButtonOf(win), false);
        tell(win, (win.getAttribute("data-move-zone") as Zone | null) ?? "normal");
        ctrl.announce(say(area).shown(titleOf(win)));
      }
      activate(win);
      enter(win);
    }

    /** Where the focus was in each window: people come back to it, not to the frame. */
    const left = new WeakMap<HTMLElement, HTMLElement>();
    function enter(win: HTMLElement | null): void {
      if (!win) return;
      const last = left.get(win);
      if (last && win.contains(last)) last.focus({ preventScroll: true });
      if (!win.contains(doc.activeElement)) win.focus({ preventScroll: true });
    }

    function close(win: HTMLElement): boolean {
      const asked = win.dispatchEvent(
        new CustomEvent<CloseDetail>(CLOSE_EVENT, { bubbles: true, cancelable: true, detail: { window: win } }),
      );
      if (!asked) return false;
      const name = titleOf(win);
      const back = openers.get(win) ?? null;
      const hadFocus = win.contains(doc.activeElement) || doc.activeElement === doc.body;
      if (active === win) active = null;
      win.removeAttribute("data-move-active");
      const run = reduced()
        ? win.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80 })
        : win.animate(
            [
              { opacity: 1, transform: "none" },
              { opacity: 0, transform: "scale(0.96)" },
            ],
            { duration: 160 * scale(), easing: "cubic-bezier(0.3, 0, 1, 1)" },
          );
      // Kept, so it opens there again.
      const item = ctrl.itemOf(win);
      if (item && win.dataset["move"]) {
        const { bounds } = ctrl.measure();
        const rest = ctrl.restOf(item);
        places.set(win.dataset["move"], {
          x: rest.x - bounds.x0,
          y: rest.y - bounds.y0,
          w: rest.w,
          h: rest.h,
          sized: win.hasAttribute("data-move-sized"),
          zone: win.getAttribute("data-move-zone"),
          restore: win.getAttribute("data-move-restore"),
        });
      }
      // It is no longer a window people can reach while it goes.
      win.inert = true;
      const gone = (): void => {
        if (win.hasAttribute("data-move-keep")) {
          win.hidden = true;
          ctrl.forget(win);
        } else win.remove();
        updateDock();
        area.dispatchEvent(new CustomEvent<CloseDetail>(CLOSED_EVENT, { bubbles: true, detail: { window: win } }));
        if (hadFocus) {
          if (back?.isConnected) back.focus({ preventScroll: true });
          else enter(topmost());
        }
        ctrl.announce(say(area).closed(name));
      };
      run.finished.then(gone, gone);
      return true;
    }

    const topmost = (): HTMLElement | null => {
      const shown = windows().filter((w) => !w.hasAttribute("data-move-minimized"));
      shown.sort((a, b) => (ctrl.itemOf(b)?.z ?? 0) - (ctrl.itemOf(a)?.z ?? 0));
      return shown[0] ?? null;
    };

    function open(
      win: HTMLElement,
      at?: { readonly x: number; readonly y: number },
      opener?: HTMLElement | null,
    ): void {
      openers.set(win, opener === undefined ? (doc.activeElement as HTMLElement | null) : opener);
      if (win.parentElement === area && ctrl.itemOf(win)) {
        show(win);
        return;
      }
      win.hidden = win.inert = false;
      dress(win);
      const { bounds, gap } = ctrl.measure();
      // The window in front before this one: the new one opens a step below and after it.
      const last = topmost();
      const lastItem = last && !last.hasAttribute("data-move-zone") ? ctrl.itemOf(last) : null;
      const kept = at ? undefined : places.get(win.dataset["move"] ?? "");
      win.style.visibility = "hidden";
      area.append(win);
      if (kept?.sized) setSize(win, kept.w, kept.h);
      fitSize(win);
      const w = win.offsetWidth;
      const h = win.offsetHeight;
      // Where it was asked for; else a step below and after the window in front, or a third of the way down the room,
      // and back to the top start when the step would leave the room. A step is the height of a title bar, so each title
      // stays in sight.
      const bar = last?.querySelector<HTMLElement>("[data-move-handle]");
      const step = Math.max(gap * 2, bar?.offsetHeight ?? 0);
      let x = bounds.x0 + (bounds.x1 - bounds.x0 - w) / 2;
      let y = bounds.y0 + (bounds.y1 - bounds.y0 - h) / 3;
      if (at ?? kept) {
        const from = at ?? kept;
        x = bounds.x0 + (from?.x ?? 0);
        y = bounds.y0 + (from?.y ?? 0);
      } else if (lastItem) {
        const rest = ctrl.restOf(lastItem);
        x = rest.x + step;
        y = rest.y + step;
        if (x + w > bounds.x1 || y + h > bounds.y1) {
          x = bounds.x0 + step;
          y = bounds.y0 + step;
        }
      }
      const box = {
        x: Math.max(bounds.x0, Math.min(x, bounds.x1 - w)),
        y: Math.max(bounds.y0, Math.min(y, bounds.y1 - h)),
      };
      win.style.setProperty("--ab-move-x", `${String(box.x)}px`);
      win.style.setProperty("--ab-move-y", `${String(box.y)}px`);
      win.style.visibility = "";
      const item = ctrl.take(win, box.x, box.y);
      if (item && kept?.zone) {
        if (kept.restore) win.dataset["moveRestore"] = kept.restore;
        zone(win, kept.zone as Zone, true);
      } else if (item && small()) zone(win, "max", true);
      activate(win);
      updateDock();
      win.focus({ preventScroll: true });
      if (!reduced())
        win.animate(
          [
            { opacity: 0, transform: "scale(0.96)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 200 * scale(), easing: "cubic-bezier(0.2, 0, 0, 1)" },
        );
      else win.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
    }

    zoneRooms.set(area, (zone) => {
      const share = shareOf(zone);
      const { bounds, gap } = room();
      return share && shareBox(share, bounds, gap);
    });
    controllers.set(area, {
      open,
      close,
      zone: (win, z) => {
        zone(win, z);
      },
      minimize,
      show,
    });

    // ---- The dock: a toolbar of the windows, over the bottom of the area; a window in a zone stays above it. With
    // data-move-dock="apps" on the area it is the page's own dock with that id (@abgin/ui/dock): each of its icons
    // stands for the window whose name is its value, and stays when that window closes.

    const pageDock = doc.getElementById(area.dataset["moveDock"] ?? "");
    /** Icons this part added to the page's dock, for windows that have none there. */
    const added = new Set<HTMLElement>();
    const dock = doc.createElement("div");
    dock.className = classOf(area, "toolbar move-dock");
    dock.setAttribute("role", "toolbar");
    dock.setAttribute("aria-label", say(area).dock);
    dock.hidden = true;
    area.append(dock);
    toolbar.mount(dock);
    scope.onDispose(() => {
      toolbar.unmount(dock);
      dock.remove();
      for (const [win, timer] of glides) {
        clearTimeout(timer);
        win.removeAttribute("data-move-zoning");
        const item = ctrl.itemOf(win);
        if (item) item.ends = null;
      }
      glides.clear();
    });

    const pageItems = (): HTMLButtonElement[] =>
      pageDock ? [...pageDock.querySelectorAll<HTMLButtonElement>(`button.${classOf(area, "dock-item")}`)] : [];
    const dockButtonOf = (win: HTMLElement): HTMLButtonElement | null =>
      pageItems().find((b) => b.value === win.dataset["move"]) ??
      [...dock.querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.dataset["moveFor"] === win.dataset["move"],
      ) ??
      null;

    /** The windows a dock lists: all but those with data-move-dock="none", which the page brings back itself. */
    const listed = (): HTMLElement[] => windows().filter((win) => win.dataset["moveDock"] !== "none");

    /** Marks the open windows and the one in front on the page's dock. */
    function updatePageDock(page: HTMLElement): void {
      const list = windows();
      for (const win of list) {
        const name = win.dataset["move"] ?? "";
        if (win.dataset["moveDock"] === "none" || pageItems().some((b) => b.value === name)) continue;
        const b = doc.createElement("button");
        b.type = "button";
        b.value = name;
        const icon = iconOf(win)?.cloneNode(true) ?? titleOf(win)[0] ?? "";
        // As its neighbors: an app icon in a dock of app icons.
        const model = pageItems().find((other) => other.classList.contains(classOf(area, "app-icon")));
        if (model) {
          const free = model.classList.contains(classOf(area, "app-icon-free"));
          b.className = classOf(area, `app-icon dock-item${free ? " app-icon-free" : ""}`);
          const face = doc.createElement("span");
          face.className = classOf(area, "app-icon-face");
          face.append(icon);
          b.append(face);
        } else {
          b.className = classOf(area, "btn dock-item");
          b.append(icon);
        }
        const label = doc.createElement("span");
        label.className = classOf(area, "dock-label");
        label.textContent = titleOf(win);
        b.append(label);
        added.add(b);
        page.append(b);
      }
      for (const b of pageItems()) {
        const win = list.find((w) => w.dataset["move"] === b.value);
        if (!win && added.delete(b)) {
          b.remove();
          continue;
        }
        const label = win && added.has(b) && b.querySelector(`.${classOf(area, "dock-label")}`);
        if (label) label.textContent = titleOf(win);
        const minimized = win?.hasAttribute("data-move-minimized") ?? false;
        b.toggleAttribute("data-running", win !== undefined);
        if (win && win === active && !minimized) b.setAttribute("aria-current", "true");
        else b.removeAttribute("aria-current");
        if (minimized) b.setAttribute("aria-description", say(area).dockMinimized);
        else b.removeAttribute("aria-description");
      }
    }
    if (pageDock) {
      scope.listen(pageDock, "click", (event) => {
        const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button") : null;
        const win = windows().find((w) => w.dataset["move"] === b?.value);
        // The second press of a double click means the same window, so it doesn't send it away again.
        if (!win || win.inert || (event as MouseEvent).detail > 1) return;
        if (win.hasAttribute("data-move-minimized") || win !== active) show(win);
        else minimize(win);
      });
      scope.onDispose(() => {
        for (const b of added) b.remove();
      });
    }

    function updateDock(): void {
      if (pageDock) {
        updatePageDock(pageDock);
        return;
      }
      // A page that empties the area takes the dock too: it comes back, and it comes last, so Tab goes through the
      // windows first. One that holds the focus stays where it is.
      if (dock.parentElement !== area || (area.lastElementChild !== dock && !dock.contains(doc.activeElement)))
        area.append(dock);
      const list = listed();
      const had = new Map(
        [...dock.querySelectorAll<HTMLButtonElement>("button")].map((b) => [b.dataset["moveFor"], b]),
      );
      const buttons = list.map((win) => {
        const name = win.dataset["move"] ?? "";
        let b = had.get(name);
        if (!b) {
          b = doc.createElement("button");
          b.type = "button";
          b.className = classOf(area, "btn btn-ghost btn-sm move-dock-button");
          b.dataset["moveFor"] = name;
          const icon = iconOf(win);
          if (icon) b.append(icon.cloneNode(true));
          const label = doc.createElement("span");
          label.className = classOf(area, "move-dock-label");
          b.append(label);
        }
        const label = b.querySelector(`.${classOf(area, "move-dock-label")}`);
        if (label) label.textContent = titleOf(win);
        const minimized = win.hasAttribute("data-move-minimized");
        b.classList.toggle(classOf(area, "move-dock-minimized"), minimized);
        b.setAttribute("aria-pressed", String(win === active && !minimized));
        if (minimized) b.setAttribute("aria-description", say(area).dockMinimized);
        else b.removeAttribute("aria-description");
        return b;
      });
      // Put back only what changed, so a button with the focus keeps it.
      if (buttons.length !== dock.children.length || buttons.some((b, i) => dock.children[i] !== b))
        dock.replaceChildren(...buttons);
      const docked = buttons.length > 0;
      if (docked === !dock.hidden) return;
      dock.hidden = !docked;
      // Nothing else moves for the dock: only the windows in a zone take the room above it, or all of it again.
      fit();
    }

    scope.listen(dock, "click", (event) => {
      const b = event.target instanceof Element ? event.target.closest<HTMLButtonElement>("button") : null;
      const win = windows().find((w) => w.dataset["move"] === b?.dataset["moveFor"]);
      if (!win) return;
      if (win.hasAttribute("data-move-minimized") || win !== active) show(win);
      else minimize(win);
    });

    // ---- Presses, focus, buttons, keys and the menu.

    // Where the last press began: the area holds the pointer while it drags, so a click names the window, not the bar.
    let pressed: Element | null = null;
    scope.listen(
      area,
      "pointerdown",
      (event) => {
        pressed = event.target instanceof Element ? event.target : null;
        const win = windowOf(event.target);
        if (win) activate(win);
      },
      true,
    );
    scope.listen(area, "focusin", (event) => {
      const win = windowOf(event.target);
      if (!win) return;
      if (event.target !== win) left.set(win, event.target as HTMLElement);
      activate(win);
    });

    scope.listen(area, "click", (event) => {
      const b =
        event.target instanceof Element ? event.target.closest(`.${classOf(area, "window-bar-buttons")} > *`) : null;
      const win = windowOf(b);
      const action = ACTIONS.find((a) => b?.classList.contains(classOf(area, `window-bar-${a}`)));
      if (!action || !win) return;
      if (action === "minimize") minimize(win);
      else if (action === "maximize") zone(win, win.getAttribute("data-move-zone") === "max" ? null : "max");
      else close(win);
    });

    scope.listen(area, "dblclick", (event) => {
      const own = event.target instanceof Element ? event.target : null;
      const target = pressed && own?.contains(pressed) ? pressed : own;
      const win = windowOf(target);
      if (!win || !target?.closest("[data-move-handle]") || target.closest("button")) return;
      zone(win, win.getAttribute("data-move-zone") === "max" ? null : "max");
    });

    // Ctrl+Shift with an arrow, in a window and not in a field: left and right halves as seen, maximize, restore.
    // (Ctrl+Alt with the arrows moves between table cells in NVDA and JAWS, and Ctrl+Option is VoiceOver's key.)
    scope.listen(
      area,
      "keydown",
      (event) => {
        const e = event as KeyboardEvent;
        if (!e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey) return;
        const target = e.target instanceof Element ? e.target : null;
        const win = windowOf(target);
        if (!win || target?.closest(FIELDS)) return;
        const { sign } = ctrl.measure();
        const left: Zone = sign === 1 ? "start" : "end";
        const right: Zone = sign === 1 ? "end" : "start";
        const keys: Record<string, Zone | null | undefined> = {
          ArrowLeft: left,
          ArrowRight: right,
          ArrowUp: "max",
          ArrowDown: null,
        };
        if (!(e.key in keys)) return;
        e.preventDefault();
        e.stopPropagation();
        zone(win, keys[e.key] ?? null);
      },
      true,
    );

    scope.listen(area, MENU_EVENT, (event) => {
      const { action, objects } = (event as CustomEvent<MenuDetail>).detail;
      const win = objects[0] && windowOf(objects[0]);
      if (!win) return;
      const { sign } = ctrl.measure();
      if (action === "window-left") zone(win, sign === 1 ? "start" : "end");
      else if (action === "window-right") zone(win, sign === 1 ? "end" : "start");
      else if (action === "window-max") zone(win, win.getAttribute("data-move-zone") === "max" ? null : "max");
      else if (action === "window-min") minimize(win);
      else if (action === "window-close") close(win);
    });

    // ---- Dragging: a window in a zone takes its own size back under the pointer, and an edge offers a zone.

    let pending: { win: HTMLElement; zone: Zone } | null = null;
    let preview: HTMLElement | null = null;

    const zonesOn = (): boolean => area.dataset["moveZones"] !== "off";

    ctrl.hooks.starting = (group, px) => {
      for (const item of group) {
        const win = item.el;
        if (!win.hasAttribute("data-move-window") || !win.hasAttribute("data-move-zone")) continue;
        const back = restoreBox(win);
        win.removeAttribute("data-move-zone");
        win.removeAttribute("data-move-restore");
        showMaximized(win);
        if (!back) continue;
        // The same point of the bar stays under the pointer, across, and the top stays where it is.
        const ratio = item.w ? (px - item.x) / item.w : 0.5;
        const x = px - ratio * back.w;
        setSize(win, back.w, back.h);
        if (!back.sized) win.removeAttribute("data-move-sized");
        // Under the pointer it has its size at once, also while it still glided into the zone: the drag measures it.
        for (const run of win.getAnimations()) if (run instanceof CSSTransition) run.finish();
        item.ends = null;
        item.x = item.wantX = x;
        item.sx.set(x);
        ctrl.write(item);
      }
    };

    function zoneAt(drag: Drag): Zone | null {
      const { bounds } = ctrl.measure();
      const atStart = drag.x <= bounds.x0 + EDGE;
      const atEnd = drag.x >= bounds.x1 - EDGE;
      const atTop = drag.y <= bounds.y0 + EDGE;
      const atBottom = drag.y >= bounds.y1 - EDGE;
      if ((atStart || atEnd) && (atTop || atBottom))
        return `${atStart ? "start" : "end"}-${atTop ? "top" : "bottom"}` as Zone;
      if (atStart) return "start";
      if (atEnd) return "end";
      if (atTop) return "max";
      return null;
    }

    function showPreview(win: HTMLElement, box: Box | null): void {
      if (!box) {
        preview?.remove();
        preview = null;
        return;
      }
      if (!preview) {
        preview = doc.createElement("div");
        preview.className = classOf(area, "move-zone");
        preview.setAttribute("aria-hidden", "true");
        area.append(preview);
      }
      preview.style.setProperty("--ab-move-x", `${String(box.x)}px`);
      preview.style.setProperty("--ab-move-y", `${String(box.y)}px`);
      preview.style.inlineSize = `${String(box.w)}px`;
      preview.style.blockSize = `${String(box.h)}px`;
      preview.style.borderRadius = getComputedStyle(win).borderRadius;
      preview.style.zIndex = String(Math.max(0, (Number(win.style.zIndex) || 1) - 1));
    }

    ctrl.hooks.moving = (drag) => {
      const lead = drag.group[0]?.el;
      if (!lead || drag.group.length !== 1 || !lead.hasAttribute("data-move-window") || !zonesOn()) {
        pending = null;
        showPreview(area, null);
        return;
      }
      const z = zoneAt(drag);
      pending = z ? { win: lead, zone: z } : null;
      const { bounds, gap } = room();
      const share = shareOf(z);
      showPreview(lead, share ? shareBox(share, bounds, gap) : null);
    };

    ctrl.hooks.landed = (drag) => {
      const lead = drag.group[0]?.el;
      const chosen = pending && pending.win === lead ? pending.zone : null;
      pending = null;
      showPreview(area, null);
      if (lead && chosen) zone(lead, chosen);
    };

    // A drag that was cancelled or went elsewhere leaves no preview behind.
    const clearSoon = (): void => {
      setTimeout(() => {
        if (![...area.querySelectorAll("[data-move-lifted]")].length) {
          pending = null;
          showPreview(area, null);
        }
      });
    };
    scope.listen(doc, "pointerup", clearSoon, true);
    scope.listen(doc, "pointercancel", clearSoon, true);
    scope.listen(doc, "keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape") clearSoon();
    });

    scope.onDispose(() => {
      ctrl.hooks.starting = null;
      ctrl.hooks.moving = null;
      ctrl.hooks.landed = null;
      preview?.remove();
      controllers.delete(area);
      zoneRooms.delete(area);
    });

    // ---- Windows whose zones meet share that edge: pulling it resizes them all. One pulled away from a side of the room
    // that it touched leaves its zone.

    let resizing: HTMLElement | null = null;
    const follow = scope.track(
      new ResizeObserver(() => {
        if (resizing) shareEdge(resizing);
      }),
    );
    scope.listen(
      area,
      "pointerdown",
      (event) => {
        const grip = event.target instanceof Element ? event.target.closest("[data-move-grip]") : null;
        const win = windowOf(grip);
        if (!win) return;
        resizing = win;
        follow.observe(win);
      },
      true,
    );
    const stopFollowing = (): void => {
      if (!resizing) return;
      follow.unobserve(resizing);
      resizing = null;
    };
    scope.listen(doc, "pointerup", stopFollowing, true);
    scope.listen(doc, "pointercancel", stopFollowing, true);

    /** The windows in zones with their shares, and what these become when one has the size it has now. */
    function pull(win: HTMLElement, box: Box): { wins: HTMLElement[]; now: Share[]; keeps: boolean } | null {
      const wins = windows().filter((w) => !w.hasAttribute("data-move-minimized") && zoneOf(w));
      const at = wins.indexOf(win);
      const was = zoneOf(win);
      if (!was) return null;
      const { bounds, gap } = room();
      const to = boxShare(box, bounds, gap);
      const least = [
        (LEAST[0] + gap) / (bounds.x1 - bounds.x0 + gap),
        (LEAST[1] + gap) / (bounds.y1 - bounds.y0 + gap),
      ] as const;
      const shares = wins.map((w) => zoneOf(w) ?? was);
      return { wins, now: pullShares(shares, at, to, least), keeps: keepsSides(was, to) };
    }
    const zoneOf = (win: HTMLElement): Share | null => shareOf(win.getAttribute("data-move-zone"));

    /** While one is pulled, the others at its edge follow. */
    function shareEdge(win: HTMLElement): void {
      const { bounds, gap } = room();
      const own = ctrl.itemOf(win);
      const pulling = own ? pull(win, { x: own.x, y: own.y, w: win.offsetWidth, h: win.offsetHeight }) : null;
      pulling?.wins.forEach((other, i) => {
        const item = other === win ? null : ctrl.itemOf(other);
        const share = pulling.now[i];
        if (item && share) put(item, shareBox(share, bounds, gap), true);
      });
    }

    scope.listen(area, RESIZE_EVENT, (event) => {
      const { bounds, gap } = room();
      for (const { name } of (event as CustomEvent<ResizeDetail>).detail.resized) {
        const win = windows().find((w) => w.dataset["move"] === name);
        const own = win ? ctrl.itemOf(win) : null;
        const pulling = win && own ? pull(win, ctrl.restOf(own)) : null;
        if (!win || !pulling) continue;
        pulling.wins.forEach((each, i) => {
          const share = pulling.now[i];
          const item = ctrl.itemOf(each);
          if (!share || !item || (each === win && !pulling.keeps)) return;
          const lines = linesOf(share);
          if (lines === linesOf(zoneOf(each) ?? share)) return;
          mine.add(each);
          each.setAttribute("data-move-zone", lines);
          put(item, shareBox(shareOf(lines) ?? share, bounds, gap), true);
        });
        if (!pulling.keeps) {
          win.removeAttribute("data-move-zone");
          win.removeAttribute("data-move-restore");
          showMaximized(win);
        }
      }
    });

    // ---- What changes around it: windows that come or go, the room, the state written by a load or an undo.

    const changes = scope.track(
      new MutationObserver((records) => {
        let refit = false;
        let list = false;
        const isWindow = (node: Node): node is HTMLElement =>
          node instanceof HTMLElement && node.hasAttribute("data-move-window");
        for (const r of records) {
          if (r.type === "childList" && r.target === area) {
            for (const node of r.addedNodes) if (isWindow(node) && node.parentElement === area) dress(node);
            if ([...r.addedNodes, ...r.removedNodes].some((node) => isWindow(node) || node === dock)) list = true;
          } else if (r.type !== "attributes") {
            // Another title: the dock and the buttons say it too.
            const at = r.target instanceof Element ? r.target : r.target.parentElement;
            const win = at?.closest(`.${classOf(area, "window-bar-title")}`) && windowOf(at);
            if (!win) continue;
            dress(win);
            list = true;
          } else if (r.target instanceof HTMLElement && r.target.parentElement === area) {
            list = true;
            if (r.attributeName === "data-move-zone" && !mine.has(r.target)) {
              showMaximized(r.target);
              refit = true;
            }
          }
        }
        mine.clear();
        if (refit) fit();
        if (list) {
          if (active && !active.isConnected) active = null;
          updateDock();
        }
      }),
    );
    changes.observe(area, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeOldValue: false,
      attributeFilter: ["data-move-zone", "data-move-minimized"],
    });

    let lastWidth = area.clientWidth;
    const roomWatch = scope.track(
      new ResizeObserver(() => {
        if (area.clientWidth === lastWidth && !windows().some((w) => w.hasAttribute("data-move-zone"))) return;
        lastWidth = area.clientWidth;
        // After the area placed its objects for the new room.
        requestAnimationFrame(fit);
      }),
    );
    roomWatch.observe(area);

    for (const win of windows()) dress(win);
    updateDock();
  },
});
