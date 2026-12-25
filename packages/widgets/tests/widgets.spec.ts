// What keeps 200 widgets as light as the ones an app uses: the parent knows no widget, each widget keeps to its own
// class, no stylesheet pulls in another, and a bundle holds only what was imported. Requires a build.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { rolldown } from "rolldown";
import { describe, expect, it } from "vitest";
import { builtCss, problemsOf, readSheets, type Sheet } from "../scripts/build.ts";

const ROOT = join(import.meta.dirname, "..");
const DIST = join(ROOT, "dist");
const sheets = readSheets();
const widgets = sheets.map(({ name }) => name).filter((name) => name !== "base" && !name.includes("/"));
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
  it("has a parent, its materials, and one stylesheet for each widget", () => {
    expect(problemsOf(sheets)).toEqual([]);
    expect(sheets.map(({ name }) => name)).toContain("base");
    expect(sheets.filter(({ name }) => name.startsWith("materials/")).map(({ name }) => name.slice(10))).toEqual([
      "clay",
      "glass",
      "jelly",
      "neumorphism",
      "skeuo",
    ]);
    expect(widgets).toEqual([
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

  it("exports every script, and only those", () => {
    const scripts = readdirSync(join(ROOT, "src"))
      .filter((file) => file.endsWith(".ts") && file !== "index.ts")
      .map((file) => `./${file.slice(0, -3)}`);
    expect(Object.keys(exported.exports).sort()).toEqual([".", "./*.css", "./package.json", ...scripts].sort());
    for (const name of scripts)
      expect(widgets, "a script belongs to a widget with a stylesheet").toContain(name.slice(2));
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
