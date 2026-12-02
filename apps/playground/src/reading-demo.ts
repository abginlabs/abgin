import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { mountClipboard } from "@abgin/ui/clipboard";

const scope = createScope();
const form = document.querySelector<HTMLFormElement>(".fixture-controls");
const install = document.querySelector<HTMLElement>("#install-controls");
const config = document.querySelector<HTMLElement>("#config-controls");
const add = document.querySelector<HTMLButtonElement>("#add-copy");

mountClipboard(document, scope);

if (form) {
  form.hidden = false;
  scope.listen(form, "change", () => {
    const data = new FormData(form);
    configure({
      theme: data.get("theme") === "dark" ? "dark" : "light",
      appearance: data.get("appearance") === "glass" ? "glass" : "standard",
      direction: data.get("direction") === "rtl" ? "rtl" : "ltr",
    });
  });
}

if (install && config && add) {
  install.hidden = false;
  config.hidden = false;
  scope.listen(
    add,
    "click",
    () => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-sm";
      button.textContent = "Copy command again";
      button.dataset["copyFrom"] = "install-command";
      button.dataset["copyStatus"] = "install-status";
      add.before(button);
      add.disabled = true;
    },
    { once: true },
  );
}

document.documentElement.dataset["ready"] = "true";
