import { classesOf, each, type Page, sizeNames, sizes } from "./kit/page.ts";

const button = (name: string, title: string, more = "") =>
  `<button class="btn btn-circle window-bar-${name.toLowerCase()}" aria-label="${name} ${title}"${more}></button>`;

/** A window: its bar, and a line of text in it. */
const window = (
  title: string,
  text: string,
  {
    bar = "",
    attributes = "",
    on = "",
    icon = "",
    buttons = [button("Minimize", title), button("Maximize", title), button("Close", title)],
    tools = "",
    heading = icon ? `${icon}<span>${title}</span>` : title,
  }: {
    bar?: string;
    attributes?: string;
    on?: string;
    icon?: string;
    buttons?: string[];
    tools?: string;
    heading?: string;
  } = {},
) => `<section class="card"${on}>
  <header class="window-bar${bar}"${attributes}>
    <h3 class="window-bar-title">${heading}</h3>${tools}
    <div class="window-bar-buttons">
      ${buttons.join("\n      ")}
    </div>
  </header>
  <div class="card-body">${text}</div>
</section>`;

export const page: Page = {
  since: "0.8.0",
  title: "Window bar",
  lead: "The top of a window or a dialog: its title, and the buttons to put it away.",
  tile: {
    also: "title bar titlebar window controls traffic lights minimize maximize close dialog header",
    size: "small",
    html: window("Notes", "Basil, mint and a longer hose."),
  },
  sheets: ["window-bar"],
  samples: [
    {
      title: "Basic",
      note: "The bar draws the signs, so the buttons are empty.",
      code: `<section class="card">
  <header class="[[window-bar]]">
    <h3 class="[[window-bar-title]]">{{note}}<span>Notes</span></h3>
    <div class="[[window-bar-buttons]]">
      <button class="btn btn-circle [[window-bar-minimize]]" aria-label="Minimize Notes"></button>
      <button class="btn btn-circle [[window-bar-maximize]]" aria-label="Maximize Notes"></button>
      <button class="btn btn-circle [[window-bar-close]]" aria-label="Close Notes"></button>
    </div>
  </header>
  <div class="card-body">Two bags of soil, basil and mint, and a longer hose.</div>
</section>`,
    },
    {
      title: "As on a Mac",
      note: "Point at a bead to see its sign.",
      code: window("Notes", "Two bags of soil, basil and mint, and a longer hose.", { bar: " [[window-bar-dots]]" }),
    },
    {
      title: "As on Windows",
      code: window("Notes", "Two bags of soil, basil and mint, and a longer hose.", { bar: " [[window-bar-signs]]" }),
    },
    {
      title: "In a dialog",
      note: "A title and a way out are enough.",
      screen: { title: "A dialog with a title and a close button", width: 46, height: 20, room: true, opens: "#album" },
      code: `<button class="btn" command="show-modal" commandfor="album">Share the album</button>

<dialog class="modal modal-sm" id="album" aria-labelledby="album-title" closedby="any">
  <form class="modal-box" method="dialog">
    [[<div class="window-bar">
      <h2 class="window-bar-title" id="album-title">Share the album</h2>
      <div class="window-bar-buttons">
        <button class="btn btn-circle window-bar-close" aria-label="Close"></button>
      </div>
    </div>]]
    <p>Everyone with the link can see the 48 photos.</p>
    <div class="modal-actions">
      <button class="btn btn-primary" autofocus>Copy the link</button>
    </div>
  </form>
</dialog>`,
    },
    {
      title: "Your own controls",
      code: window("Photos", "Twelve pictures of the lake.", {
        bar: " window-bar-lg",
        tools: `
    <div class="[[window-bar-tools]]">
      <button class="btn btn-ghost btn-sm">Share</button>
    </div>`,
      }),
    },
    {
      title: "Behind another window",
      note: "The title is lighter, and the buttons wait until people come to them.",
      code: window("Trip", "The train leaves on Friday at 8:40.", { on: " [[data-inactive]]" }),
    },
    {
      title: "Filling the screen",
      note: "The sign says that the window goes back to its size.",
      code: window("Trip", "The train leaves on Friday at 8:40.", {
        on: " [[data-maximized]]",
        buttons: [
          button("Minimize", "Trip"),
          `<button class="btn btn-circle window-bar-maximize" aria-label="[[Restore]] Trip"></button>`,
          button("Close", "Trip"),
        ],
      }),
    },
    {
      title: "Not saved yet",
      code: window("Letter", "Dear Mina, the lake is still frozen.", {
        attributes: " [[data-unsaved]]",
        heading: `<span>Letter</span><span class="visually-hidden">, not saved</span>`,
      }),
    },
    {
      title: "A button that is off",
      note: "It keeps its place, so close never moves.",
      code: window("Colors", "This window has one size.", {
        buttons: [
          button("Minimize", "Colors"),
          button("Maximize", "Colors", " [[disabled]]"),
          button("Close", "Colors"),
        ],
      }),
    },
    {
      title: "Sizes",
      code: each(sizes, (size) =>
        window(sizeNames[size], "Basil and mint.", {
          bar: ` [[window-bar-${size}]]`,
          buttons: [button("Close", sizeNames[size])],
        }),
      ),
    },
  ],
  classes: [
    ["Parts", "window-bar-title window-bar-tools window-bar-buttons"],
    ["Buttons", "window-bar-minimize window-bar-maximize window-bar-close"],
    ["Layout", "window-bar-dots window-bar-signs window-bar-plain"],
    ["Size", classesOf("window-bar", sizes)],
  ],
  rows: [
    {
      title: "One layout for the whole app",
      text: "Put it on the page. A class on one bar still wins.",
      code: `<html [[data-window-bar="dots"]]>`,
    },
    {
      title: "As on the visitor’s computer",
      text: "With auto, people on a Mac see beads and people on Windows flat keys. This script chooses.",
      code: `import { windowBar } from "@abgin/ui/window-bar";

document.documentElement.dataset.windowBar = "auto";
windowBar.mount(document.documentElement);`,
    },
    {
      title: "Windows that move",
      text: "Abgin Move adds the buttons and moves the window by this bar.",
    },
    {
      title: "Customize",
      settings: [
        ["--ab-window-bar-size", "How high the bar is"],
        ["--ab-window-bar-button", "How large a round button is"],
        ["--ab-window-bar-font-size", "The title"],
        ["--ab-window-bar-line", "The line below the bar"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Name each button after its window, such as “Close Notes”.",
        "Name the window by its title with aria-labelledby.",
        "On a touch screen every button answers in 44 pixels.",
      ],
    },
  ],
};
