// Every part of @abgin/move together, and both of its stylesheets.
import { createScope } from "@abgin/core/lifecycle";
import { moveArea } from "@abgin/move";
import { tidy } from "@abgin/move/arrange";
import { moveDrop } from "@abgin/move/drop";
import { moveHistory } from "@abgin/move/history";
import { saveLayout } from "@abgin/move/layout";
import { moveMenu } from "@abgin/move/menu";
import { moveResize } from "@abgin/move/resize";
import { moveSnap } from "@abgin/move/snap";
import { moveWindows } from "@abgin/move/window";

const area = document.querySelector<HTMLElement>(".move-area");
if (area) {
  for (const part of [moveArea, moveResize, moveSnap, moveMenu, moveDrop, moveWindows]) part.mount(area);
  moveHistory(area, createScope());
  tidy(area);
  localStorage.setItem("layout", JSON.stringify(saveLayout(area)));
}
