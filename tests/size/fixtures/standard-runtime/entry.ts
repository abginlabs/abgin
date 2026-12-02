// Standard appearance with minimal runtime configuration: a theme toggle that only writes attributes.
import { configure, resolve } from "@abgin/core/config";

document.addEventListener("click", (event) => {
  const toggle = (event.target as Element).closest("[data-toggle-theme]");
  if (!toggle) return;
  const current = resolve(document.documentElement).colorScheme;
  configure({ theme: current === "dark" ? "light" : "dark" });
});
