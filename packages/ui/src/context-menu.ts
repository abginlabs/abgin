// Context menu: a `<div class="context-menu" popover role="menu">` that an item opens with a right click, the menu key,
// Shift+F10, or a long press, naming it with `data-context-menu`. It opens where you clicked, or under the item you held
// or focused, grows out of that point, and stays inside the window. Its keys are those of any menu (menu.ts), using an
// item closes it, the browser closes it on Escape or a press outside as it does any popover, and scrolling the page closes
// it too. The long press is the script's own, so it works on phones that send no context menu event, such as iPhone: the
// item sinks a little while you hold it, springs back as the menu opens, and the tap that ends the press does nothing more.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { menuNavigation } from "./menu.ts";
import { documentOf, openFrom, watchOverlays, type Root } from "./overlay.ts";
import { computePosition, originOf, type Box } from "./position.ts";

/** Set on the item while a finger holds it: `pressing`. */
export const CONTEXT_MENU_ATTRIBUTE = "data-abgin-context-menu";

/** How long a finger holds an item before its menu opens, in milliseconds; `--ab-context-menu-hold` changes it. */
const HOLD = 500;
/** A finger that moves this far, in CSS pixels, scrolls instead. */
const SLOP = 10;
/** A `contextmenu` event this soon after the menu key or Shift+F10 came from the keyboard, in milliseconds. */
const KEYS = 1000;
/** How far an item sinks while it is held. */
const SINK = 0.96;
const ITEM = "[data-context-menu]";
const OFF = ':disabled, [aria-disabled="true"]';

/** The menu an item names, if it is a context menu. */
function menuOf(item: HTMLElement): HTMLElement | null {
  const id = item.getAttribute("data-context-menu");
  if (!id) return null;
  const doc = item.ownerDocument;
  const root = item.getRootNode() as Document | ShadowRoot;
  const menu = root.getElementById(id) ?? doc.getElementById(id);
  return menu?.matches(`.${readPrefix(doc.documentElement)}context-menu[popover]`) ? menu : null;
}

/** Puts an open menu beside `anchor`: under it and toward the end of the line where there is room. */
function place(menu: HTMLElement, anchor: Box, item: HTMLElement): void {
  const doc = menu.ownerDocument;
  const style = menu.style;
  style.setProperty("max-block-size", "none");
  const size = { width: menu.offsetWidth, height: menu.offsetHeight };
  const p = computePosition({
    anchor,
    floating: size,
    viewport: {
      left: 0,
      top: 0,
      width: doc.documentElement.clientWidth,
      height: (doc.defaultView ?? window).innerHeight,
    },
    placement: { side: "block-end", align: "start" },
    direction: directionOf(item),
    // A point needs no gap; an item gets a little, so it stays in sight.
    offset: anchor.width || anchor.height ? 8 : 0,
    padding: 8,
  });
  style.left = `${String(p.x)}px`;
  style.top = `${String(p.y)}px`;
  style.setProperty("max-block-size", `${String(p.maxHeight)}px`);
  const box = { left: p.x, top: p.y, width: size.width, height: Math.min(size.height, p.maxHeight) };
  style.setProperty("transform-origin", originOf(anchor, box));
}

/**
 * Opens the context menu an item names: at a point in the window, such as where a click was, or without one under the
 * item. Returns false if the item names no context menu or is disabled.
 */
export function openContextMenu(item: HTMLElement, at?: { readonly x: number; readonly y: number }): boolean {
  const menu = menuOf(item);
  if (!menu || item.matches(OFF)) return false;
  if (menu.matches(":popover-open")) menu.hidePopover();
  const r = item.getBoundingClientRect();
  openFrom(menu, item);
  place(menu, at ? { left: at.x, top: at.y, width: 0, height: 0 } : r, item);
  return true;
}

function motionOf(item: HTMLElement): { scale: number; hold: number; spring: string; settle: number } {
  const style = getComputedStyle(item);
  const read = (name: string): string => style.getPropertyValue(name).trim();
  const time = (text: string, fallback: number): number => {
    const value = Number.parseFloat(text);
    if (!Number.isFinite(value)) return fallback;
    return text.endsWith("ms") ? value : value * 1000;
  };
  const scale = Number.parseFloat(read("--ab-motion-scale"));
  return {
    scale: Number.isFinite(scale) ? scale : 1,
    hold: time(read("--ab-context-menu-hold"), HOLD),
    spring: read("--ab-spring-snappy") || "ease-out",
    settle: time(read("--ab-spring-snappy-duration"), 400),
  };
}

interface Press {
  readonly id: number;
  readonly item: HTMLElement;
  readonly x: number;
  readonly y: number;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly sink: Animation | null;
  opened: boolean;
}

