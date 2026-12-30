import type { Page } from "./kit/page.ts";

const apps = {
  Mail: ["mail", "56% 0.19 256"],
  Music: ["music", "60% 0.22 12"],
  Photos: ["image", "60% 0.17 48"],
  Weather: ["cloud", "60% 0.13 232"],
  Books: ["book", "55% 0.2 30"],
  Camera: ["camera", "42% 0.02 275"],
  Calendar: ["calendar", "55% 0.2 295"],
  Rides: ["bike", "55% 0.14 155"],
} as const;
type App = keyof typeof apps;

const icon = (app: App): string =>
  `<button class="app-icon" type="button" style="--ab-app-icon-color: oklch(${apps[app][1]})"><span class="app-icon-face">{{${apps[app][0]}}}</span><span class="app-icon-label">${app}</span></button>`;
const item = (app: App, more = ""): string => `<li data-icon-id="${app.toLowerCase()}">${icon(app)}${more}</li>`;
const remove = (app: App): string =>
  `<button class="btn btn-circle btn-neutral icon-grid-remove" type="button" aria-label="Remove ${app}"></button>`;
const items = (list: readonly App[]): string => list.map((app) => item(app)).join("\n");

const cell = (x: number, y: number, inside: string): string =>
  `<li style="--ab-icon-grid-x: ${String(x)}; --ab-icon-grid-y: ${String(y)}">${inside}</li>`;
const folder = (name: string, color: string, inside: string): string =>
  `<button class="app-icon app-icon-folder" type="button" aria-expanded="false" aria-controls="${inside}" style="--ab-app-icon-color: oklch(${color})"><span class="app-icon-face"><span class="app-icon-sheet"></span><span class="app-icon-sheet"></span><span class="app-icon-flap"></span></span><span class="app-icon-label">${name}</span></button>`;
const file = (name: string, kind: string, color: string): string =>
  `<button class="app-icon app-icon-file" type="button" style="--ab-app-icon-color: oklch(${color})"><span class="app-icon-face"><span class="app-icon-page"><span class="app-icon-kind">${kind}</span></span></span><span class="app-icon-label">${name}</span></button>`;

const inside = (id: string, name: string, files: string): string =>
  `<section class="card" id="icons-${id}" hidden style="inline-size: 100%"><div class="card-body"><h3 class="card-title">${name}</h3><ul class="icon-grid" data-icon-grid="choose" data-grid-group="desk" aria-label="Files in ${name}"><li>${files}</li></ul></div></section>`;

const all = Object.keys(apps) as App[];

