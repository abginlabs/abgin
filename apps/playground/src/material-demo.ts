// Material comparison page script (Phase 05). Builds the same markup for every preset over each declared source,
// runs the production loader with the WebGL 2 backend or none (CSS material only), and binds the controls to real
// renderer inputs: the custom preset's tokens are set inline on its elements, adaptation tokens on the scenes, and
// theme, direction, quality, design, and transparency are the usual attributes. `?software` accepts software
// WebGL renderers (machines without a GPU, such as CI). Media is generated in the page.

import { configure, type Direction } from "@abgin/core/config";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import { OPTICAL_PARAMETERS, type BackendDescriptor, type GlassLoader, type SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor, type WebGLBackend } from "@abgin/glass/webgl";

const manifest = (surfaces as SurfaceManifest).surfaces;
const allowSoftware = new URLSearchParams(location.search).has("software");
const PRESETS = ["regular", "clear", "frosted", "brand"] as const;
const VARIANTS = [
  ["neutral", "btn", "Save"],
  ["primary", "btn btn-primary", "Primary"],
  ["warning", "btn btn-warning", "Warning"],
] as const;
const scenes = document.querySelector<HTMLElement>("#scenes");
const statusLine = document.querySelector<HTMLElement>("#status");
const output = document.querySelector<HTMLElement>("#diagnostics");
let loader: GlassLoader | null = null;
let backend: WebGLBackend | null = null;
let renderer = "webgl";

interface Control {
  readonly token: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: "px" | "";
}

const spec = (token: string, label: string, step: number): Control => {
  const s = Object.values(OPTICAL_PARAMETERS).find((p) => p.token === token);
  return {
    token,
    label,
    min: s?.min ?? 0,
    max: s?.max ?? 1,
    step,
    unit: s?.unit === "px" ? "px" : "",
  };
};

/** The parameter API of a material: tint, opacity, saturation, brightness, blur and scattering, thickness, edges. */
const CUSTOM: readonly Control[] = [
  { token: "--ab-material-opacity", label: "opacity", min: 0, max: 1, step: 0.01, unit: "" },
  { token: "--ab-material-blur", label: "CSS blur", min: 0, max: 40, step: 1, unit: "px" },
  spec("--ab-material-saturation", "saturation", 0.05),
  spec("--ab-material-brightness", "brightness", 0.01),
  spec("--ab-material-dim", "dim", 0.01),
  { token: "--ab-material-edge-strength", label: "edge strength", min: 0, max: 1, step: 0.01, unit: "" },
  spec("--ab-optics-tint", "GPU tint", 0.01),
  spec("--ab-optics-blur", "GPU scattering", 1),
  spec("--ab-optics-thickness", "thickness", 1),
  spec("--ab-optics-specular", "specular", 0.01),
  spec("--ab-optics-rim-light", "rim light", 0.01),
];
/** Contrast behavior and adaptation, for every preset. */
const ADAPTATION: readonly Control[] = [
  spec("--ab-material-adaptivity", "adaptivity", 0.05),
  { ...spec("--ab-material-min-contrast", "min contrast", 0.1), max: 10 },
];

/** The production WebGL descriptor, wrapped only to read the backend's statistics and adaptation for this page. */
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

function build(): void {
  for (const names of document.querySelectorAll(".preset-names")) {
    names.replaceChildren(...PRESETS.map((p) => Object.assign(document.createElement("li"), { textContent: p })));
  }
  for (const container of document.querySelectorAll<HTMLElement>(".presets")) {
    const scene = container.dataset["scene"] ?? "";
    container.replaceChildren(
      ...PRESETS.map((p) => {
        const group = Object.assign(document.createElement("div"), { className: "preset" });
        group.dataset["material"] = p;
        for (const [variant, className, text] of VARIANTS) {
          const button = Object.assign(document.createElement("button"), {
            type: "button",
            className,
            textContent: text,
          });
          button.dataset["label"] = `${scene}/${p}/${variant}`;
          button.setAttribute("aria-label", `${text} (${p})`);
          group.append(button);
        }
        return group;
      }),
    );
  }
}

function controls(fieldset: Element | null, list: readonly Control[], targets: () => HTMLElement[]): void {
  if (!fieldset) return;
  const sample = targets()[0];
  for (const c of list) {
    const label = document.createElement("label");
    const current = sample ? Number.parseFloat(getComputedStyle(sample).getPropertyValue(c.token)) : Number.NaN;
    const initial = Number.isFinite(current) ? current : c.min;
    const input = Object.assign(document.createElement("input"), {
      type: "range",
      min: String(c.min),
      max: String(c.max),
      step: String(c.step),
      value: String(initial),
      name: c.token.slice(2),
    });
    const value = document.createElement("output");
    value.textContent = `${initial}${c.unit}`;
    input.addEventListener("input", () => {
      for (const el of targets()) el.style.setProperty(c.token, `${input.value}${c.unit}`);
      value.textContent = `${input.value}${c.unit}`;
    });
    label.append(c.label, input, value);
    fieldset.append(label);
  }
}

async function blobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

/** A photo-like scene: sky, sun, hills, a text line, and a band of fine stripes. */
async function photo(width: number, height: number): Promise<string> {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const x = canvas.getContext("2d");
  if (!x) return "";
  const sky = x.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "oklch(80% 0.09 230)");
  sky.addColorStop(0.6, "oklch(92% 0.06 80)");
  sky.addColorStop(1, "oklch(70% 0.12 60)");
  x.fillStyle = sky;
  x.fillRect(0, 0, width, height);
  x.fillStyle = "oklch(97% 0.08 95)";
  x.beginPath();
  x.arc(width * 0.78, height * 0.3, height * 0.14, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "oklch(35% 0.08 150)";
  x.beginPath();
  x.moveTo(0, height);
  for (let i = 0; i <= width; i += 20) x.lineTo(i, height * (0.72 + 0.12 * Math.sin(i / 70)));
  x.lineTo(width, height);
  x.fill();
  x.fillStyle = "oklch(17.764% 0 0)";
  x.font = "bold 34px sans-serif";
  x.fillText("Material over a declared image source", 24, height * 0.5);
  x.fillStyle = "oklch(0% 0 0)";
  for (let i = 0; i < width; i += 6) x.fillRect(i, height * 0.08, 3, height * 0.08);
  return blobUrl(canvas);
}

