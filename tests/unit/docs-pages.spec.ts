// The pages of the documentation (docs/pages) against what Abgin ships: every component has its page, every class is
// on it once, and nothing on it is made up. Requires the packages to be built (pnpm run build).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Page } from "../../docs/pages/kit/page.ts";
import type { Release } from "../../docs/pages/kit/release.ts";
import { classesIn, iconsIn, markupOf, slug } from "../../docs/pages/kit/read.ts";
import { OPTICAL_PARAMETERS } from "../../packages/glass/src/optics.ts";
import { ABOUTS, type About } from "../../packages/widgets/about/index.ts";
import {
  firstOf,
  folder,
  hashOf,
  newer,
  readPages,
  releasesFolder,
  sinceOf,
  withSince,
  type Index,
} from "../../tools/docs-pages.ts";
import {
  addedIn,
  codeOf,
  pageOf,
  problemsOf,
  readReleases,
  releaseData,
  releaseText,
  withDate,
  withoutLine,
} from "../../tools/page-releases.ts";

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

/** Names without a style of their own, so the list of Abgin's classes leaves them out. */
const inScripts: Record<string, string[]> = {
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
/** A design is told on the page of its widget: `gauge` for `gauge-needle`. */
const typeOf = (name: string) => (ABOUTS as Record<string, About>)[name]?.design?.of ?? name;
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
  [join(root, "packages", "ui", "dist"), join(root, "packages", "taste", "dist"), move]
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

  it("are there for every widget, with all its designs", () => {
    const names = [...widgetFiles.keys()].filter((name) => name !== "base");
    const shown = (name: string) => pages.get(`widget-${typeOf(name)}`)?.sheets?.includes(`widgets/${name}`);
    expect(names.filter((name) => !shown(name))).toEqual([]);
    // The document names every design too, and every setting that only this design has.
    const missing = names.flatMap((name) => {
      const type = typeOf(name);
      if (type === name) return [];
      const text = read(root, "docs", "widgets", `${type}.md`);
      const own = widgetFiles.get(name)?.match(new RegExp(`--ab-${type}-[a-z-]*[a-z]`, "g")) ?? [];
      return [`about/${name}.ts`, `widget-${name}`, ...own].filter((word) => !text.includes(word));
    });
    expect([...new Set(missing)]).toEqual([]);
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
    // On the page of Tailwind a class can have a variant in front, be one of Tailwind's own, or carry one of the five
    // gaps that @abgin/tailwind gives a name.
    const tailwinds = /^(?:(?:px|rounded|bg|text)-.+|flex(?:-col)?|(?:gap|p)-(?:tight|related|group|section|page))$/;
    const names = [...classesIn(code)]
      .map((name) => (id === "tailwind" ? name.slice(name.indexOf(":") + 1) : name))
      .filter((name) => id !== "tailwind" || !tailwinds.test(name));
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
      ? [...widgetFiles].map(([name, text]) => (typeOf(name) === widget ? text : "")).join("") +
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
  // A group with a page of its own is one tile on the changelog, so that page has one too.
  const groups = map.sections.flatMap(({ places: [first] }) =>
    typeof first === "object" && first[1] === "Overview" && pages.has(first[0]) ? [first[0]] : [],
  );
  const tiles = [...new Set([...placesOf("components"), ...groups])].map((id) => ({ id, tile: pages.get(id)?.tile }));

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

const releases = await readReleases(releasesFolder);

describe("the changelog", () => {
  it.each([...releases])("of %s is short, and about pages that exist", (version, release) => {
    expect(version).toMatch(/^(?:next|\d+\.\d+\.\d+)$/);
    expect(release.date).toMatch(version === "next" ? /^next$/ : /^\d{4}-\d\d-\d\d$/);
    expect(problemsOf(release, pages)).toEqual([]);
  });

  it("has one version to come at most", () => {
    const { version } = json(root, "packages", "css", "package.json") as { version: string };
    expect([...releases.keys()].filter((name) => name !== "next" && newer(name, version))).toEqual([]);
  });

  it("finds the new pages, and shows a group that is new as a whole as one", () => {
    const all = new Set(placesOf().filter((id) => id === "chart" || /^(?:widgets?|move)(?:-|$)/.test(id)));
    expect(addedIn(all, map)).toEqual(["chart", "move", "widgets"]);
    all.delete("widget-gauge");
    expect(addedIn(all, map).slice(0, 4)).toEqual(["chart", "move", "widgets", "widget-number"]);
  });

  it("knows which page a file belongs to", () => {
    const ids = new Set(pages.keys());
    const page = (path: string) => pageOf(path, ids, map.partOf);
    expect(page("packages/css/src/components/card.css")).toBe("card");
    expect(page("packages/css/src/components/button-extra.css")).toBe("button");
    expect(page("packages/styles/src/skeuo/patches/meter.css")).toBe("meter");
    expect(page("packages/ui/src/date-field-panel.ts")).toBe("date-field");
    expect(page("packages/ui/src/input-format-date.ts")).toBe("input-group");
    expect(page("packages/widgets/src/gauge.css")).toBe("widget-gauge");
    expect(page("packages/widgets/src/base.css")).toBe("widgets");
    expect(page("packages/move/src/snap.ts")).toBe("move");
    // Shared by many, so nobody can say which page it is.
    expect(page("packages/ui/src/position.ts")).toBeUndefined();
    expect(page("packages/css/src/base.css")).toBeUndefined();
    expect(page("packages/css/src/components/card.json")).toBeUndefined();
  });

  it("asks for a line about every component that changed", () => {
    const release: Release = {
      date: "next",
      lead: "Something.",
      improved: [["card stat", "Better."]],
      fixed: [["menu", "Right."]],
      quiet: "tabs",
    };
    const changed = ["card", "menu", "tabs", "tree", "tree", "chart"];
    expect(withoutLine(changed, release, new Set(["chart"]))).toEqual(["tree"]);
    expect(withoutLine(["card"], undefined, new Set())).toEqual(["card"]);
  });

  it("takes no other comment or line break for a change", () => {
    const before = "/* One. */\n.card {\n  color: red;\n}\n";
    expect(codeOf("/* Two,\n   longer. */\r\n.card { color: red; }")).toBe(codeOf(before));
    expect(codeOf(before.replace("red", "blue"))).not.toBe(codeOf(before));
    expect(codeOf('// Why.\nopen("https://a.b");')).toBe(codeOf('open("https://a.b");'));
  });

  it("finds a line without a page, a page that doesn't exist, and too many words", () => {
    const release = (text: string, names = "card"): Release => ({ date: "next", lead: "One.", fixed: [[names, text]] });
    expect(problemsOf(release("It is right."), pages)).toEqual([]);
    expect(problemsOf(release("It is right.", "cart"), pages)).toEqual(["There is no page cart."]);
    expect(problemsOf(release("It is right.", ""), pages)).toHaveLength(1);
    expect(problemsOf(release("Fixed"), pages)).toHaveLength(1);
    expect(problemsOf(release("It is right".padEnd(90, "!") + "."), pages)).toHaveLength(1);
  });

  it("becomes the text of the release on GitHub", () => {
    const release: Release = {
      date: "2027-01-02",
      lead: "One.",
      fixed: [["card menu", "`x` is right."]],
      renamed: [["a", "b"]],
    };
    const text = releaseText(
      releaseData(release, ["chart"]),
      (id) => id.toUpperCase(),
      (id) => `/${id}`,
    );
    expect(text).toBe(
      "One.\n\n## New\n\n- [CHART](/chart)\n\n## Fixed\n\n- [CARD](/card), [MENU](/menu): `x` is right.\n\n" +
        "## How to update\n\nSearch and replace:\n\n| Before | Now |\n|---|---|\n| `a` | `b` |",
    );
  });

  it("gets its day once, from the release", () => {
    const source = '  date: "next",\n  lead: "One.",\n';
    expect(withDate(source, "2027-01-02")).toBe('  date: "2027-01-02",\n  lead: "One.",\n');
    expect(() => withDate('  date: "2027-01-02",\n', "2027-01-03")).toThrow(/next/);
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

  it("that brought it stays, whatever changes later", () => {
    expect(firstOf("card", "next", last)).toBe("0.4.0");
    expect(firstOf("chart", "next", last)).toBe("0.5.0");
    expect(firstOf("map", "next", last)).toBe("next");
    const known: Index = { format: 1, pages: { card: { since: "0.5.0", hash: "old", first: "0.4.0" } } };
    expect(firstOf("card", "next", { version: "0.5.0", index: known })).toBe("0.4.0");
    // Without a tag to look at, the list in the folder tells it.
    expect(firstOf("card", "0.6.0", undefined, known)).toBe("0.4.0");
    expect(firstOf("map", "0.6.0", undefined, known)).toBe("0.6.0");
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
