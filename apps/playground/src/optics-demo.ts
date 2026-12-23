// Optical demo page script (Phase 04). Runs the production loader with the selected backend and binds every
// control to real renderer inputs: optical parameters are CSS custom properties on the scenes (the tokens the
// engine reads), quality, theme, and direction are the usual attributes. `?software` accepts software WebGL
// renderers (machines without a GPU, such as CI). Media is generated in the page.

import { configure, type Direction } from "@abgin/core/config";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import { OPTICAL_PARAMETERS, type BackendDescriptor, type GlassLoader, type SurfaceManifest } from "@abgin/glass";
import { diagnosticBackend } from "@abgin/glass/diagnostic";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor, type WebGLBackend, type WebGLOutput } from "@abgin/glass/webgl";

const manifest = (surfaces as SurfaceManifest).surfaces;
const allowSoftware = new URLSearchParams(location.search).has("software");
const scenes = document.querySelector<HTMLElement>("#scenes");
const statusLine = document.querySelector<HTMLElement>("#status");
const output = document.querySelector<HTMLElement>("#diagnostics");
let loader: GlassLoader | null = null;
let backend: WebGLBackend | null = null;
let renderer = "webgl";
let mode: WebGLOutput = "material";

/** The production WebGL descriptor, wrapped only to read the backend's statistics for this page. */
function webgl(): BackendDescriptor {
  const base = createWebGLDescriptor({ output: mode, allowSoftware });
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
  const backends = renderer === "webgl" ? [webgl()] : renderer === "diagnostic" ? [diagnosticBackend] : [];
  loader = createGlassLoader({ surfaces: manifest, backends });
}

async function pattern(width: number, height: number): Promise<string> {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const x = canvas.getContext("2d");
  if (!x) return "";
  x.fillStyle = "oklch(96.431% 0.00698 88.64)";
  x.fillRect(0, 0, width, height);
  x.fillStyle = "oklch(32.764% 0.0678 257.27)";
  for (let i = 0; i < width; i += 20) x.fillRect(i, 0, 2, height);
  for (let j = 0; j < height; j += 20) x.fillRect(0, j, width, 2);
  const bands = [
    "oklch(61.222% 0.20817 22.24)",
    "oklch(78.057% 0.12689 57.86)",
    "oklch(63.042% 0.10131 183.03)",
    "oklch(55.981% 0.07814 237.98)",
  ];
  bands.forEach((color, i) => {
    x.fillStyle = color;
    x.fillRect(0, height * 0.55 + i * 18, width, 14);
  });
  x.fillStyle = "oklch(17.764% 0 0)";
  x.font = "bold 30px sans-serif";
  x.fillText("Refraction over declared sources", 24, height * 0.45);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

function startVideo(video: HTMLVideoElement): void {
  const source = Object.assign(document.createElement("canvas"), { width: 480, height: 240 });
  const x = source.getContext("2d");
  if (!x) return;
  let frame = 0;
  const paint = (): void => {
    frame++;
    x.fillStyle = "oklch(19.439% 0.04983 267.74)";
    x.fillRect(0, 0, 480, 240);
    x.fillStyle = "oklch(74.736% 0.09422 193.58)";
    for (let i = -40; i < 480; i += 40) x.fillRect(i + ((frame * 2) % 40), 0, 12, 240);
    x.fillStyle = "oklch(100% 0 0)";
    x.font = "bold 28px sans-serif";
    x.fillText(`Frame ${frame}`, 24, 140);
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
  const g = x.createLinearGradient(0, 0, canvas.width, canvas.height);
  g.addColorStop(0, `oklch(65% 0.18 ${hue})`);
  g.addColorStop(1, `oklch(45% 0.15 ${(hue + 150) % 360})`);
  x.fillStyle = g;
  x.fillRect(0, 0, canvas.width, canvas.height);
  x.fillStyle = "oklch(100% 0 0 / 0.85)";
  for (let i = 0; i < 12; i++) x.fillRect(30 + i * 38, 40, 4, 160);
  // Drawing cannot be observed: the page tells the engine after every draw.
  loader?.controller?.invalidateSource(canvas);
}

function parameterControls(): void {
  const fieldset = document.querySelector("#parameters");
  if (!fieldset || !scenes) return;
  for (const [name, spec] of Object.entries(OPTICAL_PARAMETERS)) {
    if (!spec.token.startsWith("--ab-optics-")) continue;
    const label = document.createElement("label");
    const input = Object.assign(document.createElement("input"), {
      type: "range",
      min: String(spec.min === -360 ? -180 : spec.min),
      max: String(spec.max === 360 ? 180 : spec.max),
      step: spec.unit === "px" || spec.unit === "deg" ? "1" : "0.01",
      value: String(spec.default),
      name,
    });
    const value = document.createElement("output");
    value.textContent = `${spec.default}${spec.unit}`;
    input.addEventListener("input", () => {
      scenes.style.setProperty(spec.token, `${input.value}${spec.unit}`);
      value.textContent = `${input.value}${spec.unit}`;
    });
    label.append(spec.token.slice("--ab-optics-".length), input, value);
    fieldset.append(label);
  }
}

function describe(): void {
  const controller = loader?.controller ?? null;
  const stats = controller?.stats();
  const b = backend?.stats();
  const state = stats ? `${stats.backend.name} ${stats.backend.state}` : `loader ${loader?.state ?? "closed"}`;
  const detail = b
    ? ` | ${b.renderer} | contexts ${b.contexts}, textures ${b.textures}, uploads ${b.uploads}, last render ${b.lastRenderMs.toFixed(1)} ms`
    : "";
  const error = stats?.backend.error ? ` | ${stats.backend.error}` : "";
  if (statusLine)
    statusLine.textContent = `Backend: ${renderer === "css" ? "CSS material only" : state}${detail}${error}`;
  const lines: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("[data-label]")) {
    const info = controller?.inspect(el);
    lines.push(
      `${(el.dataset["label"] ?? "").padEnd(12)} ${info ? `${info.path.padEnd(6)} ${info.pathReason}` : "not registered (CSS material or standard)"}`,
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
  if (input.name === "output") {
    mode = input.value as WebGLOutput;
    if (renderer === "webgl") start();
  }
  if (input.name === "design") scenes?.setAttribute("data-style", input.value);
  if (input.name === "quality") scenes?.setAttribute("data-quality", input.value);
  if (input.name === "theme") document.documentElement.dataset["theme"] = input.value;
  if (input.name === "direction") configure({ direction: input.value as Direction });
});

void (async () => {
  const image = document.querySelector<HTMLImageElement>("#image");
  const video = document.querySelector<HTMLVideoElement>("#video");
  const canvas = document.querySelector<HTMLCanvasElement>("#canvas");
  const letters = document.querySelector<HTMLImageElement>("#letters-image");
  if (image) image.src = await pattern(960, 480);
  if (letters && image) letters.src = image.src;
  if (video) startVideo(video);
  if (canvas) {
    drawCanvas(canvas);
    document.querySelector("#draw")?.addEventListener("click", () => {
      drawCanvas(canvas);
    });
  }
  parameterControls();
  start();
  describe();
  setInterval(describe, 500);
  document.documentElement.dataset["ready"] = "true";
})();
