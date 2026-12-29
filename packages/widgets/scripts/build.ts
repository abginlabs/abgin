// Build of @abgin/widgets. src/ holds the parent (base.css), one stylesheet for each widget (analog-clock.css), one for
// each material (materials/jelly.css), and two that hold or shape widgets (stack.css, tiny.css); this script checks them
// and writes them to dist/ under the same names.
// TypeScript is built by `tsc -b` after this.
//
// What it checks, so 200 widgets cost an app no more than the ones it uses:
//   - the parent names no widget, and every rule of a widget starts at its own class, `.widget-analog-clock`, so its
//     parts can have short names and never meet another widget's;
//   - no stylesheet imports another: an app loads the parent once, and a bundler never copies it into each widget;
//   - everything sits in the components layer, so an app's own CSS always wins.
//
// It also checks that every widget can be changed in the widget generator: about/ has one file for each, which offers
// every setting the widget's CSS and script read (about/README.md).
//
// A material belongs to a style. In src/ it is written as `.widget…:--jelly`; the build turns that into "in a region of
// the Jelly style, and not in a region of another style inside it", as @abgin/styles does for its own rules.
// Usage: node scripts/build.ts

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LAYERS, lower } from "../../css/scripts/build.ts";
import { include } from "../../css/scripts/components.ts";
import { gateOf } from "../../styles/scripts/nesting.ts";
import type { About } from "../about/types.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");
const ABOUT = join(ROOT, "about");
const PARENT = "base";
/** What several widgets share and only some apps load: they are no widgets, and hold none. */
const EXTRAS = ["stack", "tiny"];
/** The name of a widget, not of the parent, an extra or a material. */
export const isWidget = (name: string): boolean => name !== PARENT && !EXTRAS.includes(name) && !name.includes("/");

export interface Sheet {
  /** The path without `.css`: `base`, `analog-clock` or `materials/jelly`. */
  readonly name: string;
  readonly css: string;
}

const sheetsIn = (folder: string): Sheet[] =>
  readdirSync(join(SRC, folder))
    .filter((file) => file.endsWith(".css"))
    .sort()
    .map((file) => ({
      name: join(folder, basename(file, ".css")).replaceAll("\\", "/"),
      css: readFileSync(join(SRC, folder, file), "utf8"),
    }));

/** Where a material's rules hold: in a region of its style, up to a region of another style inside it. */
const within = (style: string): string => `:where([data-style="${style}"], [data-style="${style}"] *)${gateOf(style)}`;

/** The selectors of the rules that are in no other rule. At-rules around them don't count. */
function outerSelectors(bare: string): string[] {
  const found: string[] = [];
  const open: boolean[] = [];
  let from = 0;
  for (let i = 0; i < bare.length; i++) {
    const c = bare[i];
    if (c === '"' || c === "'") i = bare.indexOf(c, i + 1);
    else if (c === "{") {
      const head = bare.slice(from, i).trim();
      const rule = !head.startsWith("@");
      if (rule && !open.includes(true)) found.push(...head.split(",").map((part) => part.trim()));
      open.push(rule);
      from = i + 1;
    } else if (c === "}" || c === ";") {
      if (c === "}") open.pop();
      from = i + 1;
    }
  }
  return found;
}

/** What is wrong with the package's stylesheets, one line each; empty when all is well. */
export function problemsOf(sheets: readonly Sheet[]): string[] {
  const problems: string[] = [];
  const widgets = sheets.map(({ name }) => name).filter(isWidget);
  for (const { name, css } of sheets) {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
    if (/@import\b/.test(bare))
      problems.push(`${name}.css: a widget's stylesheet imports nothing; the app loads base.css once`);
    if (
      !bare
        .replace(/@property [^{]*\{[^}]*\}/g, "")
        .trim()
        .startsWith("@layer abgin.components {")
    )
      problems.push(`${name}.css: everything goes in @layer abgin.components`);
    for (const widget of widgets)
      if (widget !== name && new RegExp(`\\.widget-${widget}(?![\\w-])`).test(bare))
        problems.push(`${name}.css: names the widget "${widget}"`);
    if (widgets.includes(name))
      for (const selector of outerSelectors(bare))
        if (!new RegExp(`^\\.widget-${name}(?![\\w-])`).test(selector))
          problems.push(`${name}.css: "${selector}" does not start at .widget-${name}`);
  }
  return problems;
}

