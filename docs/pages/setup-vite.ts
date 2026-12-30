import { setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.8.1",
  name: "vite",
  title: "Vite",
  source: "examples/README.md",
  lead: "An app of your own, without a framework. Two lines, and every component is there.",
  styles: `/* src/style.css */
[[@import "@abgin/css";]]`,
  script: `// src/main.js
[[import "./style.css";]]
${start}`,
  where: "the body of index.html",
  check: (tabs) => `${tabs}
<script type="module" src="/src/main.js"></script>`,
  samples: [
    {
      title: "Only what you use",
      note: "The plugin reads your files and gives you the components, styles and themes in them, with your theme file.",
      codeOnly: true,
      code: `// vite.config.js
import [[abgin]] from "@abgin/css/vite";

export default {
  plugins: [[[abgin({ theme: "brand.theme.json" })]]],
};`,
      next: [
        `/* src/style.css, in the place of @abgin/css */
@import "[[virtual:abgin.css]]";`,
        `// src/main.js
import "./style.css";
import { createScope } from "@abgin/core/lifecycle";
import { [[autoMount]] } from "@abgin/ui/auto-mount";
import behaviors from "[[virtual:abgin/behaviors]]";

autoMount(createScope(), behaviors);`,
      ],
    },
    {
      title: "What it can’t see",
      note: "Names from a database, and styles people choose while the app runs, you name yourself.",
      codeOnly: true,
      code: `abgin({
  [[include]]: ["badge", "modal"],
  [[styles]]: ["glass", "clay"],
  [[themes]]: ["zarin", "nilufar"],
  [[add]]: ["prose"],
})`,
    },
  ],
  app: `npm create [[@abgin@latest]] my-app
cd my-app
npm install
npm run dev`,
  points: [
    "npm create @abgin starts with a finished app, a dashboard or a landing page, in the style you choose.",
    "The browser loads the script of a component only when a page has that component.",
    "The plugin also builds for browsers with light-dark(), so dark colors stay right.",
    "With TypeScript, add the types of @abgin/css/vite-client to your project.",
  ],
});
