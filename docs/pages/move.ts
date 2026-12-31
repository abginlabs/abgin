import { area, note } from "./kit/move.ts";
import type { Page } from "./kit/page.ts";

const direction = (name: string, icon: string) =>
  `  <button class="btn btn-square join-item" [[data-move-by="${name}" data-move-for="shelf"]] aria-label="Move ${name}">
    {{${icon}}}
  </button>`;

export const page: Page = {
  since: "0.10.0",
  title: "Move",
  route: "/docs/move/",
  source: "docs/move/README.md",
  lead: "Things people drag to where they want them, such as notes on a board or windows on a desk.",
  tile: {
    also: "drag drop arrange board desk",
    size: "small",
    html: `<div class="move-area" aria-label="Desk" style="inline-size: 14.5rem; block-size: 12.5rem">
  <article class="card card-sm" data-move="photo" aria-label="Photo"
    style="--ab-move-x: 0rem; --ab-move-y: 0.5rem; inline-size: 8.5rem">
    <img class="card-media" src="/lake.jpg" alt="A lake between mountains" />
    <div class="card-body">Lake Tekapo</div>
  </article>
  <article class="card card-sm" data-move="notes" aria-label="Notes"
    style="--ab-move-x: 6rem; --ab-move-y: 7rem; inline-size: 8.5rem">
    <div class="card-body">
      <h3 class="card-title">Notes</h3>
      <p>Call the printer.</p>
    </div>
  </article>
</div>`,
  },
  sheets: ["move/move"],
  samples: [
    {
      title: "Basic",
      note: "Drag a card, or go to it with Tab and use the arrow keys. The area needs a height. The thin line around it is only here.",
      wide: true,
      code: `<div class="[[move-area]]" id="desk" aria-label="Desk" style="block-size: 18rem">
  <article class="card card-sm" [[data-move="notes"]] aria-label="Notes"
    style="[[--ab-move-x: 1rem; --ab-move-y: 1rem]]; inline-size: 9rem">
    <div class="card-body">
      <h3 class="card-title">Notes</h3>
      <p>Call the printer.</p>
    </div>
  </article>
  <article class="card card-sm" data-move="photo" aria-label="Photo"
    style="--ab-move-x: 11rem; --ab-move-y: 3rem; inline-size: 9rem">
    <img class="card-media" src="/lake.jpg" alt="A lake between mountains" />
    <div class="card-body">Lake Tekapo</div>
  </article>
</div>`,
      next: [
        `import { moveArea } from "@abgin/abgin/move";

moveArea.mount(document.getElementById("desk"));`,
      ],
    },
    {
      title: "Load it",
      codeOnly: true,
      code: "npm install [[@abgin/abgin]]",
      next: [
        `@import "@abgin/abgin/css";
@import "@abgin/abgin/move/move.css";
@import "@abgin/abgin/move/window.css"; /* Only for windows. */`,
      ],
    },
    {
      title: "A handle",
      note: "Only this part moves the card. The rest is there to read, to select and to press.",
      wide: true,
      code: `<div class="move-area" aria-label="Plan" style="block-size: 14rem">
  <article class="card card-sm" data-move="today" aria-label="Today"
    style="--ab-move-x: 1rem; --ab-move-y: 1rem; inline-size: 14rem">
    <header class="card-body" [[data-move-handle]]>
      <h3 class="card-title">Today</h3>
    </header>
    <div class="card-body">
      <p>Lunch with Omar at one.</p>
      <a class="link" href="/plan">Open the plan</a>
    </div>
  </article>
</div>`,
    },
    {
      title: "Locked",
      note: "It stays where it is. In every rule but overlap, the others stop at it.",
      wide: true,
      more: ["See the rules", "/docs/move/areas/"],
      code: area("Board", 14, `data-move-overlap="block"`, [
        note("Rules", "This one stays.", [1, 1, 9], " [[data-move-locked]]"),
        note("Ideas", "This one moves.", [11, 5, 9]),
      ]),
    },
    {
      title: "Always on top",
      note: "The last one people press comes to the front. This one stays above them all.",
      wide: true,
      code: area("Wall", 14, "", [
        note("Pinned", "Never covered.", [5, 4, 9], " [[data-move-top]]"),
        note("First", "Goes under it.", [1, 1, 9]),
        note("Second", "Goes under it too.", [10, 6, 9]),
      ]),
    },
    {
      title: "Without dragging",
      note: "Not everyone can drag. These buttons move the picked cards.",
      wide: true,
      code: `${area("Shelf", 12, `id="shelf"`, [note("Box", "Pick it, then press.", [1, 1, 9])])}
<div class="join" role="group" aria-label="Move the picked cards">
${[
  direction("left", "arrow-left"),
  direction("up", "arrow-up"),
  direction("down", "arrow-down"),
  direction("right", "arrow-right"),
].join("\n")}
</div>`,
    },
    {
      title: "Know what moved",
      codeOnly: true,
      code: `import { MOVE_EVENT } from "@abgin/abgin/move";

desk.addEventListener([[MOVE_EVENT]], ({ detail }) => {
  for (const { name, x, y } of detail.moved) console.log(name, x, y);
});`,
    },
  ],
  rows: [
    {
      title: "Parts",
      text: "The engine moves, picks and locks. Each part below is mounted on the same area, and you load only those you use.",
      settings: [
        ["@abgin/abgin/move/resize", "Sides and corners to pull."],
        ["@abgin/abgin/move/snap", "Lines and steps to snap to."],
        ["@abgin/abgin/move/menu", "Your menu, on a right click or a long press."],
        ["@abgin/abgin/move/arrange", "Front, back, lock, line up, space evenly, tidy up."],
        ["@abgin/abgin/move/drop", "Into folders and other areas."],
        ["@abgin/abgin/move/history", "Undo and redo."],
        ["@abgin/abgin/move/layout", "All places as JSON, and back."],
        ["@abgin/abgin/move/window", "Windows with a title bar and a dock."],
      ],
    },
    {
      title: "Attributes",
      settings: [
        ["data-move", "Makes it an object. Its name comes back in the events, so each one needs its own."],
        ["--ab-move-x", "Where it stands, from the start of the area."],
        ["--ab-move-y", "Where it stands, from the top."],
        ["data-move-handle", "Only this part drags the object."],
        ["data-move-ignore", "This part never starts a drag. Links, buttons and fields don’t need it."],
        ["data-move-locked", "It stays."],
        ["data-move-top", "Above all others."],
        ["data-move-label", "What a screen reader calls it, when it has no aria-label."],
        ["data-move-step", "How far a button moves, in pixels. 40 without it."],
      ],
    },
    {
      title: "Pick several",
      points: [
        "Ctrl, Cmd or Shift with a click adds one.",
        "A box drawn on the empty area picks what it touches.",
        "Ctrl or Cmd with A picks all, and Escape none.",
        "Picked objects move together.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Tab goes from object to object, and Space picks one.",
        "The arrow keys move it by 8 pixels, with Shift by 40.",
        "Each move is said: “Notes moved to 24, 16.”",
        "With reduced motion, nothing glides or grows.",
      ],
    },
    {
      title: "Your words",
      text: "Everything Move says can be yours, for another language too.",
      code: `import { setMoveWords } from "@abgin/abgin/move";

setMoveWords(document, { pickFirst: "Choose a card first." });`,
    },
    {
      title: "Right-to-left",
      text: "Places count from the right. The arrow keys go where they point.",
    },
    {
      title: "On a phone",
      text: "A desk wider than the screen is hard to use. Unmount Move and take the class away, and the objects are a plain list again.",
    },
  ],
};
