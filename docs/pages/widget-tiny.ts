import type { Page } from "./kit/page.ts";

const colors = ["58% 0.19 262", "62% 0.2 25", "82% 0.15 85", "58% 0.15 160"] as const;
const tint = (index: number) =>
  ` data-theme="tint" style="--ab-widget-color: oklch(${colors[index % colors.length] ?? colors[0]})"`;

const tiny = (shape: string, title: string, parts: string, attributes = "") =>
  `<article class="card widget widget-${shape}" data-surface="bar"${attributes}>
  <div class="widget-body">
    ${parts.replace("{title}", `<h3 class="widget-title">${title}</h3>`).replaceAll("\n", "\n    ")}
  </div>
</article>`;

const ring = `{title}
<meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Goal"></meter>
<p class="widget-value">72%</p>`;
const circles: readonly (readonly [title: string, parts: string])[] = [
  ["Goal", ring],
  ["Weather", `{title}\n{{sun}}\n<p class="widget-value">21°</p>`],
  ["Today", `{title}\n<p class="widget-note">Tue</p>\n<p class="widget-value">29</p>`],
  ["Sales", `{title}\n<p class="widget-value">$12k</p>\n<p class="widget-note">Sales</p>`],
];
const strips: readonly (readonly [title: string, parts: string])[] = [
  ["Sales", `{{chart}}\n{title}\n<p class="widget-value">$12,480</p>\n<p class="widget-note">+12%</p>`],
  ["All systems work", `{{check}}\n{title}`],
  ["Design review", `{{calendar}}\n{title}\n<p class="widget-note">in 12 min</p>`],
];
const upload = `<i class="[[widget-fill]]" [[style="--ab-strip-share: 0.64"]]></i>
{title}
<p class="widget-value">64%</p>`;
const spark = `{title}
<svg class="[[widget-spark]]" viewBox="0 0 56 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 16 9 12l8 2 8-6 8 2 8-5 7 2 7-5" /></svg>
<p class="widget-value">24.8k</p>`;
const people = `<div class="[[avatar-group avatar-xs]]"><span class="avatar">A</span><span class="avatar">L</span><span class="avatar">M</span></div>
{title}`;

const row = (shape: string, all: readonly (readonly [string, string])[], colored = false) =>
  all.map(([title, parts], index) => tiny(shape, title, parts, colored ? tint(index) : "")).join("\n");

export const page: Page = {
  since: "0.10.0",
  title: "Tiny widgets",
  route: "/docs/widgets/tiny/",
  source: "docs/widgets/tiny.md",
  lead: "One fact in a circle or a strip, for a bar, a side menu or the head of a page.",
  tile: {
    also: "circle strip pill complication lock screen small",
    html: `${tiny("circle", "Goal", ring)}\n${tiny("strip", "All systems work", strips[1]?.[1] ?? "")}`,
    size: "small",
  },
  sheets: ["widgets/tiny", "meter", "avatar"],
  samples: [
    {
      title: "Circle",
      note: "A sign and a short value. The title is out of sight, and screen readers say it.",
      code: row("circle", [["Weather", circles[1]?.[1] ?? ""]]).replace("widget-circle", "[[$&]]"),
      live: row("circle", circles),
    },
    {
      title: "Strip",
      note: "One line. In a narrow place the name gets shorter, and the value never does.",
      code: row("strip", [["Sales", strips[0]?.[1] ?? ""]]).replace("widget-strip", "[[$&]]"),
      live: row("strip", strips),
    },
    {
      title: "Colors",
      code: `<article class="card widget widget-circle" data-surface="bar"
  [[data-theme="tint" style="--ab-widget-color: oklch(${colors[0]})"]]>…</article>`,
      live: `${row("circle", circles, true)}\n${row("strip", strips, true)}`,
    },
    {
      title: "How far a goal is",
      note: "A round meter becomes a ring at the edge.",
      code: tiny("circle", "Goal", ring.replace("meter-circle", "[[$&]]")),
    },
    { title: "How far an upload is", code: tiny("strip", "Uploading 3 files", upload) },
    { title: "With a small line", code: tiny("strip", "Visitors", spark) },
    { title: "With people", code: tiny("strip", "3 online", people) },
    {
      title: "Load it",
      note: "One file for both, after the parent of the widgets.",
      codeOnly: true,
      code: `@import "@abgin/abgin/widgets/base.css";
@import "@abgin/abgin/widgets/tiny.css";`,
    },
  ],
  classes: [
    ["Shape", "widget-circle widget-strip"],
    ["Parts", "widget-title widget-value widget-note"],
    ["In a strip", "widget-fill widget-spark"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-circle-size", "How wide a circle is"],
        ["--ab-strip-size", "How high a strip is. Without it, as high as a button"],
        ["--ab-strip-share", "How far it is filled, from 0 to 1"],
        ["--ab-strip-color", "The color of the fill"],
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Always write the title of a circle. It is all a screen reader has.",
        "The sign in a circle has to say what the number is, because the title is out of sight.",
        "Write the value of a fill or a line in words too.",
      ],
    },
  ],
};
