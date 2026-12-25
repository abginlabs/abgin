// One optional part of @abgin/move, which mounts the engine by itself; measured as what it adds to the engine.
import { moveWindows } from "@abgin/move/window";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveWindows.mount(area);
