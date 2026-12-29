import type { Scope } from "@abgin/core/lifecycle";

/** The buttons under the window bring another photo. */
export function start(page: HTMLElement, scope: Scope) {
  const photo = page.querySelector<HTMLImageElement>("#window img");
  if (!photo) return;
  scope.listen(page, "click", (event) => {
    const view = (event.target as Element).closest<HTMLElement>("[data-view]")?.dataset["view"];
    if (view) photo.src = view;
  });
}
