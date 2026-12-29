import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.0",
  title: "Taste",
  route: "/docs/taste/",
  source: "packages/taste/README.md",
  lead: "One line dresses your whole app for a day or a season, and one setting takes it off again.",
  samples: [
    {
      title: "Basic",
      note: "Your HTML stays as it is. This is Nowruz, the first day of spring.",
      wide: true,
      code: `import "[[@abgin/taste/nowruz]]";`,
      live: `<img src="/nowruz.jpg" alt="The page of a small hotel. Grass grows on its cards, a branch in blossom hangs under its navbar, and a tree stands in a garden below the headline." style="inline-size: 100%; block-size: auto; border-radius: var(--ab-radius-box)" />`,
    },
    {
      title: "Winter",
      note: "Snow, a robin and a string of lights. A page wears one taste at a time.",
      wide: true,
      code: `import "[[@abgin/taste/winter]]";`,
      live: `<img src="/winter.jpg" alt="The same page in winter. Snow lies on its cards, lights hang under its navbar, and a snowman stands in a small village below the headline." style="inline-size: 100%; block-size: auto; border-radius: var(--ab-radius-box)" />`,
    },
    {
      title: "A flavor",
      note: "Orange pours fresh juice over your cards and lets slices fall. The list of all tastes is below.",
      codeOnly: true,
      code: `import "[[@abgin/taste/orange]]";`,
    },
    {
      title: "Load it",
      codeOnly: true,
      code: "npm install @abgin/css @abgin/core @abgin/taste",
    },
    {
      title: "Turn it off",
      note: "Everything, or only the part you don’t want. `null` turns it on again.",
      codeOnly: true,
      code: `import { configure } from "@abgin/core/config";

configure({ [[taste: "off"]] });
configure({ [[tasteTemplate: "off"]] }); // Keeps your own colors and corners.
configure({ [[tasteEffect: "off"]] }); // Nothing falls.`,
    },
    {
      title: "Leave a part plain",
      codeOnly: true,
      code: `<section [[data-taste="off"]]>
  <h2>Pay your invoice</h2>
</section>`,
    },
    {
      title: "Keep your colors in a part",
      note: "Name the theme of that part, and the template passes it by.",
      codeOnly: true,
      code: `<section data-taste="off" [[data-taste-template="off"]] [[data-theme="light"]]>
  <h2>Pay your invoice</h2>
</section>`,
    },
    {
      title: "Let your visitors decide",
      note: "It works on a button too. Their device remembers what they chose.",
      codeOnly: true,
      code: `<label class="field-inline">
  <input class="toggle" type="checkbox" role="switch" [[data-taste-switch]] checked />
  <span class="field-label">Decorations of the season</span>
</label>`,
    },
    {
      title: "Only an effect",
      note: "It falls behind your cards for five seconds, once in a visit. Next to a set it takes the place of its own.",
      codeOnly: true,
      code: `import "@abgin/taste/[[snow]]"; // Or rain, stars, petals.`,
    },
    {
      title: "Let it fall again",
      codeOnly: true,
      code: `import nowruz from "@abgin/taste/nowruz";

nowruz.[[play]]();`,
    },
    {
      title: "From the first frame",
      note: "The script arrives after your page. With its stylesheet and this attribute, the colors are there at once.",
      codeOnly: true,
      code: `@import "@abgin/css";
@import "[[@abgin/taste/nowruz.css]]";`,
      next: [
        `<html [[data-theme-over="nowruz"]]>`,
        `<script>
  // In the head, so that who turned it off never sees it.
  try {
    const choice = localStorage.getItem("[[abgin-taste]]");
    if (choice === "off") document.documentElement.dataset.taste = choice;
  } catch {}
</script>`,
      ],
    },
  ],
  settings: [
    ["data-taste", "`off` on `<html>` takes everything off, on any other element only its pictures."],
    [
      "data-taste-template",
      "`off` keeps your own theme. The pictures stay. It works on a part of the page too, next to its `data-theme`.",
    ],
    ["data-taste-effect", "`off` lets nothing fall."],
    ["data-taste-switch", "On a button or a checkbox: your visitors turn the taste off and on."],
    ["data-theme-over", "The template that lies over your theme. The script writes it."],
  ],
  rows: [
    {
      title: "All tastes",
      settings: [
        ["nowruz", "The first day of spring: grass, a goldfish, red apples and falling blossom."],
        ["winter", "Snow on every card, a robin, a string of lights and a village in the snow."],
        ["valentine", "Lace with hearts on a ribbon, two lovebirds, a letter, and a tree of hearts."],
        ["midsummer", "A wreath of meadow flowers, a hedgehog with a crown, strawberries, and fireflies at night."],
        ["halloween", "Green slime over the cards, a black cat in a hat, lanterns, and bats that fly past."],
        ["yalda", "The longest night: a woven cloth with tassels, pomegranates, candles, and a table under the moon."],
        ["orange", "Fresh juice over the cards, a twig with fruit, and a table full of oranges."],
      ],
    },
    {
      title: "Where the pictures go",
      settings: [
        [
          "Card",
          "Grass, snow, lace, leaves, cloth, slime or juice along its top edge. With an error or a warning in it, the card stays plain.",
        ],
        ["Tile, stat, countdown, tab bar, footer", "The same, smaller."],
        ["The first card with a main button", "A figure on its edge, such as a goldfish, and a picture on the button."],
        ["Navbar and app bar", "A garland below it, such as a branch in blossom or a string of lights."],
        ["Hero", "A scene, such as a garden, as large as your words leave room for."],
        ["Empty state", "A picture in place of the icon."],
        ["Range and toggle", "A handle, such as an apple or a snowflake."],
        ["Timeline, rating, page control", "Blossoms, snowflakes or hearts in place of dots and stars."],
        ["Spinner, refresh", "A picture that turns."],
        ["Toast that says something worked", "A handful of what falls, once."],
      ],
    },
    {
      title: "What it never does",
      points: [
        "Cover a word, a number or a field.",
        "Dress an error, a warning or a button that deletes.",
        "Move your page. Only an empty state grows, for its picture.",
        "Take a click.",
      ],
    },
    {
      title: "Your theme",
      text: "The template lies over your theme, and `data-theme` stays as you wrote it. Your light and dark switch works as before, and your own colors are back the moment the template is off.",
    },
    {
      title: "Take it off for good",
      code: `import nowruz from "@abgin/taste/nowruz";

nowruz.remove();`,
    },
    {
      title: "Know when a visitor turns it off",
      code: `document.addEventListener("abgin:taste", ({ detail }) => {
  console.log(detail.on);
});`,
    },
    {
      title: "Accessibility",
      points: [
        "Screen readers don’t hear of the pictures.",
        "With reduced motion, the pictures stay and nothing falls.",
        "Print and high contrast show none of it.",
        "A button with the switch gets `aria-pressed`.",
      ],
    },
  ],
};
