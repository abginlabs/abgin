import { indent, setupPage, start } from "./kit/setup.ts";

export const page = setupPage({
  since: "0.10.0",
  name: "vue",
  title: "Vue",
  source: "examples/README.md",
  lead: "Every example in these pages is already a template. Paste it, and bind what you need.",
  styles: `/* src/style.css */
[[@import "@abgin/abgin/css";]]`,
  stylesNote: "It takes the place of the styles that a new app comes with.",
  script: `// src/main.js, at the end
${start}`,
  where: "src/App.vue",
  check: (tabs) => `<template>
  ${indent(tabs, 2)}
</template>`,
  samples: [
    {
      title: "With v-model",
      note: "It works on every field, because each one is the browser’s own.",
      codeOnly: true,
      code: `<script setup>
import { ref } from "vue";

const express = ref(false);
</script>

<template>
  <label class="field-inline">
    <input class="toggle" type="checkbox" role="switch" [[v-model="express"]] />
    <span class="field-label">Express delivery</span>
  </label>
</template>`,
    },
    {
      title: "A field with an error",
      codeOnly: true,
      code: `<div class="field">
  <label class="field-label" for="email">Email</label>
  <input class="input" [[:aria-invalid="Boolean(error)"]] id="email" v-model="email" />
  <p [[v-if="error"]] class="field-error">{{ error }}</p>
</div>`,
    },
  ],
  app: `npm create vue@latest shop
cd shop
npm install
npm run dev`,
  points: [
    "Tabs and menus that v-if or v-for adds later start by themselves.",
    "An app made with create-vue keeps its styles in src/assets/main.css.",
    "Ready-made components, as a package for Vue, are coming.",
  ],
});
