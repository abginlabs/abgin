import type { Page } from "./kit/page.ts";

const recipes = [
  ["rice", "Saffron rice", "Ready in forty minutes. Wash the rice three times first, or it sticks."],
  [
    "soup",
    "Ash reshteh",
    "Noodles, herbs, beans and a spoon of kashk on top. Soak the beans the night before, and fry the mint at the very end so it stays green.",
  ],
  ["sweet", "Sholeh zard", "Rice pudding with rose water. Better the next day."],
  [
    "rice",
    "Baghali polo",
    "Dill and broad beans, layered with the rice. Keep the lid closed for the last half hour, however good it smells.",
  ],
  ["sweet", "Date cake", "No sugar at all. The dates do it."],
  ["soup", "Barley soup", "For a cold evening. Add the lemon after the cream, off the heat, and it won’t split."],
  [
    "rice",
    "Zereshk polo",
    "Barberries burn in seconds. Take the pan off the fire first, then stir them into the butter with a little sugar.",
  ],
  ["soup", "Lentil soup", "Twenty minutes, one pot."],
  ["sweet", "Saffron ice cream", "Two hours in the freezer. Stir it every thirty minutes, so no ice grows in it."],
] as const;
const card = (title: string, text: string, more = ""): string =>
  `<article class="card${more}"><div class="card-body"><h3 class="card-title">${title}</h3><p>${text}</p></div></article>`;
const cards = (list: readonly number[], more: Readonly<Record<number, string>> = {}): string =>
  list
    .map((n) => {
      const [, title = "", text = ""] = recipes[n] ?? [];
      return `  ${card(title, text, more[n] ?? "")}`;
    })
    .join("\n");

const photos = {
  falls: ["A waterfall in two steps", 320, 480],
  boat: ["A wooden boat on a green lake", 480, 320],
  valley: ["Fog between two granite walls", 480, 320],
  haze: ["Hills fading into morning mist", 320, 480],
  tower: ["A white building of stacked blocks", 339, 480],
  poppies: ["Orange poppies against a blue sky", 480, 320],
  tree: ["A lone tree in a purple lake", 480, 320],
  stars: ["The Milky Way over snowy peaks", 480, 320],
} as const;
const wall = Object.entries(photos)
  .map(
    ([name, [alt, width, height]]) =>
      `  <a href="/${name}.jpg"><img src="/${name}-small.jpg" width="${String(width)}" height="${String(height)}" alt="${alt}" /></a>`,
  )
  .join("\n");

const numbers = (count: number): string =>
  Array.from({ length: count }, (_, i) => {
    const lines = [2, 4, 1, 3, 2, 1, 4, 2, 3][i % 9] ?? 1;
    return `  <div class="card"><div class="card-body" style="min-block-size: ${String(2.5 + lines * 1.5)}rem">${String(i + 1)}</div></div>`;
  }).join("\n");

