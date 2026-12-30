import type { Scope } from "@abgin/core/lifecycle";

/** Dresses the screen with the two cards. */
export function start(page: HTMLElement, scope: Scope) {
  if (!page.querySelector("[data-taste-try]")) return;
  // A taste dresses the whole page that imports it, so only the screen with the sample does.
  void import("@abgin/taste/nowruz").then(({ default: nowruz }) => {
    if (scope.disposed) nowruz.remove();
    else
      scope.onDispose(() => {
        nowruz.remove();
      });
  });
}
