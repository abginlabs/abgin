// Menu bar (Authoring Practices, menubar pattern): `<div class="menubar" role="menubar">` of buttons, each followed by the
// menu it opens (dropdown.ts, which opens and closes them and has their keys). This adds what makes them one bar: one Tab
// stop with the arrow keys, Home, End and typing a first letter, and while a menu is open the pointer and the arrow keys go
// on to the next one, with no animation in between. Checked items and submenus are those of every menu (menu.ts).

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { navigationIndex, navigationIntent } from "./keyboard.ts";
import { menuNavigation } from "./menu.ts";
import { openFrom } from "./overlay.ts";

/** Mount it on each `.menubar`, or let `@abgin/ui/auto` do it. Its menus need `@abgin/ui/dropdown` on the page. */
export const menubar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "menubar",
  setup(bar, scope) {
    const moving = `data-${readPrefix(bar.ownerDocument.documentElement)}menubar-moving`;
    const { roving } = menuNavigation(bar, scope, { orientation: "horizontal" });
    const opened = (): HTMLElement | null => bar.querySelector<HTMLElement>(":scope > :popover-open");
    const menuOf = (item: Element | null): HTMLElement | null => {
      const id = item?.getAttribute("popovertarget");
      return id ? bar.querySelector<HTMLElement>(`:scope > #${CSS.escape(id)}`) : null;
    };
    /** Closes the open menu, and opens that of this item, if it has one. */
    const go = (item: HTMLElement): void => {
      const [from, to] = [opened(), menuOf(item)];
      if (!from || from === to || item.matches(':disabled, [aria-disabled="true"]')) return;
      bar.setAttribute(moving, "");
      roving.set(item);
      // First, so that Escape gives the focus back to this one and not to the one the menus were opened from.
      item.focus({ preventScroll: true });
      if (to) openFrom(to, item);
      else from.hidePopover();
    };

    scope.listen(bar, "pointerover", (e) => {
      const event = e as PointerEvent;
      const item = event.target instanceof Element ? event.target.closest<HTMLElement>("[role^=menuitem]") : null;
      if (event.pointerType !== "touch" && item?.parentElement === bar) go(item);
    });
    // The menus are in the bar, so a key none of them needed comes here: an arrow to the side goes to the next menu.
    scope.listen(bar, "keydown", (e) => {
      const event = e as KeyboardEvent;
      const intent = navigationIntent(event, { direction: directionOf(bar) });
      const from = opened();
      if (!from || (intent !== "next" && intent !== "previous")) return;
      const items = [
        ...bar.querySelectorAll<HTMLElement>(":scope > [popovertarget]:not(:disabled, [aria-disabled=true])"),
      ];
      const next =
        items[
          navigationIndex(
            intent,
            items.findIndex((item) => menuOf(item) === from),
            items.length,
          )
        ];
      if (!next) return;
      event.preventDefault();
      go(next);
    });
    // The first menu opens and the last one closes as every menu does.
    scope.listen(
      bar,
      "toggle",
      () => {
        if (!opened()) bar.removeAttribute(moving);
      },
      true,
    );
    scope.onDispose(() => {
      bar.removeAttribute(moving);
    });
  },
});
