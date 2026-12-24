// Abgin Move, menus: a right click, a long press, Shift+F10 or the menu key opens a context menu for what it was on. The
// page writes three menus with Abgin's context-menu component, and names them on the area:
//
//   <div class="move-area" data-move-menu-object="one" data-move-menu-group="many" data-move-menu-area="desk-menu">
//   <div class="context-menu" popover id="one" role="menu">
//     <ul class="menu" role="none">
//       <li role="none"><button class="menu-item" role="menuitem" data-move-action="front">Bring to front</button></li>
//
// A right click on an object that isn't picked picks it first; on a picked one it keeps the group, and opens the group's
// menu when there are several. On the empty area it opens the area's menu. On a touch screen, a finger that rests on an
// object and lets go without moving opens its menu; one that rests and then moves drags, as before. The page decides
// what the items are, and an object can name a menu of its own in data-move-menu: the area sends abgin:move-menu-open before a menu opens, so the page can change an item's words,
// and abgin:move-menu with the item's data-move-action and the objects when one is chosen. ./arrange.ts has the actions.

import { contextMenu, openContextMenu } from "@abgin/ui/context-menu";
import { defineBehavior, type Behavior } from "@abgin/ui/behavior";
import { areaAround, moveArea, moveAreaOf, type MoveArea, type MoveItem } from "./move.ts";

/** Sent before a menu opens. */
export const MENU_OPEN_EVENT = "abgin:move-menu-open";
/** Sent when an item of a menu is chosen. */
export const MENU_EVENT = "abgin:move-menu";

export type MenuKind = "object" | "group" | "area";

export interface MenuOpenDetail {
  readonly kind: MenuKind;
  readonly menu: HTMLElement;
  readonly objects: readonly HTMLElement[];
}

export interface MenuDetail {
  readonly action: string;
  readonly kind: MenuKind;
  readonly objects: readonly HTMLElement[];
  /** The control that opened the menu, to give focus back to after an action that opens something else. */
  readonly from: HTMLElement;
}

/** A contextmenu event this soon after the menu key or Shift+F10, in milliseconds, came from the keyboard. */
const KEYS = 1000;
/** Fields keep the browser's own menu, with Copy and Paste. */
const OWN_MENU = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** The menu open now, for whichever area opened it: areas inside areas share the page's menus. */
let current: {
  area: HTMLElement;
  kind: MenuKind;
  objects: HTMLElement[];
  menu: HTMLElement;
  from: HTMLElement;
} | null = null;

/** Mount it on a .move-area, beside moveArea; it mounts moveArea and the context menu if they aren't mounted yet. */
export const moveMenu: Behavior = /* @__PURE__ */ defineBehavior({
  name: "move-menu",
  setup(area, scope) {
    moveArea.mount(area);
    const doc = area.ownerDocument;
    contextMenu.mount(doc);
    const found = moveAreaOf(area);
    if (!found) return;
    const ctrl: MoveArea = found;
    let keyed = -Infinity;

    /** An object may name a menu of its own in data-move-menu, as a window does. */
    const menuFor = (kind: MenuKind, item?: MoveItem | null): HTMLElement | null => {
      const own = kind === "object" ? item?.el.dataset["moveMenu"] : undefined;
      const id = own ?? area.getAttribute(`data-move-menu-${kind}`);
      return id ? doc.getElementById(id) : null;
    };

    /** Opens the menu for an object, or for the empty area: at a point, or under the object without one. */
    function open(item: MoveItem | null, at?: { readonly x: number; readonly y: number }): boolean {
      let kind: MenuKind = "area";
      let objects: MoveItem[] = ctrl.picked() as MoveItem[];
      if (item) {
        if (!ctrl.picked().includes(item)) ctrl.pick([item]);
        const picked = ctrl.picked();
        objects = picked.length > 1 ? [...picked] : [item];
        kind = objects.length > 1 ? "group" : "object";
      }
      const menu = menuFor(kind, item);
      if (!menu?.id) return false;
      const elements = objects.map((o) => o.el);
      const detail: MenuOpenDetail = { kind, menu, objects: elements };
      area.dispatchEvent(new CustomEvent<MenuOpenDetail>(MENU_OPEN_EVENT, { bubbles: true, detail }));
      // The context menu opens from an element that names it; the name is only lent for that moment, so the menu
      // component's own long press never fights the hold that drags.
      const from = item?.el ?? area;
      const had = from.getAttribute("data-context-menu");
      from.setAttribute("data-context-menu", menu.id);
      const opened = openContextMenu(from, at);
      if (had === null) from.removeAttribute("data-context-menu");
      else from.setAttribute("data-context-menu", had);
      if (opened) current = { area, kind, objects: elements, menu, from };
      return opened;
    }

    // A finger that rested and let go: open it once the touch is over, so the end of it doesn't close the menu again.
    ctrl.hooks.held = (item, at) => {
      if (
        !menuFor(item ? (ctrl.picked().length > 1 && ctrl.picked().includes(item) ? "group" : "object") : "area", item)
      )
        return false;
      setTimeout(() => open(item, item ? undefined : at));
      return true;
    };
    scope.onDispose(() => {
      ctrl.hooks.held = null;
    });

    scope.listen(area, "contextmenu", (event) => {
      const e = event as MouseEvent;
      const target = e.target instanceof Element ? e.target : null;
      // An area inside this one opens its own.
      if (target?.closest(OWN_MENU) || areaAround(target) !== area) return;
      e.preventDefault();
      // The keyboard and the long press open their menus themselves.
      if (e.timeStamp - keyed < KEYS) return;
      if ("pointerType" in e && (e as PointerEvent).pointerType && (e as PointerEvent).pointerType !== "mouse") return;
      const item = ctrl.itemOf(target);
      const at = { x: e.clientX, y: e.clientY };
      if (!e.buttons) {
        open(item, at);
        return;
      }
      // Where the event comes while the button is still down, open it once the button is up.
      const up = scope.child();
      const go = (): void => {
        up.dispose();
        setTimeout(() => open(item, at));
      };
      up.listen(doc, "pointerup", go, true);
      up.listen(doc, "pointercancel", go, true);
    });

    // A pointer after the key: its right click is its own.
    scope.listen(
      area,
      "pointerdown",
      () => {
        keyed = -Infinity;
      },
      true,
    );

    scope.listen(area, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (e.key !== "ContextMenu" && !(e.key === "F10" && e.shiftKey)) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const item = target?.hasAttribute("data-move") ? ctrl.itemOf(target) : null;
      if (!item) return;
      e.preventDefault();
      keyed = e.timeStamp;
      open(item);
    });

    scope.listen(doc, "click", (event) => {
      if (current?.area !== area) return;
      const choice = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-move-action]") : null;
      if (!choice || !current.menu.contains(choice)) return;
      const { kind, objects, menu, from } = current;
      current = null;
      if (menu.matches(":popover-open")) menu.hidePopover();
      const detail: MenuDetail = { action: choice.dataset["moveAction"] ?? "", kind, objects, from };
      area.dispatchEvent(new CustomEvent<MenuDetail>(MENU_EVENT, { bubbles: true, detail }));
    });
  },
});
