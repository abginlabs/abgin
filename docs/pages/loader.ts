import type { Page } from "./kit/page.ts";

const chips = (label: string, name: string, list: readonly (readonly [value: string, label: string])[], on = "") =>
  `<fieldset class="chip-group"><legend>${label}</legend>${list
    .map(
      ([value, words]) =>
        `<label class="chip chip-sm"><input type="radio" name="${name}" value="${value}"${value === on ? " checked" : ""} />${words}</label>`,
    )
    .join("")}</fieldset>`;

const boat = `<path d="M54 8c22 14 34 34 36 60H54z"/><path d="M46 22v46H16c4-20 14-35 30-46z"/><path d="M8 76h88c-4 13-13 20-26 20H34C21 96 12 89 8 76z"/>`;
const logo = (names: string) =>
  `<svg class="${names}" width="96" height="96" viewBox="0 0 104 104" fill="currentColor" role="img" aria-label="Loading">${boat}</svg>`;
const outline = `<svg class="loader-draw" width="96" height="96" viewBox="0 0 104 104" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" role="img" aria-label="Loading">${boat}</svg>`;

/** A small page with the loader over it, and a button to load it again. */
const small = (names: string, middle: string, more = "") =>
  `<div class="card" data-loader-demo style="inline-size: 100%; min-block-size: 20rem">
  <div class="card-body">
    <h3 class="card-title">A day on the water</h3>
    <p>The boat leaves at nine. There is tea on deck, and the island comes into view before noon.</p>
    <div class="card-actions"><button type="button" class="btn btn-primary" data-loader-play>Load it again</button></div>
  </div>
  <div class="loader loader-inside${names && ` ${names}`}" role="status"${more}>${middle}</div>
</div>`;

const image = `<img class="[[loader-breathe]]" src="/logo.svg" alt="Loading" width="96" height="96" />`;

