import { each, type Page, sizeNames, sizes } from "./kit/page.ts";

const app = (name: string, color: string, icon: string, state = "", more = "", classes = ""): string =>
  `<button class="btn btn-${color} dock-item${classes}" value="${name.toLowerCase()}"${state}>{{${icon}}}<span class="dock-label">${name}</span>${more}</button>`;

const bar = (icons: readonly string[], { id = "", label = "Apps", classes = "" } = {}): string =>
  `<div class="toolbar dock${classes}"${id ? ` id="${id}"` : ""} role="toolbar" aria-label="${label}">
  ${icons.join("\n  ")}
</div>`;

const mail = app("Mail", "info", "mail");
const notes = app("Notes", "warning", "edit");
const photos = app("Photos", "success", "image");
const music = app("Music", "secondary", "music");
const settings = app("Settings", "neutral", "settings");

export const page: Page = {
  since: "0.8.0",
  title: "Dock",
  lead: "Your apps in one bar, one click away.",
  tile: {
    also: "app dock launcher taskbar magnify desktop",
    size: "small",
    html: bar([mail, notes, photos, music]),
  },
  sheets: ["dock", "indicator"],
  samples: [
    {
      title: "Basic",
      note: "Move along the bar, or use the arrow keys.",
      wide: true,
      code: `<div class="toolbar [[dock]]" [[role="toolbar"]] aria-label="Apps">
  <button class="btn btn-info [[dock-item]]" value="mail">{{mail}}<span class="[[dock-label]]">Mail</span></button>
  ${notes}
  ${photos}
  ${music}
  ${settings}
</div>`,
    },
    {
      title: "Open and in front",
      note: "A dot for an app that is open, and a line for the one in front.",
      wide: true,
      code: bar([
        app("Mail", "info", "mail", " [[data-running]]"),
        app("Notes", "warning", "edit", ' data-running [[aria-current="true"]]'),
        photos,
        music,
      ]),
    },
    {
      title: "Open an app",
      note: "A ring turns while it starts. Press one.",
      wide: true,
      code: bar([mail, notes, photos, music], { id: "apps" }),
      next: [
        `apps.addEventListener("abgin:dock", (event) => {
  const { app, running, waitUntil } = event.detail;
  if (running) bringToFront(app);
  else [[waitUntil]](start(app));
});`,
      ],
    },
    {
      title: "Names on demand",
      note: "The name comes with the pointer or the focus.",
      wide: true,
      code: bar([mail, notes, photos, music, settings], { classes: " [[dock-tips]]" }),
    },
    {
      title: "With a count and a line",
      wide: true,
      code: bar([
        app(
          "Mail",
          "info",
          "mail",
          "",
          '\n    <span class="[[indicator-item]]">4<span class="visually-hidden"> new</span></span>\n  ',
          " [[indicator]]",
        ),
        notes,
        photos,
        '<span [[role="separator"]] aria-orientation="vertical"></span>',
        app("Trash", "ghost", "trash"),
      ]),
    },
    {
      title: "Sizes",
      wide: true,
      code: each(sizes, (size) => bar([mail, notes, photos], { label: sizeNames[size], classes: ` [[dock-${size}]]` })),
    },
    {
      title: "At the bottom of the screen",
      screen: { title: "A page with a dock at the bottom", height: 20, width: 48 },
      code: bar([mail, notes, photos, music, settings], { classes: " [[dock-fixed]]" }),
    },
  ],
  classes: [
    ["Inside", "dock-item dock-label"],
    ["Look", "dock-tips dock-fixed"],
    ["Size", "dock-xs dock-sm dock-md dock-lg dock-xl"],
  ],
  rows: [
    {
      title: "JavaScript",
      code: `import { dock } from "@abgin/ui/dock";
import { toolbar } from "@abgin/ui/toolbar";

const apps = document.querySelector(".dock");
toolbar.mount(apps);
dock.mount(apps);`,
    },
    {
      title: "As the menu of an app",
      text: "Links in a `<nav>`, and `aria-current` on the page people are on. Set `inert` on the dock while something covers the screen, and it slides away.",
      code: `<nav class="toolbar dock dock-fixed" aria-label="Main">
  <a class="btn btn-info dock-item" href="/books" [[aria-current="page"]]>…<span class="dock-label">Books</span></a>
  <a class="btn btn-success dock-item" href="/games">…<span class="dock-label">Games</span></a>
</nav>`,
    },
    {
      title: "With windows from Move",
      text: "Name the dock on the area. The marks follow the windows, and a press shows or minimizes one.",
      code: `<div class="move-area" data-move-dock="apps">
  <div class="toolbar dock" id="apps" role="toolbar" aria-label="Apps">…</div>
</div>`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-dock-size", "An icon at rest"],
        ["--ab-dock-zoom", "How much the icon under the pointer grows; 1 for not at all"],
        ["--ab-dock-label-size", "The size of the names"],
        ["--ab-dock-mark-color", "The line of the app in front"],
        ["--ab-dock-mark-size", "The dot and the line"],
        ["--ab-dock-bend", "How round the bar is"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "The dock is one stop for the Tab key. The arrow keys, Home and End go from app to app.",
        "The names are always there for a screen reader, also when nobody sees them.",
        "With reduced motion nothing grows.",
      ],
    },
    {
      title: "On a phone",
      text: "The icons get smaller until they fit, and the names go away. If even that is too wide, the bar scrolls.",
    },
  ],
};
