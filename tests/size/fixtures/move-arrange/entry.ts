// One optional part of @abgin/move with everything it exports, on an area with the engine; measured as what it adds to
// the engine.
import { moveArea } from "@abgin/move";
import * as part from "@abgin/move/arrange";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveArea.mount(area);
Object.assign(globalThis, { part });
