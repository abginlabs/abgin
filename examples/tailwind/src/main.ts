// Behaviors work the same with Tailwind: automatic mounting loads each one the first time the page needs it.

import "./style.css";
import { autoInit, configure, createScope, createToaster } from "@abgin/abgin";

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
