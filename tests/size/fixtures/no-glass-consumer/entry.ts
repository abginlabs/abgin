// A consumer that never imports @abgin/glass: core through its root entry (tree-shaking check) and a behavior.
import { createScope, resolve } from "@abgin/core";
import { defineBehavior } from "@abgin/ui/behavior";

const scope = createScope();
const counter = defineBehavior({
  name: "counter",
  setup(element, elementScope) {
    elementScope.listen(element, "click", () => {
      element.dataset["count"] = String(Number(element.dataset["count"] ?? 0) + 1);
    });
  },
});
for (const element of document.querySelectorAll<HTMLElement>("[data-counter]")) counter.mount(element);
scope.onDispose(() => {
  counter.dispose();
});
document.documentElement.dataset["appearanceResolved"] = resolve(document.documentElement).appearance;
