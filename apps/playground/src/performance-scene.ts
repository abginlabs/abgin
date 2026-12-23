// The measured scene of the performance lab (Phase 09). Configured by the query string, driven by the lab page through
// `window.lab`. It uses the public API only and writes nothing to the page while it measures. `?software` accepts software
// WebGL renderers (CI).

import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { GlassStats, RenderBackend, SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor, type WebGLBackend, type WebGLBackendStats } from "@abgin/glass/webgl";

const parameters = new URLSearchParams(location.search);
const number = Number(parameters.get("surfaces") ?? "8");
const source = parameters.get("source") ?? "image";
const WIDTH = 1280;
const HEIGHT = 720;

/** Samples of one measurement, in milliseconds, and what was counted meanwhile. */
export interface Measurement {
  readonly interval: readonly number[];
  readonly pass: readonly number[];
  readonly render: readonly number[];
  readonly counters: Readonly<Record<string, number>>;
}

export interface Lab {
  readonly ready: Promise<void>;
  measure(activity: string, ms: number): Promise<Measurement>;
  state(): {
    loader: string;
    stats: GlassStats | null;
    backend: WebGLBackendStats | null;
    paths: Record<string, number>;
  };
  files(): { name: string; bytes: number }[];
}

declare global {
  interface Window {
    lab: Lab;
  }
}

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
}
const frame = (): Promise<number> =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });
const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const region = find("region");
const stage = find("stage");
region.dataset["style"] = parameters.get("design") === "standard" ? "standard" : "glass";
region.dataset["quality"] = parameters.get("quality") ?? "auto";
if (parameters.has("motion")) region.dataset["glassMotion"] = "none";
if (parameters.get("direction") === "rtl") document.documentElement.dir = "rtl";
region.append(
  ...Array.from({ length: number }, (_, i) =>
    Object.assign(document.createElement("button"), {
      type: "button",
      className: i % 3 ? "btn" : "btn btn-primary",
      textContent: `Surface ${String(i + 1)}`,
    }),
  ),
);
const buttons = [...region.querySelectorAll<HTMLElement>(".btn")];

function paint(x: CanvasRenderingContext2D | null, t: number): void {
  if (!x) return;
  const g = x.createLinearGradient(0, 0, WIDTH, HEIGHT);
  // Two hues that turn around the wheel as time goes by, a light one and a deep one.
  g.addColorStop(0, `oklch(79% 0.08 ${String((230 + t / 20) % 360)})`);
  g.addColorStop(1, `oklch(42% 0.12 ${String((350 + t / 20) % 360)})`);
  x.fillStyle = g;
  x.fillRect(0, 0, WIDTH, HEIGHT);
  x.fillStyle = "oklch(100% 0 0 / 0.5)";
  for (let i = (t / 10) % 40; i < WIDTH; i += 40) x.fillRect(i, 0, 5, HEIGHT);
}

let canvas: HTMLCanvasElement | null = null;

async function addSource(): Promise<void> {
  let element: HTMLElement;
  if (source === "image") {
    // A canvas, not an OffscreenCanvas, which Safari before 16.4 lacks: the Glass check runs this on older iPhones.
    const pixels = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
    paint(pixels.getContext("2d"), 0);
    const img = Object.assign(new Image(), { alt: "", src: pixels.toDataURL("image/png") });
    await img.decode();
    element = img;
  } else {
    canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
    paint(canvas.getContext("2d"), 0);
    element = canvas;
    if (source === "video") {
      const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true });
      const drawn = canvas;
      canvas = null;
      setInterval(() => {
        paint(drawn.getContext("2d"), performance.now());
      }, 33);
      video.srcObject = drawn.captureStream(30);
      await video.play().catch(() => undefined);
      element = video;
    }
  }
  element.className = "source";
  element.dataset["backdropSource"] = "";
  stage.prepend(element);
}

let backend: WebGLBackend | null = null;
const base = createWebGLDescriptor({ allowSoftware: parameters.has("software") });
const loader = createGlassLoader({
  surfaces: (surfaces as SurfaceManifest).surfaces,
  backends: [
    {
      ...base,
      load: async (): Promise<() => RenderBackend> => {
        const factory = await base.load();
        return () => (backend = factory() as WebGLBackend);
      },
    },
  ],
});

