// Geometry page script (Phase 06). Runs the production loader with the WebGL 2 backend or none (CSS material only)
// and binds the controls to real renderer inputs: shapes are `data-glass-shape` and `--ab-glass-*` tokens, morph
// progress goes through `controller.morph()`, and merging is the group's tokens and attributes. The group's
// buttons stay separate elements: each one is focusable and clickable. `?software` accepts software WebGL
// renderers (CI). Media is generated in the page.

import { configure, type Direction } from "@abgin/core/config";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { BackendDescriptor, GlassLoader, SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor, type WebGLBackend } from "@abgin/glass/webgl";

const manifest = (surfaces as SurfaceManifest).surfaces;
const allowSoftware = new URLSearchParams(location.search).has("software");
const scenes = document.querySelector<HTMLElement>("#scenes");
const shape = document.querySelector<HTMLElement>("#shape");
const morph = document.querySelector<HTMLElement>("#morph");
const group = document.querySelector<HTMLElement>("#group");
const statusLine = document.querySelector<HTMLElement>("#status");
const output = document.querySelector<HTMLElement>("#diagnostics");
const form = document.querySelector<HTMLFormElement>("#controls");
let loader: GlassLoader | null = null;
let backend: WebGLBackend | null = null;
let renderer = "webgl";
let progress = 1;

/** The production WebGL descriptor, wrapped only to read the backend's statistics for this page. */
function webgl(): BackendDescriptor {
  const base = createWebGLDescriptor({ allowSoftware });
  return {
    ...base,
    load: async () => {
      const factory = await base.load();
      return () => {
        backend = factory() as WebGLBackend;
        return backend;
      };
    },
  };
}

function start(): void {
  loader?.close();
  backend = null;
  loader = createGlassLoader({ surfaces: manifest, backends: renderer === "webgl" ? [webgl()] : [] });
}

async function photo(width: number, height: number, hue: number): Promise<string> {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const x = canvas.getContext("2d");
  if (!x) return "";
  const g = x.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, `oklch(78% 0.12 ${hue})`);
  g.addColorStop(1, `oklch(45% 0.14 ${(hue + 140) % 360})`);
  x.fillStyle = g;
  x.fillRect(0, 0, width, height);
  x.fillStyle = "oklch(100% 0 0 / 0.7)";
  for (let i = 0; i < width; i += 28) x.fillRect(i, 0, 4, height);
  x.fillStyle = "oklch(17.764% 0 0)";
  x.font = "bold 30px sans-serif";
  x.fillText("Geometry over a declared source", 24, height * 0.82);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

function value(name: string): string {
  const field = form?.elements.namedItem(name);
  if (field instanceof HTMLInputElement) return field.type === "checkbox" ? String(field.checked) : field.value;
  if (field instanceof HTMLSelectElement) return field.value;
  return "";
}

/** Applies every control to the page; called on any input. */
function apply(): void {
  if (!shape || !morph || !group) return;
  shape.setAttribute("data-glass-shape", value("shape"));
  // On the wrapper: tokens set by data-glass-shape on the surface itself take precedence over inherited ones.
  const wrapper = shape.parentElement;
  wrapper?.style.setProperty("--ab-glass-radius", `${value("radius")}px`);
  wrapper?.style.setProperty("--ab-glass-corner-smoothing", value("smoothing"));
  shape.style.setProperty("--demo-width", `${value("width")}px`);
  shape.style.setProperty("--demo-height", `${value("height")}px`);
  morph.setAttribute("data-glass-morph", value("morph"));
  morph.style.setProperty("--ab-glass-morph-align", value("align"));
  const merge = value("merge") === "true";
  group.style.setProperty("--ab-glass-merge-distance", merge ? `${value("distance")}px` : "0px");
  group.style.setProperty("--ab-glass-merge-smoothness", value("smoothness"));
  group.style.setProperty("--demo-gap", `${value("gap")}px`);
  const members = [...group.querySelectorAll<HTMLElement>("button")];
  members[1]?.toggleAttribute("data-glass-merge", value("middle-off") === "true");
  if (value("middle-off") === "true") members[1]?.setAttribute("data-glass-merge", "off");
  const fourth = group.querySelector('[data-label="settings"]');
  if (value("fourth") === "true" && !fourth) {
    const button = Object.assign(document.createElement("button"), {
      type: "button",
      className: "btn btn-circle",
      textContent: "G",
    });
    button.dataset["label"] = "settings";
    button.setAttribute("aria-label", "Settings");
    group.append(button);
  } else if (value("fourth") !== "true") fourth?.remove();
  for (const field of form?.querySelectorAll("label") ?? []) {
    const input = field.querySelector("input[type=range], select");
    const out = field.querySelector("output");
    if (input instanceof HTMLInputElement && out)
      out.textContent = `${input.value}${["radius", "width", "height", "distance", "gap"].includes(input.name) ? "px" : ""}`;
  }
}