/** The groups in the order people read them. One that is not here comes after them. */
const GROUPS = ["Numbers", "Charts", "Work", "Time", "Weather", "Pictures", "Buttons and people"];
const rank = (group: string): number => (GROUPS.includes(group) ? GROUPS.indexOf(group) : GROUPS.length);

/** The files of about/, by the name of their widget. */
export async function readAbouts(): Promise<Map<string, About>> {
  const names = readdirSync(ABOUT)
    .filter((file) => file.endsWith(".ts") && file !== "types.ts" && file !== "index.ts")
    .map((file) => file.slice(0, -3))
    .sort();
  const files = await Promise.all(
    names.map(async (name) => {
      const file = (await import(pathToFileURL(join(ABOUT, `${name}.ts`)).href)) as { default: About };
      return [name, file.default] as const;
    }),
  );
  // The designs of a widget come right after it.
  const all = new Map(files);
  const home = (name: string): string => all.get(name)?.design?.of ?? name;
  return new Map(
    files.sort(([one, a], [two, b]) => {
      const [here, there] = [home(one), home(two)];
      return (
        rank(a.group) - rank(b.group) ||
        a.group.localeCompare(b.group) ||
        Number(all.get(there)?.first ?? false) - Number(all.get(here)?.first ?? false) ||
        here.localeCompare(there) ||
        Number(one !== here) - Number(two !== there)
      );
    }),
  );
}

/** about/index.ts: all of them in one object. The build writes it, so a new widget is in it by itself. */
export function aboutIndex(abouts: ReadonlyMap<string, About>): string {
  const names = [...abouts.keys()];
  const local = (name: string): string => name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const key = (name: string): string =>
    name === local(name) ? `  ${name},` : `  ${JSON.stringify(name)}: ${local(name)},`;
  return `// Written by scripts/build.ts from the files in this folder.
import type { About } from "./types.ts";
${names.map((name) => `import ${local(name)} from "./${name}.ts";`).join("\n")}

export const ABOUTS = {
${names.map(key).join("\n")}
} as const satisfies Readonly<Record<string, About>>;
export type WidgetName = keyof typeof ABOUTS;
export type { About, Follow, Setting } from "./types.ts";
`;
}

/** dist/about/all.css: every stylesheet, for a page that shows all widgets. An app loads the few it uses. */
export const aboutSheet = (sheets: readonly Sheet[]): string =>
  [
    "/* Written by scripts/build.ts: every widget, for a page that shows them all. An app loads only those it uses. */",
    ...[PARENT, ...sheets.map(({ name }) => name).filter((name) => name !== PARENT)]
      .sort((a, b) => Number(b === PARENT) - Number(a === PARENT) || Number(b.includes("/")) - Number(a.includes("/")))
      .map((name) => `@import "../${name}.css";`),
    "",
  ].join("\n");

