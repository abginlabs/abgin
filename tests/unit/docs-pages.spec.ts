// The pages of the documentation (docs/pages) against what Abgin ships: every component has its page, every class is
// on it once, and nothing on it is made up. Requires the packages to be built (pnpm run build).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Page } from "../../docs/pages/kit/page.ts";
import { classesIn, iconsIn, markupOf, slug } from "../../docs/pages/kit/read.ts";
import { OPTICAL_PARAMETERS } from "../../packages/glass/src/optics.ts";
import { folder, hashOf, newer, readPages, sinceOf, withSince, type Index } from "../../tools/docs-pages.ts";

const root = join(import.meta.dirname, "..", "..");
const css = join(root, "packages", "css", "dist");
const read = (...path: string[]) => readFileSync(join(...path), "utf8");
const json = (...path: string[]): unknown => JSON.parse(read(...path));

const files = await readPages();
const pages = new Map(files.map(({ id, page }) => [id, page]));
const icons = json(folder, "kit", "icons.json") as Record<string, string>;
const map = json(folder, "map.json") as {
  sections: { title: string; part: string; places: (string | [id: string, title: string])[] }[];
  partOf: Record<string, string>;
};
const placesOf = (part?: string) =>
  map.sections
    .filter((section) => !part || section.part === part)
    .flatMap(({ places }) => places.map((place) => (typeof place === "string" ? place : place[0])));

const classes = json(css, "classes.json") as {
  components: Record<string, { classes: string[] }>;
  utilities: string[];
};
const shipped = classes.components;
const standard = read(css, "standard.css");
const stylesheet = (name: string) => read(css, "components", `${name}.css`);

/** The first one is known to the script of the tooltip only, so the list of Abgin's classes leaves it out. */
const inScripts: Record<string, string[]> = {
  tooltip: ["tooltip-open"],
  // The hour hand needs nothing that the others don't have, so this name has no style.
  "widget-analog-clock": ["widget-hand-hour"],
};
/** Pages about something that isn't a component, and its stylesheet. */
const wholeFiles: Record<string, string> = { text: "type", prose: "prose", background: "background" };
const classesOfFile = (name: string) => [
  ...new Set(read(css, `${name}.css`).match(new RegExp(`(?<=\\.)${name}(?:-[a-z0-9-]+)?`, "g"))),
];
/** The files of the widgets, by their name: the parent is `base`, and `gauge` is the one of `widget-gauge`. */
const widgets = join(root, "packages", "widgets", "dist");
const widgetFiles = new Map(
  readdirSync(widgets)
    .filter((name) => name.endsWith(".css"))
    .map((name) => [name.slice(0, -".css".length), read(widgets, name)]),
);
const classesOfWidget = (name: string) => [...new Set(widgetFiles.get(name)?.match(/(?<=\.)widget(?:-[a-z0-9-]+)?/g))];
/** `gauge` for the page `widget-gauge`, and `base` for the one about all widgets. */
const widgetOf = (id: string) => (id === "widgets" ? "base" : /^widget-(.+)/.exec(id)?.[1]);

/** Move has two stylesheets, for the area and for windows. */
const move = join(root, "packages", "move", "dist");
const moveFiles = new Map(["move", "window"].map((name) => [name, read(move, `${name}.css`)]));
/** The second one names the area too, but only the first one draws it. */
const classesOfMove = (name: string): string[] =>
  [...new Set(moveFiles.get(name)?.match(/(?<=\.)move-[a-z-]+/g))].filter(
    (own) => name === "move" || !classesOfMove("move").includes(own),
  );

const everyClass = new Set([
  ...[...moveFiles.keys()].flatMap(classesOfMove),
  ...[...widgetFiles.keys()].flatMap(classesOfWidget),
  ...Object.values(inScripts).flat(),
  ...Object.values(shipped).flatMap((component) => component.classes),
  ...classes.utilities,
  ...classesOfFile("background"),
]);

/** Every word in the scripts of Abgin, which read `data-choose-date` as `chooseDate`. */
const scripts = new Set(
  [join(root, "packages", "ui", "dist"), move]
    .flatMap((from) => readdirSync(from).map((name) => [from, name] as const))
    .filter(([, name]) => name.endsWith(".js"))
    .flatMap(([from, name]) => read(from, name).match(/[a-zA-Z][a-zA-Z-]*/g) ?? [])
    .flatMap((word) => [
      word,
      word.replace(/^data-/, ""),
      word.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()),
    ]),
);
/** What `npm create @abgin` understands. */
const optionsOfCreate = new Set(["--template", "--style", "--color", "--force"]);

