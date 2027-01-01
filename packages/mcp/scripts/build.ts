// Writes dist/knowledge.json: the pages of docs/pages as Markdown, and the classes, custom properties and themes of the
// built packages. The other packages have to be built first; pnpm does that, because they are devDependencies here.
// Usage: node scripts/build.ts

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { kindPlace, type Page, stylePlace, versionPlace } from "../../../docs/pages/kit/page.ts";
import { classesIn, withoutMarks } from "../../../docs/pages/kit/read.ts";
import type { Knowledge, KnownPage, KnownTheme } from "../src/knowledge.ts";

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(PACKAGE, "..", "..");
const PAGES = join(ROOT, "docs", "pages");
const packages = join(ROOT, "packages");

const read = (path: string): string => readFileSync(path, "utf8");
const json = (path: string): unknown => JSON.parse(read(path));

interface ComponentData {
  readonly name: string;
  readonly optional?: boolean;
  readonly javascript: "none" | "optional" | "required";
  readonly module: string | null;
}
interface PageMap {
  readonly sections: readonly {
    readonly title: string;
    readonly part: string;
    readonly places: readonly (string | readonly [string, string])[];
  }[];
}

const { version } = json(join(PACKAGE, "package.json")) as { version: string };
const { components } = json(join(packages, "css", "dist", "components.json")) as { components: ComponentData[] };
const { components: classLists } = json(join(packages, "css", "dist", "classes.json")) as {
  components: Record<string, { classes: string[] }>;
};
const { themes } = json(join(packages, "css", "dist", "themes.json")) as {
  themes: { name: string; label: string; description: string }[];
};
const map = json(join(PAGES, "map.json")) as PageMap;

/** The import path of a stylesheet as `sheets` of a page names it: `table`, `third-party/tinymce`, or `widgets/gauge`. */
function importPath(sheet: string): string {
  const [name = "", ...rest] = sheet.split("/");
  const found =
    rest.length && !existsSync(join(packages, "css", "dist", `${sheet}.css`))
      ? [join(packages, name, "dist", `${rest.join("/")}.css`), `@abgin/abgin/${name}/${rest.join("/")}.css`]
      : existsSync(join(packages, "css", "dist", "components", `${sheet}.css`))
        ? [join(packages, "css", "dist", "components", `${sheet}.css`), `@abgin/abgin/css/components/${sheet}.css`]
        : [join(packages, "css", "dist", `${sheet}.css`), `@abgin/abgin/css/${sheet}.css`];
  assert(existsSync(found[0]!), `No package has the stylesheet ${sheet}.`);
  return found[1]!;
}

const languages: readonly (readonly [start: RegExp, name: string])[] = [
  [/^</, "html"],
  [/^(?:npm|npx|pnpm|git|node|composer|php|python|pip) /, "sh"],
  [/^\{/, "json"],
  [/^(?:import|const|await|export|\/\/)/, "js"],
];

/** Code as an assistant can use it: no marks of what is bold, and an icon as an empty drawing that says which one. */
function readCode(code: string): string {
  return withoutMarks(code)
    .replaceAll(kindPlace, "")
    .replaceAll(stylePlace, "clay")
    .replaceAll(versionPlace, version)
    .replace(/\{\{([a-z-]+)(?:\.([a-z -]+))?\}\}/g, (_, name: string, classes?: string) =>
      [
        `<svg${classes ? ` class="${classes}"` : ""} viewBox="0 0 24 24" aria-hidden="true">`,
        `<!-- ${name} icon --></svg>`,
      ].join(""),
    );
}

function fence(code: string): string {
  const text = readCode(code);
  const language = languages.find(([start]) => start.test(text))?.[1] ?? (/[{;@]/.test(text) ? "css" : "text");
  return `\`\`\`${language}\n${text}\n\`\`\``;
}

const facts = (list: readonly (readonly [name: string, meaning: string])[]): string =>
  list.map(([name, meaning]) => `- ${name}: ${meaning}`).join("\n");
const paragraphs = (parts: readonly (string | undefined | false)[]): string => parts.filter(Boolean).join("\n\n");

function textOf({ samples, classes = [], settings = [], settingsTitle = "All settings", rows }: Page): string {
  return paragraphs([
    ...samples.map(({ title, note, code, next = [] }) => {
      const codes = [code, ...next].filter(Boolean).map(fence);
      return (codes.length > 0 || note) && paragraphs([`## ${title}`, note, ...codes]);
    }),
    classes.length > 0 && `## All classes\n\n${facts(classes)}`,
    settings.length > 0 && `## ${settingsTitle}\n\n${facts(settings)}`,
    ...rows.map(({ title, text, points = [], settings = [], code }) =>
      paragraphs([
        `## ${title}`,
        text,
        points.map((point) => `- ${point}`).join("\n"),
        facts(settings),
        code && fence(code),
      ]),
    ),
  ]);
}

const groups = new Map(
  map.sections.flatMap(({ title, places }) =>
    places.map((place) => [typeof place === "string" ? place : place[0], title] as const),
  ),
);

const byName = new Map(components.map((component) => [component.name, component]));

/** Classes that only a script reads, so no stylesheet has them: the hands of a clock. The page of a widget shows them. */
const shown = new Map<string, string>();

async function readPage(id: string): Promise<KnownPage> {
  const { page } = (await import(pathToFileURL(join(PAGES, `${id}.ts`)).href)) as { page: Page };
  const component = byName.get(id);
  if (id.startsWith("widget-"))
    for (const { code } of page.samples)
      for (const name of classesIn(code)) if (name.startsWith("widget-")) shown.set(name, id);
  return {
    id,
    title: page.title,
    kind: component ? "component" : id.startsWith("widget-") ? "widget" : "guide",
    group: groups.get(id) ?? "",
    lead: page.lead,
    since: page.since === "next" ? version : page.since,
    also: page.tile?.also ?? "",
    sheets: (page.sheets ?? []).map(importPath),
    ...(component?.module && {
      script: {
        module: component.module.replace("@abgin/", "@abgin/abgin/"),
        needed: component.javascript === "required",
      },
    }),
    text: textOf(page),
  };
}

const ids = readdirSync(PAGES)
  .filter((name) => name.endsWith(".ts") && !name.endsWith(".demo.ts"))
  .map((name) => name.slice(0, -".ts".length))
  .sort();
const pages = await Promise.all(ids.map(readPage));
const known = new Set(ids);

/** Every stylesheet in a folder of built files. */
const sheetsIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".css"))
    .map((name) => join(folder, name));