/** Mount it on a document once; items and menus that are inserted later need nothing. */
export const contextMenu: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "context-menu",
  setup(root, scope) {
    const doc = documentOf(root);
    const view = doc.defaultView ?? window;
    const selector = `.${readPrefix(doc.documentElement)}context-menu[popover]`;
    const itemOf = (node: EventTarget | null): HTMLElement | null => {
      const item = node instanceof Element ? node.closest<HTMLElement>(ITEM) : null;
      return item && menuOf(item) && !item.matches(OFF) ? item : null;
    };

    // The menu key and Shift+F10 send `contextmenu` too (on some systems when the key goes up): under the item then.
    let keyed = -Infinity;
    scope.listen(
      root,
      "keydown",
      (event) => {
        const key = event as KeyboardEvent;
        if (key.key === "ContextMenu" || (key.key === "F10" && key.shiftKey)) keyed = key.timeStamp;
      },
      true,
    );

    /** The item a long press opened a menu on: the tap that ends the press is its own, and does nothing. */
    let held: HTMLElement | null = null;
    let press: Press | null = null;
    /** Takes the sink away at once and returns a function that springs the item back from where it was. */
    const springBack = (item: HTMLElement, sink: Animation | null): (() => void) => {
      if (!sink) return () => undefined;
      const now = getComputedStyle(item).scale;
      sink.cancel();
      return () => {
        const { spring, settle } = motionOf(item);
        item.animate([{ scale: now === "none" ? "1" : now }, { scale: "1" }], { duration: settle, easing: spring });
      };
    };
    const cancel = (): void => {
      if (!press) return;
      const { item, timer, sink, opened } = press;
      press = null;
      clearTimeout(timer);
      item.removeAttribute(CONTEXT_MENU_ATTRIBUTE);
      if (!opened) springBack(item, sink)();
    };

    scope.listen(root, "contextmenu", (event) => {
      const mouse = event as MouseEvent;
      // A right click inside an open menu is the menu's own.
      if ((mouse.target as Element | null)?.closest(selector)) return;
      const item = itemOf(mouse.target);
      if (!item) return;
      mouse.preventDefault();
      // A long press opened it already: phones that send this event send it while the finger is still down.
      if (press?.opened || held === item) return;
      cancel();
      const touch = "pointerType" in mouse && (mouse as PointerEvent).pointerType !== "mouse";
      const keys = mouse.timeStamp - keyed < KEYS;
      const at = keys || touch ? undefined : { x: mouse.clientX, y: mouse.clientY };
      // Where the event comes while the button is still down, the browser would close the menu again when it goes up
      // outside it: open it once the button is up.
      if (!mouse.buttons) {
        openContextMenu(item, at);
        return;
      }
      const up = scope.child();
      const go = (): void => {
        up.dispose();
        setTimeout(() => openContextMenu(item, at));
      };
      up.listen(doc, "pointerup", go, true);
      up.listen(doc, "pointercancel", go, true);
    });

    scope.listen(root, "pointerdown", (event) => {
      const pointer = event as PointerEvent;
      held = null;
      if (pointer.pointerType === "mouse" || !pointer.isPrimary) return;
      const item = itemOf(pointer.target);
      if (!item) return;
      cancel();
      const { scale, hold } = motionOf(item);
      item.setAttribute(CONTEXT_MENU_ATTRIBUTE, "pressing");
      const sink =
        scale > 0
          ? item.animate([{ scale: "1" }, { scale: String(SINK) }], { duration: hold, fill: "forwards" })
          : null;
      const timer = setTimeout(() => {
        if (press?.item !== item) return;
        press.opened = true;
        item.removeAttribute(CONTEXT_MENU_ATTRIBUTE);
        // The menu is placed by the item at its full size, then the item springs back from where it sank to.
        const spring = springBack(item, sink);
        held = item;
        // The browser closes a popover when a press that began outside it ends outside it, and this press began before
        // the menu was there. The menu takes the rest of the press, so it ends inside.
        if (openContextMenu(item) && pointer.isTrusted) menuOf(item)?.setPointerCapture(pointer.pointerId);
        spring();
      }, hold);
      press = { id: pointer.pointerId, item, x: pointer.clientX, y: pointer.clientY, timer, sink, opened: false };
    });
    scope.listen(
      root,
      "pointermove",
      (event) => {
        const pointer = event as PointerEvent;
        if (press?.id !== pointer.pointerId || press.opened) return;
        if (Math.hypot(pointer.clientX - press.x, pointer.clientY - press.y) > SLOP) cancel();
      },
      { passive: true },
    );
    const lift = (event: Event): void => {
      if (press?.id !== (event as PointerEvent).pointerId) return;
      if (press.opened) press = null;
      else cancel();
    };
    scope.listen(root, "pointerup", lift);
    scope.listen(root, "pointercancel", lift);
    scope.listen(
      root,
      "click",
      (event) => {
        if (!held?.contains(event.target as Node)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        held = null;
      },
      true,
    );
    scope.onDispose(cancel);

    watchOverlays(root, scope, {
      selector,
      open(session) {
        const { overlay } = session;
        if (overlay.getAttribute("role") === "menu")
          menuNavigation(overlay, session.scope, {
            onLeave() {
              if (overlay.matches(":popover-open")) overlay.hidePopover();
            },
          }).focus("first");
        // The page under it does not move while it is open: scrolling it, or a new size of the window, closes it.
        const close = (): void => {
          if (overlay.matches(":popover-open")) overlay.hidePopover();
        };
        session.scope.listen(
          doc,
          "scroll",
          (event) => {
            if (!overlay.contains(event.target as Node)) close();
          },
          { capture: true, passive: true },
        );
        session.scope.listen(view, "resize", close);
      },
    });
  },
});
