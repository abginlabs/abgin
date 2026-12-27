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
  <header class="[[move-window-bar]]" data-move-handle>
    <h3 class="[[move-window-title]]">${title}</h3>
  </header>
  <div class="[[move-window-body]] card-body">
    <p>${text}</p>
  </div>
</section>`.replace(/^/gm, indent);

const small = "min-inline-size: 0; inline-size: 11rem; block-size: 7rem";

/** The website draws the icons from these. In an app they are where its other icons are. */
const drawings = `<template data-draw="minus-sign">{{minus}}</template>
<template data-draw="arrow-expand-01">{{expand}}</template>
<template data-draw="arrow-shrink-01">{{shrink}}</template>
<template data-draw="cancel-01">{{close}}</template>`;

const desk = `<div class="move-area" id="desk" aria-label="Desk" style="block-size: 26rem">
${window("notes", "Notes", "Call the printer about the new cards.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
${window("trip", "Trip", "The train leaves on Friday at 8:40.", "--ab-move-x: 10rem; --ab-move-y: 7rem")}
</div>`;

const start = `<div class="move-area" id="studio" aria-label="Studio" [[data-move-window-buttons="start"]] style="block-size: 20rem">
${window("photos", "Photos", "Twelve pictures of the lake.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
</div>
<button class="btn" id="open">Open Photos</button>`;

const own = `<div class="move-area" id="workshop" aria-label="Workshop" [[data-move-dock="apps"]] style="block-size: 24rem">
${window("letters", "Letters", "Three letters to answer today.", "--ab-move-x: 1rem; --ab-move-y: 1rem")}
${window("songs", "Songs", "The list for Friday evening.", "--ab-move-x: 10rem; --ab-move-y: 5rem")}
  <div class="toolbar dock" [[id="apps"]] role="toolbar" aria-label="Apps">
    <button class="btn btn-info dock-item" [[value="letters"]]>{{mail}}<span class="dock-label">Letters</span></button>
    <button class="btn btn-secondary dock-item" [[value="songs"]]>{{music}}<span class="dock-label">Songs</span></button>
  </div>
</div>`;

export const page: Page = {
  since: "0.7.0",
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
  sheets: ["move/move", "move/window", "dock"],
  samples: [
    {
      title: "Basic",
      note: "Drag one to an edge or a corner for a half or a quarter. A double click on its bar fills the area.",
      wide: true,
      code: desk,
      live: `${desk}\n${drawings}`,
      next: [
        `import { moveResize } from "@abgin/move/resize";
import { moveWindows } from "@abgin/move/window";

const desk = document.getElementById("desk");
moveWindows.mount(desk);
moveResize.mount(desk);`,
        `// The buttons name their icons. Draw them as you draw your others.
const icons = {
  "minus-sign": \`{{minus}}\`,
  "arrow-expand-01": \`{{expand}}\`,
  "arrow-shrink-01": \`{{shrink}}\`,
  "cancel-01": \`{{close}}\`,
};
for (const place of desk.querySelectorAll("[data-icon]")) {
  place.innerHTML = icons[place.dataset.icon];
  place.firstChild.setAttribute("class", place.className);
  place.replaceWith(place.firstChild);
}`,
      ],
    },
    {
      title: "Open and close",
      note: "A closed window comes back where it was. Here the buttons stand at the start of the bar.",
      wide: true,
      code: start,
      next: [
        `import { openWindow } from "@abgin/move/window";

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
        ["data-move-window-buttons", "start puts the buttons at the start of the bar."],
        ["data-move-dock", "On the area: the id of your own dock."],
        ["data-move-zones", "off, on the area, and dragging to an edge does nothing."],
        ["data-move-icon-…", "The name of another icon for close, minimize, maximize or restore."],
      ],
    },
    {
      title: "Ask before it closes",
      code: `import { CLOSE_EVENT } from "@abgin/move/window";

desk.addEventListener(CLOSE_EVENT, (event) => {
  if (unsaved) event.preventDefault();
});`,
    },
    {
      title: "Keyboard",
      points: [
        "Ctrl+Shift with the left or right arrow takes a half.",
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
