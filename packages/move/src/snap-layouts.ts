// Abgin Move, snap layouts: rest on the maximize button of a window, and a small choice shows how windows can share the
// room: halves, thirds, two thirds and one, a wide middle. Press a part, and the window takes it; then the next part shows
// what else is open and could go there, until the layout is full. Mount it on the area beside moveWindows:
//
//   moveSnapLayouts.mount(area);
//
// It opens for a mouse and a pen that rest on the button, for a finger that holds it, and with Arrow down on it; Escape
// or a press beside it closes it. data-move-layouts on the area gives other layouts: their zones with spaces between, and
// a comma after each layout, as in "start end, start-two-thirds end-third". A layout whose parts would be too small for a
// window in the room as it is now is left out. The parts are zones of ./window.ts, so edges that meet are pulled together,
// and saving and undo know them.

import { motionScale } from "@abgin/core/motion";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import { anchorTo } from "@abgin/ui/position";
import { toolbar } from "@abgin/ui/toolbar";
import { classOf } from "./area.ts";
import { shareOf, type Share, type Zone } from "./geometry.ts";
import { barDressers, iconOf, titleOf, zoneRooms } from "./window-parts.ts";
import { moveWindows, openWindow, setZone } from "./window.ts";
import { ENGLISH_PART, seenAt, wordsOf, type MoveWords } from "./words.ts";

/** The layouts of an area that names none in data-move-layouts. */
export const SNAP_LAYOUTS =
  "start end, start-two-thirds end-third, start-third middle-third end-third, start end-top end-bottom, start-top end-top start-bottom end-bottom, start-quarter middle end-quarter";

/** How long the pointer rests on the button before the choice opens, and how long it may be away before it closes. */
const REST = 380;
const LINGER = 240;
/** The smallest part worth offering, in CSS pixels. */
const SMALLEST = [200, 160] as const;

const LAYOUT_WORDS: Pick<MoveWords, "layouts" | "layoutsOpen" | "windowPart" | "windowFor"> = {
  layouts: "Snap layouts",
  layoutsOpen: "Arrow down shows more layouts",
  windowPart: ENGLISH_PART,
  windowFor: (part) => `Choose a window for the ${part}`,
};

