import { area, board, icon, note, tile } from "./kit/move.ts";
import type { Page, Sample } from "./kit/page.ts";

const rule = (title: string, about: string, attribute: string, name: string, objects: readonly string[]): Sample => ({
  title,
  note: about,
  wide: true,
  code: `<div class="move-area" [[${attribute}]]>…</div>`,
  live: area(name, 18, attribute, objects),
});

const icons = [icon("mail", "Mail", [1, 1]), icon("calendar", "Calendar", [9.5, 1]), icon("music", "Music", [1, 9.5])];

export const page: Page = {
  since: "0.10.0",
  title: "When objects meet",
  route: "/docs/move/areas/",
  source: "docs/move/areas.md",
  lead: "One attribute on the area decides what happens when you drag one thing over another. Try each one.",
  tile: {
    also: "collision overlap push swap block free place grid tiles columns dashboard order",
    size: "small",
    html: board([note("Table", "For four.", [0, 0.5, 8.5]), note("Window", "It makes room.", [5.5, 6.5, 9])]),
  },
  sheets: ["move/move", "tile"],
  samples: [
    rule(
      "Overlap",
      "They may cover each other. It is also what happens without the attribute.",
      `data-move-overlap="overlap"`,
      "Notes",
      [note("Notes", "Call the printer.", [1, 1, 9]), note("To do", "Send the invoice.", [8, 4, 9])],
    ),
    rule(
      "Stop",
      "An object stops at the edge of the next one and slides along it.",
      `data-move-overlap="block"`,
      "Seats",
      [note("Table", "For four.", [1, 1, 9]), note("Window", "For two.", [11, 5, 9])],
    ),
    rule(
      "Settle",
      "It lands on the nearest free place. The outline shows where.",
      `data-move-overlap="settle"`,
      "Desk",
      icons,
    ),
    rule(
      "Push",
      "It pushes the others ahead of it, until they reach the edge.",
      `data-move-overlap="push"`,
      "Tray",
      icons,
    ),
    rule("Swap", "Two of about the same size change places.", `data-move-overlap="swap"`, "Shelf", icons),
    rule(
      "Space between",
      "The smallest gap between two objects. Any length works.",
      `data-move-overlap="settle" data-move-gap="1.5rem"`,
      "Gallery",
      icons,
    ),
    {
      title: "A grid of tiles",
      note: "The tiles fill the whole width, and a wide one takes two columns. Drag one over another, or make the window narrower.",
      wide: true,
      code: `<div class="move-area" id="tiles" data-move-overlap="swap" [[data-move-columns="9rem"]] aria-label="Dashboard">
${[
  tile("Sales", "12 orders today.", "2"),
  tile("Tasks", "3 are left."),
  tile("Mail", "2 new."),
  tile("Weather", "Sunny, 21 degrees."),
  tile("Notes", "Call the printer.", "2"),
  tile("Clock", "Ten past ten."),
].join("\n")}
</div>`,
      next: [
        `import { moveArea, ORDER_EVENT } from "@abgin/abgin/move";
import { tidy } from "@abgin/abgin/move/arrange";

const tiles = document.getElementById("tiles");
moveArea.mount(tiles);
[[tidy(tiles, { animate: false });]]

tiles.addEventListener([[ORDER_EVENT]], ({ detail: { order } }) => {
  // ["sales", "tasks", "mail", …]
});`,
      ],
    },
  ],
  rows: [
    {
      title: "Attributes",
      settings: [
        ["data-move-overlap", "overlap, block, settle, push or swap."],
        ["data-move-gap", "The smallest space between two objects."],
        ["--ab-move-gap", "The same, from your stylesheet."],
        ["data-move-columns", "A grid for tidy(): how many columns, or how wide each is at least."],
        ["data-move-row", "How tall a row of the grid is. Without it, as tall as it has to be."],
        ["data-move-span", "On a tile: how many columns it takes, and rows, as in 2 1."],
      ],
    },
    {
      title: "A rule for one object",
      text: "An object can have the attribute too. A note with overlap may lie anywhere on a desk whose icons settle.",
      code: `<article class="card" data-move="note" data-move-overlap="overlap">…</article>`,
    },
    {
      title: "The new order",
      text: "When people moved something and the order changed, the area sends abgin:order with the names of all.",
      code: `area.addEventListener("abgin:order", ({ detail: { order } }) => save(order));`,
    },
    {
      title: "No room",
      text: "When there is no free place where you let go, the object goes back to where it was.",
    },
    {
      title: "A smaller area",
      text: "Objects that no longer fit come inside. They go back when the area grows again.",
    },
  ],
};
