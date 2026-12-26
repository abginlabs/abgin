import { area, board, icon, note } from "./kit/move.ts";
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
  since: "0.5.2",
  title: "When objects meet",
  route: "/docs/move/areas/",
  source: "docs/move/areas.md",
  lead: "One attribute on the area decides what happens when you drag one thing over another. Try each one.",
  tile: {
    also: "collision overlap push swap block free place",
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
  ],
  rows: [
    {
      title: "Attributes",
      settings: [
        ["data-move-overlap", "overlap, block, settle, push or swap."],
        ["data-move-gap", "The smallest space between two objects."],
        ["--ab-move-gap", "The same, from your stylesheet."],
      ],
    },
    {
      title: "A rule for one object",
      text: "An object can have the attribute too. A note with overlap may lie anywhere on a desk whose icons settle.",
      code: `<article class="card" data-move="note" data-move-overlap="overlap">…</article>`,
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
