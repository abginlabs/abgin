import type { Page } from "./kit/page.ts";

const chips = (label: string, name: string, list: readonly (readonly [value: string, label: string])[], on = "") =>
  `<fieldset class="chip-group"><legend>${label}</legend>${list
    .map(
      ([value, words]) =>
        `<label class="chip chip-sm"><input type="radio" name="${name}" value="${value}"${value === on ? " checked" : ""} />${words}</label>`,
    )
    .join("")}</fieldset>`;

const days = [
  ["Monday", "The boat leaves at nine. There is tea on deck, and the island comes into view before noon."],
  ["Tuesday", "A walk to the lighthouse, three hours up and two hours down. Take water with you."],
  ["Wednesday", "Nothing at all. The beach is five minutes from the house."],
  ["Thursday", "The market opens at seven. Buy figs, they don’t last until the weekend."],
  ["Friday", "Dinner with the neighbors. They bring the fish, we bring the bread."],
  ["Saturday", "Rain, says the forecast. The library has a stove and a cat."],
  ["Sunday", "The boat leaves at four. Sit at the back for the last look."],
] as const;

/** A box to scroll, as a small page, with the button in its corner. */
const box = (id: string, button: string, height = 18) =>
  `<div id="${id}" tabindex="0" role="region" aria-label="A week on the island" style="block-size: ${String(height)}rem; overflow-y: auto; padding-inline: var(--ab-gap-group); border: var(--ab-border-width) solid var(--ab-color-base-300); border-radius: var(--ab-radius-box)">
${days.map(([day, text]) => `  <h3 id="${id}-${day.toLowerCase()}">${day}</h3>\n  <p style="margin-block-end: var(--ab-gap-section)">${text}</p>`).join("\n")}
  ${button}
</div>`;

const link = (classes = "btn-circle btn-xl", inner = "{{arrow-up}}") =>
  `<a class="btn ${classes}" href="#top" aria-label="Back to top">${inner}</a>`;

/** What people write for a page, and the same button in a box, so it can be tried here. */
const sample = (id: string, names: string, inner = link()) => ({
  wide: true,
  code: `<div class="${names}">
  ${inner}
</div>`,
  live: box(
    id,
    `<div class="to-top to-top-inside ${names.replaceAll(/\[\[|\]\]/g, "").replace(/^to-top ?/, "")}">${inner.replaceAll(/\[\[|\]\]/g, "")}</div>`,
  ),
});

