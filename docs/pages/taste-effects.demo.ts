import type { Scope } from "@abgin/core/lifecycle";
import { createToaster } from "@abgin/ui/toast";

/** Dresses the small app. One button lets petals fall, and the other one says that something worked. */
export function start(page: HTMLElement, scope: Scope) {
  const [fall, save] = ["#fall", "#save"].map((id) => page.querySelector<HTMLElement>(id));
  if (!fall || !save) return;
  const toaster = createToaster(scope, { container: page, placement: "block-end center" });
  scope.listen(save, "click", () => {
    toaster.show({ message: "Your stay is saved.", color: "success" });
  });
  // A taste dresses the whole page that imports it, so only the screen with the sample does.
  const worn = import("@abgin/taste/nowruz").then(({ default: nowruz }) => {
    if (scope.disposed) nowruz.remove();
    else
      scope.onDispose(() => {
        nowruz.remove();
      });
    return nowruz;
  });
  scope.listen(fall, "click", () => {
    void worn.then((nowruz) => {
      nowruz.play();
    });
  });
}
