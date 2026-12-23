#!/usr/bin/env node
// abgin-theme: a theme file as CSS. `abgin-theme brand.theme.json -o brand.css`; `--check` only checks it.
import { writeFileSync } from "node:fs";
import { buildTheme, ThemeFileError } from "../dist/theme-build.js";

const HELP = `abgin-theme <file.theme.json> [-o <file.css>] [--check]

Turns an Abgin theme file into CSS to load after the Abgin stylesheets.
  -o, --out <file>  write the CSS there (default: print it)
  --check           only check the file, and say what is wrong
  -h, --help        show this`;

const args = process.argv.slice(2);
if (!args.length || args.includes("-h") || args.includes("--help")) {
  console.log(HELP);
  process.exit(args.length ? 0 : 1);
}
const at = Math.max(args.indexOf("-o"), args.indexOf("--out"));
const out = at >= 0 ? args[at + 1] : undefined;
const file = args.find((arg, i) => !arg.startsWith("-") && (at < 0 || i !== at + 1));
if (!file || (at >= 0 && !out)) {
  console.error(HELP);
  process.exit(1);
}
try {
  const css = buildTheme(file);
  if (args.includes("--check")) console.log(`${file}: good`);
  else if (out) {
    writeFileSync(out, css);
    console.log(`${file} -> ${out}`);
  } else process.stdout.write(css);
} catch (error) {
  console.error(error instanceof ThemeFileError ? error.message : String(error));
  process.exit(1);
}
