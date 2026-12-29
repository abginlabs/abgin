// The widgets page (docs/widgets/README.md): every widget of @abgin/widgets in its sizes, colors and states, in any
// style, light or dark. The choices live in the address (?style=jelly&theme=dark). Development only.

import { start } from "@abgin/widgets";
import { calendar } from "@abgin/ui/calendar";
import { chart } from "@abgin/ui/chart";
import { countdown as countdownBehavior } from "@abgin/ui/countdown";
import { pageControl } from "@abgin/ui/page-control";
import { tooltip } from "@abgin/ui/tooltip";
import { DESIGNS, THEMES } from "./gallery-shared.ts";
import { CIRCLES, linked, stack, STRIPS, TINY_COLORS } from "./widget-extras.ts";
import { SCRIPTS } from "./widget-scripts.ts";
import { ownLook, specimen, WIDGETS, type Look, type WidgetName } from "./widget-specimens.ts";

interface Clock {
  readonly name: string;
  readonly zone: string;
  readonly classes?: string;
  readonly face?: string;
  readonly color?: string;
  readonly turn?: number;
  readonly attributes?: string;
  readonly more?: string;
}

function clock({ name, zone, classes = "widget-s", face, color, turn, attributes = "", more = "" }: Clock): string {
  const style = [color && `--ab-widget-color: ${color}`, turn && `--ab-widget-turn: ${String(turn)}`].filter(Boolean);
  return `<article class="card widget ${classes} widget-analog-clock" data-surface="bar" data-time-zone="${zone}"
    ${face ? `data-face="${face}"` : ""} ${color ? 'data-theme="tint"' : ""} style="${style.join("; ")}" ${attributes}>
    <div class="widget-body">
      <h3 class="widget-title">${name}</h3>
      <div class="widget-dial" role="img" aria-label="Clock">
        <i class="widget-hand widget-hand-hour"></i>
        <i class="widget-hand widget-hand-minute"></i>
        <i class="widget-hand widget-hand-second"></i>
      </div>
      <p class="widget-value widget-from-m"></p>
      <p class="widget-note widget-from-m"></p>
      ${more}
    </div>
  </article>`;
}

const SIZES = ["s", "m", "l"] as const;
/** The clock has a place of its own below: it is shown with all its faces. */
const NAMES = WIDGETS.filter((name) => name !== "analog-clock");
/** One widget in its three sizes. */
const sizes = (name: WidgetName, look: Omit<Look, "size"> = {}): string[] =>
  SIZES.map((size) => specimen(name, { size, ...look }));
/** The weather takes its color from the sky. */
const sky = (size: Look["size"], name: string): string =>
  specimen("weather", { size, gradient: "glow", attributes: `data-theme="tint" data-sky="${name}"` });

