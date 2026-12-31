// The pages of the widgets are all told in the same way: the widget, its three sizes, its colors, and its other designs.

import { ABOUTS, type About, type Setting } from "../../../packages/widgets/about/index.ts";
import type { GuideRow, Page, Sample } from "./page.ts";

/** What makes one widget. */
export interface WidgetPage extends Pick<Page, "since" | "title" | "lead" | "classes"> {
  /** Its name in the class: `gauge` is `widget-gauge`. */
  name: string;
  /** Other words people look for. */
  also: string;
  /** The stylesheets of the components it is made with. */
  sheets?: readonly string[];
  /** What else stands on the widget itself, such as `data-level="warning"`. */
  attributes?: string;
  /** What is in it. `rows` stands where its rows go. A picture behind it comes before the body, in `behind`. */
  body: (rows: string) => string;
  behind?: string;
  /** All its rows, as many as the large size shows. The code has the first ones, as many as `few`. */
  rows?: readonly string[];
  few?: number;
  /** The size of the first sample. */
  size?: Size;
  /** Three colors to show it in. A widget with colors of its own has none. */
  colors?: readonly [string, string, string];
  /** What starts it, for a widget that lives. */
  script?: string;
  /** What is in it on the page of all components, where its script doesn't run. */
  still?: string;
  note?: string;
  samples?: readonly Sample[];
  more?: Page["rows"];
}

type Size = "s" | "m" | "l";

const indent = (text: string, by: number) => text.replace(/\n(?=.)/g, "\n" + " ".repeat(by));

/** What the hue of a widget turns to on its way through a gradient. */
const looks = ["", " widget-sweep", " widget-glow"] as const;

/** One widget as people write it. */
export const widget = (
  { name, attributes = "", body, behind }: Pick<WidgetPage, "name" | "attributes" | "body" | "behind">,
  {
    size = "s",
    rows = [],
    look = "",
    tint = "",
  }: { size?: Size; rows?: readonly string[]; look?: string; tint?: string },
) => {
  const words = indent(body(rows.map((row) => indent(row, 2)).join("\n  ")), 4);
  return `<article class="card widget widget-${size}${look} widget-${name}" data-surface="bar"${tint}${attributes && " " + attributes}>
  ${behind ? behind + "\n  " : ""}<div class="widget-body">
    ${words}
  </div>
</article>`;
};

/** The other designs of a widget, from the files that describe them (packages/widgets/about). */
const designsOf = (type: string): [name: string, about: About, called: string][] =>
  Object.entries<About>(ABOUTS).flatMap(([name, about]) =>
    about.design?.of === type ? [[name, about, about.design.name]] : [],
  );
/** The parts that standard.css brings, so no page asks for them. */
const everyday = new Set(["badge", "button", "checkbox", "progress", "toggle"]);
const sheetsOf = ([name, { needs }]: [name: string, about: About, called: string]) => [
  `widgets/${name}`,
  ...needs.filter((part) => !everyday.has(part)),
];
const designSample = ([name, about, called]: [name: string, about: About, called: string]): Sample => {
  const html = about.html.trim();
  return {
    title: called,
    note: about.text,
    code: html.replace(`widget-${name}`, "[[$&]]"),
    live: ["widget-s", "widget-m"].map((size) => html.replace("widget-m", size)).join("\n"),
  };
};
/** What only the designs can set. Two designs with the same setting share its line. */
const designSettings = (type: string): GuideRow[] => {
  const settings = new Map<string, string[]>();
  for (const [, { options = [], rows = [] }, called] of designsOf(type))
    for (const { label, set, attr, marks } of [...options, ...rows] as readonly Setting[])
      for (const [name, meaning] of marks
        ? Object.entries(marks).map(([part, property]) => [property, `${called}, on each mark: ${part}`] as const)
        : [[set ?? attr ?? "", `${called}: ${label}`] as const])
        if (name) settings.set(name, [...(settings.get(name) ?? []), meaning]);
  return settings.size
    ? [
        {
          title: "Customize a design",
          settings: [...settings].map(([name, meanings]) => [name, meanings.join(". ")] as const),
        },
      ]
    : [];
};

const tintOf = (color: string) => ` data-theme="tint" style="--ab-widget-color: ${color}"`;

export function widgetPage(parts: WidgetPage): Page {
  const {
    since,
    title,
    lead,
    name,
    also,
    sheets = [],
    rows = [],
    few = 3,
    size = "m",
    colors,
    script,
    still,
    note,
  } = parts;
  const short = (look: string, attributes = "") =>
    `<article class="card widget ${look} widget-${name}" data-surface="bar"${attributes}>…</article>`;
  return {
    since,
    title,
    route: `/docs/widgets/${name}/`,
    source: `docs/widgets/${name}.md`,
    lead,
    tile: {
      also: `widget ${also}`,
      html: widget(still ? { ...parts, body: () => still } : parts, { rows }),
      size: "small",
    },
    sheets: [...new Set([`widgets/${name}`, ...sheets, ...designsOf(name).flatMap(sheetsOf)])],
    samples: [
      {
        title: "Basic",
        ...(note && { note }),
        code: widget(parts, { size, rows: rows.slice(0, few) }).replace(`widget-${name}`, "[[$&]]"),
        ...(script && { next: [script] }),
      },
      {
        title: "Sizes",
        note:
          rows.length > few
            ? "Give every size the same rows. Each one shows as many as fit."
            : "The same content in every size.",
        code: (["s", "m", "l"] as const).map((size) => short(`[[widget-${size}]]`)).join("\n"),
        live: (["s", "m", "l"] as const).map((size) => widget(parts, { size, rows })).join("\n"),
      },
      ...(colors
        ? [
            {
              title: "Colors",
              note: "One color is enough. The words and the lines follow it.",
              code: [
                short("widget-s", `\n  [[data-theme="tint" style="--ab-widget-color: ${colors[0]}"]]`),
                short("[[widget-sweep]] widget-s", tintOf(colors[1])),
                short("[[widget-glow]] widget-s", tintOf(colors[2])),
              ].join("\n"),
              live: looks
                .map((look, index) => widget(parts, { rows, look, tint: tintOf(colors[index] ?? colors[0]) }))
                .join("\n"),
            },
          ]
        : []),
      ...(parts.samples ?? []),
      ...designsOf(name).map(designSample),
    ],
    ...(parts.classes && { classes: parts.classes }),
    rows: [...(parts.more ?? []), ...designSettings(name)],
  };
}

/** What `start` needs to run one widget. */
export const startOf = (file: string, name: string) => `import { start } from "@abgin/abgin/widgets";
import { ${name} } from "@abgin/abgin/widgets/${file}";

start(${name});`;
