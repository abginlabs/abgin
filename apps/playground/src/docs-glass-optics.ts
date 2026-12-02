import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { SourceRegion, SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor, type WebGLBackend } from "@abgin/glass/webgl";

export function startDocumentationOptics() {
  const webgl = createWebGLDescriptor({ allowSoftware: new URLSearchParams(location.search).has("software") });
  const drawn = new WeakMap<Element, SourceRegion>();
  let backend: WebGLBackend | null = null;
  const loader = createGlassLoader({
    surfaces: (surfaces as SurfaceManifest).surfaces,
    backends: [
      {
        ...webgl,
        async load() {
          const createBackend = await webgl.load();
          return () => {
            const instance = createBackend() as WebGLBackend;
            const render = instance.render.bind(instance);
            // Retain the last submitted source coordinates for each control.
            instance.render = (controls) => {
              render(controls);
              for (const { element, region } of controls) drawn.set(element, region);
            };
            backend = instance;
            return instance;
          };
        },
      },
    ],
  });
  return {
    supported: webgl.supported(),
    inspect(element: Element) {
      const info = loader.controller?.inspect(element);
      if (!info) return null;
      return {
        path: info.path,
        reason: info.pathReason,
        classification: info.classification,
        materialActive: info.materialActive,
        lastDrawnRegion: drawn.get(element) ?? null,
      };
    },
    stats() {
      return {
        controller: loader.controller?.stats() ?? null,
        backend: backend?.stats() ?? null,
      };
    },
    close() {
      loader.close();
    },
  };
}
