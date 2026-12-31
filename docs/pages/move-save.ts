import { area, note } from "./kit/move.ts";
import type { Page } from "./kit/page.ts";

const cards = [note("Notes", "Call the printer.", [1, 1, 9]), note("To do", "Send the invoice.", [11, 4, 9])];

export const page: Page = {
  since: "0.10.0",
  title: "Undo and save",
  route: "/docs/move/save/",
  source: "docs/move/history-and-saving.md",
  lead: "Every step can be taken back, and the places stay for the next visit.",
  tile: {
    also: "undo redo history layout json store",
    size: "small",
    html: `<div class="stack">
  <div class="join" role="group" aria-label="History">
    <button class="btn join-item">{{undo.icon}} Undo</button>
    <button class="btn join-item">Redo</button>
  </div>
</div>`,
  },
  sheets: ["move/move"],
  samples: [
    {
      title: "Undo and redo",
      note: "Move a card, then take it back. Ctrl or Cmd with Z works in the area too.",
      wide: true,
      code: `${area("Desk", 15, `id="desk"`, cards)}
<div class="join" role="group" aria-label="Steps">
  <button class="btn btn-square join-item" id="undo" aria-label="Undo" disabled>{{undo}}</button>
  <button class="btn btn-square join-item" id="redo" aria-label="Redo" disabled>{{redo}}</button>
</div>`,
      next: [
        `import { createScope } from "@abgin/abgin";
import { HISTORY_EVENT, moveHistory } from "@abgin/abgin/move/history";

const history = [[moveHistory]](desk, createScope());
undo.addEventListener("click", () => history.undo());
redo.addEventListener("click", () => history.redo());

desk.addEventListener(HISTORY_EVENT, ({ detail }) => {
  undo.disabled = !detail.canUndo;
  redo.disabled = !detail.canRedo;
});`,
      ],
    },
    {
      title: "Save and load",
      note: "Save, move a card, then load. You get plain JSON and keep it where you keep everything. The area needs an id.",
      wide: true,
      code: `${area("Board", 15, `id="board"`, cards)}
<div class="join" role="group" aria-label="Places">
  <button class="btn join-item" id="save">Save</button>
  <button class="btn join-item" id="load" disabled>Load</button>
</div>`,
      next: [
        `import { loadLayout, saveLayout } from "@abgin/abgin/move/layout";

save.addEventListener("click", () => {
  localStorage.setItem("board", JSON.stringify([[saveLayout(board)]]));
  load.disabled = false;
});
load.addEventListener("click", () => {
  [[loadLayout(board, JSON.parse(localStorage.getItem("board")), { animate: true })]];
});`,
      ],
    },
  ],
  rows: [
    {
      title: "Steps of your own",
      text: "Moving, resizing, arranging and locking are kept by themselves. What only your app knows, you add after you did it.",
      code: `card.remove();
history.add({
  label: "Delete",
  undo: () => desk.append(card),
  redo: () => card.remove(),
});`,
    },
    {
      title: "What is saved",
      points: [
        "The place, the size, the layer and the lock of each object, by its name.",
        "The area it is in, and every area inside this one.",
        "Not the objects themselves. Put them on the page first, then load.",
      ],
    },
    {
      title: "On a smaller screen",
      text: "The places come closer together, and nothing ends up on top of something else.",
    },
  ],
};