const variablesIn = (css: string): Set<string> => new Set(css.match(/--ab-[a-z\d-]+/g));
const attributesIn = (css: string): string[] => [...css.matchAll(/\[(data-[a-z-]+)/g)].map(([, name]) => name ?? "");
const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

export interface Widget {
  readonly name: string;
  readonly css: string;
  /** The source of its script, or nothing. */
  readonly script: string;
}

/**
 * What people can't change, one line each: a setting that only this widget reads, and that its file in about/ neither
 * offers nor lists as `written` by the script. `shared` is the CSS of Abgin and of the parent, whose settings are
 * offered once for all widgets.
 */
export function missingFrom(abouts: ReadonlyMap<string, About>, widgets: readonly Widget[], shared: string): string[] {
  const missing: string[] = [];
  const known = new Set([...variablesIn(shared), ...attributesIn(shared)]);
  for (const { name, css, script } of widgets) {
    const about = abouts.get(name);
    if (!about) {
      missing.push(`about/${name}.ts: is missing, so nobody can change the widget in the generator`);
      continue;
    }
    const { design } = about;
    const first = design && abouts.get(design.of);
    if (design && (!first || first.design || first.group !== about.group || !name.startsWith(`${design.of}-`)))
      missing.push(`about/${name}.ts: a design of "${design.of}" is named after it and stands in its group`);
    if (!about.html.includes(`widget-${name}`)) missing.push(`about/${name}.ts: the sample is another widget`);
    // The sample shows a setting without offering it, so it doesn't count.
    const said = JSON.stringify({ ...about, html: "" });
    const options = /options: \[([^\]]*)\]/.exec(script)?.[1] ?? "";
    const bare = withoutComments(css);
    const read = new Set([...variablesIn(bare), ...attributesIn(bare), ...(options.match(/data-[a-z-]+/g) ?? [])]);
    for (const setting of read)
      if (!known.has(setting) && !setting.startsWith("--ab-private-") && !said.includes(setting))
        missing.push(`about/${name}.ts: does not offer ${setting}`);
  }
  for (const name of abouts.keys())
    if (!widgets.some((widget) => widget.name === name)) missing.push(`about/${name}.ts: there is no such widget`);
  return missing;
}

/** The widgets with their scripts, and the CSS they share: for `missingFrom`. Needs the build of @abgin/css. */
export function readWidgets(sheets: readonly Sheet[]): { widgets: Widget[]; shared: string } {
  const css = join(ROOT, "../css/dist");
  const script = (name: string): string => {
    const file = join(SRC, `${name}.ts`);
    return existsSync(file) ? readFileSync(file, "utf8") : "";
  };
  return {
    widgets: sheets.filter(({ name }) => isWidget(name)).map((sheet) => ({ ...sheet, script: script(sheet.name) })),
    shared: [
      sheets.find(({ name }) => name === PARENT)?.css ?? "",
      readFileSync(join(css, "tokens.css"), "utf8"),
      ...readdirSync(join(css, "components"))
        .filter((file) => file.endsWith(".css"))
        .map((file) => readFileSync(join(css, "components", file), "utf8")),
    ].join("\n"),
  };
}

export const readSheets = (): Sheet[] => [...sheetsIn("."), ...sheetsIn("materials")];

/** The drawings every part of Abgin shares, such as the check: `/* @include check {selector} *\/`. */
const drawing = (name: string): string => readFileSync(join(ROOT, "../css/src/shared", `${name}.css`), "utf8");

/** A stylesheet as it ships. */
export const builtCss = ({ name, css }: Sheet): string => {
  const whole = include(css, `widget-${name}`, drawing);
  return lower(`${LAYERS}\n\n${whole.replace(/:--([a-z]+)\b/g, (_, style: string) => within(style))}`, `${name}.css`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sheets = readSheets();
  const abouts = await readAbouts();
  const { widgets, shared } = readWidgets(sheets);
  const problems = [...problemsOf(sheets), ...missingFrom(abouts, widgets, shared)];
  if (problems.length) throw new Error(`@abgin/widgets:\n- ${problems.join("\n- ")}`);
  const index = join(ABOUT, "index.ts");
  if (!existsSync(index) || readFileSync(index, "utf8") !== aboutIndex(abouts))
    writeFileSync(index, aboutIndex(abouts));
  // Only the stylesheets: the scripts beside them are TypeScript's, which writes them again only when they changed.
  for (const folder of [DIST, join(DIST, "materials")])
    if (existsSync(folder))
      for (const file of readdirSync(folder)) if (file.endsWith(".css")) rmSync(join(folder, file));
  for (const folder of ["materials", "about"]) mkdirSync(join(DIST, folder), { recursive: true });
  for (const sheet of sheets) writeFileSync(join(DIST, `${sheet.name}.css`), builtCss(sheet));
  writeFileSync(join(DIST, "about", "all.css"), aboutSheet(sheets));
  console.log(`@abgin/widgets: ${String(sheets.length)} stylesheets.`);
}
