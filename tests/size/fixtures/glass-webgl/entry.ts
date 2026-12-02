// A glass-enabled consumer with the WebGL 2 optical backend: the loader and the backend descriptor only. The
// entry chunk holds no engine module, no shader source, and no context creation; the engine and the backend
// implementation are separate lazy chunks, loaded only when a glass surface above lite exists on a page.
import { createGlassLoader } from "@abgin/glass/loader";
import { webglBackend } from "@abgin/glass/webgl";

createGlassLoader({ surfaces: [{ selector: ".btn", role: "control" }], backends: [webglBackend] });
