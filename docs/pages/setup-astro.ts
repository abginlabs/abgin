import { start, setupPage } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.10.0",
  name: "astro",
  title: "Astro",
  source: "examples/README.md",
  lead: "Pages without JavaScript stay without it. Our own website is made this way.",
  styles: `---
// src/layouts/Layout.astro, at the top
[[import "@abgin/abgin/css";]]
---`,
  scriptNote: "Most components need none. For tabs, menus and a few more, the layout starts it.",
  script: `<!-- src/layouts/Layout.astro, at the end of the body -->
<script>
  ${start.replaceAll("\n", "\n  ").replaceAll("\n  \n", "\n\n")}
</script>`,
  where: "src/pages/index.astro",
  check: (tabs) => `---
import Layout from "../layouts/Layout.astro";
---

<Layout>
  ${tabs.replaceAll("\n", "\n  ")}
</Layout>`,
  app: `npm create astro@latest shop
cd shop
npm run dev`,
  points: [
    "Inside a component for React, Vue or Svelte the same classes work.",
    "With ClientRouter there is nothing more to do. The script follows the pages.",
  ],
});
