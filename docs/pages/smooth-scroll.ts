import type { Page } from "./kit/page.ts";

const card = (title: string, text: string) => `  <div class="card">
    <div class="card-body">
      <h3 class="card-title">${title}</h3>
      <p>${text}</p>
    </div>
  </div>`;

/** A box to scroll, as a small page: one card below the other. */
const box = (settings: string, name: string, cards: readonly string[]) =>
  `<div ${settings} tabindex="0" role="region" aria-label="${name}" style="block-size: 19rem; overflow-y: auto; display: grid; gap: var(--ab-gap-group); padding: var(--ab-gap-related); scroll-padding-block: var(--ab-gap-related); border-radius: var(--ab-radius-box)">
${cards.join("\n")}
</div>`;

const days = [
  card("Monday", "The boat leaves at nine. There is tea on deck, and the island comes into view before noon."),
  card("Tuesday", "A walk to the lighthouse, three hours up and two hours down. Take water with you."),
  card("Wednesday", "Nothing at all. The beach is five minutes from the house."),
  card("Thursday", "The market opens at seven. Buy figs, they don’t last until the weekend."),
  card("Friday", "Dinner with the neighbors. They bring the fish, we bring the bread."),
  card("Saturday", "Rain, says the forecast. The library has a stove and a cat."),
  card("Sunday", "The boat leaves at four. Sit at the back for the last look."),
];

/** A part about as tall as the box, with an id to stop at. */
const part = (id: string, title: string, text: string, picture: string) => `  <section id="${id}" class="card">
    <img class="card-media" src="/${id}.jpg" alt="${picture}" style="block-size: 11rem; object-fit: cover" />
    <div class="card-body">
      <h3 class="card-title">${title}</h3>
      <p>${text}</p>
    </div>
  </section>`;

const stops = ["glide", "brake", "float", "spring", "magnet"] as const;

export const page: Page = {
  since: "0.7.0",
  title: "Smooth scroll",
  route: "/docs/styling/smooth-scroll/",
  source: "docs/SMOOTH_SCROLL.md",
  lead: "Makes one movement of the jumps of a mouse wheel, and lets you choose how it stops. For a page that tells a story.",
  sheets: ["card", "segmented"],
  samples: [
    {
      title: "Basic",
      note: "One attribute on your page. Turn the wheel of your mouse over the cards: each style stops in its own way.",
      wide: true,
      code: `<html [[data-smooth-scroll]]>`,
      live: box("data-smooth-scroll", "A week on the island", days),
    },
    {
      title: "Choose how it stops",
      note: "Choose one, and the cards show it.",
      wide: true,
      code: `<html data-smooth-scroll="[[glide]]">
<html data-smooth-scroll="[[brake]]">
<html data-smooth-scroll="[[float]]">
<html data-smooth-scroll="[[spring]]">`,
      live: `<fieldset class="segmented" id="stops" aria-label="How it stops">
${stops
  .slice(0, 4)
  .map(
    (stop, i) =>
      `  <label class="segmented-item"><input type="radio" name="stop" value="${stop}"${i ? "" : " checked"} />${stop.charAt(0).toUpperCase() + stop.slice(1)}</label>`,
  )
  .join("\n")}
</fieldset>
${box('id="week" data-smooth-scroll="glide"', "The same week, with a stop you choose", days)}`,
    },
    {
      title: "Speed and length",
      note: "How far a step of the wheel goes, and how many seconds pass until the page rests.",
      codeOnly: true,
      code: `<html data-smooth-scroll="float" [[data-scroll-speed="1.5"]] [[data-scroll-length="1.2"]]>`,
    },
    {
      title: "Stop at your parts",
      note: "Name their ids. When your hand rests, the page goes on to the next one if it is near, and one step leaves it again.",
      wide: true,
      code: `<html data-smooth-scroll="[[magnet]]" [[data-scroll-rest="tulips lake magnolia"]]>
  <section id="tulips">…</section>
  <section id="lake">…</section>
  <section id="magnolia">…</section>
</html>`,
      live: box('id="walk" data-smooth-scroll="magnet" data-scroll-rest="tulips lake magnolia"', "A walk in April", [
        part(
          "tulips",
          "The tulips",
          "Open since Monday. Come before ten, while the dew is on them.",
          "Pink and orange tulips from close by",
        ),
        part(
          "lake",
          "The lake",
          "Go after dark, when the lights of the town lie on the water.",
          "A lake at night with a snowy mountain behind it",
        ),
        part(
          "magnolia",
          "The magnolia",
          "It blooms for nine days, and nobody knows which nine.",
          "A magnolia in bloom under a blue sky",
        ),
      ]),
    },
    {
      title: "Go to a part",
      note: "A link moves there by itself, with every stop. A script does it with one call. These buttons move the walk above.",
      wide: true,
      code: `<a class="btn" [[href="#lake"]]>The lake</a>`,
      next: [
        `import { [[smoothScrollTo]] } from "@abgin/ui/smooth-scroll";

[[smoothScrollTo("lake")]];`,
      ],
      live: `<div class="docs-row" id="ways">
  <button class="btn" value="tulips">Tulips</button>
  <button class="btn" value="lake">Lake</button>
  <button class="btn" value="magnolia">Magnolia</button>
</div>`,
    },
    {
      title: "Room for a bar",
      note: "A bar that stays at the top would cover the headline you go to.",
      codeOnly: true,
      code: `html {
  [[scroll-padding-top]]: 5rem;
}`,
    },
    {
      title: "Leave a part out",
      codeOnly: true,
      code: `<div [[data-smooth-scroll="off"]]>…</div>`,
    },
  ],
  settings: [
    ["data-smooth-scroll", "`glide`, `brake`, `float`, `spring` or `magnet`. Empty is the style’s own, `off` is none."],
    ["data-scroll-speed", "How far a step of the wheel goes. Starts at 1, and 2 is twice as far."],
    ["data-scroll-length", "The seconds until the page rests. Each stop has its own, from 0.55 to 2."],
    [
      "data-scroll-threshold",
      "A first step smaller than this is a touchpad and stays with the browser. Starts at 30 px.",
    ],
    [
      "data-scroll-rest",
      "The ids of the parts the magnet rests at. It works on the parts themselves too, without a value.",
    ],
  ],
  rows: [
    {
      title: "Which stop to choose",
      points: [
        "Take glide when you don’t know. It suits nearly every page.",
        "Take brake for a page people use often.",
        "Take float for large pictures and few words.",
        "Take spring for something playful.",
        "Take magnet when each part fills the screen.",
      ],
    },
    {
      title: "What stays with the browser",
      points: [
        "Fingers and touchpads. They are smooth already.",
        "The keyboard, the scrollbar and finding a word in the page.",
        "A list or a map inside the page scrolls by itself.",
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds the attribute. To mount it yourself:",
      code: `import { smoothScroll } from "@abgin/ui/smooth-scroll";

smoothScroll.mount(document.documentElement);`,
    },
    {
      title: "Accessibility",
      points: [
        "People who ask their system for less motion get the scroll they know.",
        "Leave it out of admin panels and long tables. People want to arrive there at once.",
        "Keep the speed near 1. People know how far a step of their wheel goes.",
      ],
    },
  ],
};
