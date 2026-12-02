import type { startDocumentationOptics } from "./docs-glass-optics.ts";

type DocumentationOptics = ReturnType<typeof startDocumentationOptics>;

declare global {
  interface Window {
    docsGlassOptics?: DocumentationOptics;
  }
}

const root = document.documentElement;
function element<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, id: string): HTMLElementTagNameMap[Tag] {
  const node = document.querySelector<HTMLElementTagNameMap[Tag]>(`${tag}#${id}`);
  if (!node) throw new Error(`Missing documentation example element "${id}".`);
  return node;
}

const controls = element("div", "render-controls");
const useOptical = element("button", "use-optical");
const readPaths = element("button", "read-paths");
const status = element("p", "render-paths");
const surfaces = [element("a", "guide-example"), element("a", "neighbor-example")] as const;
const image = element("img", "guide-image");
const source = image.src;
const imageFailureControl = element("label", "image-failure-control");
const imageFailure = element("input", "image-failure");
const reduceTransparency = element("input", "reduce-transparency");

function renderingOf(surface: Element): string {
  const optics = window.docsGlassOptics;
  const info = optics?.inspect(surface);
  if (info?.path === "layer" || info?.path === "group") return "Optical Glass";
  if (root.dataset["transparency"] === "reduced") return "CSS fallback with reduced transparency";
  if (optics && (!optics.supported || optics.stats().controller?.backend.state === "failed"))
    return "CSS Glass (WebGL unavailable)";
  return "CSS Glass";
}

readPaths.addEventListener("click", () => {
  const [guide, neighbor] = surfaces.map(renderingOf);
  status.textContent = `The guide uses ${guide}. Its neighbor uses ${neighbor}.`;
});

useOptical.addEventListener("click", () => {
  if (useOptical.getAttribute("aria-busy") === "true") return;
  if (window.docsGlassOptics) {
    window.docsGlassOptics.close();
    delete window.docsGlassOptics;
    useOptical.setAttribute("aria-pressed", "false");
    status.textContent = "Optical rendering is off.";
    return;
  }
  useOptical.setAttribute("aria-busy", "true");
  void import("./docs-glass-optics.ts")
    .then(({ startDocumentationOptics: start }) => {
      window.docsGlassOptics = start();
      useOptical.setAttribute("aria-pressed", "true");
      status.textContent =
        "Optical rendering is enabled for eligible controls. Use Read render paths to check the current result.";
    })
    .catch(() => {
      status.textContent = "Optical rendering could not start. CSS Glass remains available.";
    })
    .finally(() => {
      useOptical.removeAttribute("aria-busy");
    });
});

reduceTransparency.addEventListener("change", () => {
  if (reduceTransparency.checked) root.dataset["transparency"] = "reduced";
  else delete root.dataset["transparency"];
});

imageFailure.addEventListener("change", () => {
  image.src = imageFailure.checked ? "data:image/png;base64,AA==" : source;
});

controls.hidden = false;
imageFailureControl.hidden = false;
