import { imports, setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.6.0",
  name: "svelte",
  title: "Svelte",
  source: "examples/README.md",
  lead: "Svelte is HTML that you can bind, so every example in these pages works as it is.",
  styles: `/* src/app.css */
[[@import "@abgin/css";]]`,
  script: `<!-- src/routes/+layout.svelte -->
<script>
  [[import "../app.css";]]
  import { onMount } from "svelte";
  ${imports.replace("\n", "\n  ")}

  let { children } = $props();

  [[onMount(() => {
    autoInit(createScope());
  });]]
</script>

{@render children()}`,
  scriptNote: "The layout brings the styles and starts the script, once for all pages.",
  where: "src/routes/+page.svelte",
  check: (tabs) => tabs,
  samples: [
    {
      title: "With bind",
      note: "It works on every field, because each one is the browser’s own.",
      codeOnly: true,
      code: `<script>
  let express = $state(false);
</script>

<label class="field-inline">
  <input class="toggle" type="checkbox" role="switch" [[bind:checked={express}]] />
  <span class="field-label">Express delivery</span>
</label>`,
    },
    {
      title: "Without SvelteKit",
      note: "In an app made with Vite, main.js already brings src/app.css. Only the script is missing.",
      codeOnly: true,
      code: `// src/main.js, at the end
${start}`,
    },
  ],
  app: `npx sv create shop
cd shop
npm install
npm run dev`,
  points: [
    "Tabs and menus that an {#if} or {#each} adds later start by themselves.",
    "Pages that change with a link need nothing more.",
  ],
});
