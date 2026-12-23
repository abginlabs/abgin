#!/usr/bin/env node
// abgin-theme: a theme file as CSS. `npx -p @abgin/create abgin-theme brand.theme.json -o brand.css`; `--check` only
// checks it; `--oklch #0a84ff` gives a hex or rgb() color as oklch(), the one form a theme file takes.

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { toOklch } from "@abgin/css/theme";
import { buildTheme, ThemeFileError } from "./theme.ts";

const HELP = `Turn an Abgin theme file into CSS, to load after the Abgin stylesheets.

Usage:
  npx -p @abgin/create abgin-theme <file.theme.json> [options]
  npx -p @abgin/create abgin-theme --oklch <color>

Options:
  -o, --out <file>    Write the CSS there. Default: print it
  --check             Only check the file, and say what is wrong
  --oklch <color>     Give a hex or rgb() color as oklch(), the one form a theme file takes
  -h, --help          Show this help
`;

let parsed: ReturnType<typeof read>;
function read() {
  return parseArgs({
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      check: { type: "boolean" },
      oklch: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
}
try {
  parsed = read();
} catch (error) {
  console.error(`${(error as Error).message}\n\n${HELP}`);
  process.exit(1);
}
const { values, positionals } = parsed;
if (values.oklch !== undefined) {
  const oklch = toOklch(values.oklch);
  if (oklch) console.log(oklch);
  else console.error(`"${values.oklch}" is not a color: give a hex such as #0a84ff, rgb() or oklch()`);
  process.exit(oklch ? 0 : 1);
}
const file = positionals[0];
if (values.help || !file) {
  (values.help ? console.log : console.error)(HELP);
  process.exit(values.help ? 0 : 1);
}
try {
  const css = buildTheme(file);
  if (values.check) console.log(`${file}: good`);
  else if (values.out) {
    writeFileSync(values.out, css);
    console.log(`${file} -> ${values.out}`);
  } else process.stdout.write(css);
} catch (error) {
  console.error(error instanceof ThemeFileError ? error.message : String(error));
  process.exit(1);
}
