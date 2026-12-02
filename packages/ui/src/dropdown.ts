// Dropdown (COMPONENT_STANDARD.md section 10.7): a popover opened by a button. Content of any kind is an ordinary popover; with
// `role="menu"` it is an application menu: focus moves into it, keys work in it (menu.ts), and it closes when an item is used.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { menuNavigation, type Menu } from "./menu.ts";
import { documentOf, markExpanded, openFrom, watchOverlays, type Root } from "./overlay.ts";
import { followOpener } from "./position.ts";

/** Mount it on a document once; dropdowns that are inserted later need nothing. */
export const dropdown: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "dropdown",
  setup(root, scope) {
    const doc = documentOf(root);
    const prefix = readPrefix(doc.documentElement);
    const selector = `.${prefix}dropdown-menu[popover]`;
    let enterAt: "first" | "last" = "first";
    /** Menus that are open, with their keys. */
    const open = new Map<HTMLElement, Menu>();

    const targetOf = (trigger: HTMLElement): HTMLElement | null => {
      const id = trigger.getAttribute("popovertarget");
      const target = id ? root.querySelector<HTMLElement>(`#${CSS.escape(id)}`) : null;
      return target?.matches(selector) ? target : null;
    };

    // The button of a menu: ArrowDown opens it at the first item, ArrowUp at the last; of an open one, they go into it.
    scope.listen(root, "keydown", (e) => {
      const event = e as KeyboardEvent;
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const trigger = (event.target as Element | null)?.closest<HTMLElement>("[popovertarget]") ?? null;
      if (!trigger || trigger.matches('[role^="menuitem"], :disabled, [aria-disabled="true"]')) return;
      const menu = targetOf(trigger);
      if (menu?.getAttribute("role") !== "menu") return;
      event.preventDefault();
      enterAt = event.key === "ArrowUp" ? "last" : "first";
      if (!menu.matches(":popover-open")) openFrom(menu, trigger);
      // Open already, or opened by a click a moment ago: its session focuses it when it begins.
      else open.get(menu)?.focus(enterAt);
    });

    watchOverlays(root, scope, {
      selector,
      open(session) {
        const { overlay } = session;
        const parent = overlay.parentElement?.closest<HTMLElement>(selector) ?? null;
        markExpanded(root, session);
        followOpener(session, parent ? { side: "inline-end", align: "start" } : { side: "block-end", align: "start" });
        if (overlay.getAttribute("role") !== "menu") return;

        const top = (): HTMLElement => {
          let menu = overlay;
          for (let up = parent; up; up = up.parentElement?.closest<HTMLElement>(selector) ?? null) menu = up;
          return menu;
        };
        const menu = menuNavigation(overlay, session.scope, {
          onLeave(all) {
            const target = all ? top() : overlay;
            if (target.matches(":popover-open")) target.hidePopover();
          },
          onEnter(item) {
            const submenu = targetOf(item);
            if (!submenu) return false;
            enterAt = "first";
            openFrom(submenu, item);
            return true;
          },
          onBack() {
            if (!parent) return false;
            overlay.hidePopover();
            return true;
          },
        });
        open.set(overlay, menu);
        session.scope.onDispose(() => {
          open.delete(overlay);
        });
        menu.focus(enterAt);
        enterAt = "first";
      },
    });
  },
});