/** Every surface is drawn, or is not going to be. */
async function settled(): Promise<void> {
  const end = performance.now() + 6000;
  while (performance.now() < end) {
    const stats = loader.controller?.stats();
    if (stats && stats.layered + stats.grouped >= number) break;
    if (region.dataset["style"] === "standard" || region.dataset["quality"] === "lite") break;
    await wait(50);
  }
  await wait(300);
}

type Step = (index: number) => void;

/** Starts an activity; returns what it does in every frame, and how it ends. */
function activity(name: string): { step: Step; end: Step } {
  const none: Step = () => undefined;
  const motion = loader.controller?.motion;
  const above = find("above");
  switch (name) {
    case "layout":
      above.classList.add("moved");
      return {
        step: (i) => {
          if (i % 66 === 65) above.classList.toggle("moved");
        },
        end: () => {
          above.classList.remove("moved");
        },
      };
    case "move":
      return {
        step: (i) => {
          if (i % 30 === 0)
            for (const el of buttons) void motion?.animate(el, { x: i % 60 ? 0 : 10, y: i % 60 ? 0 : 6 });
        },
        end: () => {
          motion?.cancel();
        },
      };
    case "press":
      return {
        step: (i) => {
          if (i % 30 === 0) for (const el of buttons) motion?.press(el, i % 60 === 0);
        },
        end: () => {
          motion?.cancel();
        },
      };
    case "scroll":
      return {
        step: (i) => {
          window.scrollTo(0, Math.abs(((i * 4) % 400) - 200));
        },
        end: () => {
          window.scrollTo(0, 0);
        },
      };
    case "app": {
      const clock = find("clock");
      const list = find("list");
      return {
        step: (i) => {
          clock.textContent = String(i);
          list.append(Object.assign(document.createElement("li"), { textContent: `Row ${String(i)}` }));
          if (list.children.length > 10) list.firstElementChild?.remove();
        },
        end: () => {
          list.textContent = "";
        },
      };
    }
    default:
      return { step: none, end: none };
  }
}

function counters(): Record<string, number> {
  const stats = loader.controller?.stats();
  const b = backend?.stats();
  return {
    passes: stats?.passes ?? 0,
    "frames requested": stats?.framesRequested ?? 0,
    renders: b?.renders ?? 0,
    "surfaces drawn": b?.surfacesRendered ?? 0,
    uploads: b?.uploads ?? 0,
    "upload time (ms)": b?.uploadMs ?? 0,
    "backdrop reads": b?.backdropReads ?? 0,
    "backdrop read time (ms)": b?.backdropReadMs ?? 0,
  };
}

async function measure(name: string, ms: number): Promise<Measurement> {
  await settled();
  const interval: number[] = [];
  const pass: number[] = [];
  const render: number[] = [];
  const before = counters();
  const { step, end } = activity(name);
  let previous = await frame();
  let passes = before["passes"] ?? 0;
  let renders = before["renders"] ?? 0;
  const started = performance.now();
  for (let i = 0; performance.now() - started < ms; i++) {
    step(i);
    if (canvas) {
      paint(canvas.getContext("2d"), performance.now());
      loader.controller?.invalidateSource(canvas);
    }
    const time = await frame();
    interval.push(time - previous);
    previous = time;
    const stats = loader.controller?.stats();
    if (stats && stats.passes !== passes) {
      passes = stats.passes;
      pass.push(stats.lastPassMs);
    }
    const b = backend?.stats();
    if (b && b.renders !== renders) {
      renders = b.renders;
      render.push(b.lastRenderMs);
    }
  }
  const after = counters();
  end(0);
  return {
    interval,
    pass,
    render,
    counters: Object.fromEntries(Object.entries(after).map(([key, value]) => [key, value - (before[key] ?? 0)])),
  };
}

window.lab = {
  ready: addSource().then(settled),
  measure,
  state() {
    const controller = loader.controller;
    const paths: Record<string, number> = {};
    for (const el of buttons) {
      const info = controller?.inspect(el);
      const key = info ? `${info.path} (${info.pathReason})` : "CSS, engine not loaded";
      paths[key] = (paths[key] ?? 0) + 1;
    }
    return { loader: loader.state, stats: controller?.stats() ?? null, backend: backend?.stats() ?? null, paths };
  },
  files: () =>
    (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .map((entry) => ({ name: new URL(entry.name).pathname.split("/").at(-1) ?? "", bytes: entry.decodedBodySize }))
      .filter((file) => /\.(js|css|ts)$/.test(file.name)),
};
