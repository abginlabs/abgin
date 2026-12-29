import type { Scope } from "@abgin/core/lifecycle";
import { arrangeIcons } from "@abgin/ui/icon-grid";

/** The button "Edit" of the second sample starts and ends arranging, and folders open. */
export function start(page: HTMLElement, scope: Scope) {
  scope.listen(page, "click", (event) => {
    const target = event.target as Element;
    const edit = target.closest("[data-icons-edit]");
    const grid = edit?.parentElement?.querySelector<HTMLElement>(".icon-grid");
    if (grid) arrangeIcons(grid, !grid.hasAttribute("data-arranging"));
    const folder = target.closest(".app-icon-folder[aria-controls]");
    const inside = document.getElementById(folder?.getAttribute("aria-controls") ?? "");
    if (!folder || !inside) return;
    inside.hidden = !inside.hidden;
    folder.setAttribute("aria-expanded", String(!inside.hidden));
  });
}