/** The stylesheets a page has to ask for, because `standard.css` doesn't bring them. */
const extra = Object.entries(shipped).filter(([, { classes }]) =>
  classes.every((name) => !standard.includes(`.${name}`)),
);
const sheetsFor = (used: ReadonlySet<string>) => [
  ...extra.filter(([, { classes }]) => classes.some((name) => used.has(name))).map(([component]) => component),
  ...[...widgetFiles.keys()].filter((name) => used.has(`widget-${name}`)).map((name) => `widgets/${name}`),
  ...[...moveFiles.keys()]
    .filter((name) => classesOfMove(name).some((own) => used.has(own)))
    .map((name) => `move/${name}`),
];

/** A component, and the small ones that are told on its page. */
const partsOf = (id: string) => [id, ...Object.keys(map.partOf).filter((small) => map.partOf[small] === id)];
const unknown = (names: Iterable<string>) =>
  [...names].filter((name) => !everyClass.has(name) && !name.startsWith("docs-"));

describe("the pages", () => {
  it("are there for every component Abgin ships, and each one has a place", () => {
    const missing = Object.keys(shipped).filter((name) => !pages.has(map.partOf[name] ?? name));
    expect(missing, "Write docs/pages/<name>.ts, see docs/pages/README.md").toEqual([]);
    const places = placesOf();
    expect([...pages.keys()].filter((id) => !places.includes(id) && id !== "start")).toEqual([]);
    expect(places).toEqual([...new Set(places)]);
  });

  it("are there for every widget", () => {
    const names = [...widgetFiles.keys()].filter((name) => name !== "base");
    expect(names.filter((name) => !pages.has(`widget-${name}`))).toEqual([]);
  });

  it("have a place only when they exist", () => {
    // These the website makes by itself, from the packages and their README files.
    const made = new Set(["overview", "api", "css", "configuration", "behaviors", "standalone"]);
    expect(placesOf().filter((id) => !pages.has(id) && !made.has(id))).toEqual([]);
    expect(Object.values(map.partOf).filter((id) => !pages.has(id))).toEqual([]);
  });

  it("have a title and an address of their own", () => {
    const own = (list: string[]) => {
      expect(list).toEqual([...new Set(list)]);
    };
    own([...pages.values()].map(({ title }) => title));
    own([...pages].map(([id, { route }]) => route ?? `/docs/components/${id}/`));
    const components = new Set(placesOf("components"));
    expect([...pages].filter(([id, { route }]) => !route && !components.has(id)).map(([id]) => id)).toEqual([]);
  });

  it("lead to a document of this repository that exists", () => {
    const sources = [...pages].map(([id, { route, source }]) => source ?? (route ? "" : `docs/components/${id}.md`));
    expect(sources.filter((path) => path && !existsSync(join(root, path)))).toEqual([]);
  });

  it("have a demo only beside a page", () => {
    const demos = readdirSync(folder).filter((name) => name.endsWith(".demo.ts"));
    expect(demos.filter((name) => !pages.has(name.slice(0, -".demo.ts".length)))).toEqual([]);
  });
});

const onlyGlass = ({ samples }: Page) => samples.every(({ photo }) => photo);

