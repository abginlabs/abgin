// Accessibility page script (Phase 08). Uses the public API only: configuration attributes, the glass loader (idle in the
// standard appearance), and the `@abgin/ui` utilities. Everything on the page also works without this script, except the
// demonstrations it adds. `?software` accepts software WebGL renderers (CI).

import { configure, resolve, type Direction, type Preference } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";
import { createAnnouncer } from "@abgin/ui/announce";
import { rovingFocus } from "@abgin/ui/focus";

const scope = createScope();
const $ = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};
const allowSoftware = new URLSearchParams(location.search).has("software");
const loader = createGlassLoader({
  surfaces: (surfaces as SurfaceManifest).surfaces,
  backends: [createWebGLDescriptor({ allowSoftware })],
});

function media(name: string): string {
  return matchMedia(name).matches ? "yes" : "no";
}

function describe(): void {
  const config = resolve(document.documentElement);
  const controller = loader.controller;
  const lines = [
    `appearance ${config.appearance}, quality ${config.quality}, theme ${config.theme} (${String(config.colorScheme)}), direction ${config.direction}`,
    `reduced motion ${String(config.reducedMotion)}, reduced transparency ${String(config.reducedTransparency)}, contrast more ${media("(prefers-contrast: more)")}, forced colors ${media("(forced-colors: active)")}, coarse pointer ${media("(pointer: coarse)")}`,
    `loader ${loader.state}, engine ${controller ? `${controller.stats().backend.state}, ${String(controller.stats().layered)} layers` : "not loaded"}`,
  ];
  for (const button of document.querySelectorAll<HTMLElement>("main .btn[id]")) {
    const info = controller?.inspect(button);
    const box = button.getBoundingClientRect();
    lines.push(
      `${button.id.padEnd(12)} ${info ? `${info.path} (${info.pathReason})` : "CSS"}  ${box.width.toFixed(0)} x ${box.height.toFixed(0)}`,
    );
  }
  $("diagnostics").textContent = lines.join("\n");
}

const form = $("controls") as HTMLFormElement;
scope.listen(form, "change", () => {
  const data = new FormData(form);
  const value = (name: string): string => {
    const entry = data.get(name);
    return typeof entry === "string" ? entry : "";
  };
  const appearance = value("appearance");
  configure({
    appearance: appearance === "standard" ? "standard" : "glass",
    quality: appearance === "lite" ? "lite" : null,
    direction: value("direction") as Direction,
    theme: value("theme"),
    motion: value("motion") as Preference,
    transparency: value("transparency") as Preference,
  });
  describe();
});

rovingFocus($("toolbar"), scope, { items: ".btn" });
for (const toggle of document.querySelectorAll<HTMLElement>("[aria-pressed]"))
  scope.listen(toggle, "click", () => {
    toggle.setAttribute("aria-pressed", String(toggle.getAttribute("aria-pressed") !== "true"));
  });

const announcer = createAnnouncer(scope);
let announced = 0;
scope.listen($("announce"), "click", () => {
  announcer.announce(`Change ${String(++announced)} saved`);
});
const dialog = $("dialog") as HTMLDialogElement;
scope.listen($("dialog-open"), "click", () => {
  dialog.showModal();
});
scope.listen($("form"), "submit", (event) => {
  event.preventDefault();
  $("sent").textContent = "Sent";
});
// An unavailable control keeps its focus and its name; the application ignores its activation.
scope.listen($("unavailable"), "click", (event) => {
  event.preventDefault();
});

scope.listen($("frame-width"), "input", (event) => {
  $("frame").style.inlineSize = `${(event.target as HTMLInputElement).value}px`;
});
scope.listen($("add"), "click", () => {
  const p = document.createElement("p");
  p.textContent = `Paragraph ${String($("inserted").children.length + 1)}`;
  $("inserted").append(p);
});
scope.listen($("remove"), "click", () => {
  $("inserted").lastElementChild?.remove();
});
scope.listen($("more"), "click", () => {
  const open = $("more").getAttribute("aria-expanded") !== "true";
  $("more").setAttribute("aria-expanded", String(open));
  $("details").hidden = !open;
});
scope.listen($("morph"), "click", () => {
  const { style } = $("morph");
  style.setProperty(
    "--ab-glass-morph-progress",
    style.getPropertyValue("--ab-glass-morph-progress") === "0" ? "1" : "0",
  );
});

async function photo(hue: number): Promise<string> {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1200, height: 400 });
  const x = canvas.getContext("2d");
  if (!x) return "";
  const gradient = x.createLinearGradient(0, 0, 1200, 400);
  gradient.addColorStop(0, `oklch(80% 0.1 ${String(hue)})`);
  gradient.addColorStop(1, `oklch(45% 0.13 ${String((hue + 110) % 360)})`);
  x.fillStyle = gradient;
  x.fillRect(0, 0, 1200, 400);
  x.fillStyle = "rgb(255 255 255 / 0.5)";
  for (let i = 0; i < 1200; i += 40) x.fillRect(i, 0, 4, 400);
  return new Promise((done) => {
    canvas.toBlob((blob) => {
      done(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

void (async () => {
  const images = [...document.querySelectorAll<HTMLImageElement>(".photo")];
  await Promise.all(
    images.map(async (image, i) => {
      image.src = await photo(i * 60);
      await image.decode().catch(() => {});
    }),
  );
  describe();
  setInterval(describe, 500);
  document.documentElement.dataset["ready"] = "true";
})();
