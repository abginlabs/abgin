import type { Page } from "./kit/page.ts";

const chips = (label: string, name: string, list: readonly (readonly [value: string, label: string])[]) =>
  `<fieldset class="chip-group"><legend>${label}</legend>${list
    .map(
      ([value, words]) =>
        `<label class="chip chip-sm"><input type="radio" name="${name}" value="${value}"${value ? "" : " checked"} />${words}</label>`,
    )
    .join("")}</fieldset>`;

/** A small app to walk through. Each sample has its own ids. */
const app = (id: string) => `<div class="stack" style="inline-size: 100%">
  <div style="display: flex; gap: 0.75rem; align-items: center">
    <input class="input" type="search" id="${id}-search" placeholder="Find a piece" aria-label="Find a piece" style="flex: 1; min-inline-size: 0" />
    <button type="button" class="btn btn-primary btn-circle" id="${id}-new" aria-label="Add a piece"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
  </div>
  <div class="card" id="${id}-kiln">
    <div class="card-body">
      <h3 class="card-title">The kiln now</h3>
      <p>1,040 °C. Two more hours, then it cools until the morning.</p>
    </div>
  </div>
</div>`;
const go = (id: string, words = "Show me around") =>
  `<div><button type="button" class="btn btn-primary" data-tour-start="${id}">${words}</button></div>`;

const search = (id: string) => `  <div data-tour-for="#${id}-search">
    <h3>Find any piece</h3>
    <p>Type a name, a glaze or a shelf.</p>
  </div>`;
const kiln = (id: string, more = "") => `  <div data-tour-for="#${id}-kiln"${more}>
    <h3>See how hot it is</h3>
    <p>And when it is safe to open.</p>
  </div>`;
const add = (id: string, more = "") => `  <div data-tour-for="#${id}-new"${more}>
    <h3>Now you: add a piece</h3>
    <p>Press the round button. The tour goes on by itself.</p>
  </div>`;
const box = (id: string, steps: readonly string[], names = "", more = "") =>
  `<div class="tour${names && ` ${names}`}" popover="manual" id="${id}"${more}>\n${steps.join("\n")}\n</div>`;
const live = (id: string, steps: readonly string[], names = "", more = "") =>
  `${app(id)}\n${go(id)}\n${box(id, steps, names, more)}`;