describe.each([...pages])("the page of %s", (id, page) => {
  const { samples, rows, sheets = [], settings: all = [] } = page;
  const code = samples.map(({ code }) => code).join("\n");
  const live = samples.map(({ live = "" }) => live).join("\n");
  const around = samples.map(({ screen }) => screen?.around ?? "").join("\n");

  it("uses only classes that Abgin ships", () => {
    const whole = new Set(sheets.filter((name) => Object.values(wholeFiles).includes(name)).flatMap(classesOfFile));
    // A class of the reader's own is one that the same code gives a style, or looks for by script.
    const own = (name: string) => new RegExp(`\\.${name}\\b`).test(code);
    // On the page of Tailwind a class can have a variant in front, or be one of Tailwind's own.
    const names = [...classesIn(code)]
      .map((name) => (id === "tailwind" ? name.slice(name.indexOf(":") + 1) : name))
      .filter((name) => id !== "tailwind" || !/^(?:px|rounded|bg|text)-/.test(name));
    expect(unknown(names).filter((name) => !whole.has(name) && !own(name))).toEqual([]);
    expect(unknown(classesIn(live + around)).filter((name) => !whole.has(name))).toEqual([]);
  });

  it("asks for the stylesheet of everything it shows", () => {
    const used = classesIn(code + live + around);
    expect(sheetsFor(used).filter((component) => !sheets.includes(component))).toEqual([]);
  });

  it.runIf(!onlyGlass(page))("names only settings that Abgin has", () => {
    const styles = partsOf(id)
      .map((part) => (part in shipped ? stylesheet(part) : standard + read(css, "background.css")))
      .join("\n");
    const widget = widgetOf(id);
    const script = join(widgets, `${widget ?? ""}.js`);
    const ofWidget = widget
      ? (widgetFiles.get(widget) ?? "") +
        (widget === "base" ? [...widgetFiles.values()].join("") : (widgetFiles.get("base") ?? "")) +
        (existsSync(script) ? read(script) : "")
      : "";
    const settings = [...all, ...rows.flatMap(({ settings = [] }) => settings)].map(
      // Three dots stand for many names that begin the same way.
      ([name]) => name.replace("…", ""),
    );
    const known = (name: string) =>
      styles.includes(name) ||
      (id === "styles" && read(root, "packages", "styles", "dist", "glass.css").includes(name)) ||
      (id === "start" && optionsOfCreate.has(name)) ||
      ofWidget.includes(name) ||
      scripts.has(name.replace(/^(?:data-|--)/, ""));
    expect(settings.filter((name) => /^(?:--|data-)/.test(name) && !known(name))).toEqual([]);
  });

  it("draws only icons and pictures that are here", () => {
    expect([...iconsIn(JSON.stringify(page))].filter((name) => !icons[name])).toEqual([]);
    const shown = samples.map((sample) => markupOf(sample)).join("\n") + around;
    const pictures = [...shown.matchAll(/ src="\/([a-z-]+\.jpg)"/g)].map(([, name = ""]) => name);
    expect(pictures.filter((name) => !existsSync(join(folder, "pictures", name)))).toEqual([]);
  });

  it("has headings, ids and radio groups that don't get in each other's way", () => {
    const titles = [
      ...[...samples, ...rows].map(({ title }) => slug(title)),
      ...samples.flatMap(({ formerly = [] }) => formerly),
    ];
    // A sample on a screen of its own is a page of its own.
    const markup = samples.filter(({ screen, codeOnly }) => !screen && !codeOnly).map((sample) => markupOf(sample));
    const ids = markup.flatMap((html) => [...html.matchAll(/ id="([^"]+)"/g)].map(([, id = ""]) => id));
    expect([...titles, ...ids]).toEqual([...new Set([...titles, ...ids])]);
    const groups = markup.flatMap((html) => [
      ...new Set([...html.matchAll(/type="radio" name="([^"]+)"/g)].map(([, name = ""]) => name)),
    ]);
    expect(groups).toEqual([...new Set(groups)]);
  });
});

describe("the page of all components", () => {
  const tiles = placesOf("components").map((id) => ({ id, tile: pages.get(id)?.tile }));

  it("has a tile for each one, with other words to find it by", () => {
    expect(tiles.filter(({ tile }) => !tile?.also).map(({ id }) => id)).toEqual([]);
    expect([...pages].filter(([, { tile }]) => tile).map(([id]) => id)).toEqual(tiles.map(({ id }) => id).sort());
  });

  it("uses only classes that Abgin ships, and those of the tiles", () => {
    expect(unknown(tiles.flatMap(({ tile }) => [...classesIn(tile?.html ?? "")]))).toEqual([]);
  });

  it("has the stylesheet of everything it shows", () => {
    const sheets = new Set([...pages.values()].flatMap(({ tile, sheets = [] }) => (tile ? sheets : [])));
    const used = new Set(tiles.flatMap(({ tile }) => [...classesIn(tile?.html ?? "")]));
    expect(sheetsFor(used).filter((component) => !sheets.has(component))).toEqual([]);
  });
});

describe.each([...pages].filter(([, { classes }]) => classes))("all classes of %s", (id, page) => {
  it("are listed once", () => {
    const own = new Set(
      partsOf(id).flatMap((part) => [
        ...(shipped[part]?.classes ?? []),
        ...(inScripts[part] ?? []),
        ...(wholeFiles[part] ? classesOfFile(wholeFiles[part]) : []),
        ...classesOfWidget(widgetOf(part) ?? ""),
      ]),
    );
    const listed = (page.classes ?? []).flatMap(([, names]) => names.split(" "));
    const base = classesIn(page.samples[0]?.code ?? "");
    expect(listed).toEqual([...new Set(listed)]);
    // The first sample shows the parts everyone needs, so the list may leave those out.
    expect([...own].filter((name) => !listed.includes(name) && !base.has(name))).toEqual([]);
    expect(listed.filter((name) => !own.has(name))).toEqual([]);
  });
});

describe("the page of the Glass engine", () => {
  const { samples = [], settings = [] } = pages.get("renderer") ?? {};
  const parameters = Object.values(OPTICAL_PARAMETERS);

  it("names every number of the glass, with the value it starts at", () => {
    const names = new Map(settings);
    for (const { token, default: first, unit } of parameters)
      expect(names.get(token), token).toContain(`Starts at ${String(first)}${unit}.`);
  });

  it("has sliders that go as far as the engine does, and start at the number in the code", () => {
    expect(samples.flatMap(({ knobs = [] }) => knobs)).not.toHaveLength(0);
    for (const { code, knobs = [] } of samples)
      for (const { property, label, min, max, value, unit = "" } of knobs) {
        const own = parameters.find(({ token }) => token === property);
        expect([min, max, unit], label).toEqual([own?.min, own?.max, own?.unit]);
        expect(code).toContain(`[[${property}: ${String(value)}${unit}]]`);
      }
  });
});

describe("the version of a page", () => {
  const index: Index = {
    format: 1,
    pages: { card: { since: "0.4.0", hash: "old" }, chart: { since: "next", hash: "new" } },
  };
  const last = { version: "0.5.0", index };

  it("stays while the page stays", () => {
    expect(sinceOf("card", { since: "0.4.0", hash: "old" }, last)).toBe("0.4.0");
    // Somebody changed the number, but not the page.
    expect(sinceOf("card", { since: "next", hash: "old" }, last)).toBe("0.4.0");
  });

  it("is the next one when the page changes or is new", () => {
    expect(sinceOf("card", { since: "0.4.0", hash: "other" }, last)).toBe("next");
    expect(sinceOf("map", { since: "0.4.0", hash: "any" }, last)).toBe("next");
  });

  it("is a number once the release has one", () => {
    expect(sinceOf("chart", { since: "next", hash: "new" }, last)).toBe("0.5.0");
    // `release:version` gave it the number already, and the release is still to come.
    expect(sinceOf("card", { since: "0.6.0", hash: "other" }, last)).toBe("0.6.0");
  });

  it("is what the page says as long as no release had pages", () => {
    expect(sinceOf("card", { since: "0.4.0", hash: "any" }, { version: "0.4.1" })).toBe("0.4.0");
  });

  it("goes by numbers, not by letters", () => {
    expect(newer("0.10.0", "0.9.0")).toBe(true);
    expect(newer("0.4.0", "0.4.0")).toBe(false);
    expect(newer("0.4.9", "0.5.0")).toBe(false);
    expect(() => newer("next", "0.5.0")).toThrow(/next/);
  });

  it("doesn't count as a change of the page, but its demo does", () => {
    const page = pages.get("card")!;
    const hash = hashOf({ page });
    expect(hashOf({ page: { ...page, since: "9.0.0" } })).toBe(hash);
    expect(hashOf({ page: { ...page, lead: "Something else." } })).not.toBe(hash);
    expect(hashOf({ page, demo: "export function start() {}" })).not.toBe(hash);
  });

  it("is written in its own line and nowhere else", () => {
    const source = 'export const page: Page = {\n  since: "0.4.0",\n  title: "Card",\n};\n';
    expect(withSince(source, "next")).toBe(source.replace("0.4.0", "next"));
    expect(() => withSince("export const page = {};", "next")).toThrow(/since/);
  });
});