export const page: Page = {
  since: "0.9.0",
  title: "Icon grid",
  lead: "Apps, folders and widgets that stand in order, as on a phone or a desktop, and move by hand.",
  tile: {
    also: "home screen launcher desktop springboard app drawer grid of apps folders drag icons finder file manager",
    html: `<ul class="icon-grid" style="--ab-app-icon-size: 1.25rem; --ab-icon-grid-columns: 3; --ab-icon-grid-gap: 0px; inline-size: 7rem">${(["Mail", "Music", "Photos", "Rides", "Calendar", "Weather"] as const).map((app) => `<li><span class="app-icon" style="--ab-app-icon-color: oklch(${apps[app][1]})"><span class="app-icon-face"></span></span></li>`).join("")}</ul>`,
  },
  sheets: ["icon-grid", "app-icon", "indicator", "page-control", "card", "stack", "widgets/base", "widgets/weather"],
  samples: [
    {
      title: "Try it",
      note: "Drag an icon to another place. Drop one on another to make a folder.",
      wide: true,
      code: `<ul class="[[icon-grid]]" [[data-icon-grid]] aria-label="Apps">
  <li data-icon-id="mail">
    <a class="app-icon" href="/mail">…</a>
  </li>
  …
</ul>`,
      live: `<ul class="icon-grid" data-icon-grid aria-label="Apps" style="inline-size: 100%">\n${items(all)}\n</ul>`,
    },
    {
      title: "Arrange and remove",
      note: "Hold an icon, or press the button. Escape ends it.",
      wide: true,
      code: `<li>
  <a class="app-icon" href="/mail">…</a>
  <button class="btn btn-circle btn-neutral [[icon-grid-remove]]"
    type="button" aria-label="Remove Mail"></button>
</li>

<script type="module">
  import { [[arrangeIcons]] } from "@abgin/ui/icon-grid";
  edit.onclick = () => arrangeIcons(grid);
</script>`,
      live: `<div class="stack" style="inline-size: 100%"><button type="button" class="btn btn-sm" data-icons-edit style="align-self: start">Edit</button>
<ul class="icon-grid" data-icon-grid aria-label="Apps to arrange" style="padding-block-start: 0.75rem">\n${all
        .slice(0, 6)
        .map((app) => item(app, remove(app)))
        .join("\n")}\n</ul></div>`,
    },
    {
      title: "Pages",
      note: "Swipe, or press a dot. An icon you hold at the side turns the page.",
      wide: true,
      code: `<div class="[[icon-grid-pages]]">
  <ul class="icon-grid" data-icon-grid id="page-1" aria-label="Page 1">…</ul>
  <ul class="icon-grid" data-icon-grid id="page-2" aria-label="Page 2">…</ul>
</div>
<nav class="page-control" aria-label="Pages">…</nav>`,
      live: `<div class="stack" style="inline-size: min(100%, 22rem)"><div class="icon-grid-pages" style="--ab-icon-grid-columns: 4">
<ul class="icon-grid" data-icon-grid id="icons-1" aria-label="Page 1">\n${items(["Mail", "Music", "Photos", "Weather", "Books"])}\n</ul>
<ul class="icon-grid" data-icon-grid id="icons-2" aria-label="Page 2">\n${items(["Camera", "Calendar", "Rides"])}\n</ul>
</div>
<nav class="page-control" aria-label="Pages"><a class="page-control-dot" href="#icons-1" aria-label="Page 1" aria-current="true"></a><a class="page-control-dot" href="#icons-2" aria-label="Page 2"></a></nav></div>`,
    },
    {
      title: "With widgets",
      note: "A widget takes `2 2`, `4 2` or `4 4` cells. Small icons fill the holes.",
      wide: true,
      code: `<ul class="icon-grid" style="--ab-icon-grid-columns: 4">
  <li [[data-span="2 2"]]>
    <article class="card widget widget-weather">…</article>
  </li>
  <li><a class="app-icon" href="/mail">…</a></li>
</ul>`,
      live: `<ul class="icon-grid" data-icon-grid aria-label="Apps and a widget" style="--ab-icon-grid-columns: 4; inline-size: min(100%, 22rem)">
<li data-span="2 2"><article class="card widget widget-weather" data-surface="bar" data-theme="tint" data-sky="clear"><div class="widget-body"><h3 class="widget-title">Tehran</h3><p class="widget-value">21°</p><p class="widget-note">Sunny, 13° to 24°</p></div></article></li>
${items(["Mail", "Music", "Photos", "Books", "Calendar"])}\n</ul>`,
    },
    {
      title: "Long names",
      note: "A name goes on in a second line. On a desktop it does so by itself.",
      wide: true,
      code: `<ul class="icon-grid [[icon-grid-wrap]]">
  <li><button class="app-icon app-icon-file" type="button">…</button></li>
</ul>`,
      live: `<ul class="icon-grid icon-grid-wrap" aria-label="Files" style="--ab-icon-grid-columns: 4; inline-size: min(100%, 22rem)">
${[file("Summer offers for the shop", "PDF", "55% 0.21 27"), file("Costs", "XLSX", "52% 0.13 155"), file("Notes from the meeting", "TXT", "60% 0.02 250")].map((each) => `<li>${each}</li>`).join("\n")}
</ul>`,
    },
    {
      title: "A desktop",
      note: "A press chooses, two open. Draw a box to choose several, and drop a file on a folder.",
      wide: true,
      code: `<ul class="icon-grid [[icon-grid-columns]]" [[data-icon-grid="choose"]] aria-label="Desktop">
  <li style="[[--ab-icon-grid-x]]: 1; [[--ab-icon-grid-y]]: 2">
    <button class="app-icon app-icon-folder" type="button">…</button>
  </li>
</ul>`,
      live: `<div style="block-size: 20rem; inline-size: 100%"><ul class="icon-grid icon-grid-columns" data-icon-grid="choose" data-grid-group="desk" aria-label="Desktop">
${cell(1, 1, folder("Trips", "62% 0.15 245", "icons-trips"))}
${cell(1, 2, folder("Invoices", "74% 0.15 75", "icons-invoices"))}
${cell(2, 1, file("Report", "PDF", "55% 0.21 27"))}
${cell(2, 2, file("Costs", "XLSX", "52% 0.13 155"))}
</ul></div>
${inside("trips", "Trips", file("Tickets", "PDF", "55% 0.21 27"))}
${inside("invoices", "Invoices", file("January", "PDF", "55% 0.21 27"))}`,
    },
    {
      title: "Every app, kind by kind",
      wide: true,
      code: `<ul class="icon-grid" aria-label="All apps">
  <li class="[[icon-grid-title]]">Work</li>
  <li><a class="app-icon" href="/mail">…</a></li>
  …
</ul>`,
      live: `<ul class="icon-grid" aria-label="All apps" style="inline-size: 100%">
<li class="icon-grid-title">Work</li>
${items(["Mail", "Calendar", "Books"])}
<li class="icon-grid-title">Outside</li>
${items(["Weather", "Camera", "Rides"])}
</ul>`,
    },
    {
      title: "Save it",
      note: "One event for each change: `move`, `folder`, `into` or `remove`.",
      codeOnly: true,
      code: `grid.addEventListener("[[abgin:icon-grid]]", (event) => {
  const { action, ids, index, cells } = event.detail;
  fetch("/home-screen", { method: "PATCH", body: JSON.stringify({ action, ids, index, cells }) });
});`,
    },
    {
      title: "Livewire",
      note: "The script moves the icons and Livewire saves. The `flat` grid makes no folders, which the server would not know.",
      codeOnly: true,
      code: `<ul class="icon-grid" data-icon-grid="flat" aria-label="Apps"
  [[x-on:abgin:icon-grid]]="$wire.move($event.detail.ids, $event.detail.index)">
  @foreach ($apps as $app)
    <li wire:key="{{ $app->id }}" data-icon-id="{{ $app->id }}">…</li>
  @endforeach
</ul>`,
    },
    {
      title: "React",
      note: "Cancel the event and change your data. React draws the grid, and the icons glide there.",
      codeOnly: true,
      code: `const place = (event) => {
  [[event.preventDefault()]];
  const { ids, index } = event.detail;
  setApps((apps) => {
    const moved = apps.filter((app) => ids.includes(app.id));
    return apps.filter((app) => !ids.includes(app.id)).toSpliced(index, 0, ...moved);
  });
};
useEffect(() => {
  const element = grid.current;
  element.addEventListener("abgin:icon-grid", place);
  return () => element.removeEventListener("abgin:icon-grid", place);
}, []);`,
    },
    {
      title: "“Move to Travel” in a menu",
      codeOnly: true,
      code: `import { [[joinIcons]] } from "@abgin/ui/icon-grid";

button.addEventListener("click", () => joinIcons(item, travel));`,
    },
  ],
  classes: [
    ["Arrangement", "icon-grid-columns icon-grid-wrap icon-grid-pages"],
    ["Parts", "icon-grid-title icon-grid-remove"],
    ["Made by the script", "icon-grid-hand icon-grid-box"],
  ],
  rows: [
    {
      title: "For the grid",
      settings: [
        [
          "data-icon-grid",
          "People may move what is in it. `choose`: a press chooses. `look`: Space shows a file. `flat`: no folders",
        ],
        ["data-grid-group", "Grids with the same name give each other icons. Pages do so by themselves"],
        ["data-icon-limit", "How many it takes at most"],
        ["data-arranging", "The icons rest loosely and show their remove buttons"],
        ["data-icon-takes", "On an icon: things can be dropped on it, though it is no folder. For a bin or a printer"],
        [
          "data-label-folder",
          "The name of a new folder. Others say what a screen reader hears: `lift`, `drop`, `into`",
        ],
      ],
    },
    {
      title: "For an item",
      settings: [
        ["data-icon-id", "Its id, which the event tells"],
        ["data-span", "How many columns and rows a widget takes, also on a desktop"],
      ],
    },
    {
      title: "A quick look",
      text: "With `look`, Space on an icon tells your app to show the file. Shift and Space pick the icon up.",
      code: `<ul class="icon-grid icon-grid-columns" data-icon-grid="choose [[look]]">…</ul>

<script>
  document.querySelector(".icon-grid").addEventListener("[[abgin:icon-look]]", (event) => {
    console.log("Show", event.detail.id);
  });
</script>`,
    },
    {
      title: "Folders",
      points: [
        "An app on an app makes a folder. It opens as a panel, and apps can be dragged out again.",
        "A file over a folder opens it. It goes into the grid that the folder’s `aria-controls` names.",
        "An empty folder of apps goes away.",
        "An icon with `data-icon-takes` takes files as a folder does, such as a bin.",
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-app-icon-size", "On the grid: the icons, and the cells with them"],
        ["--ab-icon-grid-columns", "How many columns. As many as fit without it"],
        ["--ab-icon-grid-gap", "The room between the rows"],
        ["--ab-icon-grid-x", "The column of an icon on a desktop. `--ab-icon-grid-y` is its row"],
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds `data-icon-grid`. To start it yourself:",
      code: `import { iconGrid } from "@abgin/ui/icon-grid";

iconGrid.mount(document.querySelector(".icon-grid"));`,
    },
    {
      title: "Accessibility",
      points: [
        "The arrow keys go from icon to icon, and Enter opens one.",
        "Space picks an icon up and puts it down. The arrow keys move it, and Escape puts it back.",
        "With Shift, an arrow key puts it together with the icon on that side.",
        "While people arrange, two taps move an icon without dragging.",
        "A screen reader hears each new place.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The first icon is at the right, and the pages follow to the left.",
    },
  ],
};
