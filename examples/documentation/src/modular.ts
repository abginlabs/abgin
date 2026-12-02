import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { mountClipboard } from "@abgin/ui/clipboard";
import { tabs } from "@abgin/ui/tabs";

const scope = createScope();
tabs.mount(document.getElementById("example")!);
mountClipboard(document, scope);
document.getElementById("copy-example")!.hidden = false;
scope.listen(document.getElementById("dark-theme")!, "click", () => {
  configure({ theme: "dark" });
});
document.documentElement.dataset["ready"] = "true";
