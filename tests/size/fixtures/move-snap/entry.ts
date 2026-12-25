// One optional part of @abgin/move, which mounts the engine by itself; measured as what it adds to the engine.
import { moveSnap } from "@abgin/move/snap";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveSnap.mount(area);