const BLOCKS: readonly (readonly [title: string, widgets: readonly string[]])[] = [
  ["In the page's own look", NAMES.flatMap((name) => sizes(name))],
  ["The same, in a color", NAMES.flatMap((name) => sizes(name, ownLook(name)))],
  ["The weather in the color of its sky", [sky("s", "rain"), sky("m", "night"), sky("l", "clear")]],
  [
    "Analog clock",
    [
      clock({ name: "Tehran", zone: "Asia/Tehran" }),
      clock({ name: "Berlin", zone: "Europe/Berlin", face: "dots" }),
      clock({ name: "Tokyo", zone: "Asia/Tokyo", classes: "widget-m", face: "numbers" }),
      clock({ name: "New York", zone: "America/New_York", classes: "widget-l", face: "roman" }),
      clock({
        name: "تهران",
        zone: "Asia/Tehran",
        classes: "widget-l",
        face: "numbers",
        attributes: 'lang="fa" dir="rtl"',
      }),
    ],
  ],
  [
    "Analog clock, in a color",
    [
      clock({ name: "Tehran", zone: "Asia/Tehran", color: "oklch(52% 0.18 262)" }),
      clock({
        name: "Berlin",
        zone: "Europe/Berlin",
        classes: "widget-s widget-sweep",
        face: "dots",
        color: "oklch(60% 0.2 20)",
      }),
      clock({
        name: "Tokyo",
        zone: "Asia/Tokyo",
        classes: "widget-m widget-glow",
        face: "numbers",
        color: "oklch(80% 0.13 160)",
        turn: -60,
      }),
      clock({
        name: "New York",
        zone: "America/New_York",
        classes: "widget-l widget-sweep",
        face: "roman",
        color: "oklch(48% 0.19 300)",
        turn: 70,
      }),
      clock({ name: "Sydney", zone: "Australia/Sydney", classes: "widget-l", color: "oklch(84% 0.14 85)" }),
    ],
  ],
  [
    "A whole widget as a link",
    [
      linked(specimen("trend", { size: "m" })),
      linked(specimen("story", { size: "s" })),
      linked(specimen("goal", { size: "s", ...ownLook("goal") })),
    ],
  ],
  [
    "Stacks",
    [
      stack("shop", "The shop", "m", [
        specimen("trend", { size: "m" }),
        specimen("number", { size: "m", ...ownLook("number") }),
        specimen("ranking", { size: "m" }),
      ]),
      stack("day", "The day", "s", [
        specimen("weather", { size: "s", ...ownLook("weather") }),
        specimen("agenda", { size: "s" }),
        specimen("goal", { size: "s", ...ownLook("goal") }),
      ]),
      stack("dir", "From right to left", "s", [
        specimen("goal", { size: "s" }),
        specimen("agenda", { size: "s", ...ownLook("agenda") }),
        specimen("weather", { size: "s" }),
      ]).replace("<section ", '<section dir="rtl" '),
    ],
  ],
  [
    "Tiny widgets",
    [
      ...[CIRCLES, STRIPS].flatMap((group) => [
        `<div class="w-tiny">${Object.values(group)
          .map((show) => show())
          .join("")}</div>`,
        `<div class="w-tiny">${Object.values(group)
          .map((show, i) => show({ color: TINY_COLORS[i % TINY_COLORS.length] }))
          .join("")}</div>`,
      ]),
    ],
  ],
  [
    "While it loads, and when something went wrong",
    [
      ...NAMES.map((name) => specimen(name, { size: "m", attributes: 'data-state="loading" aria-busy="true"' })),
      clock({
        name: "Loading",
        zone: "UTC",
        classes: "widget-m",
        attributes: 'data-state="loading" aria-busy="true"',
      }),
      clock({
        name: "Lisbon",
        zone: "Europe/Lisbon",
        classes: "widget-m",
        attributes: 'data-state="error"',
        more: '<div class="widget-message" data-for="error">The clock can’t be shown right now.</div>',
      }),
    ],
  ],
];

const root = document.documentElement;
const asked = new URLSearchParams(location.search);
const look = {
  style: DESIGNS.find(([name]) => name === asked.get("style"))?.[0] ?? "standard",
  theme: THEMES.find((name) => name === asked.get("theme")) ?? "light",
};

function dial(name: keyof typeof look, label: string, options: readonly (readonly [string, string])[]): string {
  const items = options.map(
    ([value, text]) =>
      `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === look[name] ? " checked" : ""} />${text}</label>`,
  );
  return `<fieldset class="segmented segmented-sm" aria-label="${label}">${items.join("")}</fieldset>`;
}

function show(): void {
  root.dataset["style"] = look.style;
  root.dataset["theme"] = look.theme;
  history.replaceState(null, "", `./widgets.html?${new URLSearchParams(look).toString()}`);
}

const dials = document.querySelector<HTMLElement>("#dials");
const main = document.querySelector<HTMLElement>("#main");
if (!dials || !main) throw new Error("missing #dials or #main");
dials.innerHTML =
  dial("style", "Style", DESIGNS) +
  dial("theme", "Theme", [
    ["light", "Light"],
    ["dark", "Dark"],
  ]);
dials.addEventListener("change", ({ target }) => {
  if (!(target instanceof HTMLInputElement)) return;
  Object.assign(look, { [target.name]: target.value });
  show();
});
main.innerHTML = BLOCKS.map(
  ([title, widgets]) =>
    `<section class="w-block"><h2>${title}</h2><div class="w-row">${widgets.join("")}</div></section>`,
).join("");
show();
for (const [name, behavior] of Object.entries({ calendar, chart, countdown: countdownBehavior }))
  for (const element of main.querySelectorAll<HTMLElement>(`.${name}`)) behavior.mount(element);
for (const dots of main.querySelectorAll<HTMLElement>(".page-control")) pageControl.mount(dots);
start(...SCRIPTS);
tooltip.mount(document);
