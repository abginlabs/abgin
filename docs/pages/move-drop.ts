import { area, board, icon } from "./kit/move.ts";
import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.10.0",
  title: "Folders and other areas",
  route: "/docs/move/drop/",
  source: "docs/move/drop.md",
  lead: "Drop things into a folder, or take them from one area to another.",
  tile: {
    also: "drag folder files sort list",
    size: "small",
    html: board([icon("folder", "Trips", [0, 3, 6.75]), icon("mail", "Letter", [7.75, 3, 6.75])]),
  },
  sheets: ["move/move", "tile"],
  samples: [
    {
      title: "Into a folder",
      note: "Drop a file on the folder. Move tells you, and what is in the folder is up to you.",
      wide: true,
      code: area("Desk", 18, `id="desk" data-move-overlap="settle"`, [
        icon("folder", "Projects", [1, 1], ` [[data-move-accepts="*"]]`),
        icon("file", "Report", [9.5, 1]),
        icon("image", "Sunset", [1, 9.5]),
      ]),
      next: [
        `import { DROPPED_EVENT, moveDrop } from "@abgin/abgin/move/drop";

const desk = document.getElementById("desk");
moveDrop.mount(desk);

desk.addEventListener([[DROPPED_EVENT]], ({ detail: { target, objects } }) => {
  for (const object of objects) object.remove();
});`,
      ],
    },
    {
      title: "Only some kinds",
      note: "This folder takes pictures. The report goes back to its place.",
      wide: true,
      code: area("Album", 18, `data-move-overlap="settle"`, [
        icon("folder", "Pictures", [1, 1], ` [[data-move-accepts="picture"]]`),
        icon("mail", "Letter", [9.5, 1], ` [[data-move-kind="picture"]]`),
        icon("file", "Report", [1, 9.5], ` [[data-move-kind="file"]]`),
      ]),
    },
    {
      title: "Into another area",
      note: "Each area says what it takes. An area that says nothing takes nothing.",
      columns: true,
      code: `${area("To pack", 18, `data-move-overlap="settle" [[data-move-accepts="*"]]`, [
        icon("camera", "Camera", [1, 1]),
        icon("book", "Book", [9.5, 1]),
        icon("headphones", "Music", [1, 9.5]),
      ])}
${area("Packed", 18, `data-move-overlap="settle" [[data-move-accepts="*"]]`, [icon("laptop", "Laptop", [1, 1])])}`,
    },
  ],
  rows: [
    {
      title: "Attributes",
      settings: [
        ["data-move-accepts", "On an object or an area: the kinds it takes, or * for all."],
        ["data-move-kind", "On an object: what it is."],
        ["data-move-opens", "On an object: resting on it for a moment asks to open it."],
      ],
    },
    {
      title: "Say no",
      text: "Stop this event, and the objects go back.",
      code: `import { DROP_EVENT } from "@abgin/abgin/move/drop";

desk.addEventListener(DROP_EVENT, (event) => {
  if (full) event.preventDefault();
});`,
    },
    {
      title: "Copy",
      text: "Ctrl or Alt while dragging copies, shown by a plus. The objects go back, detail.mode says copy, and you make the copies.",
    },
    {
      title: "Open a folder on the way",
      text: "With data-move-opens a folder fills up while something rests on it, and then sends OPEN_EVENT. Show what is inside, and the drag goes on.",
    },
    {
      title: "Without dragging",
      text: "Put these in a menu, for people who can’t drag.",
      settings: [
        ["targetsFor(objects)", "Everything that takes them."],
        ["dropInto(objects, target)", "Puts them there."],
        ["moveOut(objects)", "Out of the area they are in, into the one around it."],
      ],
    },
  ],
};
