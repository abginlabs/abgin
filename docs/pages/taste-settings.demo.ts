import type { Scope } from "@abgin/core/lifecycle";

/** Dresses the small app, and its switches set what shows. */
export function start(page: HTMLElement, scope: Scope) {
  const form = page.querySelector<HTMLFormElement>("[data-taste-try]");
  if (!form) return;
  // A taste dresses the whole page that imports it, so only the screen with the sample does.
  void import("@abgin/taste/nowruz").then(({ default: nowruz }) => {
    if (scope.disposed) nowruz.remove();
    else
      scope.onDispose(() => {
        nowruz.remove();
      });
  });
  scope.listen(form, "change", () => {
    const switches = [...form.querySelectorAll<HTMLInputElement>("input")];
    const all = switches.find(({ name }) => name === "taste");
    for (const one of switches) {
      document.documentElement.toggleAttribute(`data-${one.name}`, !one.checked);
      if (!one.checked) document.documentElement.setAttribute(`data-${one.name}`, "off");
      // Without the taste there is nothing left to choose.
      one.disabled = one !== all && !all?.checked;
    }
  });
}
