import { classesOf, colors, each, label, type Page, sizeNames, sizes } from "./kit/page.ts";

/** The apps of the samples, each with its own color. */
const apps = {
  Mail: ["mail", "56% 0.19 256"],
  Music: ["music", "60% 0.22 12"],
  Photos: ["image", "60% 0.17 48"],
  Weather: ["cloud", "60% 0.13 232"],
  Books: ["book", "55% 0.2 30"],
  Camera: ["camera", "42% 0.02 275"],
  Calendar: ["calendar", "55% 0.2 295"],
  Heart: ["heart", "60% 0.2 350"],
  Rides: ["bike", "55% 0.14 155"],
} as const;
type App = keyof typeof apps;

interface Options {
  classes?: string;
  state?: string;
  style?: string;
  /** More in the face, after the symbol. */
  more?: string;
  /** Before the name. */
  before?: string;
  name?: string;
  label?: string;
}

const icon = (
  app: App,
  { classes = "", state = "", style = "", more = "", before = "", name = app, label = "app-icon-label" }: Options = {},
): string => {
  const [symbol, color] = apps[app];
  return `<button class="app-icon${classes}" type="button"${state} style="--ab-app-icon-color: oklch(${color})${style}">
  <span class="app-icon-face">{{${symbol}}}${more}</span>
  <span class="${label}">${before}${name}</span>
</button>`;
};
const icons = (list: readonly App[], options?: Options): string => list.map((app) => icon(app, options)).join("\n");

const folder = (
  name: string,
  {
    open,
    papers = 0,
    color = "62% 0.15 245",
    sign = "",
  }: { open?: boolean; papers?: number; color?: string; sign?: string },
): string =>
  `<button class="app-icon app-icon-folder app-icon-lg" type="button" aria-expanded="${String(open === true)}" style="--ab-app-icon-color: oklch(${color})">
  <span class="app-icon-face">${'\n    <span class="app-icon-sheet"></span>'.repeat(papers)}
    <span class="app-icon-flap">${sign}</span>
  </span>
  <span class="app-icon-label">${name}</span>
</button>`;

const file = (name: string, kind: string, inside: string, color: string): string =>
  `<a class="app-icon app-icon-file app-icon-lg" href="#" style="--ab-app-icon-color: oklch(${color})">
  <span class="app-icon-face">
    <span class="app-icon-page">${inside}<span class="app-icon-kind">${kind}</span></span>
  </span>
  <span class="app-icon-label">${name}</span>
</a>`;

const mini = (app: App): string =>
  `<span class="app-icon-mini" style="--ab-app-icon-color: oklch(${apps[app][1]})"></span>`;
const travel: readonly App[] = ["Rides", "Weather", "Camera", "Photos", "Books"];

const part = (attribute: string, inside: string): string => `<div class="stack stack-horizontal" ${attribute}>
${inside}
</div>`;

