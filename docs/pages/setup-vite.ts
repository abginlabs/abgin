import { setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.6.0",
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
  app: `npm create [[@abgin@latest]] my-app
cd my-app
npm install
npm run dev`,
  points: [
    "npm create @abgin starts with a finished app, a dashboard or a landing page, in the style you choose.",
    "The browser loads the script of a component only when a page has that component.",
  ],
});
