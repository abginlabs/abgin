// Build of @abgin/widgets. src/ holds the parent (base.css), one stylesheet for each widget (analog-clock.css) and one
// for each material (materials/jelly.css); this script checks them and writes them to dist/ under the same names.
// TypeScript is built by `tsc -b` after this.
//
// What it checks, so 200 widgets cost an app no more than the ones it uses:
//   - the parent names no widget, and every rule of a widget starts at its own class, `.widget-analog-clock`, so its
//     parts can have short names and never meet another widget's;
//   - no stylesheet imports another: an app loads the parent once, and a bundler never copies it into each widget;
//   - everything sits in the components layer, so an app's own CSS always wins.
//
// A material belongs to a style. In src/ it is written as `.widget…:--jelly`; the build turns that into "in a region of
// the Jelly style, and not in a region of another style inside it", as @abgin/styles does for its own rules.
// Usage: node scripts/build.ts

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYERS, lower } from "../../css/scripts/build.ts";
import { gateOf } from "../../styles/scripts/nesting.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");
const PARENT = "base";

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
  const widgets = sheets.map(({ name }) => name).filter((name) => name !== PARENT && !name.includes("/"));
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

export const readSheets = (): Sheet[] => [...sheetsIn("."), ...sheetsIn("materials")];

/** A stylesheet as it ships. */
export const builtCss = ({ name, css }: Sheet): string =>
  lower(`${LAYERS}\n\n${css.replace(/:--([a-z]+)\b/g, (_, style: string) => within(style))}`, `${name}.css`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sheets = readSheets();
  const problems = problemsOf(sheets);
  if (problems.length) throw new Error(`@abgin/widgets:\n- ${problems.join("\n- ")}`);
  // Only the stylesheets: the scripts beside them are TypeScript's, which writes them again only when they changed.
  for (const folder of [DIST, join(DIST, "materials")])
    if (existsSync(folder))
      for (const file of readdirSync(folder)) if (file.endsWith(".css")) rmSync(join(folder, file));
  mkdirSync(join(DIST, "materials"), { recursive: true });
  for (const sheet of sheets) writeFileSync(join(DIST, `${sheet.name}.css`), builtCss(sheet));
  console.log(`@abgin/widgets: ${String(sheets.length)} stylesheets.`);
}
