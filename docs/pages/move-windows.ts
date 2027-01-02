import { board } from "./kit/move.ts";
import type { Page } from "./kit/page.ts";

const window = (
  name: string,
  title: string,
  text: string,
  place: string,
  extra = "",
  indent = "  ",
  size = "inline-size: 20rem; block-size: 12rem",
) =>
  `<section class="card" data-move="${name}" [[data-move-window]] data-move-resize${extra}
  style="${place}; ${size}">
  <header class="[[window-bar]]" data-move-handle>
    <h3 class="[[window-bar-title]]">${title}</h3>
  </header>
  <div class="[[move-window-body]] card-body">
    <p>${text}</p>
  </div>
</section>`.replace(/^/gm, indent);

const small = "min-inline-size: 0; inline-size: 11rem; block-size: 7rem";

const desk = `<div class="move-area" id="desk" aria-label="Desk" style="block-size: 26rem">
${window("notes", "Notes", "Call the printer about the new cards.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
${window("trip", "Trip", "The train leaves on Friday at 8:40.", "--ab-move-x: 10rem; --ab-move-y: 7rem")}
</div>`;

const start = `<div class="move-area" id="studio" aria-label="Studio" [[data-window-bar="dots"]] style="block-size: 20rem">
${window("photos", "Photos", "Twelve pictures of the lake.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
</div>
<button class="btn" id="open">Open Photos</button>`;

const layouts = `<div class="move-area" id="office" aria-label="Office" style="block-size: 30rem">
${window("plan", "Plan", "Paint the door on Saturday.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
${window("costs", "Costs", "Two pots of blue, one brush.", "--ab-move-x: 7rem; --ab-move-y: 6rem")}
${window("guests", "Guests", "Six people, one eats no fish.", "--ab-move-x: 13rem; --ab-move-y: 11rem")}
</div>`;

const own = `<div class="move-area" id="workshop" aria-label="Workshop" [[data-move-dock="apps"]] style="block-size: 24rem">
${window("letters", "Letters", "Three letters to answer today.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
${window("songs", "Songs", "The list for Friday evening.", "--ab-move-x: 10rem; --ab-move-y: 5rem")}
  <div class="toolbar dock" [[id="apps"]] role="toolbar" aria-label="Apps">
    <button class="btn btn-info dock-item" [[value="letters"]]>{{mail}}<span class="dock-label">Letters</span></button>
    <button class="btn btn-secondary dock-item" [[value="songs"]]>{{music}}<span class="dock-label">Songs</span></button>
  </div>
</div>`;

export const page: Page = {
  since: "0.11.0",
  title: "Windows",
  route: "/docs/move/windows/",
  source: "docs/move/windows.md",
  lead: "Windows inside your page, with a title bar, three buttons and a dock.",
  tile: {
    also: "desktop dock title bar minimize maximize close",
    size: "small",
    html: board([
      window("notes", "Notes", "Call the printer.", "--ab-move-x: 0rem; --ab-move-y: 0.5rem", "", "  ", small),
      window("trip", "Trip", "Friday at 8:40.", "--ab-move-x: 3.5rem; --ab-move-y: 5rem", "", "  ", small),
    ]),
  },
  sheets: ["move/move", "move/window", "move/snap-layouts", "window-bar", "popover", "dock"],
  samples: [
    {
      title: "Basic",
      note: "Drag one to an edge or a corner for a half or a quarter. A double click on its bar fills the area.",
      wide: true,
      code: desk,
      next: [
        `import { moveResize } from "@abgin/abgin/move/resize";
import { moveWindows } from "@abgin/abgin/move/window";

const desk = document.getElementById("desk");
moveWindows.mount(desk);
moveResize.mount(desk);`,
      ],
    },
    {
      title: "Snap layouts",
      note: "Rest on a maximize button, or press Arrow down on it. Choose a part, and then what goes beside it.",
      wide: true,
      code: layouts,
      next: [
        `import { moveSnapLayouts } from "@abgin/abgin/move/snap-layouts";

[[moveSnapLayouts.mount(office)]];`,
      ],
    },
    {
      title: "Open and close",
      note: "A closed window comes back where it was. Here the bar looks as on a Mac.",
      wide: true,
      code: start,
      next: [
        `import { openWindow } from "@abgin/abgin/move/window";

const photos = document.querySelector('[data-move="photos"]');
open.addEventListener("click", () => [[openWindow(studio, photos)]]);`,
      ],
    },
    {
      title: "Your own dock",
      note: "Each icon stands for the window whose name is its value. Its marks follow the window.",
      wide: true,
      code: own,
    },
  ],
  rows: [
    {
      title: "Attributes",
      settings: [
        ["data-move-window", "Makes the object a window. It overlaps the others in every rule."],
        ["data-window-bar", "On the area or the page: dots or signs, for the look of the bars."],
        ["data-move-dock", "On the area: the id of your own dock."],
        ["data-move-dock", "`none` on a window: no dock lists it, such as the second window of an app."],
        ["data-move-keep", "On a window: closing hides it, and openWindow() shows it again. For React and Vue."],
        ["data-move-layouts", "On the area: your own layouts, as in start end, start-third end-two-thirds."],
        ["data-move-zones", "off, on the area, and dragging to an edge does nothing."],
      ],
    },
    {
      title: "Only the buttons you want",
      text: "Write the buttons yourself, one, two or all three, and Move uses them as they are.",
      code: `<header class="window-bar" data-move-handle>
  <h3 class="window-bar-title">Notes</h3>
  <div class="[[window-bar-buttons]]">
    <button class="btn btn-circle window-bar-close" aria-label="Close Notes"></button>
  </div>
</header>`,
    },
    {
      title: "From your code",
      text: "A zone is a name, such as `end-third`, or four numbers from 0 to 1: its start, top, end and bottom.",
      code: `import { minimizeWindow, setZone } from "@abgin/abgin/move/window";

[[setZone(notes, "start-two-thirds")]];
[[setZone(trip, "0.6 0 1 0.5")]];
setZone(notes, null); // its own place and size again
[[minimizeWindow(notes)]];`,
    },
    {
      title: "Ask before it closes",
      code: `import { CLOSE_EVENT } from "@abgin/abgin/move/window";

desk.addEventListener(CLOSE_EVENT, (event) => {
  if (unsaved) event.preventDefault();
});`,
    },
    {
      title: "Keyboard",
      points: [
        "Ctrl+Shift with the left or right arrow takes a half.",
        "Arrow down on the maximize button opens the snap layouts.",
        "With the up arrow it fills the area, with the down arrow it goes back.",
        "A window opens with the focus in it, and gives it back when it closes.",
      ],
    },
    {
      title: "On a phone",
      text: "In an area narrower than 600 pixels a window opens full size, and the dock changes between them.",
    },
  ],
};
