// One optional part of @abgin/move; measured as what it adds to the engine.
import { moveArea } from "@abgin/move";
import { saveLayout } from "@abgin/move/layout";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) {
  moveArea.mount(area);
  localStorage.setItem("layout", JSON.stringify(saveLayout(area)));
}
