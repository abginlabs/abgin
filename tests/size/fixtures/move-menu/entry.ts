// One optional part of @abgin/move, which mounts the engine by itself; measured as what it adds to the engine.
import { moveMenu } from "@abgin/move/menu";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveMenu.mount(area);
