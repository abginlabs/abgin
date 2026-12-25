// One optional part of @abgin/move, which mounts the engine by itself; measured as what it adds to the engine.
import { moveDrop } from "@abgin/move/drop";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveDrop.mount(area);
