// Abgin Move, windows: an object with data-move-window is a window, with a title bar to move it by, buttons to minimize,
// maximize and close it, and content below that scrolls by itself. Mount moveWindows on the area beside the others:
//
//   <section class="card move-window" data-move="notes" data-move-window data-move-resize>
//     <header class="move-window-bar" data-move-handle><h2 class="move-window-title">Notes</h2></header>
//     <div class="move-window-body">…</div>
//   </section>
//
// The buttons come in at the end of the bar, or at its start with data-move-window-buttons="start" on the window or the
// area. They are ordinary Abgin ghost buttons named in aria-label, and their icons are the page's: a span with a Hugeicons
// name in data-icon, which the page draws as it draws its own, and data-move-icon-minimize, -maximize, -restore or -close
// on the window or the area names another. Without an icon drawn, a button keeps its name. An icon in
// the bar with the class move-window-icon stands for the window in the dock too. A window always overlaps, also
// on a desk whose icons settle, and a press or focus in it makes it the active one, in front. Maximize fills the area,
// halves and quarters come from a drag to an edge or a corner (data-move-zones="off" on the area turns that off), and
// the old place and size come back on restore or when it is pulled away. A dock at the bottom of the area lists the
// windows; it lies over the area's lower edge and moves nothing there, and only a window in a zone leaves room for it. A
// window that closes and opens again comes back to its last place and size. Ctrl+Shift with the arrows takes halves, maximizes and restores the window the focus is in.
//
// openWindow() opens one, closeWindow() asks the page with abgin:close, which it may cancel, and the area sends
// abgin:closed once it is gone. The state is in attributes, so ./layout.ts keeps it and ./history.ts undoes it:
// data-move-zone (max, start, end, start-top, start-bottom, end-top, end-bottom), data-move-minimized, and the old place
// and size in data-move-restore.

import { motionScale } from "@abgin/core/motion";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import { toolbar } from "@abgin/ui/toolbar";
import { areaAround, classOf, moveArea, moveAreaOf, type Drag, type MoveArea, type MoveItem } from "./area.ts";
import { CLOSE_EVENT, CLOSED_EVENT, MENU_EVENT, RESIZE_EVENT, WINDOW_EVENT } from "./events.ts";
import { ZONES, zoneBox, type Box, type Zone } from "./geometry.ts";
import type { MenuDetail } from "./menu.ts";
import type { ResizeDetail } from "./resize.ts";
import { wordsOf, type MoveWords, type WindowPlace } from "./words.ts";

export { CLOSE_EVENT, CLOSED_EVENT, WINDOW_EVENT };

export type { Zone };

export interface CloseDetail {
  readonly window: HTMLElement;
}
export interface WindowDetail {
  readonly window: HTMLElement;
  readonly state: Zone | "normal" | "minimized";
}

/** How near an edge of the room the pointer brings a window into a half, a quarter or the whole, in CSS pixels. */
const EDGE = 24;
/** Under this width of the room, windows open maximized and the dock switches between them, in CSS pixels. */
const SMALL = 600;
/** The narrowest a half may get when two share an edge, in CSS pixels. */
const NARROWEST = 160;
const FIELDS = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

