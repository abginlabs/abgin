// @abgin/move alone: the engine, its five rules and the keyboard, on one area.
import { moveArea } from "@abgin/move";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) moveArea.mount(area);
