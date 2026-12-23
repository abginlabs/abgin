// The looks of the fields as data, for a theme that picks one (theme files, "field"). The looks are only values: the
// field-* classes of packages/css/src/components/field.css fill the --ab-field-* slots, and each style fills some of
// them again with its own material (packages/styles/src/<style>/patches/field.css). A theme writes the same values on
// its own element, so every form control in it takes the look from the theme's CSS alone. This reads those stylesheets
// and writes packages/css/src/field-looks.ts; a test fails when the two drift apart.
//
//   node tools/field-looks.ts           checks that src/field-looks.ts is what the stylesheets say
//   node tools/field-looks.ts --write   writes it

import { readFileSync, writeFileSync } from "node:fs";

const LOOKS = ["box", "filled", "outline", "underline", "ghost", "solo", "solo-filled", "solo-inverted"] as const;
const STYLES = ["glass", "neumorphism", "clay", "jelly", "skeuo"] as const;
type Look = (typeof LOOKS)[number];
type Declarations = [string, string][];

/** The rules of a stylesheet that only set --ab-field-* slots: their selector and their declarations, in order. */
function rules(file: string): { selector: string; declarations: Declarations }[] {
  const css = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { selector: string; declarations: Declarations }[] = [];
  for (const match of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const selector = match[1]!.trim().replace(/\s+/g, " ");
    const declarations: Declarations = [];
    for (const part of match[2]!.split(/;(?![^(]*\))/)) {
      const at = part.indexOf(":");
      if (at < 0) continue;
      declarations.push([
        part.slice(0, at).trim(),
        part
          .slice(at + 1)
          .trim()
          .replace(/\s+/g, " "),
      ]);
    }
    out.push({ selector, declarations });
  }
  return out;
}

/** The looks a selector is for, and the style it is scoped to; null for a rule that is not only a look. */
function looksOf(selector: string): { looks: Look[]; style: string | null } | null {
  const style = /^\[data-style="([a-z]+)"\] /.exec(selector)?.[1] ?? null;
  const rest = style ? selector.slice(selector.indexOf("] ") + 2) : selector;
  const list = /^:is\((.*)\)$/.exec(rest)?.[1] ?? rest;
  const names = list.split(",").map((s) => s.trim());
  if (!names.every((n) => /^\.field-[a-z-]+$/.test(n))) return null;
  const looks = names.map((n) => n.slice(7) as Look);
  return looks.every((l) => (LOOKS as readonly string[]).includes(l)) ? { looks, style } : null;
}

const merge = (into: Map<string, string>, declarations: Declarations): void => {
  for (const [key, value] of declarations) into.set(key, value);
};

/** The block every look starts from, then what each look sets on top of it, in Standard. */
const all = new Map<string, string>();
const base = new Map<Look, Map<string, string>>(LOOKS.map((look) => [look, new Map()]));
for (const rule of rules("packages/css/src/components/field.css")) {
  const found = looksOf(rule.selector);
  if (!found || found.style) continue;
  if (found.looks.length === LOOKS.length) merge(all, rule.declarations);
  else for (const look of found.looks) merge(base.get(look)!, rule.declarations);
}

/** What each style sets again, for each look. Glass's patches are for glass alone, so they name no style. */
const styles: Record<string, Partial<Record<Look, Map<string, string>>>> = {};
for (const style of STYLES) {
  const sheets =
    style === "glass"
      ? ["packages/styles/src/glass/patches/field.css"]
      : [`packages/styles/src/${style}/patches/field.css`];
  const own: Partial<Record<Look, Map<string, string>>> = {};
  for (const sheet of sheets)
    for (const rule of rules(sheet)) {
      const found = looksOf(rule.selector);
      if (!found) continue;
      if (found.style && found.style !== style) continue;
      for (const look of found.looks) merge((own[look] ??= new Map()), rule.declarations);
    }
  styles[style] = own;
}

/** Slots as one short text: "fill:transparent;edge:..." for --ab-field-fill and --ab-field-edge. */
const entries = (map: Map<string, string>): string =>
  JSON.stringify(
    [...map]
      .map(([k, v]) => `${k.replace(/^--ab-field-/, "")}:${v.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")")}`)
      .join(";"),
  );
const lines = [
  "// Made by tools/field-looks.ts from the stylesheets of the field looks: change those, then run it with --write.",
  "",
  "/** The looks of the fields, as field.css names them without `field-`. */",
  `export const FIELD_LOOKS = ${JSON.stringify(LOOKS)} as const;`,
  "export type FieldLook = (typeof FIELD_LOOKS)[number];",
  "",
  '// Each is a list of slots, "fill:transparent;edge:..." for --ab-field-fill and --ab-field-edge.',
  "",
  "/** The block every look starts from, in Standard: field-box is only this. */",
  `export const FIELD_LOOK_BASE = ${entries(all)};`,
  "",
  "/** What each look sets on top of it, in Standard. */",
  "export const FIELD_LOOK_SLOTS: Readonly<Record<FieldLook, string>> = {",
  ...LOOKS.map((look) => `  ${JSON.stringify(look)}: ${entries(base.get(look)!)},`),
  "};",
  "",
  "/** What each style sets again for a look, with its own material. */",
  "export const FIELD_LOOK_STYLES: Readonly<Record<string, Partial<Record<FieldLook, string>>>> = {",
  ...STYLES.map(
    (style) =>
      `  ${style}: {\n${Object.entries(styles[style]!)
        .map(([look, map]) => `    ${JSON.stringify(look)}: ${entries(map)},`)
        .join("\n")}\n  },`,
  ),
  "};",
  "",
];
const text = lines.join("\n");
const target = "packages/css/src/field-looks.ts";
if (process.argv.includes("--write")) {
  writeFileSync(target, text);
  console.log(`Wrote ${target}.`);
} else if (readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== text) {
  console.error(`${target} is not what the stylesheets of the field looks say: run node tools/field-looks.ts --write`);
  process.exit(1);
} else console.log(`${target} matches the stylesheets.`);