const isZone = (value: string | null | undefined): value is Zone => ZONES.includes(value as Zone);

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
      {
        max: "maximized",
        left: "in the left half",
        right: "in the right half",
        "top-corner": "in a top corner",
        "bottom-corner": "in a bottom corner",
        normal: "restored",
      }[place]
    }.`,
  minimized: (title) => `${title} minimized.`,
  shown: (title) => `${title} shown.`,
  closed: (title) => `${title} closed.`,
  dock: "Windows",
  dockMinimized: "Minimized",
};
const say = (el: Element): typeof WINDOW_WORDS => wordsOf(el, WINDOW_WORDS);

/** The Hugeicons the buttons of a window name, for the page to draw; data-move-icon-<name> on a window or its area changes one. */
const ICONS = {
  minimize: "minus-sign",
  maximize: "arrow-expand-01",
  restore: "arrow-shrink-01",
  close: "cancel-01",
} as const;
/** The class of each icon, so the stylesheet shows maximize or restore. */
const GLYPHS = { minimize: "min", maximize: "max", restore: "restore", close: "close" } as const;

const titleOf = (win: HTMLElement): string =>
  win.querySelector(`.${classOf(win, "move-window-title")}`)?.textContent.trim() ??
  win.getAttribute("aria-label") ??
  say(win).window;

let ids = 0;

/** The controller of an area's windows, for openWindow and closeWindow. */
interface Windows {
  open(win: HTMLElement, at?: { readonly x: number; readonly y: number }, opener?: HTMLElement | null): void;
  close(win: HTMLElement): boolean;
  zone(win: HTMLElement, zone: Zone | null): void;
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

/** Puts a window in a zone, or back to its own place and size with null. */
export function setZone(win: HTMLElement, zone: Zone | null): void {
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
        (el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute("data-move-window"),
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

    // An ordinary Abgin button with the window's name in aria-label, so it keeps its name when no icon is drawn. Its
    // icons are the page's: a span with data-icon for each, which the page draws as it draws its own.
    function button(
      win: HTMLElement,
      action: keyof typeof ICONS,
      label: string,
      glyphs: readonly (keyof typeof ICONS)[],
    ): HTMLButtonElement {
      const b = doc.createElement("button");
      b.type = "button";
      b.className = classOf(area, `btn btn-ghost btn-sm btn-square move-window-${action}`);
      b.dataset["moveWindowAction"] = action;
      b.setAttribute("aria-label", label);
      for (const glyph of glyphs) {
        const span = doc.createElement("span");
        const own = `data-move-icon-${glyph}`;
        span.dataset["icon"] = win.getAttribute(own) ?? area.getAttribute(own) ?? ICONS[glyph];
        span.className = classOf(area, `move-window-glyph move-window-glyph-${GLYPHS[glyph]}`);
        span.setAttribute("aria-hidden", "true");
        b.append(span);
      }
      return b;
    }

    function dress(win: HTMLElement): void {
      if (!win.hasAttribute("data-move-overlap")) win.dataset["moveOverlap"] = "overlap";
      win.setAttribute("role", "dialog");
      win.setAttribute("aria-roledescription", say(area).windowRole);
      const title = win.querySelector<HTMLElement>(`.${classOf(area, "move-window-title")}`);
      if (title) {
        if (!title.id) title.id = `move-window-title-${String(++ids)}`;
        win.setAttribute("aria-labelledby", title.id);
      }
      const bar = win.querySelector<HTMLElement>("[data-move-handle]");
      if (!bar || bar.querySelector(`.${classOf(area, "move-window-buttons")}`)) return;
      const name = titleOf(win);
      const group = doc.createElement("div");
      group.className = classOf(area, "move-window-buttons");
      const words = say(area);
      group.append(
        button(win, "minimize", words.minimize(name), ["minimize"]),
        button(win, "maximize", words.maximize(name), ["maximize", "restore"]),
        button(win, "close", words.close(name), ["close"]),
      );
      const start = (win.dataset["moveWindowButtons"] ?? area.dataset["moveWindowButtons"]) === "start";
      if (start) bar.prepend(group);
      else bar.append(group);
      showMaximized(win);
    }

    function showMaximized(win: HTMLElement): void {
      const max = win.querySelector<HTMLElement>(`.${classOf(area, "move-window-maximize")}`);
      const on = win.getAttribute("data-move-zone") === "max";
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
      active = win;
      if (win) {
        win.setAttribute("data-move-active", "");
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

    function zone(win: HTMLElement, next: Zone | null, now = false): void {
      const item = ctrl.itemOf(win);
      if (!item) return;
      const was = win.getAttribute("data-move-zone");
      if (next === was || (next === null && !was)) return;
      mine.add(win);
      const { bounds, gap } = room();
      easeSize(win);
      if (next) {
        keepRestore(win, item);
        win.setAttribute("data-move-zone", next);
        put(item, zoneBox(next, bounds, gap), now);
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
      const place = placeOf(next);
      if (!now) ctrl.changed("window", [item], place);
      tell(win, next ?? "normal");
      if (!now) ctrl.announce(say(area).windowPlaced(titleOf(win), place));
    }

    /** Windows in a zone follow the room when it changes; on a small area every window fills it. */
    function fit(): void {
      if (small()) for (const win of windows()) if (!win.hasAttribute("data-move-zone")) zone(win, "max", true);
      const { bounds, gap } = room();
      for (const win of windows()) {
        const z = win.getAttribute("data-move-zone");
        const item = ctrl.itemOf(win);
        if (!item) continue;
        if (isZone(z)) put(item, zoneBox(z, bounds, gap), true);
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

    /** A zone as the words say it: start and end are left and right as seen. */
    function placeOf(next: Zone | null): WindowPlace {
      if (!next) return "normal";
      const ltr = ctrl.measure().sign === 1;
      const places: Record<Zone, WindowPlace> = {
        max: "max",
        start: ltr ? "left" : "right",
        end: ltr ? "right" : "left",
        "start-top": "top-corner",
        "start-bottom": "bottom-corner",
        "end-top": "top-corner",
        "end-bottom": "bottom-corner",
      };
      return places[next];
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
      win.focus({ preventScroll: true });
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
        win.remove();
        updateDock();
        area.dispatchEvent(new CustomEvent<CloseDetail>(CLOSED_EVENT, { bubbles: true, detail: { window: win } }));
        if (hadFocus) {
          if (back?.isConnected) back.focus({ preventScroll: true });
          else topmost()?.focus({ preventScroll: true });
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
      if (item && kept?.zone && isZone(kept.zone)) {
        if (kept.restore) win.dataset["moveRestore"] = kept.restore;
        zone(win, kept.zone, true);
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

    /** Marks the open windows and the one in front on the page's dock. */
    function updatePageDock(page: HTMLElement): void {
      const list = windows();
      for (const win of list) {
        const name = win.dataset["move"] ?? "";
        if (pageItems().some((b) => b.value === name)) continue;
        const b = doc.createElement("button");
        b.type = "button";
        b.value = name;
        b.className = classOf(area, "btn dock-item");
        const icon = win.querySelector(`.${classOf(area, "move-window-icon")}`);
        b.append(icon ? icon.cloneNode(true) : (titleOf(win)[0] ?? ""));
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
      const list = windows();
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
          const icon = win.querySelector(`.${classOf(area, "move-window-icon")}`);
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
      if (win) activate(win);
    });

    scope.listen(area, "click", (event) => {
      const b = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-move-window-action]") : null;
      const win = windowOf(b);
      if (!b || !win) return;
      const action = b.dataset["moveWindowAction"];
      if (action === "minimize") minimize(win);
      else if (action === "maximize") zone(win, win.getAttribute("data-move-zone") === "max" ? null : "max");
      else if (action === "close") close(win);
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
      showPreview(lead, z ? zoneBox(z, bounds, gap) : null);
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
    });

    // ---- Two halves side by side share their edge: pulling it resizes both. A resize that leaves a zone ends it.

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
    /** The window whose pull just ended: its partner follows the size the pull ended with, from abgin:resize. */
    let pulled: HTMLElement | null = null;
    const stopFollowing = (): void => {
      if (!resizing) return;
      // The pull ends after this, and WebKit may hold the observer's last reports, or all of them, until then.
      pulled = resizing;
      follow.unobserve(resizing);
      resizing = null;
    };
    scope.listen(doc, "pointerup", stopFollowing, true);
    scope.listen(doc, "pointercancel", stopFollowing, true);

    function partnerOf(win: HTMLElement): HTMLElement | null {
      const z = win.getAttribute("data-move-zone");
      if (z !== "start" && z !== "end") return null;
      const other = z === "start" ? "end" : "start";
      return windows().find((w) => w !== win && w.getAttribute("data-move-zone") === other) ?? null;
    }

    function shareEdge(win: HTMLElement): void {
      const partner = partnerOf(win);
      const item = ctrl.itemOf(win);
      const pItem = partner ? ctrl.itemOf(partner) : null;
      if (!partner || !item || !pItem) return;
      const { bounds, gap } = room();
      const w = win.offsetWidth;
      const x = item.x;
      const box: Box =
        win.getAttribute("data-move-zone") === "start"
          ? { x: x + w + gap, y: pItem.y, w: bounds.x1 - (x + w + gap), h: pItem.h }
          : { x: bounds.x0, y: pItem.y, w: x - gap - bounds.x0, h: pItem.h };
      if (box.w < NARROWEST) return;
      put(pItem, box, true);
    }

    scope.listen(area, RESIZE_EVENT, (event) => {
      const { resized } = (event as CustomEvent<ResizeDetail>).detail;
      if (pulled && resized.some((r) => r.name === pulled?.dataset["move"])) shareEdge(pulled);
      pulled = null;
      const { bounds, gap } = room();
      for (const name of resized.map((r) => r.name)) {
        const win = windows().find((w) => w.dataset["move"] === name);
        const z = win?.getAttribute("data-move-zone");
        const item = win ? ctrl.itemOf(win) : null;
        if (!win || !item || !isZone(z)) continue;
        // A half keeps its zone while it fills the height and touches its own side; anything else is a size of its own.
        const box = ctrl.restOf(item);
        const want = zoneBox(z, bounds, gap);
        const tall = Math.abs(box.y - want.y) < 1 && Math.abs(box.h - want.h) < 1;
        const side = z.startsWith("start") ? Math.abs(box.x - bounds.x0) < 1 : Math.abs(box.x + box.w - bounds.x1) < 1;
        if (z === "max" || !tall || !side || z.includes("-")) {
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
          } else if (r.type === "attributes" && r.target instanceof HTMLElement && r.target.parentElement === area) {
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
