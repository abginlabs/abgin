import { area, board, note } from "./kit/move.ts";
import type { Page } from "./kit/page.ts";

const size = (name: string, label: string) =>
  `  <button class="btn join-item" [[data-move-size="${name}" data-move-for="frame"]]>${label}</button>`;

export const page: Page = {
  since: "0.10.0",
  title: "Resize and snap",
  route: "/docs/move/resize/",
  source: "docs/move/resize-and-snap.md",
  lead: "Sides and corners to pull, and lines that help to put things in order.",
  tile: {
    also: "size grow stretch corner grid align guide",
    size: "small",
    html: board([note("Plan", "Pull a corner.", [0.5, 1.5, 12], " data-move-resize", "block-size: 9rem")]),
  },
  sheets: ["move/move"],
  samples: [
    {
      title: "Resize",
      note: "Pull a side or a corner. Alt with the arrow keys does the same.",
      wide: true,
      code: area("Plan", 18, `id="plan"`, [
        note("Kitchen", "Pull my corner.", [2, 2, 12], " [[data-move-resize]]", "min-block-size: 7rem"),
      ]),
      next: [
        `import { moveResize } from "@abgin/abgin/move/resize";

moveResize.mount(document.getElementById("plan"));`,
      ],
    },
    {
      title: "Only some sides",
      wide: true,
      code: area("Room", 14, "", [
        note("Hall", "Only its end and its bottom.", [2, 2, 12], ` [[data-move-resize="end bottom bottom-end"]]`),
      ]),
    },
    {
      title: "How small and how large",
      note: "The limits are the ones of CSS.",
      wide: true,
      code: area("Garden", 16, "", [
        note(
          "Bed",
          "Never narrower than its text.",
          [2, 2, 12],
          " data-move-resize",
          "[[min-inline-size: 9rem; max-inline-size: 16rem]]",
        ),
      ]),
    },
    {
      title: "Snap to edges",
      note: "A line shows what the card lines up with. Hold Ctrl or Cmd to place it freely.",
      wide: true,
      code: area("Wall", 18, `id="wall" [[data-move-snap="edges"]]`, [
        note("Sunday", "At the lake.", [1, 1, 9]),
        note("Monday", "Back to work.", [10.5, 8, 9]),
      ]),
      next: [
        `import { moveArea } from "@abgin/abgin/move";
import { moveSnap } from "@abgin/abgin/move/snap";

const wall = document.getElementById("wall");
moveArea.mount(wall);
moveSnap.mount(wall);`,
      ],
    },
    {
      title: "Snap to steps",
      note: "In pixels, from the start and the top of the area.",
      wide: true,
      code: area("Grid", 16, `[[data-move-snap="32"]]`, [
        note("Lamp", "Moves by 32.", [0, 0, 8]),
        note("Chair", "Moves by 32 too.", [10, 6, 8]),
      ]),
    },
    {
      title: "With buttons",
      note: "They resize the picked cards, for people who can’t drag.",
      wide: true,
      code: `${area("Frame", 15, `id="frame"`, [note("Picture", "Pick it, then press.", [1, 1, 10], " data-move-resize")])}
<div class="join" role="group" aria-label="Size">
${[size("narrower", "Narrower"), size("wider", "Wider"), size("shorter", "Shorter"), size("taller", "Taller")].join("\n")}
</div>`,
    },
  ],
  rows: [
    {
      title: "While you pull",
      points: [
        "Shift keeps the shape.",
        "Alt moves both sides, from the middle.",
        "Ctrl or Cmd turns snapping off.",
        "Escape gives the old size back.",
      ],
    },
    {
      title: "Attributes",
      settings: [
        ["data-move-resize", "All sides and corners, or a list: start, end, top, bottom, top-start and so on."],
        ["data-move-snap", "edges, a number of pixels, or none."],
        ["data-move-size", "On a button: wider, narrower, taller or shorter."],
        ["data-move-for", "On a button: the id of the area."],
      ],
    },
    {
      title: "Know the new size",
      code: `import { RESIZE_EVENT } from "@abgin/abgin/move/resize";

plan.addEventListener(RESIZE_EVENT, ({ detail }) => {
  for (const { name, width, height } of detail.resized) console.log(name, width, height);
});`,
    },
  ],
};
