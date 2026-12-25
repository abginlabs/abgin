// The widgets page (docs/widgets/README.md): every widget of @abgin/widgets in its sizes, colors and states, in any
// style, light or dark. The choices live in the address (?style=jelly&theme=dark). Development only.

import { start } from "@abgin/widgets";
import { analogClock } from "@abgin/widgets/analog-clock";
import { digitalClock } from "@abgin/widgets/digital-clock";
import { month as monthWidget } from "@abgin/widgets/month";
import { sunMoon as sunMoonWidget } from "@abgin/widgets/sun-moon";
import { worldClocks as worldClocksWidget } from "@abgin/widgets/world-clocks";
import { calendar } from "@abgin/ui/calendar";
import { chart } from "@abgin/ui/chart";
import { countdown as countdownBehavior } from "@abgin/ui/countdown";
import { tooltip } from "@abgin/ui/tooltip";
import { DESIGNS, THEMES } from "./gallery-shared.ts";
import { SPECIMENS, type Look } from "./widget-specimens.ts";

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

const { number, goal, list, agenda, "service-status": serviceStatus, weather } = SPECIMENS;
const { trend, bars, breakdown, "heat-map": heatMap, funnel, ranking, gauge, rings } = SPECIMENS;
const { checklist, activity, inbox, alert, tracker, levels, month, countdown } = SPECIMENS;
const {
  "digital-clock": digital,
  "world-clocks": cities,
  "sun-moon": sunMoon,
  "quick-actions": quickActions,
} = SPECIMENS;
const { player, photo, story, memo, switches, people } = SPECIMENS;
const SIZES = ["s", "m", "l"] as const;
/** One widget in its three sizes. */
const sizes = (widget: (look: Look) => string, look: Omit<Look, "size"> = {}): string[] =>
  SIZES.map((size) => widget({ size, ...look }));
/** The weather takes its color from the sky. */
const sky = (size: Look["size"], name: string): string =>
  weather({ size, gradient: "glow", attributes: `data-theme="tint" data-sky="${name}"` });

const BLOCKS: readonly (readonly [title: string, widgets: readonly string[]])[] = [
  ["For admin panels, in the page's own look", Object.values(SPECIMENS).flatMap((widget) => sizes(widget))],
  [
    "The same, in a color",
    [
      ...sizes(number, { color: "oklch(52% 0.18 262)", gradient: "glow" }),
      ...sizes(goal, { color: "oklch(60% 0.2 20)", gradient: "sweep" }),
      ...sizes(list, { color: "oklch(80% 0.13 160)", gradient: "glow" }),
      ...sizes(agenda, { color: "oklch(48% 0.19 300)", gradient: "sweep" }),
      ...sizes(serviceStatus, { color: "oklch(84% 0.14 85)", gradient: "glow" }),
      sky("s", "rain"),
      sky("m", "night"),
      sky("l", "clear"),
    ],
  ],
  [
    "Pictures of numbers, in a color",
    [
      ...sizes(trend, { color: "oklch(46% 0.17 258)", gradient: "glow" }),
      ...sizes(bars, { color: "oklch(48% 0.19 12)", gradient: "sweep" }),
      ...sizes(breakdown, { color: "oklch(82% 0.12 165)", gradient: "glow" }),
      ...sizes(heatMap, { color: "oklch(44% 0.19 290)", gradient: "sweep" }),
      ...sizes(funnel, { color: "oklch(85% 0.14 80)", gradient: "glow" }),
      ...sizes(ranking, { color: "oklch(42% 0.09 175)", gradient: "sweep" }),
      ...sizes(gauge, { color: "oklch(32% 0.05 265)", gradient: "glow" }),
      ...sizes(rings, { color: "oklch(47% 0.17 28)", gradient: "sweep" }),
    ],
  ],
  [
    "Work and time, in a color",
    [
      ...sizes(checklist, { color: "oklch(46% 0.13 165)", gradient: "glow" }),
      ...sizes(activity, { color: "oklch(84% 0.1 300)", gradient: "sweep" }),
      ...sizes(inbox, { color: "oklch(45% 0.17 262)", gradient: "glow" }),
      ...sizes(alert, { color: "oklch(50% 0.19 25)", gradient: "sweep" }),
      ...sizes(tracker, { color: "oklch(83% 0.14 85)", gradient: "glow" }),
      ...sizes(levels, { color: "oklch(33% 0.06 200)", gradient: "sweep" }),
      ...sizes(month, { color: "oklch(47% 0.18 5)", gradient: "glow" }),
      ...sizes(digital, { color: "oklch(30% 0.09 285)", gradient: "sweep" }),
      ...sizes(cities, { color: "oklch(38% 0.1 240)", gradient: "glow" }),
      ...sizes(countdown, { color: "oklch(44% 0.2 305)", gradient: "sweep" }),
    ],
  ],
  [
    "Pictures, words and buttons, in a color",
    [
      ...sizes(player, { color: "oklch(42% 0.15 20)", gradient: "glow" }),
      ...sizes(photo, { color: "oklch(40% 0.1 230)" }),
      ...sizes(story, { color: "oklch(86% 0.09 75)", gradient: "sweep" }),
      ...sizes(memo, { color: "oklch(87% 0.12 130)", gradient: "glow" }),
      ...sizes(sunMoon, { color: "oklch(52% 0.13 235)", gradient: "sweep" }),
      ...sizes(quickActions, { color: "oklch(46% 0.17 275)", gradient: "glow" }),
      ...sizes(switches, { color: "oklch(82% 0.11 195)", gradient: "sweep" }),
      ...sizes(people, { color: "oklch(48% 0.17 340)", gradient: "glow" }),
    ],
  ],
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
    "While it loads, and when something went wrong",
    [
      ...Object.values(SPECIMENS).map((widget) =>
        widget({ size: "m", attributes: 'data-state="loading" aria-busy="true"' }),
      ),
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
start(analogClock, digitalClock, monthWidget, sunMoonWidget, worldClocksWidget);
tooltip.mount(document);
