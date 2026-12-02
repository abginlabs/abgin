// Behaviors work the same with Tailwind: automatic mounting loads each one the first time the page needs it.

import "./style.css";
import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { createToaster } from "@abgin/ui/toast";

const scope = createScope();
autoInit(scope);
const toaster = createToaster(scope, { label: "Notifications" });

document.getElementById("save")?.addEventListener("click", () => {
  toaster.show({ message: "Saved.", color: "success" });
});
document.getElementById("theme")?.addEventListener("click", () => {
  configure({ theme: document.documentElement.dataset["theme"] === "dark" ? "light" : "dark" });
});
document.getElementById("direction")?.addEventListener("click", () => {
  configure({ direction: document.documentElement.dir === "rtl" ? "ltr" : "rtl" });
});
