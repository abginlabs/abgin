// The layouts at the maximize button, on an area with windows; measured as what they add to the window part.
import { moveArea } from "@abgin/move";
import * as layouts from "@abgin/move/snap-layouts";
import * as part from "@abgin/move/window";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveArea.mount(area);
Object.assign(globalThis, { part, layouts });
