import { imports, indent, setupPage } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.6.0",
  name: "nuxt",
  title: "Nuxt",
  source: "examples/README.md",
  lead: "The server sends the finished HTML, and a small plugin starts the rest in the browser.",
  styles: [
    `/* app/assets/main.css */
[[@import "@abgin/css";]]`,
    `// nuxt.config.ts
export default defineNuxtConfig({
  [[css: ["~/assets/main.css"],]]
});`,
  ],
  script: `// app/plugins/abgin.client.ts
${imports}

export default defineNuxtPlugin((nuxtApp) => {
  [[nuxtApp.hook("app:mounted", () => {
    autoInit(createScope());
  });]]
});`,
  where: "app/app.vue",
  check: (tabs) => `<template>
  <div>
    ${indent(tabs, 4)}
  </div>
</template>`,
  samples: [
    {
      title: "Keep light or dark",
      note: "A cookie remembers the choice, so the server already sends the right one.",
      codeOnly: true,
      code: `<script setup>
const theme = [[useCookie("theme", { default: () => "auto" })]];
useHead({ htmlAttrs: { "data-theme": theme } });
</script>

<template>
  <button class="btn" @click="theme = theme === 'dark' ? 'light' : 'dark'">Light or dark</button>
</template>`,
    },
  ],
  app: `npm create nuxt@latest shop
cd shop
npm run dev`,
  points: [
    "The name of the plugin ends with .client, so it never runs on the server.",
    "Pages that change with NuxtLink need nothing more.",
  ],
});
