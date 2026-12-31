import type { Page } from "./kit/page.ts";
import { widget } from "./kit/widget.ts";

const weather = {
  name: "weather",
  body: () => `<h3 class="widget-title">Tehran</h3>
<p class="widget-value">21°</p>
<p class="widget-note">Sunny, 13° to 24°</p>`,
};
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
const tint = (color: string) => ` data-theme="tint" style="--ab-widget-color: oklch(${color})"`;

/** A stack as people write it. */
const stack = (id: string, name: string, size: string, widgets: readonly string[]) =>
  `<section class="carousel [[widget-stack]] widget-${size}" aria-roledescription="carousel" aria-label="${name}">
  <div class="carousel-track" tabindex="0">
${widgets
  .map(
    (
      html,
      index,
    ) => `    <div class="carousel-item" id="${id}-${index + 1}" role="group" aria-label="${index + 1} of ${widgets.length}">
      ${html.replace(/\n(?=.)/g, "\n      ")}
    </div>`,
  )
  .join("\n")}
  </div>
  <nav class="page-control" aria-label="${name}">
${widgets.map((_, index) => `    <a class="page-control-dot" href="#${id}-${index + 1}" aria-label="${index + 1} of ${widgets.length}"${index ? "" : ' aria-current="true"'}></a>`).join("\n")}
  </nav>
</section>`;
const short = (name: string) => `<article class="card widget widget-${name}" data-surface="bar">…</article>`;
const plain = (code: string) => code.replaceAll("[[", "").replaceAll("]]", "");

const day = (size: "s" | "m") => [
  widget(goal, { size }),
  widget(agenda, { size, tint: tint("60% 0.2 20") }),
  widget(weather, { size, tint: tint("55% 0.15 245"), look: " widget-glow" }),
];

export const page: Page = {
  since: "0.10.0",
  title: "Stacks",
  route: "/docs/widgets/stack/",
  source: "docs/widgets/stack.md",
  lead: "Several widgets in the place of one. The next one slides over the one before.",
  tile: { also: "swipe smart stack carousel", html: plain(stack("tile", "The day", "s", day("s"))), size: "small" },
  sheets: ["widgets/stack", "widgets/goal", "widgets/agenda", "widgets/weather", "carousel", "page-control", "meter"],
  samples: [
    {
      title: "Basic",
      note: "Swipe it, pull it with the mouse, or press a dot. The size stands on the stack.",
      code: stack("day", "The day", "m", ["goal", "agenda", "weather"].map(short)),
      live: plain(stack("day", "The day", "m", day("m"))),
    },
    {
      title: "Small",
      code: stack("small", "The day", "s", ["goal", "agenda", "weather"].map(short)),
      live: plain(stack("small", "The day", "s", day("s"))),
    },
    {
      title: "Load it",
      note: "A stack is made of the carousel and the page control.",
      codeOnly: true,
      code: `@import "@abgin/abgin/css/components/carousel.css";
@import "@abgin/abgin/css/components/page-control.css";
@import "@abgin/abgin/widgets/stack.css";`,
      next: [
        `/* The page control lights the dot, and stack lets a mouse pull the widgets. */
import { pageControl } from "@abgin/abgin";
import { start } from "@abgin/abgin/widgets";
import { stack } from "@abgin/abgin/widgets/stack";

for (const dots of document.querySelectorAll(".page-control")) pageControl.mount(dots);
start(stack);`,
      ],
    },
  ],
  classes: [
    ["Size", "widget-s widget-m widget-l"],
    ["Parts", "widget-stack"],
  ],
  rows: [
    {
      title: "What belongs in it",
      points: [
        "Three or four widgets that belong together, the most important one first. Many people never swipe.",
        "The dots lie in the space under the stack. Leave at least 1rem there.",
        "A widget in it can be a link. A pull never presses it.",
      ],
    },
    {
      title: "Customize",
      settings: [["--ab-stack-room", "How far a shadow may reach at the sides, no larger than the margin of the page"]],
    },
    {
      title: "Accessibility",
      points: [
        "Name the stack, and tell the place of each widget, such as “2 of 3”.",
        "The arrow keys move it once it has the focus, and the dots are links.",
        "Nothing moves by itself. With less motion, the widgets move side by side.",
      ],
    },
    { title: "Right-to-left", text: "The stack starts at the right, and the next widget comes from the left." },
  ],
};
