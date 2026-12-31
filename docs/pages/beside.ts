import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.10.0",
  title: "Beside another library",
  route: "/docs/integrations/beside/",
  source: "docs/spec/BUILD_AND_DISTRIBUTION.md",
  lead: "Abgin in an app that already has daisyUI or MaryUI. They share short names such as btn, card and modal, so keep the two apart.",
  samples: [
    {
      title: "One part of the app each",
      note: "The smallest way: the admin loads one stylesheet, the shop the other, and each page has only one of them.",
      codeOnly: true,
      code: `/* resources/css/admin.css, with daisyUI or MaryUI */
@import "tailwindcss";
[[@plugin "daisyui";]]`,
      next: [
        `/* resources/css/shop.css, with Abgin */
@import "tailwindcss";
[[@plugin "@abgin/abgin/tailwind";]]`,
        `<!-- The layout of the shop. The layout of the admin names admin.css -->
[[@vite(['resources/css/shop.css', 'resources/js/shop.js'])]]`,
      ],
    },
    {
      title: "A full page load between them",
      note: "Livewire’s wire:navigate adds the stylesheets of the next page and keeps the old ones. Links to the other part stay plain.",
      codeOnly: true,
      code: `<!-- Inside the shop -->
<a href="/orders" [[wire:navigate]]>Orders</a>

<!-- From the shop to the admin: no wire:navigate -->
<a href="/admin">Admin</a>`,
    },
    {
      title: "Both on one page",
      note: "Give Abgin a prefix. Its classes and its settings then have names of their own.",
      codeOnly: true,
      code: `@import "tailwindcss";
@plugin "daisyui";
@plugin "@abgin/abgin/tailwind" {
  [[prefix: "ab-"]];
}`,
      next: [
        `<html data-theme="light" [[data-ab-style="glass"]]>
<button class="btn btn-primary">daisyUI</button>
<button class="[[ab-btn ab-btn-primary]]">Abgin</button>`,
      ],
    },
    {
      title: "The same with Vite",
      note: "Without Tailwind, the plugin for Vite takes the prefix. The scripts of Abgin find it by themselves.",
      codeOnly: true,
      code: `// vite.config.js
import abgin from "@abgin/abgin/css/vite";

export default { plugins: [abgin({ [[prefix: "ab-"]] })] };`,
      more: ["The plugin for Vite", "/docs/installation/vite/"],
    },
    {
      title: "Or a prefix for daisyUI",
      note: "When most of the app is Abgin. Not with MaryUI, which writes the names of daisyUI itself.",
      codeOnly: true,
      code: `@import "tailwindcss";
@plugin "daisyui" {
  [[prefix: "d-"]];
}
@plugin "@abgin/abgin/tailwind";`,
    },
  ],
  rows: [
    {
      title: "Good to know",
      points: [
        "MaryUI’s own prefix is for its Blade tags, such as x-mary-button. Its classes stay those of daisyUI.",
        "Colors such as bg-base-200 are names of both. The plugin that comes last sets them.",
        "Abgin sets the font and the reset of the whole page, also with a prefix.",
        "Custom properties of Abgin begin with --ab-, so they never meet those of daisyUI.",
        "Tried with daisyUI 5.8 and Tailwind CSS 4.3.",
      ],
    },
  ],
};
