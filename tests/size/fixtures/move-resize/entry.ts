// One optional part of @abgin/move, which mounts the engine by itself; measured as what it adds to the engine.
import { moveResize } from "@abgin/move/resize";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveResize.mount(area);