function describe(): void {
  const controller = loader?.controller ?? null;
  const stats = controller?.stats();
  const b = backend?.stats();
  const state = stats ? `${stats.backend.name} ${stats.backend.state}` : `loader ${loader?.state ?? "closed"}`;
  const detail = b
    ? ` | ${b.renderer} | contexts ${b.contexts}, textures ${b.textures}, renders ${b.renders}, last render ${b.lastRenderMs.toFixed(1)} ms`
    : "";
  if (statusLine) statusLine.textContent = `Backend: ${renderer === "css" ? "CSS material only" : state}${detail}`;
  const lines = ["surface      path    reason            shape     exponent  morph  group"];
  for (const el of document.querySelectorAll<HTMLElement>("[data-label]")) {
    const info = controller?.inspect(el);
    lines.push(
      `${(el.dataset["label"] ?? "").padEnd(12)} ${
        info
          ? `${info.path.padEnd(7)} ${info.pathReason.padEnd(17)} ${info.shape.kind.padEnd(9)} ${info.shape.exponent.toFixed(2).padEnd(9)} ${info.shape.morph.toFixed(2).padEnd(6)} ${info.group ?? "-"}`
          : "not registered (CSS material or standard)"
      }`,
    );
  }
  if (stats)
    lines.push(
      `surfaces ${stats.surfaces}, own layers ${stats.layered}, grouped ${stats.grouped}, shared layers ${stats.groups}, passes ${stats.passes}`,
    );
  if (output) output.textContent = lines.join("\n");
}

form?.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.type === "radio") {
    if (input.name === "renderer") {
      renderer = input.value;
      start();
    }
    if (input.name === "design") scenes?.setAttribute("data-style", input.value);
    if (input.name === "theme") document.documentElement.dataset["theme"] = input.value;
    if (input.name === "direction") configure({ direction: input.value as Direction });
    return;
  }
  apply();
});
form?.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "progress") {
    progress = Number(input.value);
    if (morph) loader?.controller?.morph(morph, progress);
    const out = input.parentElement?.querySelector("output");
    if (out) out.textContent = input.value;
    return;
  }
  apply();
});
group?.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("button");
  const clicked = document.querySelector("#clicked");
  if (button && clicked) clicked.textContent = button.getAttribute("aria-label") ?? "";
});

void (async () => {
  const [a, b] = await Promise.all([photo(1200, 320, 230), photo(1200, 320, 30)]);
  const image = document.querySelector<HTMLImageElement>("#image");
  const image2 = document.querySelector<HTMLImageElement>("#image-2");
  if (image) image.src = a;
  if (image2) image2.src = b;
  apply();
  start();
  describe();
  setInterval(() => {
    describe();
    // A morph progress set before the engine started is applied once the controller exists.
    if (morph && progress !== 1) loader?.controller?.morph(morph, progress);
  }, 500);
  document.documentElement.dataset["ready"] = "true";
})();
