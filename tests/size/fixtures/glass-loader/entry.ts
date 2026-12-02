// A glass-enabled consumer: installs the loader only. The engine must not be in this entry chunk: the loader
// imports it lazily, so it is emitted as a separate chunk that standard pages never request. No backend is
// configured here, so the engine would never actually be loaded (the WebGL 2 variant is fixture glass-webgl).
import { createGlassLoader } from "@abgin/glass/loader";

createGlassLoader({ surfaces: [{ selector: ".btn", role: "control" }], backends: [] });
