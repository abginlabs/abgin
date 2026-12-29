// What keeps 200 widgets as light as the ones an app uses: the parent knows no widget, each widget keeps to its own
// class, no stylesheet pulls in another, and a bundle holds only what was imported. Requires a build.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { rolldown } from "rolldown";
import { describe, expect, it } from "vitest";
import type { About } from "../about/types.ts";
import {
  aboutIndex,
  aboutSheet,
  builtCss,
  isWidget,
  missingFrom,
  problemsOf,
  readAbouts,
  readSheets,
  readWidgets,
  type Sheet,
} from "../scripts/build.ts";

const ROOT = join(import.meta.dirname, "..");
const DIST = join(ROOT, "dist");
const sheets = readSheets();
const widgets = sheets.map(({ name }) => name).filter(isWidget);
const exported = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { exports: Record<string, unknown> };

const layer = (rules: string): string => `@layer abgin.components {\n${rules}\n}`;
const sheet = (name: string, rules: string): Sheet => ({ name, css: layer(rules) });

/** The files of this package and of @abgin/core that end up in a bundle of `code`. */
async function bundled(code: string): Promise<string[]> {
  const entry = "\0entry.js";
  const bundle = await rolldown({
    input: entry,
    platform: "browser",
    plugins: [
      {
        name: "entry",
        resolveId: (id, importer) =>
          id === entry
            ? id
            : importer === entry
              ? join(DIST, `${id === "@abgin/widgets" ? "index" : id.slice(15)}.js`)
              : null,
        load: (id) => (id === entry ? code : null),
      },
    ],
  });
  const { output } = await bundle.generate({ format: "esm", minify: true });
  await bundle.close();
  expect(output).toHaveLength(1);
  return Object.entries(output[0].modules)
    .filter(([id, module]) => !id.startsWith("\0") && module.renderedLength > 0)
    .map(([id]) => relative(join(ROOT, ".."), id).replaceAll("\\", "/"))
    .sort();
}