export const page: Page = {
  since: "next",
  title: "Back to top",
  lead: "A small button that brings people back to the top of a long page, and shows how far they have read.",
  tile: {
    also: "scroll to top scroll progress reading progress percent ring go up",
    html: `<a class="btn btn-circle btn-xl" href="#top">{{arrow-up}}</a>`,
  },
  sheets: ["to-top", "chip", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Scroll the week. A new motion plays once when you choose it.",
      wide: true,
      code: `<div class="[[to-top to-top-ring]]">
  <a class="btn btn-circle btn-xl" href="[[#top]]" aria-label="Back to top">{{arrow-up}}</a>
</div>`,
      live: `<form class="stack" id="to-top-settings">
  ${chips("How it comes and goes", "motion", [
    ["", "Rise"],
    ["to-top-pop", "Pop"],
    ["to-top-roll", "Roll"],
    ["to-top-flip", "Flip"],
    ["to-top-drop", "Drop"],
    ["to-top-launch", "Launch"],
  ])}
  ${chips(
    "What it shows",
    "shows",
    [
      ["", "The arrow"],
      ["to-top-ring", "A ring"],
      ["to-top-number", "The percent"],
      ["to-top-level", "A level"],
    ],
    "to-top-ring",
  )}
  ${chips("Where it stands", "place", [
    ["", "End"],
    ["to-top-center", "Center"],
    ["to-top-start", "Start"],
  ])}
  ${chips(
    "Where it goes",
    "goes",
    [
      ["top", "The top"],
      ["wednesday", "Wednesday"],
    ],
    "top",
  )}
  ${chips("Color", "color", [
    ["", "Plain"],
    ["btn-primary", "Primary"],
    ["btn-neutral", "Neutral"],
  ])}
  <div class="stack stack-horizontal">
    <label class="stack stack-horizontal"><input class="toggle toggle-sm" type="checkbox" role="switch" name="up" />Only on the way up</label>
    <label class="stack stack-horizontal"><input class="toggle toggle-sm" type="checkbox" role="switch" name="words" />With words</label>
  </div>
</form>
${box("to-top-try", `<div class="to-top to-top-inside to-top-ring">${link()}</div>`, 24)}`,
    },
    {
      title: "Basic",
      note: "It shows after one screen, and rises. Put it anywhere in your page.",
      ...sample("simple", "[[to-top]]"),
    },
    {
      title: "How far you are",
      note: "A ring, the percent, or a level that fills the button.",
      wide: true,
      code: `<div class="to-top [[to-top-ring]]">…</div>
<div class="to-top [[to-top-number]]">…</div>
<div class="to-top [[to-top-level]]">…</div>`,
      live: box(
        "far",
        `<div class="to-top to-top-inside to-top-start to-top-ring">${link()}</div>
  <div class="to-top to-top-inside to-top-center to-top-number">${link()}</div>
  <div class="to-top to-top-inside to-top-level">${link()}</div>`,
      ),
    },
    {
      title: "With words",
      note: "Then it needs no `aria-label`.",
      ...sample(
        "words",
        "to-top to-top-ring",
        `<a class="btn [[btn-pill]] btn-lg" href="#top">{{arrow-up}}[[Back to top]]</a>`,
      ),
    },
    {
      title: "Go to a part",
      note: "The address says where. With [smooth scroll](/docs/styling/smooth-scroll/) on the page, it moves there with your stop.",
      codeOnly: true,
      code: `<div class="to-top">
  <a class="btn btn-circle btn-xl" [[href="#rooms"]] aria-label="Back to the rooms">{{arrow-up}}</a>
</div>`,
    },
    {
      title: "Choose when it shows",
      note: "After a distance, or when a part of your page is gone.",
      codeOnly: true,
      code: `<div class="to-top" style="[[--ab-to-top-after: 25rem]]">…</div>`,
      next: [`<section [[data-to-top-from]]>The large picture at the top</section>`],
    },
    {
      title: "Only on the way up",
      note: "It stays away while people read on, and comes when they turn back.",
      wide: true,
      code: `<div class="to-top" [[data-to-top="up"]]>
  ${link()}
</div>`,
      live: box("way-up", `<div class="to-top to-top-inside" data-to-top="up">${link()}</div>`),
    },
    {
      title: "The percent of one article",
      note: "Without the comments and the footer under it.",
      codeOnly: true,
      code: `<article class="[[to-top-read]]">…</article>
<section>Comments</section>

<div class="to-top to-top-number">…</div>`,
    },
    {
      title: "Inside a box",
      note: "The last thing in a box that scrolls. Its script moves the box alone, not the page around it.",
      wide: true,
      code: `<div style="overflow-y: auto; block-size: 18rem">
  …
  <div class="to-top [[to-top-inside]] to-top-ring to-top-pop">
    <a class="btn btn-circle" href="#top" aria-label="Back to the top of the list">{{arrow-up}}</a>
  </div>
</div>`,
      live: box(
        "inside",
        `<div class="to-top to-top-inside to-top-ring to-top-pop">${link("btn-circle").replace("Back to top", "Back to the top of the list")}</div>`,
      ),
    },
  ],
  classes: [
    ["How it comes and goes", "to-top-pop to-top-roll to-top-flip to-top-drop to-top-launch"],
    ["What it shows", "to-top-ring to-top-number to-top-level"],
    ["Where it stands", "to-top-center to-top-start to-top-inside"],
    ["What it measures", "to-top-read"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-to-top-after", "How far people scroll before it shows. One screen by itself"],
        ["--ab-to-top-color", "The color of the ring and the level"],
        ["--ab-to-top-ring", "How thick the ring is, and how far from the edge"],
        ["--ab-to-top-margin", "Its distance from the side"],
        ["--ab-to-top-bottom", "Its distance from the bottom"],
        ["--ab-to-top-shadow", "The shadow under it"],
      ],
    },
    {
      title: "Does your page need one?",
      points: [
        "Only a page longer than about four screens does.",
        "One is enough, in the corner at the end.",
        "It stands above a floating button in the same corner, and above a tab bar.",
      ],
    },
    {
      title: "When it shows",
      settings: [
        ["data-to-top", "`up` on the button’s box: only while people scroll back up"],
        ["data-to-top-from", "On one part of your page: the button comes when that part is gone"],
      ],
    },
    {
      title: "Its script",
      text: "It says when the button comes and goes. `autoInit` finds it. To mount it yourself:",
      code: `import { toTop } from "@abgin/ui/to-top";

toTop.mount(document.querySelector(".to-top"));`,
    },
    {
      title: "Older browsers",
      points: [
        "The percent needs no script. It shows in Chrome and Edge 115, Safari 26 and Firefox 159, and later ones.",
        "In an older browser the button comes and goes as well, only without the percent.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "It is a link, so it works with the keyboard. Without a script it is always there.",
        "Out of sight, the Tab key skips it too.",
        "After a press the next Tab starts at the top of the page.",
        "With less motion it only fades, and the page goes up at once.",
      ],
    },
    {
      title: "Right-to-left",
      text: "It stands in the other corner, and `to-top-roll` rolls in from there.",
    },
  ],
};
