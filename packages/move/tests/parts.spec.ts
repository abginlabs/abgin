// What keeps Abgin Move as light as the parts an app uses: each entry brings only the parts it needs, the stylesheets
// import nothing and keep the windows apart, and the package exports its entries and nothing more. Requires a build.

import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { rolldown } from "rolldown";
import { describe, expect, it } from "vitest";
import { problemsOf, readSheets } from "../scripts/build.ts";

const ROOT = join(import.meta.dirname, "..");
const DIST = join(ROOT, "dist");
const PACKAGES = join(ROOT, "..");
const exported = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { exports: Record<string, unknown> };

/** The parts, and the files of this package each may bring into a bundle besides the engine. */
const PARTS: Readonly<Record<string, readonly string[]>> = {
  resize: ["resize"],
  snap: ["snap"],
  menu: ["menu"],
  arrange: ["arrange"],
  drop: ["drop"],
  history: ["history", "layout", "saved"],
  layout: ["layout", "saved"],
  window: ["window", "window-parts"],
  "snap-layouts": ["snap-layouts", "window", "window-parts"],
};
/** What every part brings: the engine, its arithmetic, its words and the names of the events. */
const ENGINE = ["move/dist/area.js", "move/dist/events.js", "move/dist/geometry.js", "move/dist/words.js"];

/** The files of this package that end up in a bundle of `code`, and are used. */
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
              ? join(DIST, `${id === "@abgin/move" ? "index" : id.slice(12)}.js`)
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
    .map(([id]) => relative(PACKAGES, id).replaceAll("\\", "/"))
    .filter((file) => file.startsWith("move/"))
    .sort();
}

const own = (names: readonly string[]): string[] =>
  [...new Set([...ENGINE, ...names.map((name) => `move/dist/${name}.js`)])].sort();

describe("@abgin/move", () => {
  it("exports the engine, each part and the stylesheets, and nothing more", () => {
    expect(Object.keys(exported.exports).sort()).toEqual(
      [
        ".",
        "./package.json",
        "./move.css",
        "./window.css",
        "./snap-layouts.css",
        ...Object.keys(PARTS).map((name) => `./${name}`),
      ].sort(),
    );
    for (const name of ["index", ...Object.keys(PARTS)]) expect(existsSync(join(DIST, `${name}.js`)), name).toBe(true);
    for (const name of ["move", "window", "snap-layouts"])
      expect(existsSync(join(DIST, `${name}.css`)), name).toBe(true);
  });

  it("keeps its stylesheets apart, and refuses one that imports or holds a window's part", () => {
    expect(problemsOf(readSheets())).toEqual([]);
    expect(problemsOf([{ name: "move", css: `@import "./window.css";` }])).toEqual([
      "move.css: a stylesheet of Move imports nothing; the app loads each",
    ]);
    expect(problemsOf([{ name: "move", css: ".move-area > .move-dock { color: inherit }" }])).toEqual([
      "move.css: names a window's part; that goes in window.css",
    ]);
    expect(problemsOf([{ name: "window", css: ".move-dock { color: inherit }" }])).toEqual(["move.css is missing"]);
  });

  it("brings only the engine for moveArea, and no other part", async () => {
    expect(await bundled(`import { moveArea } from "@abgin/move"; moveArea.mount(document.body);`)).toEqual(own([]));
  });

  it("brings only the part an app imports, with the engine", async () => {
    for (const [name, files] of Object.entries(PARTS)) {
      const found = await bundled(`import * as part from "@abgin/move/${name}"; console.log(Object.values(part));`);
      // Its own files, and of the engine only what it uses: a part that only reads the picks needs no event names.
      expect(found, name).toEqual(expect.arrayContaining(files.map((file) => `move/dist/${file}.js`)));
      expect(own(files), name).toEqual(expect.arrayContaining(found));
    }
  });

  it("leaves nothing of a part that is imported and not used", async () => {
    expect(
      await bundled(
        `import "@abgin/move"; ${Object.keys(PARTS)
          .map((name) => `import "@abgin/move/${name}";`)
          .join(" ")}`,
      ),
    ).toEqual([]);
  });
});
