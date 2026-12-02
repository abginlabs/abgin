// Glass engine debug page script. Installs the production loader with the non-optical diagnostic backend and
// prints the engine's view of every surface and source. Media is generated here: images from a canvas, the
// video from a live canvas stream, so no media file is needed.

import { configure, type Direction } from "@abgin/core/config";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import { diagnosticBackend } from "@abgin/glass/diagnostic";
import { createGlassLoader } from "@abgin/glass/loader";
import type { SurfaceManifest } from "@abgin/glass";

const manifest = surfaces as SurfaceManifest;
const loader = createGlassLoader({ surfaces: manifest.surfaces, backends: [diagnosticBackend] });

function bands(left: string, right: string): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 400;
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve("");
  const gradient = context.createLinearGradient(0, 0, 800, 0);
  gradient.addColorStop(0, left);
  gradient.addColorStop(1, right);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 800, 400);
  context.fillStyle = "rgb(255 255 255 / 0.6)";
  for (let x = 0; x < 800; x += 40) context.fillRect(x, 0, 4, 400);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob ? URL.createObjectURL(blob) : "");
    });
  });
}

const image = document.querySelector<HTMLImageElement>("#image");
const scrollImage = document.querySelector<HTMLImageElement>("#scroll-image");
const video = document.querySelector<HTMLVideoElement>("#video");
const canvas = document.querySelector<HTMLCanvasElement>("#canvas");
const palettes = [
  ["oklch(60% 0.2 30)", "oklch(70% 0.15 90)"],
  ["oklch(55% 0.2 260)", "oklch(70% 0.15 200)"],
  ["oklch(55% 0.2 150)", "oklch(75% 0.15 120)"],
];
let palette = 0;

async function setImage(): Promise<void> {
  const [left = "red", right = "blue"] = palettes[palette % palettes.length] ?? [];
  palette++;
  if (image) image.src = await bands(left, right);
}

function drawCanvas(): void {
  const context = canvas?.getContext("2d");
  if (!canvas || !context) return;
  const hue = Math.round(Math.random() * 360);
  context.fillStyle = `oklch(60% 0.15 ${hue})`;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = `oklch(85% 0.1 ${(hue + 180) % 360})`;
  context.fillRect(40, 40, 160, 120);
  // Canvas drawing cannot be observed: the page tells the engine after every draw.
  loader.controller?.invalidateSource(canvas);
}

function startVideo(): void {
  if (!video) return;
  const source = document.createElement("canvas");
  source.width = 320;
  source.height = 180;
  const context = source.getContext("2d");
  if (!context) return;
  let frame = 0;
  const paint = (): void => {
    frame++;
    context.fillStyle = `oklch(55% 0.15 ${(frame * 2) % 360})`;
    context.fillRect(0, 0, 320, 180);
    context.fillStyle = "white";
    context.fillRect((frame * 4) % 320, 60, 40, 60);
  };
  paint();
  setInterval(paint, 50);
  video.srcObject = source.captureStream(20);
  void video.play().catch(() => undefined);
}

function describe(): string {
  const controller = loader.controller;
  const lines = [`loader: ${loader.state}`];
  if (!controller) return lines.join("\n");
  for (const el of document.querySelectorAll<HTMLElement>("[data-label]")) {
    const info = controller.inspect(el);
    const label = (el.dataset["label"] ?? "").padEnd(9);
    lines.push(
      info
        ? `${label} ${info.role.padEnd(8)} ${info.classification ? `${info.classification.class} ${info.classification.reason}` : "unclassified"}`.padEnd(
            46,
          ) + ` scroll=${info.scroll.padEnd(11)} path=${info.path} (${info.pathReason})`
        : `${label} not registered`,
    );
  }
  for (const s of controller.sources())
    lines.push(`source ${s.id} ${s.kind.padEnd(8)} ${s.state.padEnd(10)} v${s.version} ${s.reason}`);
  const stats = controller.stats();
  lines.push(
    `surfaces=${stats.surfaces} layered=${stats.layered} passes=${stats.passes} frames=${stats.framesRequested} ` +
      `invalidations=${stats.invalidations} backend=${stats.backend.name}/${stats.backend.state} max pass ${stats.maxPassMs.toFixed(2)} ms`,
  );
  return lines.join("\n");
}

const output = document.querySelector<HTMLElement>("#debug");
const render = (): void => {
  if (output) output.textContent = describe();
};

document.querySelector("#controls")?.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name === "appearance") document.querySelector("#scenes")?.setAttribute("data-appearance", input.value);
  if (input.name === "direction") configure({ direction: input.value as Direction });
  setTimeout(render, 300);
});

let inserted: HTMLElement[] = [];
document.querySelector("#controls")?.addEventListener("click", (event) => {
  const action = (event.target as HTMLElement).dataset["action"];
  if (action === "replace-image") void setImage();
  if (action === "remove-image") document.querySelector("#image")?.remove();
  if (action === "draw-canvas") drawCanvas();
  if (action === "insert-surface") {
    const button = Object.assign(document.createElement("button"), {
      type: "button",
      className: "btn",
      textContent: `Inserted ${inserted.length + 1}`,
    });
    button.dataset["label"] = `added-${inserted.length + 1}`;
    document.querySelector("#dynamic")?.append(button);
    inserted.push(button);
  }
  if (action === "remove-surface") {
    inserted.pop()?.remove();
    inserted = [...inserted];
  }
  setTimeout(render, 300);
});

void (async () => {
  await setImage();
  if (scrollImage) scrollImage.src = await bands("oklch(50% 0.15 300)", "oklch(80% 0.1 60)");
  drawCanvas();
  startVideo();
  render();
  setInterval(() => {
    if (document.querySelector<HTMLInputElement>("#live")?.checked) render();
  }, 1000);
  document.documentElement.dataset["ready"] = "true";
})();
