import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { mountClipboard } from "@abgin/ui/clipboard";
import { drawer } from "@abgin/ui/drawer";
import { tabs } from "@abgin/ui/tabs";
import { tooltip } from "@abgin/ui/tooltip";

const scope = createScope();
drawer.mount(document);
tooltip.mount(document);
const reportName = document.querySelector<HTMLInputElement>("#report-name");
mountClipboard(document, scope, {
  getText: (button) => (button.id === "copy-report-name" ? reportName?.value : undefined),
});

const preview = document.getElementById("preview-tabs");
if (preview) tabs.mount(preview);

const settings = document.querySelector<HTMLFormElement>(".composition-settings");
if (settings) {
  scope.listen(settings, "change", () => {
    const data = new FormData(settings);
    configure({
      theme: data.get("theme") === "dark" ? "dark" : "light",
      appearance: data.get("appearance") === "glass" ? "glass" : "standard",
      direction: data.get("direction") === "rtl" ? "rtl" : "ltr",
    });
  });
  settings.hidden = false;
}

document.documentElement.dataset["ready"] = "true";
