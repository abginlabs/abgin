// The keyboard of an application menu (Authoring Practices, menu pattern): one Tab stop, vertical arrows, Home and End,
// typeahead, submenus along the inline axis, disabled items that can be found but not used. Website navigation is an ordinary
// list and needs none of this.

import type { Scope } from "@abgin/core/lifecycle";
import { directionOf } from "./direction.ts";
import { rovingFocus, type Roving } from "./focus.ts";

export const MENU_ITEMS = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]';
/** Time without a key after which typing starts a new search, in milliseconds. */
const TYPE_PAUSE = 500;

/** Detail of `abgin:check`, sent on an item with a check before that changes. Cancel it to leave the check as it is. */
export interface CheckDetail {
  readonly checked: boolean;
}

export interface MenuOptions {
  /** A menu bar lies: its arrow keys go to the side (default `vertical`). */
  readonly orientation?: "horizontal" | "vertical";
  /** Leaves the menu: Tab, or an item was used. `all`: the menus it belongs to, too. */
  readonly onLeave?: (all: boolean) => void;
  /** Opens the submenu of an item; returns whether there is one. */
  readonly onEnter?: (item: HTMLElement) => boolean;
  /** Goes back to the menu this one was opened from; returns whether there is one. */
  readonly onBack?: () => boolean;
}

const disabled = (item: Element): boolean => item.matches(':disabled, [aria-disabled="true"]');
const labelOf = (item: HTMLElement): string =>
  (item.getAttribute("aria-label") ?? item.textContent).trim().toLocaleLowerCase();

/** The item typing leads to: the next one that starts with the text; the same letter again goes on from there. */
export function typeaheadIndex(labels: readonly string[], text: string, current: number): number {
  const letters = Array.from(text);
  const repeated = letters.length > 1 && new Set(letters).size === 1;
  const search = repeated ? (letters[0] ?? "") : text;
  const from = letters.length > 1 && !repeated ? current : current + 1;
  for (let i = 0; i < labels.length; i++) {
    const index = (from + i + labels.length) % labels.length;
    if (labels[index]?.startsWith(search)) return index;
  }
  return -1;
}

export interface Menu {
  readonly items: HTMLElement[];
  focus(which: "first" | "last"): void;
  readonly roving: Roving;
}

export function menuNavigation(menu: HTMLElement, scope: Scope, options: MenuOptions = {}): Menu {
  // Items of a submenu are its own.
  const owns = (item: HTMLElement): boolean => item.closest('[role="menu"], [role="menubar"]') === menu;
  const { orientation = "vertical" } = options;
  const roving = rovingFocus(menu, scope, { items: MENU_ITEMS, orientation, owns });
  const items = (): HTMLElement[] =>
    [...menu.querySelectorAll<HTMLElement>(MENU_ITEMS)].filter((i) => owns(i) && i.getClientRects().length > 0);
  const itemOf = (event: Event): HTMLElement | null => {
    const target = event.composedPath().find((n): n is HTMLElement => n instanceof HTMLElement);
    const item = target?.closest<HTMLElement>(MENU_ITEMS) ?? null;
    return item && menu.contains(item) && owns(item) ? item : null;
  };

  let typed = "";
  let typedAt = 0;
  const type = (key: string, item: HTMLElement): boolean => {
    const now = performance.now();
    if (now - typedAt > TYPE_PAUSE) typed = "";
    typedAt = now;
    // Space starts no search; it uses the item.
    if (key === " " && !typed) return false;
    typed += key.toLocaleLowerCase();
    const all = items();
    const index = typeaheadIndex(all.map(labelOf), typed, all.indexOf(item));
    const target = all[index];
    if (target) {
      roving.set(target);
      target.focus();
    }
    return true;
  };

  scope.listen(menu, "keydown", (e) => {
    const event = e as KeyboardEvent;
    const item = itemOf(event);
    if (!item || event.defaultPrevented || event.isComposing) return;
    if (event.key === "Tab") {
      // Focus goes back to where the menu was opened from, and Tab continues there.
      options.onLeave?.(true);
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const towardsEnd = directionOf(menu) === "rtl" ? "ArrowLeft" : "ArrowRight";
    const towardsStart = towardsEnd === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    if (event.key === towardsEnd) {
      if (!disabled(item) && options.onEnter?.(item)) event.preventDefault();
    } else if (event.key === towardsStart) {
      if (options.onBack?.()) event.preventDefault();
    } else if (Array.from(event.key).length === 1 && type(event.key, item)) {
      event.preventDefault();
    } else if (event.key === " " && !item.matches("button, input, summary")) {
      // Links and other elements have no native activation with Space.
      event.preventDefault();
      item.click();
    }
  });

  // Before any handler of the application: a disabled item does nothing.
  scope.listen(
    menu,
    "click",
    (event) => {
      const item = itemOf(event);
      if (!item || !disabled(item)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  scope.listen(menu, "click", (event) => {
    const item = itemOf(event);
    if (!item || event.defaultPrevented) return;
    if (item.hasAttribute("popovertarget")) return; // opens its submenu
    const role = item.getAttribute("role");
    const checked = item.getAttribute("aria-checked") !== "true";
    const may = (): boolean =>
      item.dispatchEvent(
        new CustomEvent<CheckDetail>("abgin:check", { bubbles: true, cancelable: true, detail: { checked } }),
      );
    if (role === "menuitemcheckbox") {
      if (may()) item.setAttribute("aria-checked", String(checked));
    } else if (role === "menuitemradio" && checked && may()) {
      const group = item.closest('[role="group"]') ?? menu;
      for (const other of group.querySelectorAll('[role="menuitemradio"]'))
        other.setAttribute("aria-checked", String(other === item));
    }
    options.onLeave?.(true);
  });

  return {
    get items() {
      return items();
    },
    roving,
    focus(which) {
      const all = items();
      const target = which === "first" ? all[0] : all.at(-1);
      if (!target) return;
      roving.set(target);
      target.focus();
    },
  };
}
