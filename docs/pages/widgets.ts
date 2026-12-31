import type { Page } from "./kit/page.ts";
import { widget } from "./kit/widget.ts";

const row = (name: string, share: number, value: string) =>
  `<li><span>${name}</span><meter class="meter meter-sm" value="${String(share)}" aria-label="${name}"></meter><b>${value}</b></li>`;
const sales = {
  name: "number",
  body: (rows: string) => `<h3 class="widget-title">Visitors</h3>
<p class="widget-value">8,214</p>
<p class="widget-note">640 more than yesterday</p>
<ul class="widget-detail widget-rows">
  ${rows}
</ul>`,
};
const rows = [
  row("Search", 0.5, "4,120"),
  row("Links", 0.28, "2,310"),
  row("Mail", 0.13, "1,090"),
  row("Others", 0.08, "694"),
];
const goal = {
  name: "goal",
  body: () => `<h3 class="widget-title">Monthly goal</h3>
<div class="widget-ring">
  <meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Monthly goal"></meter>
  <p class="widget-value">72%</p>
</div>`,
};
const agenda = {
  name: "agenda",
  body: () => `<h3 class="widget-title">Friday</h3>
<p class="widget-value">25</p>
<ul class="widget-detail widget-rows">
  <li><time>9:30</time> <span>Plan the week</span></li>
  <li><time>13:00</time> <span>Lunch with Omar</span></li>
</ul>`,
};
const message = {
  name: "number",
  body: () => `<h3 class="widget-title">Orders</h3>
<p class="widget-value">128</p>
<p class="widget-note">12 more than yesterday</p>
<p class="widget-note widget-stamp">Updated 2 hours ago</p>
<div class="widget-message" data-for="empty">No orders yet.</div>
<div class="widget-message" data-for="error">The orders can’t be shown right now.</div>`,
};
const states = [
  `data-state="loading" aria-busy="true"`,
  `data-state="empty"`,
  `data-state="error"`,
  `data-state="old"`,
];
const small = (attributes: string) =>
  `<article class="card widget widget-s widget-number" data-surface="bar" ${attributes}>…</article>`;

