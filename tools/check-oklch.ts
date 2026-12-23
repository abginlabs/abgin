// Every color Abgin writes, keeps, makes, shows or exports is oklch() (AGENTS.md, "Colors are oklch()"). Stylelint
// refuses hex, rgb(), hsl() and named colors in the stylesheets it reads; this check reads everything else: pages,
// scripts, theme files, examples, docs and their code blocks. A place that truly can't take oklch() goes on the list in
// tools/oklch-exceptions.json, with the reason; anything else fails.
//
//   node tools/check-oklch.ts          lists each color that is not oklch(), and fails if there is one

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

interface Exception {
  /** A file, a folder that ends in a slash, or * for every file. */
  path: string;
  /** Only lines that match this, when it is given. */
  line?: string;
  why: string;
}
const EXCEPTIONS = (JSON.parse(readFileSync("tools/oklch-exceptions.json", "utf8")) as { exceptions: Exception[] })
  .exceptions;

// Tests feed in hex and rgb() on purpose, to prove they come out as oklch(); history stays as it was written.
const SKIP = /(^|\/)(node_modules|dist|\.generated|tests?)\/|\.(spec|e2e|test)\.|CHANGELOG\.md$/;
const TEXT = /\.(css|html|md|ts|tsx|js|mjs|vue|svelte|json|svg|php|py|txt)$/;
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && TEXT.test(file) && !SKIP.test(file) && !file.endsWith("oklch-exceptions.json"));

// A hex color where a value goes, never an anchor, a link or an id; rgb(), hsl() and hwb() with numbers in them, not a
// mention of the name; and white or black as a value.
const HEX = /(?<=[\s,:(="'`]|^)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi;
const FUNCTION = /\b(?:rgba?|hsla?|hwb)\(\s*[\d.]/gi;
const NAMED = /(?<=:\s*|,\s*|\(\s*)(?:white|black)(?=\s*[;,)]|\s+(?:[\d.]|calc\()|\s*$)/g;
// An anchor such as href="#add" or url(#abc) is a place on the page, not a color.
const ANCHOR = /(?:href=["']|url\(\s*["']?|xlink:href=["'])$/;

const excused = (file: string, line: string): boolean =>
  EXCEPTIONS.some(
    (e) =>
      (e.path === "*" || (e.path.endsWith("/") ? file.startsWith(e.path) : file === e.path)) &&
      (!e.line || new RegExp(e.line).test(line)),
  );

const found: string[] = [];
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  // In docs, prose may say "black" and "white"; only code blocks are held to the named-color rule. Theme files say it
  // in their descriptions, and their colors are checked by the theme file check itself.
  let inCode = !file.endsWith(".md") && !file.endsWith(".json");
  lines.forEach((line, index) => {
    if (file.endsWith(".md") && line.trimStart().startsWith("```")) inCode = !inCode;
    const hits = [
      ...[...line.matchAll(HEX)].filter((m) => !ANCHOR.test(line.slice(0, m.index))),
      ...line.matchAll(FUNCTION),
      ...(inCode ? line.matchAll(NAMED) : []),
    ];
    if (hits.length && !excused(file, line))
      for (const hit of hits) found.push(`${file}:${String(index + 1)}  ${hit[0]}  ${line.trim().slice(0, 100)}`);
  });
}

if (found.length) {
  console.error(
    `${String(found.length)} colors are not oklch(). Write each as oklch() (\`npx -p @abgin/create abgin-theme --oklch <color>\` gives the same color), or, if it truly can't be, add it to tools/oklch-exceptions.json with the reason:\n`,
  );
  for (const line of found) console.error(`  ${line}`);
  process.exit(1);
}
console.log(
  `Every color is oklch(), in ${String(files.length)} files (${String(EXCEPTIONS.length)} exceptions, each with its reason).`,
);