function startVideo(video: HTMLVideoElement): void {
  const source = Object.assign(document.createElement("canvas"), { width: 960, height: 320 });
  const x = source.getContext("2d");
  if (!x) return;
  let frame = 0;
  const paint = (): void => {
    frame++;
    // The brightness sweeps slowly from dark to bright, so adaptation changes are visible and smoothed.
    const l = 20 + 70 * (0.5 + 0.5 * Math.sin(frame / 60));
    x.fillStyle = `oklch(${l}% 0.08 250)`;
    x.fillRect(0, 0, 960, 320);
    x.fillStyle = "oklch(80% 0.12 180)";
    for (let i = -60; i < 960; i += 60) x.fillRect(i + ((frame * 2) % 60), 0, 18, 320);
  };
  paint();
  setInterval(paint, 40);
  video.srcObject = source.captureStream(25);
  void video.play().catch(() => undefined);
}

function drawCanvas(canvas: HTMLCanvasElement): void {
  const x = canvas.getContext("2d");
  if (!x) return;
  const hue = Math.round(Math.random() * 360);
  x.fillStyle = `oklch(94% 0.05 ${hue})`;
  x.fillRect(0, 0, canvas.width / 2, canvas.height);
  x.fillStyle = `oklch(22% 0.06 ${(hue + 180) % 360})`;
  x.fillRect(canvas.width / 2, 0, canvas.width / 2, canvas.height);
  x.fillStyle = `oklch(60% 0.2 ${(hue + 90) % 360})`;
  for (let i = 0; i < 10; i++) x.fillRect(40 + i * 92, 60 + (i % 3) * 60, 36, 120);
  // Drawing cannot be observed: the page tells the engine after every draw.
  loader?.controller?.invalidateSource(canvas);
}

const fixed = (v: number, digits = 2): string => (Number.isFinite(v) ? v.toFixed(digits) : "-");

function describe(): void {
  const controller = loader?.controller ?? null;
  const stats = controller?.stats();
  const b = backend?.stats();
  const state = stats ? `${stats.backend.name} ${stats.backend.state}` : `loader ${loader?.state ?? "closed"}`;
  const detail = b
    ? ` | ${b.renderer} | contexts ${b.contexts}, textures ${b.textures}, uploads ${b.uploads}, backdrop reads ${b.backdropReads} (last ${b.lastBackdropReadMs.toFixed(2)} ms), last render ${b.lastRenderMs.toFixed(1)} ms`
    : "";
  const error = stats?.backend.error ? ` | ${stats.backend.error}` : "";
  if (statusLine)
    statusLine.textContent = `Backend: ${renderer === "css" ? "CSS material only" : state}${detail}${error}`;
  const lines = ["surface                    path   reason          tint (design)   dim   light  blur   mean"];
  for (const el of document.querySelectorAll<HTMLElement>("[data-label]")) {
    const info = controller?.inspect(el);
    const a = backend?.adaptation(el) ?? null;
    const adapted = a
      ? `${fixed(a.baseAlpha)} (${fixed(a.designAlpha)})    ${fixed(a.dim)}  ${fixed(a.lightScale)}   ${fixed(a.blurScale)}   ${fixed(a.mean, 3)}`
      : "";
    lines.push(
      `${(el.dataset["label"] ?? "").padEnd(26)} ${info ? `${info.path.padEnd(6)} ${info.pathReason.padEnd(15)} ${adapted}` : "not registered (CSS material or standard)"}`,
    );
  }
  if (stats)
    lines.push(
      `surfaces ${stats.surfaces}, layered ${stats.layered}, passes ${stats.passes}, frames requested ${stats.framesRequested}, max pass ${stats.maxPassMs.toFixed(1)} ms`,
    );
  if (output) output.textContent = lines.join("\n");
}

document.querySelector("#controls")?.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.type !== "radio") return;
  if (input.name === "renderer") {
    renderer = input.value;
    start();
  }
  if (input.name === "design") scenes?.setAttribute("data-style", input.value);
  if (input.name === "quality") scenes?.setAttribute("data-quality", input.value);
  if (input.name === "transparency") scenes?.setAttribute("data-transparency", input.value);
  if (input.name === "theme") document.documentElement.dataset["theme"] = input.value;
  if (input.name === "direction") configure({ direction: input.value as Direction });
});

void (async () => {
  build();
  controls(document.querySelector("#adaptation"), ADAPTATION, () => (scenes ? [scenes] : []));
  controls(document.querySelector("#custom"), CUSTOM, () => [
    ...document.querySelectorAll<HTMLElement>('[data-material="brand"]'),
  ]);
  const image = document.querySelector<HTMLImageElement>("#image");
  const video = document.querySelector<HTMLVideoElement>("#video");
  const canvas = document.querySelector<HTMLCanvasElement>("#canvas");
  if (image) image.src = await photo(1280, 400);
  if (video) startVideo(video);
  if (canvas) {
    drawCanvas(canvas);
    document.querySelector("#draw")?.addEventListener("click", () => {
      drawCanvas(canvas);
    });
  }
  start();
  describe();
  setInterval(describe, 500);
  document.documentElement.dataset["ready"] = "true";
})();
