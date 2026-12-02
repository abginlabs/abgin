// An application with a bundler: the CSS of the components it uses, the behaviors it needs, imported by name, and glass
// loaded only when the user turns it on. Nothing here needs the GPU until then.

import "@abgin/css/tokens.css";
import "@abgin/css/base.css";
import "@abgin/css/utilities.css";
import "@abgin/css/components/button.css";
import "@abgin/css/components/card.css";
import "@abgin/css/components/checkbox.css";
import "@abgin/css/components/dropdown.css";
import "@abgin/css/components/field.css";
import "@abgin/css/components/input.css";
import "@abgin/css/components/menu.css";
import "@abgin/css/components/modal.css";
import "@abgin/css/components/navbar.css";
import "@abgin/css/components/select.css";
import "@abgin/css/components/tabs.css";
import "@abgin/css/components/toast.css";
import "./app.css";

import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import type { SurfaceManifest } from "@abgin/glass";
import { dropdown } from "@abgin/ui/dropdown";
import { modal } from "@abgin/ui/modal";
import { tabs } from "@abgin/ui/tabs";
import { createToaster } from "@abgin/ui/toast";

const scope = createScope();
const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`#${id} is missing`);
  return element as T;
};

// Root behaviors serve every element of their kind in the document; element behaviors are mounted on one element.
dropdown.mount(document);
modal.mount(document);
tabs.mount(byId("views"));
scope.onDispose(() => {
  dropdown.unmount(document);
  modal.unmount(document);
  tabs.unmount(byId("views"));
});
const toaster = createToaster(scope, { label: "Notifications" });

byId<HTMLFormElement>("create").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = new FormData(event.currentTarget as HTMLFormElement).get("name");
  const item = document.createElement("li");
  item.innerHTML = `<span class="menu-item"></span>`;
  (item.firstElementChild as HTMLElement).textContent = String(name);
  byId("projects").append(item);
  toaster.show({ message: `${String(name)} was created.`, color: "success" });
});
byId<HTMLDialogElement>("remove").addEventListener("close", (event) => {
  if ((event.currentTarget as HTMLDialogElement).returnValue === "delete")
    toaster.show({ message: "All projects were deleted.", color: "error" });
});

for (const item of document.querySelectorAll<HTMLElement>("[data-theme-choice]"))
  item.addEventListener("click", () => {
    configure({ theme: item.dataset["themeChoice"] ?? "auto" });
  });
byId("direction").addEventListener("click", () => {
  configure({ direction: document.documentElement.dir === "rtl" ? "ltr" : "rtl" });
});

// Glass is an appearance of the same markup: its CSS and, where the device allows it, the GPU engine load on demand.
let glass: Promise<void> | null = null;
byId("glass").addEventListener("click", () => {
  glass ??= startGlass();
  void glass.then(() => {
    configure({ appearance: "glass" });
  });
});

async function startGlass(): Promise<void> {
  await import("@abgin/css/glass.css");
  const [{ createGlassLoader }, { createWebGLDescriptor }, surfaces] = await Promise.all([
    import("@abgin/glass/loader"),
    import("@abgin/glass/webgl"),
    import("@abgin/css/surfaces.json", { with: { type: "json" } }),
  ]);
  const loader = createGlassLoader({
    // JSON modules are not typed; the manifest has the shape the loader expects.
    surfaces: (surfaces.default as SurfaceManifest).surfaces,
    backends: [createWebGLDescriptor()],
    onError: (error) => {
      console.warn("Glass engine unavailable; CSS glass is used.", error);
    },
  });
  scope.onDispose(() => {
    loader.close();
  });
}
