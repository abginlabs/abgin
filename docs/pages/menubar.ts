import { classesOf, each, type Page, sizeNames, sizes } from "./kit/page.ts";

const item = (text: string, { key = "", role = `role="menuitem"` } = {}) =>
  `<li role="none"><button class="menu-item" ${role}>${text}${key ? ` <kbd class="kbd">${key}</kbd>` : ""}</button></li>`;

/** A name in the bar and the menu it opens. */
const menu = (id: string, name: string, items: string[]) =>
  `  <button class="btn btn-ghost" role="menuitem" popovertarget="${id}" aria-haspopup="menu">${name}</button>
  <ul class="dropdown-menu menu" popover id="${id}" role="menu" aria-label="${name}">
    ${items.join("\n    ")}
  </ul>`;
const line = `<li role="separator"></li>`;

const edit = (id: string) =>
  menu(id, "Edit", [item("Undo", { key: "Ctrl Z" }), item("Redo", { key: "Ctrl Y" }), line, item("Copy")]);
const help = (id: string) => menu(id, "Help", [item("Keys"), item("About Notes")]);

export const page: Page = {
  since: "0.8.1",
  title: "Menu bar",
  lead: "The menus of an app in a row, such as File, Edit and View.",
  tile: {
    also: "menubar application menu file edit view desktop app menus mac",
    size: "small",
    html: `<div class="docs-tile-lines">
  <div class="menubar menubar-sm">
    <span class="btn btn-ghost" aria-expanded="true">File</span>
    <span class="btn btn-ghost">Edit</span>
    <span class="btn btn-ghost">View</span>
  </div>
  <ul class="dropdown-menu menu docs-tile-open">
    <li><span class="menu-item">New note</span></li>
    <li><span class="menu-item">Print</span></li>
  </ul>
</div>`,
  },
  sheets: ["menubar", "kbd", "window-bar"],
  samples: [
    {
      title: "Basic",
      note: "Open one menu and move the pointer or the arrow keys along the bar.",
      screen: { title: "An open menu under its name in the bar", height: 17, room: true, opens: "#file" },
      code: `<div class="[[menubar]]" [[role="menubar"]] aria-label="Notes">
  <button class="btn btn-ghost" [[role="menuitem"]] [[popovertarget="file"]] aria-haspopup="menu">File</button>
  <ul class="[[dropdown-menu menu]]" [[popover id="file"]] role="menu" aria-label="File">
    ${[item("New note", { key: "Ctrl N" }), item("Print", { key: "Ctrl P" }), line, item("Close")].join("\n    ")}
  </ul>

${edit("edit")}

${help("help")}
</div>`,
    },
    {
      title: "In a window",
      note: "It comes right after the bar of the window. Its first name begins where the title does.",
      screen: { title: "A window with a menu bar", height: 20, room: true, opens: "#in-window" },
      code: `<section class="card">
  <header class="window-bar"><h3 class="window-bar-title">Notes</h3></header>
  <div class="[[menubar menubar-sm]]" role="menubar" aria-label="Notes">
${menu("in-window", "File", [item("New note"), item("Print")])}

${edit("in-window-edit")}
  </div>
  <div class="card-body">Two bags of soil, basil and mint, and a longer hose.</div>
</section>`,
    },
    {
      title: "On and off, and one of several",
      note: "The menu changes the mark. Your app listens to the click.",
      screen: { title: "A menu with checked items", height: 17, room: true, opens: "#view" },
      code: `<div class="menubar" role="menubar" aria-label="Notes">
${menu("view", "View", [
  item("Side bar", { role: `[[role="menuitemcheckbox" aria-checked="true"]]` }),
  line,
  item("Small text", { role: `[[role="menuitemradio" aria-checked="false"]]` }),
  item("Large text", { role: `[[role="menuitemradio" aria-checked="true"]]` }),
])}
</div>`,
    },
    {
      title: "A bar of its own",
      note: "Add toolbar for its surface, such as at the top of a desktop.",
      screen: { title: "A floating menu bar", height: 17, room: true, opens: "#own-file" },
      code: `<div class="[[toolbar]] menubar menubar-sm" role="menubar" aria-label="Notes">
${menu("own-file", "File", [item("New note"), item("Print")])}

${help("own-help")}
</div>`,
    },
    {
      title: "Sizes",
      code: each(
        sizes,
        (size) => `<div class="menubar [[menubar-${size}]]" role="menubar" aria-label="${sizeNames[size]}">
${menu(`size-${size}`, sizeNames[size], [item("New note"), item("Print")])}

${menu(`size-${size}-edit`, "Edit", [item("Undo"), item("Redo")])}
</div>`,
      ),
    },
  ],
  classes: [["Size", classesOf("menubar", sizes)]],
  rows: [
    {
      title: "The scripts",
      text: "`autoInit` finds them. To start them yourself:",
      code: `import { dropdown } from "@abgin/ui/dropdown";
import { menubar } from "@abgin/ui/menubar";

dropdown.mount(document);
menubar.mount(document.querySelector(".menubar"));`,
    },
    {
      title: "Keys",
      settings: [
        ["Arrows to the side", "The next name, or the next menu while one is open"],
        ["Arrow down, arrow up", "Open the menu at its first or its last item"],
        ["A letter", "The next name that starts with it"],
        ["Escape", "Closes the menu, with the focus on its name"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Name the bar after its app, and each menu after its button.",
        "The bar shows the name of a key. Your app listens to it, and says it in aria-keyshortcuts.",
        "The pages of a website belong in a navbar, not here.",
      ],
    },
  ],
};
