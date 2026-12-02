// Performance lab (Phase 09): controls and results. The measured scene is in a frame of its own (performance-scene.ts); this
// page touches it only between measurements.

import type { Measurement } from "./performance-scene.ts";

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
}

const form = find("controls") as HTMLFormElement;
const scene = find("scene") as HTMLIFrameElement;
const status = find("status");
const button = find("measure") as HTMLButtonElement;
/** Increases with every scene, so results of an earlier one are not shown. */
let current = 0;

const value = (name: string): string => {
  const entry = new FormData(form).get(name);
  return typeof entry === "string" ? entry : "";
};
const show = (n: number): string =>
  Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(Math.abs(n) < 100 ? 2 : 0);

function cells(texts: readonly string[]): HTMLTableRowElement {
  const row = document.createElement("tr");
  texts.forEach((text, i) => {
    const cell = document.createElement(i ? "td" : "th");
    if (!i) cell.scope = "row";
    cell.textContent = text;
    row.append(cell);
  });
  return row;
}

function fill(table: string, rows: readonly (readonly string[])[]): void {
  find(table)
    .querySelector("tbody")
    ?.replaceChildren(...rows.map(cells));
}

function describe(): void {
  const lab = scene.contentWindow?.lab;
  if (!lab) return;
  const { loader, stats, backend, paths } = lab.state();
  const entries: [string, string][] = [
    ["Loader", loader],
    ["Backend", stats ? `${stats.backend.name} ${stats.backend.state} ${stats.backend.error}`.trim() : "not loaded"],
    ["Renderer", backend?.renderer ?? "none"],
    [
      "Surfaces",
      Object.entries(paths)
        .map(([path, n]) => `${String(n)} ${path}`)
        .join(", "),
    ],
    [
      "Level of auto surfaces",
      stats
        ? `${stats.adaptive.level} (${stats.adaptive.reason}, ${String(stats.adaptive.changes)} changes)`
        : "not applicable",
    ],
    ["GPU contexts", String(backend?.contexts ?? 0)],
    ["Textures", backend ? `${String(backend.textures)}, ${show(backend.textureBytes)} bytes` : "0"],
    ["Drawing buffer, copy", backend ? `${backend.canvas.join(" x ")}, ${backend.stage.join(" x ")}` : "none"],
    ["Layers", String(stats?.layers ?? 0)],
    ["Backend resources", String(stats?.backend.resources ?? 0)],
    ["Uploads", backend ? `${String(backend.uploads)} in ${show(backend.uploadMs)} ms` : "0"],
    ["Backend start", backend ? `${show(backend.initMs)} ms` : "not started"],
    ["Frames requested", String(stats?.framesRequested ?? 0)],
  ];
  find("state").replaceChildren(
    ...entries.flatMap(([term, text]) => [
      Object.assign(document.createElement("dt"), { textContent: term }),
      Object.assign(document.createElement("dd"), { textContent: text }),
    ]),
  );
  fill(
    "files",
    lab.files().map((file) => [file.name, show(file.bytes)]),
  );
}

function describeMeasurement(result: Measurement): void {
  const row = (name: string, samples: readonly number[]): string[] => {
    const sorted = [...samples].sort((a, b) => a - b);
    const at = (p: number): string => {
      const v = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
      return v === undefined ? "-" : show(v);
    };
    return [name, String(sorted.length), at(0.5), at(0.95), at(1)];
  };
  fill("measurement", [
    row("Frame interval (ms)", result.interval),
    row("Engine pass, CPU (ms)", result.pass),
    row("Rendering, CPU (ms)", result.render),
    ...Object.entries(result.counters).map(([name, n]) => [`${name}, in total`, show(n), "", "", ""]),
  ]);
}

async function load(): Promise<void> {
  const run = ++current;
  button.disabled = true;
  status.textContent = "Loading the scene";
  fill("measurement", []);
  const parameters = new URLSearchParams(location.search);
  for (const name of ["surfaces", "quality", "appearance", "source", "motion", "direction"]) {
    const text = value(name);
    if (text) parameters.set(name, text);
  }
  scene.src = `./performance-scene.html?${parameters.toString()}`;
  await new Promise((resolve) => {
    scene.addEventListener("load", resolve, { once: true });
  });
  await scene.contentWindow?.lab.ready;
  if (run !== current) return;
  describe();
  button.disabled = false;
  status.textContent = "Ready";
}

async function measure(): Promise<void> {
  const run = current;
  const lab = scene.contentWindow?.lab;
  if (!lab) return;
  button.disabled = true;
  status.textContent = "Measuring";
  // The status is painted before the measurement starts.
  await new Promise((resolve) => setTimeout(resolve, 100));
  const result = await lab.measure(value("activity"), 3000);
  if (run !== current) return;
  describeMeasurement(result);
  describe();
  button.disabled = false;
  status.textContent = `Measured: ${value("surfaces")} surfaces, ${value("source")}, ${value("activity")}`;
}

form.addEventListener("change", (event) => {
  // The activity is part of the measurement; everything else is another scene.
  if ((event.target as HTMLInputElement).name !== "activity") void load();
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  void measure();
});
find("reload").addEventListener("click", () => {
  void load();
});
void load();