export const page: Page = {
  since: "0.7.0",
  title: "Page loader",
  lead: "A cover with your logo while the page loads. It opens when everything is there.",
  tile: {
    also: "preloader splash screen loading screen page transition curtain intro",
    html: `<span class="spinner spinner-orbit spinner-primary spinner-xl"></span>`,
  },
  sheets: ["loader", "spinner-kinds", "chip", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Each choice loads the small page again.",
      wide: true,
      code: `<div class="[[loader]]" role="status">
  <img class="loader-breathe" src="/logo.svg" alt="Loading" width="96" height="96" />
</div>`,
      live: `<form class="stack" id="loader-settings">
  ${chips("How it opens", "kind", [
    ["", "Curtain"],
    ["loader-fade", "Fade"],
    ["loader-doors", "Doors"],
    ["loader-iris", "Iris"],
    ["loader-stairs", "Stairs"],
    ["loader-wave", "Wave"],
    ["loader-tiles", "Tiles"],
    ["loader-through", "Through the logo"],
  ])}
  ${chips(
    "In the middle",
    "middle",
    [
      ["breathe", "A logo that breathes"],
      ["fill", "A logo that fills"],
      ["draw", "A logo that draws itself"],
      ["spinner", "A spinner"],
      ["words", "A name and a line"],
    ],
    "breathe",
  )}
  ${chips(
    "Color",
    "color",
    [
      ["page", "The page"],
      ["primary", "Primary"],
      ["neutral", "Neutral"],
    ],
    "primary",
  )}
  ${chips(
    "The connection",
    "speed",
    [
      ["0.6", "Fast"],
      ["1.8", "Usual"],
      ["4", "Slow"],
      ["never", "Something never comes"],
    ],
    "1.8",
  )}
</form>
${small("", logo("loader-breathe"), ` id="loader-try" style="--ab-loader-color: var(--ab-color-primary); --ab-loader-content: var(--ab-color-primary-content); --ab-loader-layer: var(--ab-color-accent)"`)}
<div hidden id="loader-middles">
  <div data-middle="breathe">${logo("loader-breathe")}</div>
  <div data-middle="fill">${logo("loader-fill")}<span class="loader-percent"></span></div>
  <div data-middle="draw">${outline}</div>
  <div data-middle="spinner"><span class="spinner spinner-orbit spinner-xl" aria-hidden="true"></span><span>One moment</span></div>
  <div data-middle="words"><strong>Sail and Oar</strong><progress class="progress progress-primary" max="1" value="0" aria-label="Loading" style="inline-size: 14rem"></progress></div>
</div>`,
    },
    {
      title: "Put it in your page",
      note: "The first thing in the body, above your app. Load its stylesheet with a `<link>` in the head, so it is there with the first paint.",
      codeOnly: true,
      code: `<body>
  <div class="[[loader]]" role="status">
    ${image}
  </div>

  <div id="app">…</div>
</body>`,
    },
    {
      title: "The logo fills with the percent",
      note: "It is the real part of the page that has come, and never goes back.",
      wide: true,
      code: `<div class="loader loader-doors" role="status">
  <img class="[[loader-fill]]" src="/logo.svg" alt="Loading" width="96" height="96" />
  <span class="[[loader-percent]]"></span>
</div>`,
      live: small("loader-doors", `${logo("loader-fill")}<span class="loader-percent"></span>`),
    },
    {
      title: "A name and a line",
      note: "A `<progress>` in the loader shows the percent by itself.",
      wide: true,
      code: `<div class="loader loader-stairs" role="status">
  <strong>Sail and Oar</strong>
  [[<progress class="progress progress-primary" max="1" aria-label="Loading"></progress>]]
</div>`,
      live: small(
        "loader-stairs",
        `<strong>Sail and Oar</strong><progress class="progress progress-primary" max="1" value="0" aria-label="Loading" style="inline-size: 14rem"></progress>`,
      ),
    },
    {
      title: "Anything else",
      note: "A spinner, a sentence, your own animation or a short film without sound.",
      wide: true,
      code: `<div class="loader loader-wave" role="status">
  [[<span class="spinner spinner-orbit spinner-xl" aria-hidden="true"></span>
  <span>One moment</span>]]
</div>`,
      live: small(
        "loader-wave",
        `<span class="spinner spinner-orbit spinner-xl" aria-hidden="true"></span><span>One moment</span>`,
      ),
    },
    {
      title: "Your colors",
      note: "The second one is the layer behind the curtain, and the ring of the iris.",
      wide: true,
      code: `<div class="loader loader-iris" role="status" style="
  [[--ab-loader-color]]: var(--ab-color-primary);
  [[--ab-loader-content]]: var(--ab-color-primary-content);
  [[--ab-loader-layer]]: var(--ab-color-accent)">
  ${image.replaceAll(/\[\[|\]\]/g, "")}
</div>`,
      live: small(
        "loader-iris",
        logo("loader-breathe"),
        ` style="--ab-loader-color: var(--ab-color-primary); --ab-loader-content: var(--ab-color-primary-content); --ab-loader-layer: var(--ab-color-accent)"`,
      ),
    },
    {
      title: "Over one part of the page",
      note: "It covers the box it stands in, and waits for the pictures in it. All samples on this page are made so.",
      codeOnly: true,
      code: `<section class="card">
  …
  <div class="loader [[loader-inside]] loader-fade" role="status">
    <span class="spinner spinner-lg" role="img" aria-label="Loading"></span>
  </div>
</section>`,
    },
    {
      title: "Wait for your data",
      note: "The page opens when these are done too, whether they went well or not.",
      codeOnly: true,
      code: `import { loaderWait } from "@abgin/ui/loader";

[[loaderWait]](fetch("/api/orders"));`,
      next: [
        `<!-- Without a module: it waits until your app says it is ready -->
<div class="loader" role="status" [[data-loader-wait]]>…</div>

<script>
  document.dispatchEvent(new Event("[[abgin:ready]]"));
</script>`,
      ],
    },
    {
      title: "Only on the first page",
      note: "People see it once in a tab. The next pages come without it.",
      codeOnly: true,
      code: `<div class="loader" role="status" [[data-loader-once]]>…</div>`,
    },
    {
      title: "Between two pages of an app",
      note: "It closes, you change the page, and it opens again.",
      codeOnly: true,
      code: `import { loaderClose, loaderOpen } from "@abgin/ui/loader";

const cover = document.querySelector(".loader");
await [[loaderClose]](cover);
await showNextPage();
await [[loaderOpen]](cover);`,
    },
  ],
  classes: [
    ["How it opens", "loader-fade loader-doors loader-iris loader-stairs loader-wave loader-tiles loader-through"],
    ["In the middle", "loader-breathe loader-draw loader-fill loader-percent"],
    ["Where it is", "loader-inside"],
  ],
  rows: [
    {
      title: "What it waits for",
      points: [
        "The page with its styles and scripts, and the fonts.",
        'All pictures, but not those with `loading="lazy"`.',
        "Something to see: an app that a script builds is empty at first.",
        "What you gave to `loaderWait`.",
        "Never longer than 10 seconds. Then it opens, even when its own script never came.",
      ],
    },
    {
      title: "Where to put it",
      settings: [
        ["Plain HTML, Django", "First in the `<body>`"],
        ["Laravel, Livewire", "First in the `<body>` of your layout"],
        ["React, Vue, Svelte with Vite", "In `index.html`, above the element of your app"],
        ["Next.js", "In `app/layout.tsx`, first in the `<body>`, with `suppressHydrationWarning`"],
        ["Nuxt", "In `app.vue`, first in the template"],
        ["SvelteKit, Angular", "In `src/app.html` or `src/index.html`, above your app"],
        ["Astro", "First in the `<body>` of your layout"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-loader-color", "The cover"],
        ["--ab-loader-content", "What is in the middle"],
        ["--ab-loader-layer", "The second layer of the curtain, and the ring of the iris"],
        ["--ab-loader-time", "How long it takes to open"],
        ["--ab-loader-most", "The longest wait, `10s`"],
        ["data-loader-least", "The shortest time it is seen, in milliseconds, such as `1200` for an intro"],
      ],
    },
    {
      title: "Does your page need one?",
      points: [
        "A page that is ready at once needs none. There the cover only fades, in a fifth of a second.",
        "It fits a page with large pictures, a portfolio, or an app that starts slowly.",
        'Everyone waits for the slowest picture, so give the pictures far down `loading="lazy"`.',
      ],
    },
    {
      title: "Search engines",
      text: "The page under the cover is drawn all the time, so a search engine sees it, and the time to the largest picture stays the same.",
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. To mount it yourself, which is a little sooner:",
      code: `import { loader } from "@abgin/ui/loader";

loader.mount(document.querySelector(".loader"));`,
    },
    {
      title: "Accessibility",
      points: [
        'Keep `role="status"`, and give the logo the text “Loading”.',
        "The Tab key waits too, so nobody lands on something they can’t see.",
        "With less motion it only fades, and the logo stays where it is.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The stairs and the tiles start at the other side.",
    },
  ],
};
