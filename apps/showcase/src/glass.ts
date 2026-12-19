// The Glass page: the shared scene over a picture, with the optical engine where the device can draw it. The engine
// loads because the Glass pack names it; the scene itself is the same markup as on every other page.
// `?software` accepts software WebGL renderers (CI).
import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import type { SurfaceManifest } from "@abgin/glass";
import { componentMotion } from "@abgin/glass/components";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";
import { startShowcase } from "./showcase.ts";

const scope = startShowcase();
const loader = createGlassLoader({
  surfaces: (surfaces as SurfaceManifest).surfaces,
  backends: [createWebGLDescriptor({ allowSoftware: new URLSearchParams(location.search).has("software") })],
});
componentMotion(() => loader.controller, scope);
