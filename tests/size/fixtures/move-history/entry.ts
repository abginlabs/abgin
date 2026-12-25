// One optional part of @abgin/move, with /layout inside; measured as what it adds to the engine.
import { createScope } from "@abgin/core/lifecycle";
import { moveArea } from "@abgin/move";
import { moveHistory } from "@abgin/move/history";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) {
  moveArea.mount(area);
  moveHistory(area, createScope());
}
