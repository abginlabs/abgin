#!/usr/bin/env node
// abgin-theme: a theme file as CSS. `npx -p @abgin/create abgin-theme brand.theme.json -o brand.css`; `--format hex`
// writes its colors as hex (or rgb), `--check` only checks it, and `--oklch #0a84ff` gives a hex or rgb() color as
// oklch(). A theme file takes oklch(), hex and rgb().

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { COLOR_FORMATS, toOklch, writeCssColors, type ColorFormat } from "@abgin/css/theme";
import { buildTheme, ThemeFileError } from "./theme.ts";

const HELP = `Turn an Abgin theme file into CSS, to load after the Abgin stylesheets.

Usage:
  npx -p @abgin/create abgin-theme <file.theme.json> [options]
  npx -p @abgin/create abgin-theme --oklch <color>

Options:
  -o, --out <file>    Write the CSS there. Default: print it
  --format <form>     Write the colors as oklch (the default), hex or rgb. Hex and rgb show
                      only sRGB: a color outside it loses some chroma, and the command says which
  --check             Only check the file, and say what is wrong
  --oklch <color>     Give a hex or rgb() color as oklch()
  -h, --help          Show this help
`;

let parsed: ReturnType<typeof read>;
function read() {
  return parseArgs({
    allowPositionals: true,
    options: {
      out: { type: "string", short: "o" },
      check: { type: "boolean" },
      format: { type: "string" },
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
const format = (values.format ?? "oklch") as ColorFormat;
if (!COLOR_FORMATS.includes(format)) {
  console.error(`--format "${format}" is not a form: ${COLOR_FORMATS.join(", ")}`);
  process.exit(1);
}
try {
  const written = writeCssColors(buildTheme(file), format);
  const css = written.css;
  // What the form did, on stderr, so the CSS on stdout stays clean.
  for (const note of written.moved)
    console.error(`${note.at}: ${note.from} is outside sRGB; written as ${note.to}, with less chroma`);
  for (const note of written.unreadable)
    console.error(`${note.at}: its text reads at ${String(note.ratio)}:1 in this form, under 4.5:1`);
  if (format !== "oklch" && written.formulas.length)
    console.error(`Kept as formulas the browser works out: ${[...new Set(written.formulas)].join(", ")}`);
  if (values.check) console.log(`${file}: good`);
  else if (values.out) {
    writeFileSync(values.out, css);
    console.log(`${file} -> ${values.out}`);
  } else process.stdout.write(css);
} catch (error) {
  console.error(error instanceof ThemeFileError ? error.message : String(error));
  process.exit(1);
}
