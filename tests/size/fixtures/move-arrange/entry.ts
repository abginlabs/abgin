// One optional part of @abgin/move; measured as what it adds to the engine.
import { moveArea } from "@abgin/move";
import { tidy } from "@abgin/move/arrange";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) {
  moveArea.mount(area);
  tidy(area);
}