export const page: Page = {
  since: "0.8.1",
  title: "Masonry",
  lead: "Cards and photos of different heights in columns, each one close under the one above it.",
  tile: {
    also: "pinterest waterfall brick wall grid lanes columns photo wall staggered isotope packery",
    html: `<div style="display: grid; grid-template-columns: repeat(3, 2.25rem); gap: 0.375rem; align-items: start">${[
      [2.25, 1.25],
      [1.25, 2.25],
      [1.75, 1.75],
    ]
      .map(
        (column) =>
          `<div style="display: grid; gap: 0.375rem">${column.map((height) => `<div class="card" style="block-size: ${String(height)}rem"></div>`).join("")}</div>`,
      )
      .join("")}</div>`,
  },
  sheets: ["masonry", "gallery", "chip", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Choose a kind. The others go, and what stays glides together.",
      wide: true,
      code: `<div class="[[masonry]]">
  <article class="card">…</article>
  <article class="card">…</article>
  <article class="card" [[hidden]]>…</article>
</div>`,
      live: `<div class="stack" style="inline-size: 100%"><form id="masonry-kinds"><fieldset class="chip-group"><legend>Recipes</legend>${[
        ["", "All"],
        ["rice", "Rice"],
        ["soup", "Soups"],
        ["sweet", "Sweets"],
      ]
        .map(
          ([value = "", label = ""], i) =>
            `<label class="chip chip-sm"><input type="radio" name="kind" value="${value}"${i ? "" : " checked"} />${label}</label>`,
        )
        .join("")}</fieldset></form>
<div class="masonry" id="masonry-try" style="--ab-masonry-size: 13rem">
${recipes.map(([kind, title, text]) => card(title, text).replace("<article", `<article data-kind="${kind}"`)).join("\n")}
</div></div>`,
    },
    {
      title: "Photos",
      note: "With `gallery` a press opens the photo. Write `width` and `height`, and nothing jumps while they load.",
      wide: true,
      plain: true,
      code: `<div class="[[gallery masonry]]" style="--ab-masonry-size: 9rem; --ab-masonry-gap: var(--ab-gap-related)">
  <a href="/falls.jpg">
    <img src="/falls-small.jpg" width="320" height="480" alt="A waterfall in two steps" />
  </a>
  …
</div>`,
      live: `<div class="gallery masonry" style="--ab-masonry-size: 9rem; --ab-masonry-gap: var(--ab-gap-related); inline-size: 100%">
${wall}
</div>`,
    },
    {
      title: "Wider ones",
      note: "Where there is only one column, they take that one.",
      wide: true,
      code: `<div class="masonry">
  <article class="card [[masonry-full]]">…</article>
  <article class="card">…</article>
  <article class="card [[masonry-two]]">…</article>
</div>`,
      live: `<div class="masonry" style="--ab-masonry-size: 12rem; inline-size: 100%">
${cards([1, 0, 3, 4, 5, 7], { 1: " masonry-full", 3: " masonry-two" })}
</div>`,
    },
    {
      title: "How many columns",
      note: "As many as fit. You say how narrow one may get.",
      wide: true,
      knobs: [
        { label: "Smallest width", property: "--ab-masonry-size", min: 5, max: 20, step: 1, value: 9, unit: "rem" },
      ],
      code: `<div class="masonry" style="[[--ab-masonry-size]]: 9rem">…</div>`,
      live: `<div class="masonry" style="--ab-masonry-size: 9rem; inline-size: 100%">
${numbers(9)}
</div>`,
    },
    {
      title: "In turn",
      note: "Each column takes the next one, whatever the heights. For things whose order matters.",
      wide: true,
      code: `<ol class="masonry [[masonry-ordered]]">
  <li class="card">…</li>
  <li class="card">…</li>
</ol>`,
      live: `<div class="masonry masonry-ordered" style="--ab-masonry-size: 9rem; --ab-masonry-columns: 3; inline-size: 100%">
${numbers(9)}
</div>`,
    },
    {
      title: "Load more",
      note: "Add them to the page. They come in, and nobody has to be told.",
      codeOnly: true,
      code: `button.addEventListener("click", async () => {
  const response = await fetch("/recipes?page=2");
  masonry.[[insertAdjacentHTML]]("beforeend", await response.text());
});`,
    },
  ],
  classes: [
    ["Arrangement", "masonry-ordered"],
    ["On an item", "masonry-two masonry-full"],
  ],
  rows: [
    {
      title: "Its script",
      text: "Safari 26.4 and later lay it out with CSS alone. The script does it in the other browsers, and moves the items in all of them. `autoInit` finds each `masonry`. To start it yourself:",
      code: `import { masonry } from "@abgin/ui/masonry";

masonry.mount(document.querySelector(".masonry"));`,
    },
    {
      title: "Customize",
      settings: [
        ["--ab-masonry-size", "The smallest width of a column, 16rem at first"],
        ["--ab-masonry-columns", "The most columns there may be"],
        ["--ab-masonry-gap", "The room between the items, `--ab-gap-group` at first"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "The items keep the order of the page, for the Tab key and for a screen reader.",
        "The order goes from side to side, not down one column and up to the next.",
        "With reduced motion nothing glides.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The first item is at the right.",
    },
  ],
};
