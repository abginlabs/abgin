// The glass part of the standalone distribution: a lazy chunk that only `start({ glass })` loads. The loader in it imports
// the engine, the WebGL 2 backend, and motion only when a glass surface needs them (BUILD_AND_DISTRIBUTION.md section 8).

import type { Scope } from "@abgin/core/lifecycle";
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import { componentMotion } from "@abgin/glass/components";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";
import type { SurfaceManifest } from "@abgin/glass";
import type { GlassStartOptions } from "./index.ts";

export function startGlass(
  scope: Scope,
  root: Document | ShadowRoot,
  options: GlassStartOptions,
  onError: (error: unknown) => void,
): void {
  const doc = root.ownerDocument ?? root;
  const loader = createGlassLoader({
    surfaces: (surfaces as SurfaceManifest).surfaces,
    backends: [createWebGLDescriptor({ allowSoftware: options.allowSoftware ?? false })],
    document: doc,
    onError,
  });
  scope.onDispose(() => {
    loader.close();
  });
  if (options.componentMotion !== false) componentMotion(() => loader.controller, scope, { root });
}