export const page: Page = {
  since: "0.10.0",
  title: "App icon",
  lead: "Apps, folders and files, as on a phone or a desktop.",
  tile: {
    also: "app launcher home screen desktop folder directory file document squircle adaptive icon finder explorer",
    size: "small",
    html: [
      icon("Music"),
      folder("Trips", { open: true, papers: 3 }).replace(" app-icon-lg", ""),
      file("Report", "PDF", "{{text}}", "55% 0.21 27").replace(" app-icon-lg", ""),
    ].join("\n"),
  },
  sheets: ["app-icon", "dock", "indicator", "stack"],
  samples: [
    {
      title: "Basic",
      note: "A picture and a name. The app has its own color.",
      code: `<a class="[[app-icon]]" href="#" style="[[--ab-app-icon-color: oklch(56% 0.19 256)]]">
  <span class="[[app-icon-face]]">{{mail}}</span>
  <span class="[[app-icon-label]]">Mail</span>
</a>
${icons(["Music", "Weather", "Calendar"])}`,
    },
    {
      title: "A symbol, a picture or a letter",
      note: "A picture fills the face and takes its shape. A letter is for an app without a picture.",
      code: `${icon("Books")}
<button class="app-icon" type="button">
  <span class="app-icon-face">[[<img src="/lake.jpg" alt="" />]]</span>
  <span class="app-icon-label">Lakes</span>
</button>
<button class="app-icon app-icon-accent" type="button">
  <span class="app-icon-face" [[aria-hidden="true"]]>[[L]]</span>
  <span class="app-icon-label">Ledger</span>
</button>`,
    },
    {
      title: "Folder",
      note: "Press one. `aria-expanded` opens it, and a folder without papers is empty.",
      code: `<button class="app-icon [[app-icon-folder]] app-icon-lg" type="button" [[aria-expanded="false"]]>
  <span class="app-icon-face">
    <span class="[[app-icon-sheet]]"><img src="/lake.jpg" alt="" /></span>
    <span class="app-icon-sheet"><img src="/tulips.jpg" alt="" /></span>
    <span class="app-icon-sheet"></span>
    <span class="[[app-icon-flap]]"></span>
  </span>
  <span class="app-icon-label">Trips</span>
</button>
${folder("Letters", { open: true, papers: 3, color: "62% 0.15 245" })}
${folder("Drafts", { color: "75% 0.15 75" })}
${folder("Songs", { papers: 2, color: "60% 0.18 350", sign: "[[{{music}}]]" })}`,
    },
    {
      title: "Folder of apps",
      note: "Press it, and its apps grow out of it in a popover.",
      code: `<button class="app-icon [[app-icon-group]] app-icon-lg" type="button" [[popovertarget="travel"]]>
  <span class="app-icon-face">
    ${mini("Rides").replace("app-icon-mini", "[[app-icon-mini]]")}
    ${travel.slice(1).map(mini).join("\n    ")}
  </span>
  <span class="app-icon-label">Travel</span>
</button>
<div class="popover [[app-icon-panel]]" popover id="travel" aria-labelledby="travel-title">
  <h3 class="[[app-icon-title]]" id="travel-title">Travel</h3>
  ${icons(travel).replaceAll("\n", "\n  ")}
</div>`,
    },
    {
      title: "File",
      note: "The color is for the kind of file. A picture fills the page.",
      code: [
        file("Report", "PDF", "{{text}}", "55% 0.21 27")
          .replace("app-icon-file", "[[app-icon-file]]")
          .replace("app-icon-page", "[[app-icon-page]]")
          .replace("app-icon-kind", "[[app-icon-kind]]"),
        file("Lake", "JPG", '<img src="/lake.jpg" alt="" />', "55% 0.14 235"),
        file("index", "HTML", "{{code}}", "53% 0.17 285"),
        file("Summer", "MP3", "{{music}}", "56% 0.12 150"),
      ].join("\n"),
    },
    {
      title: "Shape",
      note: "Rounded by itself, then a circle, an arch and a square. Android and Windows icons have more, further down.",
      code: [
        icon("Mail", { name: "iPhone" }),
        icon("Mail", { classes: " [[app-icon-circle]]", name: "Android" }),
        icon("Mail", { classes: " [[app-icon-arch]]", name: "Arch" }),
        icon("Mail", { classes: " [[app-icon-square]]", name: "Windows" }),
      ].join("\n"),
    },
    {
      title: "One look for all",
      note: "On the part of the page around them: `dark`, every icon in one color, or, with Glass, `clear`.",
      plain: true,
      code: [
        part('[[data-icon-look="dark"]]', icons(["Mail", "Music", "Weather", "Books"])),
        part(
          '[[data-icon-look="tinted"]] style="[[--ab-app-icon-tint: oklch(55% 0.14 155)]]"',
          icons(["Mail", "Music", "Weather", "Books"]),
        ),
        part('[[data-icon-look="clear"]]', icons(["Mail", "Music", "Weather", "Books"])),
      ].join("\n"),
    },
    {
      title: "Something waits, or is new",
      code: [
        icon("Mail", {
          more: '\n    <span class="[[indicator-item]]">12<span class="visually-hidden"> new,</span></span>\n  ',
        }),
        icon("Books", { before: '<span class="[[app-icon-new]]"></span><span class="visually-hidden">New: </span>' }),
      ].join("\n"),
    },
    {
      title: "On its way",
      note: "A pie while it installs, a ring while it updates.",
      code: [
        icon("Music", {
          state: ' [[data-state="installing"]]',
          style: "; [[--ab-app-icon-progress: 62]]",
          name: 'Music<span class="visually-hidden">, installing</span>',
        }),
        icon("Rides", { state: ' [[aria-busy="true"]]' }),
      ].join("\n"),
    },
    {
      title: "Not now",
      note: "Locked, without the internet, and off.",
      code: [
        icon("Photos", {
          state: ' [[data-state="locked"]]',
          more: '<span class="[[app-icon-mark]]">{{lock}}</span>',
          name: 'Photos<span class="visually-hidden">, locked</span>',
        }),
        icon("Weather", {
          state: ' [[data-state="offline"]]',
          more: '<span class="app-icon-mark">{{wifi}}</span>',
          name: 'Weather<span class="visually-hidden">, offline</span>',
        }),
        icon("Camera", { state: " [[disabled]]" }),
      ].join("\n"),
    },
    {
      title: "Open and chosen",
      note: "A dot while its app is open. A plate and a colored name when it is chosen, as on a desktop.",
      code: [
        icon("Mail", { state: " [[data-running]]" }),
        icon("Calendar", { state: ' [[aria-pressed="true"]]' }),
      ].join("\n"),
    },
    {
      title: "Name beside it",
      note: "For a list of settings, or what a search found.",
      code: icons(["Mail", "Camera", "Books"], { classes: " [[app-icon-row]] app-icon-sm" }),
    },
    {
      title: "In a dock",
      note: "The same icon with `dock-item`. The dock sizes it and marks it.",
      wide: true,
      code: `<div class="toolbar [[dock]]" role="toolbar" aria-label="Apps">
${(["Mail", "Music", "Photos", "Calendar"] as const)
  .map((app, index) =>
    icon(app, {
      classes: " [[dock-item]]",
      label: "[[dock-label]]",
      state: index ? "" : ' data-running aria-current="true"',
    }),
  )
  .join("\n")}
</div>`,
    },
    {
      title: "Colors of your theme",
      note: "For apps that are parts of your own product.",
      plain: true,
      code: each(
        colors,
        (color) => `<button class="app-icon [[app-icon-${color}]]" type="button">
  <span class="app-icon-face" aria-hidden="true">${label(color).charAt(0)}</span>
  <span class="app-icon-label">${label(color)}</span>
</button>`,
      ),
    },
    {
      title: "Sizes",
      code: each(sizes, (size) => icon("Heart", { classes: ` [[app-icon-${size}]]`, name: sizeNames[size] })),
    },
  ],
  classes: [
    ["Inside", "app-icon-face app-icon-label app-icon-layers app-icon-mark app-icon-new"],
    ["Folder", "app-icon-folder app-icon-sheet app-icon-flap"],
    ["Folder of apps", "app-icon-group app-icon-mini app-icon-panel app-icon-title"],
    ["File", "app-icon-file app-icon-page app-icon-kind"],
    ["Shape", "app-icon-squircle app-icon-circle app-icon-arch app-icon-square app-icon-free"],
    ["Look", "app-icon-dark app-icon-tinted app-icon-row"],
    ["Color", classesOf("app-icon", colors)],
    ["Size", classesOf("app-icon", sizes)],
  ],
  rows: [
    {
      title: "Icons from iPhone, Android and Windows",
      points: [
        "**iPhone, iPad, Mac:** the full square of 1024 px, without round corners. The icon cuts them.",
        "**Android:** the back and the front in `app-icon-layers`. Both are larger than the icon, and slide a little under the pointer.",
        "**Windows:** a picture with its own outline takes `app-icon-free`.",
        "**All icons at once:** `data-icon-shape` on a part of the page is `squircle`, `circle` or `square`.",
      ],
      code: `<main [[data-icon-shape="circle"]]>
  <button class="app-icon" type="button">
    <span class="app-icon-face">
      <span class="[[app-icon-layers]]"><img src="back.svg" alt="" /><img src="front.svg" alt="" /></span>
    </span>
    <span class="app-icon-label">Trails</span>
  </button>
</main>`,
    },
    {
      title: "Open a folder",
      text: "Your page shows what is in it, and says so on the folder.",
      code: `folder.addEventListener("click", () => {
  const open = folder.getAttribute("aria-expanded") !== "true";
  folder.setAttribute("aria-expanded", String(open));
  papers.hidden = !open;
});`,
    },
    {
      title: "Drag files onto it",
      text: "With `@abgin/abgin/move`, a folder opens while something it may take hangs over it. It needs nothing more.",
    },
    {
      title: "Customize",
      settings: [
        ["--ab-app-icon-color", "The app, the folder, or the kind of file"],
        ["--ab-app-icon-content", "What is drawn on the face; white or black by itself"],
        ["--ab-app-icon-size", "How large the picture is"],
        ["--ab-app-icon-font-size", "The size of the name"],
        ["--ab-app-icon-tint", "The one color of the tinted look"],
        ["--ab-app-icon-progress", "How far the installation is, from 0 to 100"],
        ["--ab-app-icon-fill", "The plain fill of the face, the flap and the page"],
        ["--ab-app-icon-face", "What is painted over the fill, such as a gradient"],
        ["--ab-app-icon-depth", "The shadows and edges"],
        ["--ab-app-icon-ink", "The color of what is on a piece"],
        ["--ab-app-icon-mini-depth", "The shadow of the small icons in a folder of apps"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        'The name is text in the button or link. Pictures are decoration: `alt=""`, or `aria-hidden` on a letter.',
        "Say a count, a lock and an installation in words too, in a `visually-hidden` span.",
        "Each state has its own shape, not only a color.",
        "In high contrast the pictures keep their colors, because they say which app it is.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The count, the mark, the tab of a folder and the folded corner of a page change sides.",
    },
  ],
};
