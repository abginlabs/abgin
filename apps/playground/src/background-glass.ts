import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { SurfaceInfo, SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";

const reasons: Readonly<Record<string, string>> = {
  "background-composition": "the image has additional paint",
  "background-geometry": "the image has an unsupported clip or placement",
  "background-image-transparency": "the image has transparent pixels",
  "background-image-unverified": "the image opacity could not be verified",
  "background-intervening-paint": "another element paints over the image",
  "background-opacity-pending": "the image opacity is being checked",
  "background-ownership": "the image belongs to another scene",
  "background-shape-overflow": "the effect extends beyond the control",
  "background-source-undeclared": "the scene has no declared image",
  "background-viewport": "the fixed image can scroll independently of the control",
  "backend-failed": "WebGL is unavailable",
  "backend-loading": "WebGL is starting",
  "context-lost": "the WebGL context was lost",
  "css-material-inactive": "the optical material is disabled by browser settings",
  offscreen: "outside the view",
  "partial-overlap": "the control crosses the image edge",
  "quality-lite": "CSS-only quality is selected",
  "reduced-transparency": "reduced transparency is enabled",
  "source-error": "the image failed to load",
  "source-ineligible": "the image is unavailable to WebGL",
  "source-pending": "the image is loading",
};

function label(info: SurfaceInfo | null, available: boolean, lite: boolean): string {
  if (lite) return "CSS Glass · CSS-only quality is selected";
  if (info?.path === "layer" || info?.path === "group") return "WebGL · Sampling the visible image";
  if (!available) return "CSS Glass · WebGL is unavailable";
  if (!info) return "CSS Glass";
  const reason = reasons[info.classification?.reason ?? ""] ?? reasons[info.pathReason];
  return reason ? `CSS Glass · ${reason}` : "CSS Glass";
}

export function enableBackgroundGlass(): { refresh(): void; close(): void } {
  const media = document.querySelectorAll("[data-demo-backdrop]");
  const output = document.querySelector("#glass-backend");
  const reports = [...document.querySelectorAll<HTMLElement>("[data-rendering-for]")].map((node) => ({
    node,
    surface: document.getElementById(node.dataset["renderingFor"] ?? ""),
  }));
  const backend = createWebGLDescriptor({ allowSoftware: new URLSearchParams(location.search).has("software") });
  const available = backend.supported();
  for (const element of media) element.setAttribute("data-backdrop-source", "");
  const loader = createGlassLoader({ surfaces: (surfaces as SurfaceManifest).surfaces, backends: [backend] });
  const cleanup = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function describe(): void {
    const controller = loader.controller;
    const stats = controller?.stats();
    const lite = document.documentElement.dataset["quality"] === "lite";
    if (output) {
      const text = lite
        ? "CSS Glass · CSS-only quality is selected"
        : stats?.backend.state === "ready" && stats.layers > 0
          ? "WebGL active on eligible controls"
          : !available || stats?.backend.state === "failed"
            ? "CSS Glass · WebGL is unavailable"
            : "CSS Glass · Waiting for an eligible control";
      if (output.textContent !== text) output.textContent = text;
    }
    for (const { node, surface } of reports) {
      const info = surface ? (controller?.inspect(surface) ?? null) : null;
      const text = label(info, available, lite);
      if (node.textContent !== text) node.textContent = text;
    }
  }

  // Refresh labels for work that can finish after an input or a native image load. The display stays idle between changes.
  function refresh(): void {
    clearTimeout(timer);
    let samples = 18;
    function update(): void {
      describe();
      if (--samples > 0) timer = setTimeout(update, 120);
    }
    timer = setTimeout(update, 0);
  }

  for (const event of ["load", "error"]) {
    document.addEventListener(event, refresh, { capture: true, signal: cleanup.signal });
  }
  for (const event of ["scroll", "resize"]) {
    window.addEventListener(event, refresh, { passive: true, signal: cleanup.signal });
  }
  refresh();
  return {
    refresh,
    close() {
      clearTimeout(timer);
      cleanup.abort();
      loader.close();
      for (const element of media) element.removeAttribute("data-backdrop-source");
    },
  };
}
