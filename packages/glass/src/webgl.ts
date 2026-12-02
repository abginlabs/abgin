// `@abgin/glass/webgl`: the descriptor of the WebGL 2 optical backend (D-74). It is small and SSR-safe: the
// capability check reads globals only, and the backend itself (shaders, context, textures) is a separate module
// that is imported when the engine first needs it. Nothing here creates a context. Usage: pass `webglBackend` to
// the loader, as in `createGlassLoader({ surfaces, backends: [webglBackend] })`.

import type { BackendDescriptor } from "./types.ts";
import type { WebGLBackendOptions } from "./webgl-backend.ts";

export type { WebGLBackend, WebGLBackendOptions, WebGLBackendStats, WebGLOutput } from "./webgl-backend.ts";

/** A descriptor with options (software renderers, a diagnostic output, the texture size bound). */
export function createWebGLDescriptor(options: WebGLBackendOptions = {}): BackendDescriptor {
  return {
    name: "webgl2",
    // Cheap and side-effect free: whether a context can really be created is decided in `init()`, and a failure
    // there keeps the CSS material (the backend is not retried).
    supported: () =>
      typeof document !== "undefined" &&
      typeof (globalThis as { WebGL2RenderingContext?: unknown }).WebGL2RenderingContext === "function",
    load: async () => {
      const { createWebGLBackend } = await import("./webgl-backend.ts");
      return () => createWebGLBackend(options);
    },
  };
}

/** The default WebGL 2 backend: hardware rendering only, production material output. */
export const webglBackend: BackendDescriptor = createWebGLDescriptor();
