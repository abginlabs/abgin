import type { Scope } from "@abgin/core/lifecycle";

/** The chips of the first sample hide the recipes of the other kinds. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("#masonry-kinds");
  if (!form) return;
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
  });
  scope.listen(form, "change", () => {
    const kind = form.querySelector<HTMLInputElement>(":checked")?.value ?? "";
    for (const card of page.querySelectorAll<HTMLElement>("#masonry-try > *"))
      card.hidden = kind !== "" && card.dataset["kind"] !== kind;
  });
}
