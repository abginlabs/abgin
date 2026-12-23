// The lint of the style files (docs/LOOK_CONTRACT.md, section 4, rule 6). A style fills in slots and tokens; a real
// property it sets on a component, such as `box-shadow` or `text-transform`, is a special case, and every one is listed
// in one place per style, with a line that says why: the `special` field of its manifest (src/glass/special.json for
// Glass). The list is by file, `base` for the style's stylesheet and the name of the component for a patch, and names
// each property. A property the list doesn't name fails the build, and so does a listed one the file no longer sets, so
// the list stays as short as the style.
//
// A style draws with one free pseudo-element per part (section 4, rule 2): components.json says, for each part that draws
// with one of its own, which it leaves free. A real property on a pseudo-element the component draws with is a special
// case too, and its entry names that pseudo-element in `own` (`knob::before`).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pseudoRules, PSEUDOS, type Pseudo } from "../../css/scripts/pseudo.ts";

/** One special case of a style: why it can't be said with slots, and the properties it sets. */
export interface Special {
  readonly why: string;
  readonly properties: readonly string[];
  /** The pseudo-elements of the component it draws on, which the component draws with too: `knob::before`. */
  readonly own?: readonly string[];
}

/** The parts of the components: every class, and what the parts that draw with a pseudo-element leave free. */
export interface Parts {
  readonly known: ReadonlySet<string>;
  readonly free: ReadonlyMap<string, readonly Pseudo[]>;
}

/** The parts as the built @abgin/css publishes them (`dist` holds classes.json and components.json). */
export function readParts(dist: string): Parts {
  const classes = JSON.parse(readFileSync(join(dist, "classes.json"), "utf8")) as {
    components: Record<string, { classes: string[] }>;
  };
  const components = JSON.parse(readFileSync(join(dist, "components.json"), "utf8")) as {
    components: { free?: Record<string, Pseudo[]> }[];
  };
  return {
    known: new Set(Object.values(classes.components).flatMap((c) => c.classes)),
    free: new Map(components.components.flatMap((c) => Object.entries(c.free ?? {}))),
  };
}

/**
 * The pseudo-elements a file of a style draws on (sets a real property), against what each part leaves free. A drawing
 * on one the component draws with must be listed in `own` of the file's special case. Adds each free pseudo-element it
 * draws on to `layers` (by class), so the whole style can be checked for one layer per part.
 */
export function checkPseudo(
  name: string,
  key: string,
  css: string,
  parts: Parts,
  special: Readonly<Record<string, Special>>,
  layers: Map<string, Set<Pseudo>>,
): string[] {
  const problems = new Set<string>();
  const own = new Set(special[key]?.own ?? []);
  const drawn = new Set<string>();
  for (const { className, pseudo, raw } of pseudoRules(css, parts.known)) {
    if (!raw.length) continue;
    const free = parts.free.get(className) ?? PSEUDOS;
    const id = `${className}::${pseudo}`;
    drawn.add(id);
    if (free.includes(pseudo)) layers.set(className, (layers.get(className) ?? new Set()).add(pseudo));
    else if (!own.has(id))
      problems.add(
        `${name}: draws on .${id}, which the component draws with (components.json leaves ${free.length ? free.map((p) => `::${p}`).join(" and ") : "nothing"} free). Use a free one, or list it in \`own\` of the special case (${key}), with why`,
      );
  }
  for (const id of own)
    if (!drawn.has(id))
      problems.add(`${name}: its special case "${key}" lists ${id} in own, which it no longer draws on`);
  return [...problems];
}

/** The problems of a whole style: a part it draws on with both free pseudo-elements. */
export function checkLayers(style: string, layers: ReadonlyMap<string, ReadonlySet<Pseudo>>): string[] {
  return [...layers]
    .filter(([, drawn]) => drawn.size > 1)
    .map(
      ([className]) =>
        `${style}: draws on both ::before and ::after of .${className}; a style gets one extra layer per part`,
    );
}

/** At-rules whose declarations are not properties of an element. */
const NOT_ELEMENTS = /^@(property|keyframes|font-face|counter-style|font-palette-values)\b/;

/** The real properties a stylesheet sets on elements, each with the selector it sits under. */
export function rawProperties(css: string): { property: string; selector: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
  const found: { property: string; selector: string }[] = [];
  const stack: string[] = [];
  let part = "";
  const declaration = (): void => {
    const match = /^\s*([a-z][a-z-]*)\s*:/.exec(part);
    if (match && !stack.some((s) => NOT_ELEMENTS.test(s)))
      found.push({ property: match[1]!, selector: stack.filter((s) => !s.startsWith("@")).join(" ") });
    part = "";
  };
  for (const c of text) {
    if (c === "{") {
      stack.push(part.trim().replace(/\s+/g, " "));
      part = "";
    } else if (c === "}") {
      declaration();
      stack.pop();
    } else if (c === ";") declaration();
    else part += c;
  }
  return found;
}

/** The problems of one file of a style against its list: `key` is `base` or the component of a patch. */
export function checkSpecial(
  name: string,
  key: string,
  css: string,
  special: Readonly<Record<string, Special>>,
): string[] {
  const problems: string[] = [];
  const set = new Set(rawProperties(css).map((r) => r.property));
  const listed = special[key];
  for (const property of set)
    if (!listed?.properties.includes(property))
      problems.push(
        `${name}: sets ${property} on a component. Fill in a slot instead, or list it in the style's special cases (${key}), with why`,
      );
  for (const property of listed?.properties ?? [])
    if (!set.has(property))
      problems.push(`${name}: its special case "${key}" lists ${property}, which it no longer sets`);
  if (listed && !listed.why.trim()) problems.push(`${name}: its special case "${key}" says no why`);
  return problems;
}

/** The problems of a list itself: a case for a file the style doesn't have. */
export function unusedCases(style: string, special: Readonly<Record<string, Special>>, keys: Set<string>): string[] {
  return Object.keys(special)
    .filter((key) => !keys.has(key))
    .map((key) => `${style}: its special case "${key}" is for a file it doesn't have`);
}