/** Mount it on a .move-area; it mounts moveWindows if it isn't mounted yet. */
export const moveSnapLayouts: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-snap-layouts",
  setup(area, scope) {
    moveWindows.mount(area);
    const doc = area.ownerDocument;
    const boxOf = (zone: Zone): { x: number; y: number; w: number; h: number } | null =>
      zoneRooms.get(area)?.(zone) ?? null;
    const say = (): typeof LAYOUT_WORDS => wordsOf(area, LAYOUT_WORDS);
    const ltr = (): boolean => getComputedStyle(area).direction !== "rtl";
    const partName = (zone: Zone): string => say().windowPart(seenAt(zone, ltr()));
    const make = (tag: "div" | "button" | "span", name: string): HTMLElement => {
      const el = doc.createElement(tag);
      if (tag === "button") (el as HTMLButtonElement).type = "button";
      el.className = classOf(area, name);
      return el;
    };
    const lay = (el: HTMLElement, [x0, y0, x1, y1]: Share): void => {
      el.style.insetInlineStart = `${String(x0 * 100)}%`;
      el.style.insetBlockStart = `${String(y0 * 100)}%`;
      el.style.inlineSize = `${String((x1 - x0) * 100)}%`;
      el.style.blockSize = `${String((y1 - y0) * 100)}%`;
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = (wait: number, work: () => void): void => {
      clearTimeout(timer);
      timer = setTimeout(work, wait);
    };
    /** The step after a window took its part, once it has glided there. */
    let step: ReturnType<typeof setTimeout> | undefined;
    const then = (work: () => void): void => {
      clearTimeout(step);
      step = setTimeout(work, 260 * motionScale(area));
    };
    let opened: { button: HTMLElement; scope: Scope } | null = null;
    let choosing: Scope | null = null;

    /** The maximize button around a target, of a window right in this area. */
    const keyOf = (target: EventTarget | null): { button: HTMLElement; win: HTMLElement } | null => {
      const button = target instanceof Element ? target.closest(`.${classOf(area, "window-bar-maximize")}`) : null;
      const win = button?.closest<HTMLElement>("[data-move-window]");
      return button instanceof HTMLElement && win?.parentElement === area ? { button, win } : null;
    };

    /** The layouts there is room for now. */
    const layouts = (): Zone[][] =>
      (area.dataset["moveLayouts"] ?? SNAP_LAYOUTS)
        .split(",")
        .map((text) => text.trim().split(/\s+/) as Zone[])
        .filter((zones) =>
          zones.every((zone) => {
            const box = shareOf(zone) && boxOf(zone);
            return box && box.w >= SMALLEST[0] && box.h >= SMALLEST[1];
          }),
        );

    function open({ button, win }: { button: HTMLElement; win: HTMLElement }, keys = false): boolean {
      const found = layouts();
      if (opened?.button === button || !found.length) return false;
      opened?.scope.dispose();
      choosing?.dispose();
      const own = scope.child();
      opened = { button, scope: own };
      const flyout = make("div", "popover move-layouts");
      flyout.id = "move-layouts";
      flyout.popover = "auto";
      flyout.setAttribute("role", "toolbar");
      flyout.setAttribute("aria-label", say().layouts);
      for (const zones of found) {
        const layout = make("div", "move-layout");
        layout.setAttribute("role", "group");
        layout.setAttribute("aria-label", zones.map(partName).join(", "));
        for (const zone of zones) {
          const share = shareOf(zone);
          if (!share) continue;
          const part = make("button", "move-layout-part");
          part.setAttribute("aria-label", partName(zone));
          lay(part, share);
          part.addEventListener("click", () => {
            own.dispose();
            openWindow(area, win);
            setZone(win, zone);
            const rest = zones.filter((each) => each !== zone);
            then(() => {
              next(rest, [win]);
            });
          });
          layout.append(part);
        }
        flyout.append(layout);
      }
      area.after(flyout);
      toolbar.mount(flyout);
      button.setAttribute("aria-controls", flyout.id);
      button.setAttribute("aria-expanded", "true");
      flyout.showPopover();
      anchorTo(flyout, button, own, { fallback: { side: "block-end", align: "center" } });
      own.onDispose(() => {
        opened = null;
        clearTimeout(timer);
        button.removeAttribute("aria-controls");
        button.removeAttribute("aria-expanded");
        if (keys && flyout.contains(doc.activeElement)) button.focus({ preventScroll: true });
        if (flyout.matches(":popover-open")) flyout.hidePopover();
        toolbar.unmount(flyout);
        // It fades out first, where the browser keeps it on the screen for that.
        void Promise.allSettled(flyout.getAnimations().map((run) => run.finished)).then(() => {
          flyout.remove();
        });
      });
      own.listen(flyout, "toggle", (event) => {
        if ((event as ToggleEvent).newState === "closed") own.dispose();
      });
      own.listen(doc, "pointerover", (event) => {
        const at = event.target as Node;
        if (flyout.contains(at) || button.contains(at)) clearTimeout(timer);
        else if (!keys && (event as PointerEvent).pointerType !== "touch")
          later(LINGER, () => {
            own.dispose();
          });
      });
      if (keys) flyout.querySelector("button")?.focus();
      return true;
    }

    /** A picture of a window as it looks now: nobody can press it, and it takes no name or id from the real one. */
    function pictureOf(win: HTMLElement, width: number, height: number): HTMLElement {
      const picture = make("span", "move-beside-picture");
      const copy = win.cloneNode(true) as HTMLElement;
      // A drawing isn't part of a copy, so a picture of it stands there.
      const drawn = win.querySelectorAll("canvas");
      copy.querySelectorAll("canvas").forEach((canvas, i) => {
        const from = drawn[i];
        const image = doc.createElement("img");
        image.className = canvas.className;
        image.style.cssText = canvas.style.cssText;
        image.width = from?.offsetWidth || canvas.width;
        image.height = from?.offsetHeight || canvas.height;
        try {
          if (from?.width) image.src = from.toDataURL();
        } catch {
          // One with a photo of another site keeps it to itself.
        }
        canvas.replaceWith(image);
      });
      for (const el of copy.querySelectorAll("iframe, script, audio, video")) el.remove();
      for (const el of [copy, ...copy.querySelectorAll("*")])
        for (const { name } of [...el.attributes])
          if (/^(id|name|autofocus|popover|data-(move|context|inactive|maximized).*)$/.test(name))
            el.removeAttribute(name);
      const size = (side: "Width" | "Height"): number =>
        win[`offset${side}`] || parseFloat(win.style.getPropertyValue(`--ab-move-${side.toLowerCase()}`)) || 360;
      const [w, h] = [size("Width"), size("Height")];
      const scale = Math.min(width / w, height / h, 1);
      copy.style.cssText = `inline-size:${String(w)}px;block-size:${String(h)}px;scale:${String(scale)};transform-origin:${ltr() ? "0" : "100%"} 0`;
      picture.style.cssText = `inline-size:${String(w * scale)}px;block-size:${String(h * scale)}px`;
      picture.inert = true;
      picture.setAttribute("aria-hidden", "true");
      picture.append(copy);
      return picture;
    }

    /** The next part shows the other windows; one goes there, and then the part after it asks. */
    function next(zones: readonly Zone[], done: readonly HTMLElement[]): void {
      choosing?.dispose();
      const [zone] = zones;
      const box = zone && boxOf(zone);
      const others = [...area.children]
        .filter(
          (el): el is HTMLElement =>
            el instanceof HTMLElement && el.hasAttribute("data-move-window") && !el.inert && !done.includes(el),
        )
        .sort((a, b) => Number(b.style.zIndex) - Number(a.style.zIndex));
      if (!zone || !box || !others.length || scope.disposed) return;
      const own = scope.child();
      choosing = own;
      const panel = make("div", "card move-beside");
      panel.dataset["surface"] = "overlay";
      panel.setAttribute("role", "group");
      panel.setAttribute("aria-label", say().windowFor(partName(zone)));
      panel.style.setProperty("--ab-move-x", `${String(box.x)}px`);
      panel.style.setProperty("--ab-move-y", `${String(box.y)}px`);
      panel.style.inlineSize = `${String(box.w)}px`;
      panel.style.blockSize = `${String(box.h)}px`;
      const columns = box.w > 520 && others.length > 1 ? 2 : 1;
      const width = Math.min(260, (box.w - 64) / columns - 24);
      const list = make("div", "move-beside-list");
      list.style.gridTemplateColumns = `repeat(${String(columns)}, auto)`;
      for (const win of others) {
        const button = make("button", "move-beside-window");
        const name = make("span", "move-beside-name");
        const icon = iconOf(win)?.cloneNode(true);
        const title = make("span", "move-beside-title");
        title.textContent = titleOf(win);
        name.append(...(icon ? [icon, title] : [title]));
        button.append(name, pictureOf(win, width, 160));
        button.addEventListener("click", () => {
          own.dispose();
          openWindow(area, win);
          setZone(win, zone);
          then(() => {
            next(zones.slice(1), [...done, win]);
          });
        });
        list.append(button);
      }
      panel.append(list);
      area.append(panel);
      own.onDispose(() => {
        choosing = null;
        panel.remove();
      });
      // The area has no part in a press on it.
      own.listen(panel, "pointerdown", (event) => {
        event.stopPropagation();
      });
      const last = done[done.length - 1];
      const leave = (event: Event): void => {
        if (event instanceof KeyboardEvent ? event.key !== "Escape" : panel.contains(event.target as Node)) return;
        const had = panel.contains(doc.activeElement);
        own.dispose();
        if (had && last && event instanceof KeyboardEvent) {
          event.preventDefault();
          openWindow(area, last);
        }
      };
      own.listen(doc, "pointerdown", leave, true);
      own.listen(doc, "keydown", leave, true);
      const view = doc.defaultView;
      if (view)
        own.listen(view, "resize", () => {
          own.dispose();
        });
      list.querySelector("button")?.focus({ preventScroll: true });
    }

    scope.listen(area, "pointerover", (event) => {
      const e = event as PointerEvent;
      const key = e.pointerType === "touch" || e.buttons ? null : keyOf(e.target);
      if (key)
        later(REST, () => {
          open(key);
        });
      else if (!opened && e.pointerType !== "touch") clearTimeout(timer);
    });
    // A finger holds the button instead; letting go then doesn't maximize.
    let held = false;
    scope.listen(
      area,
      "pointerdown",
      (event) => {
        const e = event as PointerEvent;
        held = false;
        clearTimeout(timer);
        const key = e.pointerType === "touch" ? keyOf(e.target) : null;
        if (key)
          later(REST, () => {
            held = open(key);
          });
      },
      true,
    );
    for (const type of ["pointerup", "pointercancel"])
      scope.listen(area, type, (event) => {
        if ((event as PointerEvent).pointerType === "touch" && !held) clearTimeout(timer);
      });
    scope.listen(
      area,
      "click",
      (event) => {
        if (!held || !keyOf(event.target)) return;
        held = false;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );
    scope.listen(
      area,
      "keydown",
      (event) => {
        const e = event as KeyboardEvent;
        const key = e.key === "ArrowDown" && !e.ctrlKey && !e.shiftKey ? keyOf(e.target) : null;
        if (!key || !open(key, true)) return;
        e.preventDefault();
        e.stopPropagation();
      },
      true,
    );

    // A screen reader hears on the button that there is more.
    const dress = (win: Element): void => {
      win
        .querySelector(`.${classOf(area, "window-bar-maximize")}`)
        ?.setAttribute("aria-description", say().layoutsOpen);
    };
    barDressers.set(area, dress);
    for (const win of area.children) if (win.hasAttribute("data-move-window")) dress(win);
    scope.onDispose(() => {
      barDressers.delete(area);
      clearTimeout(timer);
      clearTimeout(step);
    });
  },
});