export const page: Page = {
  since: "0.10.0",
  title: "Widgets",
  route: "/docs/widgets/",
  source: "docs/widgets/README.md",
  lead: "Small tiles that show one thing at a glance, for dashboards and web apps.",
  tile: { also: "dashboard home screen tiles admin", html: widget(goal, {}), size: "small" },
  sheets: ["widgets/number", "widgets/goal", "widgets/agenda", "meter"],
  samples: [
    {
      title: "Basic",
      note: "A card, the parent widget, and the widget itself. data-surface makes it real glass in the Glass style.",
      code: `<article class="card [[widget widget-s widget-goal]]" data-surface="bar">
  <div class="widget-body">…</div>
</article>`,
      live: [widget(goal, {}), widget(agenda, { size: "m" }), widget(sales, { rows })].join("\n"),
    },
    {
      title: "Load it",
      note: "Load the parent once, and one file for each widget you use.",
      codeOnly: true,
      code: "npm install [[@abgin/abgin]]",
      next: [
        `@import "@abgin/abgin/css";
@import "@abgin/abgin/widgets/base.css";
@import "@abgin/abgin/widgets/goal.css";
@import "@abgin/abgin/widgets/analog-clock.css";`,
        `/* Only for widgets that live, such as a clock. Call it once, in the browser. */
import { start } from "@abgin/abgin/widgets";
import { analogClock } from "@abgin/abgin/widgets/analog-clock";

start(analogClock);`,
      ],
    },
    {
      title: "Sizes",
      note: "Send the same content to every size. A widget measures its own room and shows as much as fits.",
      code: (["s", "m", "l"] as const)
        .map((size) => `<article class="card widget [[widget-${size}]] widget-number" data-surface="bar">…</article>`)
        .join("\n"),
      live: (["s", "m", "l"] as const).map((size) => widget(sales, { size, rows })).join("\n"),
    },
    {
      title: "A whole widget as a link",
      note: "Put the link in the title. Buttons in the widget keep their own press.",
      code: `<article class="card widget widget-s widget-goal" data-surface="bar">
  <div class="widget-body">
    <h3 class="widget-title">[[<a href="#goal">Monthly goal</a>]]</h3>
    …
  </div>
</article>`,
      live: [widget(goal, {}), widget(sales, { size: "m", rows })]
        .map((html) => html.replace(/(<h3 class="widget-title">)(.*)(<\/h3>)/, '$1<a href="#goal">$2</a>$3'))
        .join("\n"),
    },
    {
      title: "Colors",
      note: "One color is enough. It makes a small theme for everything inside, and the words always read.",
      code: [
        ["", "60% 0.2 20"],
        [" [[widget-sweep]]", "55% 0.19 265"],
        [" [[widget-glow]]", "58% 0.17 160"],
      ]
        .map(
          ([look = "", color = ""]) => `<article class="card widget widget-s${look} widget-goal" data-surface="bar"
  [[data-theme="tint" style="--ab-widget-color: oklch(${color})"]]>…</article>`,
        )
        .join("\n"),
      live: [
        ["", "60% 0.2 20"],
        [" widget-sweep", "55% 0.19 265"],
        [" widget-glow", "58% 0.17 160"],
      ]
        .map(([look = "", color = ""]) =>
          widget(goal, { look, tint: ` data-theme="tint" style="--ab-widget-color: oklch(${color})"` }),
        )
        .join("\n"),
    },
    {
      title: "States",
      note: "Put the words for each state in the widget. It shows the right ones.",
      code: states.map((state) => small(`[[${state}]]`)).join("\n"),
      live: states.map((attributes) => widget({ ...message, attributes }, {})).join("\n"),
      next: [
        `<p class="widget-note widget-stamp">Updated 2 hours ago</p>
<div class="widget-message" data-for="empty">No orders yet.</div>
<div class="widget-message" data-for="error">The orders can’t be shown right now.</div>`,
      ],
    },
    {
      title: "Make your own",
      note: "The parent brings the frame, the sizes, the colors and the states.",
      codeOnly: true,
      code: `.widget-seconds .widget-value {
  font-size: 40cqmin;
}`,
      next: [
        `const seconds = {
  name: "seconds", // runs on .widget-seconds
  setup(element, { every }) {
    every("second", (date) => {
      element.querySelector(".widget-value").textContent = date.getSeconds();
    });
  },
};
start(seconds);`,
      ],
    },
  ],
  classes: [
    ["Size", "widget-s widget-m widget-l"],
    ["Color", "widget-sweep widget-glow"],
    ["Parts", "widget-body widget-title widget-value widget-note widget-detail widget-rows widget-art"],
    ["Only with room", "widget-from-m widget-from-l"],
    ["States", "widget-message widget-stamp"],
  ],
  rows: [
    {
      title: "What each size shows",
      points: [
        "widget-from-m shows from 17rem wide, and widget-from-l from 17rem wide and high.",
        "widget-detail is more about the value. Small hides it, medium puts it beside the value, large below it.",
        "widget-rows shows whole rows only, as many as fit. Put the most important first.",
        "Without a size class, a widget fills the place you give it.",
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-widget-color", 'The one color, together with data-theme="tint"'],
        ["--ab-widget-turn", "How far the colors of widget-sweep are from the first, in degrees: 50, or -70"],
        ["--ab-widget-bg", "A gradient or a picture of your own behind the words"],
        ["--ab-widget-plate", "On a colored widget, the color behind a badge or initials"],
        ["--ab-widget-gloss", "Light and shade over the color"],
        ["--ab-widget-rim", "The edge"],
        ["--ab-widget-depth", "The shadow"],
        ["--ab-widget-well", "A sunken place inside, such as a dial"],
      ],
    },
    {
      title: "Colored widgets in a style",
      text: "In a style, a colored widget is made of its material, such as jelly or clay. Load the file of each style you use.",
      code: `@import "@abgin/abgin/styles/jelly.css";
@import "@abgin/abgin/widgets/materials/jelly.css";`,
    },
    {
      title: "Change its script",
      text: "Copy a widget with the part you change. The last one you give to start wins.",
      code: `start(analogClock, { ...analogClock, match: "#server-time", now: () => new Date(Date.now() + serverOffset) });`,
    },
  ],
};
