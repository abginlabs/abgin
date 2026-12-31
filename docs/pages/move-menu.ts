import { area, board, note } from "./kit/move.ts";
import type { Page } from "./kit/page.ts";

const item = (action: string, text: string) =>
  `    <li role="none"><button class="menu-item" role="menuitem" [[data-move-action="${action}"]]>${text}</button></li>`;

const menu = (id: string, name: string, items: readonly string[]) =>
  `<div class="context-menu" popover id="${id}" role="menu" aria-label="${name}">
  <ul class="menu" role="none">
${items.join("\n")}
  </ul>
</div>`;

export const page: Page = {
  since: "0.10.0",
  title: "Menus on objects",
  route: "/docs/move/menu/",
  source: "docs/move/menu.md",
  lead: "A right click on an object opens your menu for it. So does a long press.",
  tile: {
    also: "right click long press context",
    size: "small",
    html: board([note("Photo", "Lake Tekapo", [0, 0.5, 8.5])]).replace(
      /<\/div>$/,
      `  <div class="context-menu menu" style="position: absolute; --ab-context-menu-min-size: 0; inset: 4.75rem auto auto 5.5rem; inline-size: 9rem">
    <button class="menu-item">Bring to front</button>
    <button class="menu-item">Lock</button>
    <button class="menu-item">Remove</button>
  </div>
</div>`,
    ),
  },
  sheets: ["move/move", "context-menu"],
  samples: [
    {
      title: "Basic",
      note: "Right-click a card, or hold it on a phone. You get the name of the chosen item, and the objects it is for.",
      wide: true,
      code: `${area("Desk", 16, `id="desk" [[data-move-menu-object="card-menu"]]`, [
        note("Notes", "Call the printer.", [1, 1, 9]),
        note("To do", "Send the invoice.", [8, 4, 9]),
      ])}
${menu("card-menu", "Card", [item("front", "Bring to front"), item("back", "Send to back"), item("lock", "Lock or unlock")])}`,
      next: [
        `import { bringToFront, sendToBack, setLocked } from "@abgin/abgin/move/arrange";
import { MENU_EVENT, moveMenu } from "@abgin/abgin/move/menu";

const desk = document.getElementById("desk");
moveMenu.mount(desk);

desk.addEventListener([[MENU_EVENT]], ({ detail: { action, objects } }) => {
  if (action === "front") bringToFront(desk, objects);
  if (action === "back") sendToBack(desk, objects);
  if (action === "lock") {
    const locked = objects.every((object) => object.hasAttribute("data-move-locked"));
    setLocked(desk, objects, !locked);
  }
});`,
      ],
    },
    {
      title: "For several, and for the empty area",
      note: "Right-click the empty area and choose Pick all. Then right-click a card.",
      wide: true,
      code: `${area(
        "Board",
        19,
        `id="board" data-move-overlap="settle"
  [[data-move-menu-group="many-menu"]] [[data-move-menu-area="board-menu"]]`,
        [
          note("Monday", "Plan the week.", [1, 1, 9]),
          note("Tuesday", "Buy the paint.", [11, 3, 9]),
          note("Friday", "Send the photos.", [2, 11, 9]),
        ],
      )}
${menu("many-menu", "Picked cards", [item("top", "Line up their tops"), item("left", "Line up their left sides")])}
${menu("board-menu", "Board", [item("tidy", "Tidy up"), item("all", "Pick all")])}`,
      next: [
        `import { align, pickAll, tidy } from "@abgin/abgin/move/arrange";

board.addEventListener(MENU_EVENT, ({ detail: { action, objects } }) => {
  if (action === "top" || action === "left") align(board, objects, action);
  if (action === "tidy") tidy(board);
  if (action === "all") pickAll(board);
});`,
      ],
    },
  ],
  rows: [
    {
      title: "What the items can do",
      text: "From @abgin/abgin/move/arrange. Each one keeps to the rule of the area and glides there.",
      settings: [
        ["bringToFront(area, objects)", "Above the others."],
        ["sendToBack(area, objects)", "Below them."],
        ["setLocked(area, objects, locked)", "Locks or unlocks."],
        ["align(area, objects, edge)", "Lines up on left, center, right, top, middle or bottom."],
        ["spaceEvenly(area, objects)", "The same space between them. It needs three."],
        ["tidy(area)", "Everything in clean rows, or in a grid of tiles."],
        ["pickAll(area)", "Picks every object."],
      ],
    },
    {
      title: "Attributes",
      settings: [
        ["data-move-menu-object", "On the area: the id of the menu for one object."],
        ["data-move-menu-group", "The menu for several picked objects."],
        ["data-move-menu-area", "The menu for the empty area."],
        ["data-move-menu", "On an object: a menu of its own."],
        ["data-move-action", "On an item: the name you get."],
      ],
    },
    {
      title: "Before a menu opens",
      text: "Change its words here, such as Lock to Unlock.",
      code: `import { MENU_OPEN_EVENT } from "@abgin/abgin/move/menu";

desk.addEventListener(MENU_OPEN_EVENT, ({ detail: { menu, objects } }) => {
  // …
});`,
    },
    {
      title: "Accessibility",
      points: [
        "Shift+F10 or the menu key opens it for the object in focus.",
        "The focus goes back to the object when it closes.",
      ],
    },
  ],
};