const classes = new Map<string, string>();
const properties = new Set<string>();
// The other packages first: what `@abgin/css` says about a class of its own counts more.
for (const name of ["widgets", "move", "taste", "styles", "css"]) {
  for (const path of sheetsIn(join(packages, name, "dist"))) {
    const css = read(path).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [property] of css.matchAll(/--ab-[a-z][\w-]*/g))
      if (!property.startsWith("--ab-private-")) properties.add(property);
    if (name === "css" || name === "styles") continue;
    const sheet = path
      .replaceAll("\\", "/")
      .split("/")
      .at(-1)!
      .replace(/\.css$/, "");
    const page = [`widget-${sheet}`, sheet, name === "widgets" ? "widgets" : name].find((id) => known.has(id));
    for (const [, found = ""] of css.replace(/url\([^)]*\)|"[^"]*"/g, "").matchAll(/\.(-?[_a-zA-Z][\w-]*)/g))
      if (!classes.has(found) && !classLists[found]) classes.set(found, page ?? "");
  }
}
// `button-extra` and `spinner-kinds` are more stylesheets of `button` and `spinner`, which have the page.
for (const [component, { classes: names }] of Object.entries(classLists)) {
  const page = [component, component.replace(/-[a-z]+$/, "")].find((id) => known.has(id)) ?? "";
  for (const name of names) classes.set(name, page);
}
for (const name of ["background", "prose", "type", "utilities"]) {
  const css = read(join(packages, "css", "dist", `${name}.css`)).replace(/\/\*[\s\S]*?\*\/|"[^"]*"/g, "");
  for (const [, found = ""] of css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g))
    if (!classes.has(found)) classes.set(found, known.has(name) ? name : name === "type" ? "text" : "");
}

for (const [name, page] of shown) if (!classes.has(name)) classes.set(name, page);

/** What each theme was made for. The descriptions of the packages say how it looks. */
const madeFor: Readonly<Record<string, string>> = {
  abnus: "architecture, fashion and galleries",
  arghavan: "music, events and young brands",
  banafsheh: "books, meditation and creative tools",
  caspian: "software, logistics and weather",
  firuzeh: "clinics, wellbeing and spas",
  golab: "skincare, perfume and small hotels",
  golnar: "charities, dating and food",
  kavir: "travel, outdoors and craft",
  lajevard: "banks, law firms and software people rely on",
  mahtab: "health, sleep and quiet tools",
  nilufar: "learning, games and daily apps",
  pesteh: "cafés, recipes and communities",
  sabzeh: "groceries, sport and new beginnings",
  sadaf: "families, beauty and care",
  simin: "tools, instruments and dashboards",
  yalda: "films, stories and evenings",
  zaferan: "restaurants, delivery and shops",
  zarin: "jewelers, weddings and gift shops",
  zomorrod: "private banking, hotels and things built to last",
};
const knownThemes: KnownTheme[] = themes.map(({ name, label, description }) => {
  // The name stands before the text already, and who chose the colors helps nobody to pick a theme.
  const look = description
    .replace(/^[^:]*:\s*/, "")
    .replace(/\s*Made from .*$/, "")
    .replace(/\.$/, "");
  const made = madeFor[name];
  assert(made, `Say in packages/mcp/scripts/build.ts what the theme ${name} is made for.`);
  return { name, label, about: `${look}. For ${made}.` };
});

const knowledge: Knowledge = {
  version,
  pages,
  classes: Object.fromEntries([...classes].sort(([a], [b]) => (a < b ? -1 : 1))),
  properties: [...properties].sort(),
  extra: Object.fromEntries(
    components.filter(({ optional }) => optional).map(({ name }) => [name, `@abgin/abgin/css/components/${name}.css`]),
  ),
  themes: knownThemes,
};
mkdirSync(join(PACKAGE, "dist"), { recursive: true });
const text = JSON.stringify(knowledge);
writeFileSync(join(PACKAGE, "dist", "knowledge.json"), `${text}\n`);
console.log(
  `@abgin/mcp: ${String(pages.length)} pages, ${String(classes.size)} classes and ${String(properties.size)} properties, ${String(Math.round(text.length / 1024))} KB.`,
);
