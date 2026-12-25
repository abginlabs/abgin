// Build of @abgin/move's stylesheets: src/move.css (the area and its objects, for every page) and src/window.css (the
// windows, for a page that has them) are checked and written to dist/ under the same names. TypeScript is built by
// `tsc -b` after this.
//
// What it checks:
//   - no stylesheet imports another: an app loads move.css once, and window.css beside it only for windows;
//   - move.css names no window class, so a page without windows pays nothing for them;
//   - every color is oklch() (lower() refuses any other).
//
// The rules stay outside Abgin's layers: they place the objects, which no style may undo, and an app's own CSS outside
// the layers still wins where it is more specific.
// Usage: node scripts/build.ts

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lower } from "../../css/scripts/build.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");

export interface Sheet {
  /** The file name without `.css`: `move` or `window`. */
  readonly name: string;
  readonly css: string;
}

export const readSheets = (): Sheet[] =>
  readdirSync(SRC)
    .filter((file) => file.endsWith(".css"))
    .sort()
    .map((file) => ({ name: basename(file, ".css"), css: readFileSync(join(SRC, file), "utf8") }));

/** What is wrong with the package's stylesheets, one line each; empty when all is well. */
export function problemsOf(sheets: readonly Sheet[]): string[] {
  const problems: string[] = [];
  for (const { name, css } of sheets) {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
    if (/@import\b/.test(bare)) problems.push(`${name}.css: a stylesheet of Move imports nothing; the app loads each`);
    if (name === "move" && /\.move-(?:window|dock|zone)\b/.test(bare))
      problems.push(`${name}.css: names a window's part; that goes in window.css`);
  }
  if (!sheets.some(({ name }) => name === "move")) problems.push("move.css is missing");
  return problems;
}

/** A stylesheet as it ships. */
export const builtCss = ({ name, css }: Sheet): string => lower(css, `${name}.css`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sheets = readSheets();
  const problems = problemsOf(sheets);
  if (problems.length) throw new Error(`@abgin/move:\n- ${problems.join("\n- ")}`);
  // Only the stylesheets: the scripts beside them are TypeScript's, which writes them again only when they changed.
  mkdirSync(DIST, { recursive: true });
  for (const file of readdirSync(DIST)) if (file.endsWith(".css")) rmSync(join(DIST, file));
  for (const sheet of sheets) writeFileSync(join(DIST, `${sheet.name}.css`), builtCss(sheet));
  console.log(`@abgin/move: ${String(sheets.length)} stylesheets.`);
}
