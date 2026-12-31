import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.10.0",
  title: "Tailwind",
  route: "/docs/integrations/tailwind/",
  source: "packages/tailwind/README.md",
  lead: "Abgin as a plugin for Tailwind CSS 4. Its components stand beside your utilities.",
  samples: [
    {
      title: "Add it",
      note: "Only the components you use end up in your file.",
      codeOnly: true,
      code: `npm install tailwindcss @tailwindcss/vite [[@abgin/abgin]]`,
      next: [
        `@import "tailwindcss";
@plugin "[[@abgin/abgin/tailwind]]";`,
      ],
    },
    {
      title: "With utilities",
      note: "A utility always wins over the component.",
      code: `<button class="btn btn-primary [[px-12]]">Order</button>
<button class="btn [[rounded-none]]">Cancel</button>`,
      live: `<button class="btn btn-primary" style="padding-inline: 3rem">Order</button>
<button class="btn" style="border-radius: 0">Cancel</button>`,
    },
    {
      title: "On some screens only",
      note: "Every class takes the variants of Tailwind.",
      codeOnly: true,
      code: `<button class="btn btn-sm [[md:btn-lg]] [[hover:btn-outline]]">Order</button>`,
    },
    {
      title: "Colors",
      note: "The colors of the theme are colors of Tailwind.",
      codeOnly: true,
      code: `<p class="[[bg-primary]] [[text-primary-content]]">New</p>
<p class="[[bg-base-200]] [[text-base-content/70]]">Quiet</p>`,
    },
    {
      title: "Gaps and corners",
      note: "The five gaps and the corners of the theme have names too.",
      codeOnly: true,
      code: `<section class="flex flex-col [[gap-related]] [[p-group]] [[rounded-box]]">
  <img class="[[rounded-control]]" src="/field.jpg" alt="" />
</section>`,
    },
    {
      title: "Styles and themes",
      codeOnly: true,
      code: `@plugin "@abgin/abgin/tailwind" {
  [[languages: glass, clay]];
  [[themes: zarin, nilufar]];
}`,
      next: [`<html data-style="clay" data-theme="zarin">`],
      more: ["See them all", "/docs/styling/styles/"],
    },
    {
      title: "Dark mode",
      note: "Tailwind’s dark: looks at the device. This makes it follow the page.",
      codeOnly: true,
      code: `[[@custom-variant dark]] (&:where([data-theme="dark"], [data-theme="dark"] *));`,
    },
    {
      title: "Names made by a script",
      formerly: ["classes-that-are-not-in-your-sources"],
      note: "What Abgin’s own scripts make comes by itself, such as the viewer of a gallery. A name you put together in code you write out here.",
      codeOnly: true,
      code: `[[@source inline]]("btn-{primary,secondary,error} chart-{bars,line,split}");`,
    },
    {
      title: "Messages from a script",
      note: "A toast has no class in your page. This line brings its look.",
      codeOnly: true,
      code: `[[@source inline]]("createToaster");`,
    },
    {
      title: "Words that are not classes",
      note: "Tailwind reads !gallery in a script as an important class. Leave such a word out when buttons ignore your utilities.",
      codeOnly: true,
      code: `[[@source not inline]]("{!gallery,gallery!}");`,
    },
  ],
  settings: [
    ["components", "Only these, such as button, modal, tabs. Without it, all."],
    ["languages", "The styles to add: glass, neumorphism, clay, jelly, skeuo."],
    ["themes", "The themes to add, by name."],
    ["prefix", "A word before every class, such as ab- for ab-btn."],
  ],
  rows: [
    {
      title: "Good to know",
      points: [
        "Tested with Tailwind CSS 4.3.5. Keep Tailwind and its Vite plugin on the same version.",
        "Tailwind’s own reset sets the font of the page, and wins over Abgin’s.",
        "Long texts and backgrounds are files of their own: @abgin/abgin/css/prose.css and @abgin/abgin/css/background.css.",
        "With scripts or the glass engine, use Abgin’s prefix alone, not the one of Tailwind.",
      ],
    },
  ],
};
