import { type Page, versionPlace } from "./kit/page.ts";

const cdn = `https://cdn.jsdelivr.net/npm/@abgin/abgin@${versionPlace}/dist`;

export const page: Page = {
  since: "0.10.0",
  title: "Installation",
  route: "/docs/installation/",
  source: "docs/INSTALLATION.md",
  lead: "Start a new app with one command, or add one line to a page you have.",
  samples: [
    {
      title: "A new app",
      formerly: ["start-a-new-app", "quick-start"],
      note: "It asks for a template and a style, and runs a minute later. You need Node.js 22.12 or newer.",
      codeOnly: true,
      code: `npm create [[@abgin@latest]] my-app
cd my-app
npm install
npm run dev`,
      more: ["See the templates", "/docs/start/"],
    },
    {
      title: "Your framework",
      note: "Abgin is CSS and a little script, so it works wherever HTML does. Each guide is one command and two files.",
      codeOnly: true,
      frameworks: true,
      code: "",
    },
    {
      title: "A page you have",
      formerly: ["public-npm-and-cdn-distribution", "standalone-for-plain-html"],
      note: "One line in the head, and the classes work.",
      code: `<head>
  [[<link rel="stylesheet" href="${cdn}/css/standard.css" />]]
</head>
<body>
  <button class="btn btn-primary">Hello</button>
</body>`,
      live: `<button class="btn btn-primary">Hello</button>`,
    },
    {
      title: "Vite, webpack or another bundler",
      formerly: ["choose-a-package", "1-css", "selective-css-with-a-bundler"],
      note: "One package has all of Abgin. Your visitors get only what you import.",
      codeOnly: true,
      code: `npm install [[@abgin/abgin]]`,
      next: [
        `/* Your stylesheet */
@import "[[@abgin/abgin/css]]";`,
        `// Your script
import { [[start]] } from "@abgin/abgin";

start();`,
      ],
      more: ["With Vite: only what you use", "/docs/installation/vite/"],
    },
    {
      title: "Tailwind",
      formerly: ["tailwind-css-4"],
      note: "Only the styles you use end up in your file.",
      codeOnly: true,
      code: `npm install [[@abgin/abgin]]`,
      next: [
        `@import "tailwindcss";
@plugin "[[@abgin/abgin/tailwind]]";`,
      ],
      more: ["More about Tailwind", "/docs/integrations/tailwind/"],
    },
    {
      title: "The script",
      formerly: ["2-components", "3-behaviors"],
      note: "Most components need none. Tabs, menus and a few more do, and their pages say so. In a page without a build:",
      codeOnly: true,
      code: `<script type="module">
  import { [[start]] } from "${cdn}/abgin.js";
  start();
</script>`,
    },
    {
      title: "Everything, or one part",
      note: "start() runs whatever is on the page. You can also take one part by its name, and only that one gets into your build.",
      codeOnly: true,
      code: `import { [[tabs]] } from "@abgin/abgin";

tabs.mount(document.querySelector(".tabs"));`,
      next: [
        `/* The rest has a path of its own */
@import "@abgin/abgin/[[styles/clay.css]]";
@import "@abgin/abgin/[[css/themes/zarin.css]]";
@import "@abgin/abgin/[[widgets/base.css]]";`,
        `import { moveArea } from "@abgin/abgin/[[move]]";
import { createIconSet } from "@abgin/abgin/[[icons]]";
import "@abgin/abgin/[[taste/nowruz]]";`,
      ],
    },
    {
      title: "Browser support",
      formerly: ["browser-support-and-accessibility", "keep-light-dark-in-the-build"],
      note: "Chrome and Edge 123, Firefox 120, Safari 17.5, and everything newer. Tell Vite, or it rewrites the dark colors for older ones.",
      codeOnly: true,
      code: `// vite.config.js
export default {
  build: {
    [[cssTarget]]: ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"],
  },
};`,
    },
  ],
  rows: [
    {
      title: "Something looks wrong",
      points: [
        "No styles at all: Abgin’s stylesheet isn’t loaded, or a component needs a file of its own. Its page lists it.",
        "Tabs or a menu don’t answer the keyboard: the script isn’t running yet.",
        "The dark mode shows light colors: the build rewrote them. Set the browsers as above.",
        "Glass looks solid: the device asks for less transparency, or the browser can’t blur.",
      ],
    },
    {
      title: "Without a CDN",
      text: "Copy the folder dist of the package @abgin/abgin into your project, and link to the file in it.",
      code: `<link rel="stylesheet" href="[[/abgin/css/standard.css]]" />`,
    },
    {
      title: "Only the components you use",
      text: "The layers, the settings and the base come first.",
      code: `@import "@abgin/abgin/css/layers.css";
@import "@abgin/abgin/css/tokens.css";
@import "@abgin/abgin/css/base.css";
@import "@abgin/abgin/css/components/[[button]].css";
@import "@abgin/abgin/css/components/[[modal]].css";`,
    },
    {
      title: "All components in one file",
      text: "@abgin/abgin/css has the components most pages need, and the page of any other one names its file. This has them all. It is about three times as large, so it is good for a start and for an app people stay in.",
      code: `@import "@abgin/abgin/css/[[all.css]]";`,
    },
    {
      title: "From several packages to one",
      text: "The packages from before still work, and each is there on its own. To change, install @abgin/abgin, remove the others, and write abgin/ into the paths.",
      code: `@import "@abgin/[[abgin/]]css";
@import "@abgin/[[abgin/]]styles/clay.css";`,
    },
  ],
};
