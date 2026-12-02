// Motion page script (Phase 07). Runs the production loader with the WebGL 2 backend or none (CSS material only) and
// binds the controls to real inputs: the preset is `data-glass-motion`, parameters are `--ab-motion-*` tokens, morph and
// merge change their own tokens, and the buttons that move surfaces call `controller.motion`. Press, hover, focus, and
// drag need nothing from this script. `?software` accepts software WebGL renderers (CI). Media is generated in the page.

import { configure, type Direction } from "@abgin/core/config";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { BackendDescriptor, GlassLoader, SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor, type WebGLBackend } from "@abgin/glass/webgl";

const manifest = (surfaces as SurfaceManifest).surfaces;
const allowSoftware = new URLSearchParams(location.search).has("software");
const scenes = document.querySelector<HTMLElement>("#scenes");
const statusLine = document.querySelector<HTMLElement>("#status");
const output = document.querySelector<HTMLElement>("#diagnostics");
const form = document.querySelector<HTMLFormElement>("#controls");
const morph = document.querySelector<HTMLElement>("#morph");
const expand = document.querySelector<HTMLElement>("#expand");
const group = document.querySelector<HTMLElement>("#group");
const animated = document.querySelector<HTMLElement>("#animated");
let loader: GlassLoader | null = null;
let backend: WebGLBackend | null = null;
let renderer = "webgl";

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
  g.addColorStop(0, `oklch(80% 0.11 ${hue})`);
  g.addColorStop(1, `oklch(48% 0.14 ${(hue + 120) % 360})`);
  x.fillStyle = g;
  x.fillRect(0, 0, width, height);
  x.fillStyle = "rgb(255 255 255 / 0.55)";
  for (let i = 0; i < width; i += 36) x.fillRect(i, 0, 3, height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

const PARAMETERS = [
  "stiffness",
  "damping",
  "mass",
  "press",
  "glow",
  "drag-elasticity",
  "drag-limit",
  "stretch",
  "morph",
  "merge",
  "reduced-light",
] as const;

/** Applies the parameter controls; called on any input. */
function apply(): void {
  if (!form || !scenes) return;
  for (const name of PARAMETERS) {
    const field = form.elements.namedItem(name);
    if (!(field instanceof HTMLInputElement)) continue;
    const value = field.type === "checkbox" ? (field.checked ? "1" : "0") : field.value;
    const text = name === "drag-limit" ? `${value}px` : value;
    scenes.style.setProperty(`--ab-motion-${name}`, text);
    const out = field.parentElement?.querySelector("output");
    if (out) out.textContent = text;
  }
  const number = (name: string): string => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "1";
  document
    .querySelector<HTMLElement>("#parent-scale")
    ?.style.setProperty("transform", `scale(${number("parent-scale")})`);
  document.querySelector<HTMLElement>("#parent-zoom")?.style.setProperty("zoom", number("zoom"));
  for (const name of ["parent-scale", "zoom"]) {
    const out = (form.elements.namedItem(name) as HTMLInputElement | null)?.parentElement?.querySelector("output");
    if (out) out.textContent = number(name);
  }
}

function describe(): void {
  const controller = loader?.controller ?? null;
  const stats = controller?.stats();
  const motion = controller?.motion.stats();
  const b = backend?.stats();
  const state = stats ? `${stats.backend.name} ${stats.backend.state}` : `loader ${loader?.state ?? "closed"}`;
  const detail = b
    ? ` | contexts ${b.contexts}, textures ${b.textures}, uploads ${b.uploads}, renders ${b.renders}, last render ${b.lastRenderMs.toFixed(1)} ms`
    : "";
  if (statusLine) statusLine.textContent = `Backend: ${renderer === "css" ? "CSS material only" : state}${detail}`;
  const lines = ["surface       path   reason               scale      box    layer  press glow  x      y      state"];
  for (const el of document.querySelectorAll<HTMLElement>("[data-label]")) {
    const info = controller?.inspect(el);
    const m = controller?.motion.inspect(el);
    const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
    const label = (el.dataset["label"] ?? "").padEnd(13);
    if (!info || !m) {
      lines.push(`${label} not registered (CSS material or standard)`);
      continue;
    }
    const flags = [
      m.managed ? (m.reduced ? "reduced" : "managed") : "css",
      m.pressed ? "pressed" : "",
      m.hovered ? "hover" : "",
      m.focused ? "focus" : "",
      m.dragging ? "dragging" : "",
      m.moving ? "moving" : "",
    ].filter(Boolean);
    lines.push(
      `${label} ${info.path.padEnd(6)} ${info.pathReason.padEnd(20)} ${info.scale.x.toFixed(2)}x${info.scale.y.toFixed(2)}  ${el.getBoundingClientRect().width.toFixed(0).padStart(4)}   ${(layer ? layer.getBoundingClientRect().width.toFixed(0) : "-").padStart(4)}   ${m.press.toFixed(2)}  ${m.glow.toFixed(2)}  ${m.x.toFixed(1).padStart(5)}  ${m.y.toFixed(1).padStart(5)}  ${flags.join(" ")}`,
    );
  }
  if (stats && motion)
    lines.push(
      `managed ${motion.managed}, moving ${motion.targets} targets on ${motion.channels} channels, updates ${motion.updates} (last ${motion.lastUpdateMs.toFixed(2)} ms, max ${motion.maxUpdateMs.toFixed(2)} ms), frames requested ${stats.framesRequested}, passes ${stats.passes} (last ${stats.lastPassMs.toFixed(2)} ms)`,
    );
  if (output) output.textContent = lines.join("\n");
}

const actions: Record<string, () => void> = {
  morph() {
    if (!morph) return;
    const open = morph.style.getPropertyValue("--ab-glass-morph-progress") !== "0";
    morph.style.setProperty("--ab-glass-morph-progress", open ? "0" : "1");
  },
  expand() {
    const motion = loader?.controller?.motion;
    if (!expand || !motion) return;
    const now = motion.inspect(expand)?.morph ?? 1;
    void motion.animate(expand, { morph: now > 0.5 ? 0 : 1 });
  },
  merge() {
    if (!group) return;
    const off = group.style.getPropertyValue("--ab-glass-merge-distance") === "0px";
    group.style.setProperty("--ab-glass-merge-distance", off ? "24px" : "0px");
  },
  move() {
    const motion = loader?.controller?.motion;
    const member = group?.lastElementChild;
    if (!motion || !member) return;
    const away = (motion.inspect(member)?.x ?? 0) === 0;
    void motion.animate(member, { inline: away ? 70 : 0 });
  },
  retarget() {
    const motion = loader?.controller?.motion;
    if (!motion || !expand) return;
    [0, 1, 0.3, 0.8, 0, 1].forEach((target, i) => {
      setTimeout(() => void motion.animate(expand, { morph: target }), i * 90);
    });
  },
  cancel() {
    loader?.controller?.motion.cancel();
  },
  scale() {
    const motion = loader?.controller?.motion;
    if (!motion || !animated) return;
    void motion.animate(animated, { scale: 1.5 }).then((done) => {
      if (done) void motion.animate(animated, { scale: 1 });
    });
  },
};

form?.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.type !== "radio") {
    apply();
    return;
  }
  if (input.name === "renderer") {
    renderer = input.value;
    start();
  }
  if (input.name === "appearance") scenes?.setAttribute("data-appearance", input.value);
  if (input.name === "theme") document.documentElement.dataset["theme"] = input.value;
  if (input.name === "direction") configure({ direction: input.value as Direction });
  if (input.name === "motion") configure({ motion: input.value as "auto" | "reduced" });
  if (input.name === "preset" && scenes) {
    if (input.value) {
      // A preset sets the spring tokens on the same element; inline values would win over it.
      for (const name of ["stiffness", "damping", "mass", "enabled"])
        scenes.style.removeProperty(`--ab-motion-${name}`);
      scenes.setAttribute("data-glass-motion", input.value);
    } else {
      scenes.removeAttribute("data-glass-motion");
      apply();
    }
  }
});
form?.addEventListener("input", () => {
  if (scenes?.hasAttribute("data-glass-motion")) return;
  apply();
});
document.addEventListener("click", (event) => {
  const target = event.target as Element;
  const action = target.closest<HTMLElement>("[data-action]")?.dataset["action"];
  if (action) actions[action]?.();
  const label = target.closest<HTMLElement>("[data-label]")?.dataset["label"];
  const clicked = document.querySelector("#clicked");
  if (label && clicked) clicked.textContent = label;
});

void (async () => {
  const images = await Promise.all([photo(1200, 320, 230), photo(1200, 320, 30), photo(1200, 480, 150)]);
  ["#image", "#image-2", "#image-3"].forEach((selector, i) => {
    const image = document.querySelector<HTMLImageElement>(selector);
    if (image) image.src = images[i] ?? "";
  });
  apply();
  start();
  describe();
  setInterval(describe, 250);
  document.documentElement.dataset["ready"] = "true";
})();