export const page: Page = {
  since: "0.7.0",
  title: "Tour",
  lead: "A guide that lights up one part of the page after another, and says what it is for.",
  tile: {
    also: "onboarding walkthrough spotlight coach marks product tour guide intro highlight",
    html: `<span class="btn btn-primary btn-circle" style="box-shadow: 0 0 0 6px var(--ab-color-base-100), 0 0 0 8px var(--ab-color-primary)"></span>`,
  },
  sheets: ["tour", "chip", "stack"],
  samples: [
    {
      title: "Try it",
      note: "Each choice starts the tour. The arrow keys move it, and Escape ends it.",
      wide: true,
      code: `<button data-tour-start="welcome">Show me around</button>

<div class="[[tour]]" popover="manual" id="welcome">
  <div [[data-tour-for="#search"]]>
    <h3>Find any piece</h3>
    <p>Type a name, a glaze or a shelf.</p>
  </div>
  <div data-tour-for="#kiln">…</div>
  <div data-tour-for="#new" data-tour-next="click">…</div>
</div>`,
      live: `<form class="stack" id="tour-settings">
  ${chips("How the light travels", "travel", [
    ["", "Glide"],
    ["tour-liquid", "Liquid"],
    ["tour-iris", "Iris"],
    ["tour-comet", "Comet"],
    ["tour-fade", "Fade"],
  ])}
  ${chips("The rest of the page", "around", [
    ["", "Dark"],
    ["tour-blur", "Blurred"],
    ["tour-gray", "Gray"],
    ["tour-clear", "Only the ring"],
  ])}
  ${chips("How far people are", "count", [
    ["", "1 of 3"],
    ["tour-dots", "Dots"],
    ["tour-line", "A line"],
  ])}
</form>
${live("tour-try", [search("tour-try"), kiln("tour-try"), add("tour-try", ` data-tour-next="click"`)])}`,
    },
    {
      title: "Let people do it",
      note: "The step goes on when they press the part. `input` and `change` work for a field.",
      wide: true,
      code: box("welcome", [add("welcome", ` [[data-tour-next="click"]]`)]).replaceAll("welcome-", ""),
      live: live("tour-do", [search("tour-do"), add("tour-do", ` data-tour-next="click"`)]),
    },
    {
      title: "Say hello first",
      note: "A step without a part stands in the middle of the page.",
      wide: true,
      code: `<div class="tour" popover="manual" id="welcome">
  [[<div>]]
    <h3>Welcome to the pottery</h3>
    <p>Three things to know, in half a minute.</p>
  </div>
  <div data-tour-for="#search">…</div>
</div>`,
      live: live("tour-hello", [
        `  <div>
    <h3>Welcome to the pottery</h3>
    <p>Two things to know, in half a minute.</p>
  </div>`,
        search("tour-hello"),
        kiln("tour-hello"),
      ]),
    },
    {
      title: "Where the card stands",
      note: "Say the side, then where it lines up. Without room it takes another side, and on a phone the edge of the screen.",
      wide: true,
      code: `<div data-tour-for="#kiln" [[data-placement="block-start center"]]>…</div>`,
      live: live("tour-place", [
        kiln("tour-place", ` data-placement="block-start center"`),
        kiln("tour-place", ` data-placement="block-end end"`),
      ]),
    },
    {
      title: "Your colors and words",
      wide: true,
      code: `<div class="tour tour-blur" popover="manual" id="welcome"
  style="[[--ab-tour-color]]: var(--ab-color-accent)"
  [[data-label-next]]="Go on" [[data-label-done]]="Got it" [[data-label-count]]="{step} / {total}">
  …
</div>`,
      live: live(
        "tour-words",
        [search("tour-words"), kiln("tour-words")],
        "tour-blur",
        ` style="--ab-tour-color: var(--ab-color-accent)" data-label-next="Go on" data-label-done="Got it" data-label-count="{step} / {total}"`,
      ),
    },
    {
      title: "From a list, without HTML",
      note: "For steps that come from a file or a server.",
      codeOnly: true,
      code: `import { startTour } from "@abgin/ui/tour";

[[startTour]]([
  { for: "#search", title: "Find any piece", text: "Type a name or a shelf." },
  { for: "#new", title: "Add a piece", next: "click" },
], "tour-liquid tour-blur");`,
    },
    {
      title: "Start it for new visitors",
      note: "It starts once by itself. The browser remembers who has seen it, by the `id`.",
      codeOnly: true,
      code: `<div class="tour" popover="manual" id="welcome" [[data-tour-auto]]>…</div>`,
    },
    {
      title: "Over several pages",
      note: "Put the same tour in both pages. It opens the next one and goes on there.",
      codeOnly: true,
      code: `<div class="tour" popover="manual" id="welcome">
  <div [[data-tour-page="/pieces"]] data-tour-for="#search">…</div>
  <div [[data-tour-page="/orders"]] data-tour-for="#first-order">…</div>
</div>`,
    },
    {
      title: "Know how far people come",
      codeOnly: true,
      code: `document.addEventListener("[[abgin:tour]]", (event) => {
  const { step, total, open, done } = event.detail;
  if (!open) console.log(done ? "Seen to the end" : \`Left at step \${step}\`);
});`,
    },
  ],
  classes: [
    ["How the light travels", "tour-liquid tour-iris tour-comet tour-fade"],
    ["The rest of the page", "tour-blur tour-gray tour-clear"],
    ["How far people are", "tour-dots tour-line"],
    ["Made by the script", "tour-light tour-shade tour-ring tour-foot tour-count tour-close"],
  ],
  rows: [
    {
      title: "A tour people finish",
      points: [
        "Three or four steps. Most people leave a tour of seven.",
        "Let people start it, with a button or from a list of first steps.",
        "Say what a part does for them, in one or two short sentences.",
        "Let them do one real thing instead of reading about it.",
      ],
    },
    {
      title: "For one step",
      settings: [
        ["data-tour-for", "The part, as a selector such as `#search`"],
        ["data-tour-next", "Goes on when this happens on the part: `click`, `input`, `change`"],
        ["data-tour-free", "People may use the part while it is lit"],
        ["data-tour-page", "The page this step is on"],
        ["data-tour-wait", "How long to wait for a part that isn’t there yet, in milliseconds. `2000` is the default"],
        ["data-tour-air", "The room between the part and the light, in pixels. `8` is the default"],
        ["data-placement", "Where the card stands, such as `inline-end center`"],
      ],
    },
    {
      title: "For the tour",
      settings: [
        ["data-tour-start", "On a button: the `id` of the tour it starts"],
        ["data-tour-auto", "Starts by itself, once for each visitor"],
        [
          "data-label-next",
          "The word on the button. The others are `data-label-back`, `data-label-done` and `data-label-end`",
        ],
        ["data-label-count", "How far people are, `{step} of {total}`"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-tour-color", "The ring, the light around it and the dots"],
        ["--ab-tour-shade", "The color over the rest of the page"],
        ["--ab-tour-filter", "What happens to the rest of the page, such as `blur(4px)`"],
        ["--ab-tour-max-size", "How wide the card may be"],
      ],
    },
    {
      title: "When a part moves or is missing",
      points: [
        "The light stays on a part that moves, grows or scrolls.",
        "A part that comes later is waited for, two seconds long.",
        "A part that never comes is skipped, so nobody gets stuck.",
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds it. To start it yourself:",
      code: `import { tourStart, tourEnd } from "@abgin/ui/tour";

tourStart(document.querySelector("#welcome"));`,
    },
    {
      title: "Accessibility",
      points: [
        "The focus goes into the card, and back to the button at the end.",
        "A screen reader reads each new step.",
        "The arrow keys go on and back, and Escape ends the tour.",
        "With less motion the light fades from part to part.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The card, the line and the arrow keys turn around.",
    },
  ],
};
