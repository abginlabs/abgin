import type { Scope } from "@abgin/core/lifecycle";

/** A press opens and closes the folders of the samples. */
export function start(page: HTMLElement, scope: Scope) {
  const press = (event: Event) => {
    const folder = (event.target as Element).closest<HTMLElement>(".app-icon-folder[aria-expanded]");
    folder?.setAttribute("aria-expanded", String(folder.getAttribute("aria-expanded") !== "true"));
  };
  page.addEventListener("click", press);
  scope.onDispose(() => {
    page.removeEventListener("click", press);
  });
}