describe("@abgin/widgets", () => {
  it("has a parent, its materials, and one stylesheet for each widget and each design", async () => {
    const abouts = await readAbouts();
    expect(problemsOf(sheets)).toEqual([]);
    expect(sheets.map(({ name }) => name)).toContain("base");
    expect(sheets.filter(({ name }) => name.startsWith("materials/")).map(({ name }) => name.slice(10))).toEqual([
      "clay",
      "glass",
      "jelly",
      "neumorphism",
      "skeuo",
    ]);
    expect(widgets.filter((name) => !abouts.get(name)?.design)).toEqual([
      "activity",
      "agenda",
      "alert",
      "analog-clock",
      "bars",
      "breakdown",
      "checklist",
      "countdown",
      "digital-clock",
      "funnel",
      "gauge",
      "goal",
      "heat-map",
      "inbox",
      "levels",
      "list",
      "memo",
      "month",
      "number",
      "people",
      "photo",
      "player",
      "quick-actions",
      "ranking",
      "rings",
      "service-status",
      "story",
      "sun-moon",
      "switches",
      "tracker",
      "trend",
      "weather",
      "world-clocks",
    ]);
  });

  it("refuses what would make an app pay for a widget it doesn't use", () => {
    const base = sheet("base", ".widget { color: inherit }");
    const clock = sheet("clock", ".widget-clock .widget-dial { color: inherit }");
    expect(problemsOf([base, clock])).toEqual([]);
    expect(problemsOf([sheet("base", ".widget-clock { color: inherit }"), clock])).toEqual([
      'base.css: names the widget "clock"',
    ]);
    expect(problemsOf([base, clock, sheet("ring", ".widget-ring, .widget-clock .x { color: inherit }")])).toEqual([
      'ring.css: names the widget "clock"',
      'ring.css: ".widget-clock .x" does not start at .widget-ring',
    ]);
    expect(problemsOf([base, sheet("clock", "@container (width > 1px) { .widget-dial { color: inherit } }")])).toEqual([
      'clock.css: ".widget-dial" does not start at .widget-clock',
    ]);
    expect(
      problemsOf([base, { name: "clock", css: `@import "./base.css";\n${layer(".widget-clock {}")}` }]),
    ).toHaveLength(2);
    // A longer name that starts the same is another widget, and no problem.
    expect(problemsOf([base, clock, sheet("clock-row", ".widget-clock-row { color: inherit }")])).toEqual([]);
  });

  it("writes a material for its own style only", () => {
    const css = builtCss(sheet("materials/jelly", '.widget[data-theme="tint"]:--jelly { --ab-widget-room: 0.05 }'));
    expect(css).toContain('[data-style="jelly"]');
    expect(css).not.toContain(":--");
    expect(() => builtCss(sheet("base", ".widget { color: #123456 }"))).toThrow(/oklch/);
  });

  it("has a file for each widget that offers every setting it reads", async () => {
    const abouts = await readAbouts();
    expect([...abouts.keys()].sort()).toEqual([...widgets].sort());
    const { widgets: read, shared } = readWidgets(sheets);
    expect(missingFrom(abouts, read, shared)).toEqual([]);
    // The build writes the index: a new file is in it after the next build.
    expect(readFileSync(join(ROOT, "about/index.ts"), "utf8")).toBe(aboutIndex(abouts));
    expect(readFileSync(join(DIST, "about/all.css"), "utf8")).toBe(aboutSheet(sheets));
    // A design follows the widget it belongs to, under a name of its own.
    let kind = "";
    for (const [name, { design }] of abouts) {
      kind = design ? kind : name;
      expect(design?.of ?? name, name).toBe(kind);
    }
    const designs = [...abouts.values()].flatMap(({ design }) => (design ? [`${design.of} ${design.name}`] : []));
    expect(new Set(designs).size).toBe(designs.length);
    const titles = [...abouts.values()].map(({ title }) => title);
    expect(new Set(titles).size).toBe(titles.length);
    // A group is one block, and what stands first in it comes first.
    const groups = [...abouts.values()].map(({ group }) => group);
    expect(groups.filter((group, i) => group !== groups[i - 1])).toEqual([...new Set(groups)]);
    expect([...abouts.keys()][0]).toBe("number");
  });

  it("names a setting that nobody can change", () => {
    const about: About = {
      title: "Dial",
      group: "Numbers",
      text: "",
      find: "",
      needs: [],
      look: null,
      html: `<article class="card widget widget-m widget-dial" data-turns style="--ab-dial-hand: red"></article>`,
      options: [{ label: "Hand", as: "color", set: "--ab-dial-hand" }],
      written: ["--ab-dial-at"],
    };
    const css = `/* --ab-dial-old was here */
      .widget-dial { color: var(--ab-dial-hand); rotate: var(--ab-dial-at); inset: var(--ab-private-dial, var(--ab-card-x)) }`;
    const dial = { name: "dial", css, script: "" };
    const shared = ".card { inset: var(--ab-card-x) } .card[data-state] { color: inherit }";
    expect(missingFrom(new Map([["dial", about]]), [dial], shared)).toEqual([]);
    // The sample shows data-turns, and that is no way to change it.
    const more = `${css} .widget-dial[data-turns][data-state] i { gap: var(--ab-dial-gap) }`;
    const script = `widget({ name: "dial", options: ["data-zone", "data-state"] })`;
    expect(missingFrom(new Map([["dial", about]]), [{ name: "dial", css: more, script }], shared)).toEqual([
      "about/dial.ts: does not offer --ab-dial-gap",
      "about/dial.ts: does not offer data-turns",
      "about/dial.ts: does not offer data-zone",
    ]);
    // A design is named after its widget, and stands in its group.
    const face = { ...about, html: about.html.replace("widget-dial", "widget-dial-face") };
    const faces = { name: "dial-face", css, script: "" };
    const withDesign = (design: NonNullable<About["design"]>, group = "Numbers"): string[] =>
      missingFrom(
        new Map([
          ["dial", about],
          ["dial-face", { ...face, group, design }],
        ]),
        [dial, faces],
        shared,
      );
    expect(withDesign({ of: "dial", name: "Face" })).toEqual([]);
    const wrong = (of: string): string[] => [
      `about/dial-face.ts: a design of "${of}" is named after it and stands in its group`,
    ];
    expect(withDesign({ of: "clock", name: "Face" })).toEqual(wrong("clock"));
    expect(withDesign({ of: "dial", name: "Face" }, "Time")).toEqual(wrong("dial"));
    expect(missingFrom(new Map(), [dial], shared)).toHaveLength(1);
    expect(missingFrom(new Map([["dial", about]]), [], shared)).toEqual(["about/dial.ts: there is no such widget"]);
  });

  it("exports every script, and only those", () => {
    const names = sheets.map(({ name }) => name);
    const scripts = readdirSync(join(ROOT, "src"))
      .filter((file) => file.endsWith(".ts") && file !== "index.ts")
      .map((file) => `./${file.slice(0, -3)}`);
    expect(Object.keys(exported.exports).sort()).toEqual(
      [".", "./*.css", "./about", "./package.json", ...scripts].sort(),
    );
    for (const name of scripts)
      expect(names, "a script belongs to a widget with a stylesheet").toContain(name.slice(2));
    for (const { name } of sheets) expect(existsSync(join(DIST, `${name}.css`)), name).toBe(true);
  });

  it("puts only the widgets an app imports in its bundle", async () => {
    const parent = ["core/dist/lifecycle.js", "widgets/dist/index.js"];
    expect(await bundled(`import { start } from "@abgin/widgets"; start({ name: "own", setup() {} });`)).toEqual(
      parent,
    );
    for (const name of widgets.filter((widget) => existsSync(join(DIST, `${widget}.js`))))
      expect(
        await bundled(
          `import { start } from "@abgin/widgets"; import * as own from "@abgin/widgets/${name}"; start(...Object.values(own));`,
        ),
      ).toEqual([...parent, `widgets/dist/${name}.js`].sort());
    // Imported and not used: nothing is left of it.
    expect(
      await bundled(`import "@abgin/widgets"; import { analogClock } from "@abgin/widgets/analog-clock";`),
    ).toEqual([]);
  });
});
