// Builds the data of @abgin/tailwind (D-101) from the built @abgin/css style sheets: the global rules (tokens, themes, the
// reset and base, the glass tokens) as Tailwind base styles, and every component, glass, and utility rule with the class
// Tailwind registers it under and its cascade level (scripts/convert.ts). Writes dist/data.js and dist/data.d.ts; the
// plugin applies the options (prefix, glass, components) when Tailwind loads it.
// Usage: node scripts/build.ts (from packages/tailwind, after @abgin/css is built).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "lightningcss";
import { SEMANTIC_ROLES } from "../../css/scripts/components.ts";
import { CONFIG_ATTRIBUTES } from "../../css/scripts/prefix.ts";
import { gateOf, unnest } from "../../styles/scripts/nesting.ts";
import {
  cascadeLevels,
  canMeet,
  parseCss,
  parseSelector,
  propertyGroup,
  specificity,
  splitList,
  subject,
  writeSelector,
  type Complex,
  type CssNode,
  type Declaration,
  type Part,
  type Rule,
} from "./convert.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CSS = join(dirname(createRequire(import.meta.url).resolve("@abgin/css/package.json")), "dist");
/** The styles of @abgin/styles (preview), which the plugin adds by name, like Glass. */
const STYLES = join(dirname(createRequire(import.meta.url).resolve("@abgin/styles/package.json")), "dist");
/** The ready-made theme files of @abgin/css, which a theme file may extend. */
const THEME_FILES = join(CSS, "themes");

/** Stands for the prefix in the data; the plugin replaces it (`""` without a prefix). */
export const PREFIX = "abginprefix0-";
/** Stands for the base classes of the glass components the plugin includes. */
export const ANCHORS = "%abgin-anchors%";
/** Stands for a style's gate in its rules; the plugin puts the gate back. */
export const GATE = "%abgin-gate%";
const LAYERS = ["components", "design", "utilities"] as const;
const GLOBAL_LAYERS = ["reset", "tokens", "base"] as const;

interface Meta {
  name: string;
  base: string;
  requires?: string[];
  /** Classes its JavaScript writes, which no source file contains, by the words that tell the script runs. */
  created?: Record<string, string[]>;
  modifiers: { color: boolean; size: string[]; variant: string[]; shape: string[] };
  css: string;
}

const read = (file: string): string => readFileSync(join(CSS, file), "utf8");
const components = (JSON.parse(read("components.json")) as { components: Meta[] }).components;
/** The component's own classes that its script writes on or in an element with its base class: `.tabs-indicator`. */
const createdBy = (meta: Meta): ReadonlySet<string> =>
  new Set(
    Object.entries(meta.created ?? {})
      .filter(([words]) => words.split(" ").includes(meta.base))
      .flatMap(([, names]) => names.filter((name) => name.startsWith(`${meta.base}-`))),
  );
const options = { prefix: PREFIX, attributes: CONFIG_ATTRIBUTES };

/** A Tailwind CSS-in-JS object; values that repeat a property are arrays. */
type CssObject = { [key: string]: string | string[] | CssObject | CssObject[] };

function declarations(list: readonly Declaration[]): CssObject {
  const out: CssObject = {};
  for (const [property, raw] of list) {
    const value = property === "--ab-prefix" ? `"${PREFIX}"` : raw;
    const seen = out[property];
    out[property] =
      seen === undefined ? value : [...(Array.isArray(seen) ? (seen as string[]) : [seen as string]), value];
  }
  return out;
}

const prefixList = (selector: string): string =>
  splitList(selector)
    .map((s) => writeSelector(parseSelector(s), options))
    .join(", ");

/** At-rules that define a name (a keyframes animation, a position option, a registered property): global styles. */
const DEFINITIONS = ["property", "keyframes", "position-try", "font-face"];
function definition(node: CssNode & { type: "at" }): CssObject {
  const body: CssObject = declarations(node.declarations);
  for (const child of node.children) {
    if (child.type !== "rule") throw new Error(`Unexpected content in @${node.name}`);
    body[child.selector] = declarations(child.declarations);
  }
  return { [`@${node.name} ${node.prelude}`]: body };
}

/** Global rules, in order, as Tailwind base styles: each Abgin layer stays a layer of its own inside Tailwind's base. */
function globalStyles(nodes: readonly CssNode[], layer: string | null = null): CssObject[] {
  const out: CssObject[] = [];
  for (const node of nodes) {
    if (node.type === "statement") continue;
    if (node.type === "rule") {
      if (!layer) throw new Error(`Unlayered rule ${node.selector}`);
      out.push({ [prefixList(node.selector)]: declarations(node.declarations) });
    } else if (node.name === "layer") {
      const name = node.prelude.replace(/^abgin\./, "");
      if (!(GLOBAL_LAYERS as readonly string[]).includes(name)) continue;
      out.push({ [`@layer abgin.${name}`]: globalStyles(node.children, name) });
    } else if (DEFINITIONS.includes(node.name)) {
      out.push(definition(node));
    } else {
      if (!layer) throw new Error(`Unlayered @${node.name}`);
      out.push({ [`@${node.name} ${node.prelude}`.trim()]: globalStyles(node.children, layer) });
    }
  }
  return out;
}

interface Entry extends Rule {
  /** Written selector, with the prefix and the anchor placeholders. */
  readonly selector: string;
  readonly parsed: Complex;
  /** Its last class, or null in a rule without one. */
  readonly last: string | null;
  /** The selector as @abgin/css writes it. */
  readonly source: string;
  readonly conditions: readonly string[];
  readonly declarations: readonly Declaration[];
}

let order = 0;
/**
 * Component, glass, and utility rules of one style sheet, one entry per complex selector. Definitions (`@keyframes`,
 * `@position-try`) go to `defs`; the plugin adds them as base styles when it includes the component.
 */
function entries(
  group: string,
  nodes: readonly CssNode[],
  anchor: string | null,
  defs: CssObject[] = [],
  created: ReadonlySet<string> = new Set(),
  layer = -1,
  conditions: string[] = [],
): Entry[] {
  const out: Entry[] = [];
  for (const node of nodes) {
    if (node.type === "statement") continue;
    if (node.type === "at") {
      if (node.name === "layer") {
        const index = (LAYERS as readonly string[]).indexOf(node.prelude.replace(/^abgin\./, ""));
        if (index >= 0) out.push(...entries(group, node.children, anchor, defs, created, index, conditions));
      } else if (layer >= 0) {
        if (DEFINITIONS.includes(node.name)) {
          if (conditions.length) throw new Error(`@${node.name} inside a condition`);
          defs.push(definition(node));
        } else
          out.push(
            ...entries(group, node.children, anchor, defs, created, layer, [
              ...conditions,
              `@${node.name} ${node.prelude}`.trim(),
            ]),
          );
      }
      continue;
    }
    if (layer < 0) continue;
    for (const text of splitList(node.selector)) {
      const selector = parseSelector(text);
      const last = [...selector].reverse().find((p): p is Part & { kind: "class" } => p.kind === "class") ?? null;
      // A rule for something the script makes is registered under the base class, which the page does have.
      const key = anchor && last && created.has(last.name) ? null : last;
      const rule = {
        parsed: selector,
        last: last?.name ?? null,
        source: text,
        conditions,
        declarations: node.declarations,
        layer,
        group,
        key: key ? key.name : (anchor ?? ""),
        order: order++,
        specificity: specificity(selector),
        subject: subject(selector),
        properties: node.declarations.map(([p]) => p),
      };
      if (key) out.push({ ...rule, selector: writeSelector(selector, { ...options, key }) });
      else
        for (const at of anchor === ANCHORS ? [anchor] : [anchor, ...others(text, anchor)])
          out.push({ ...rule, selector: anchored(selector, at, text) });
    }
  }
  return out;
}

/** The components besides that of `anchor` whose base class a list in the selector names: `:is(.checkbox, .radio)`. */
function others(text: string, anchor: string | null): string[] {
  const named = [...text.matchAll(/:is\(([^()]*)\)/g)].flatMap(([, list = ""]) => list.split(/,\s*/));
  return components
    .filter((meta) => named.includes(`.${meta.base}`))
    .map(anchorOf)
    .filter((other) => other !== anchor);
}

/**
 * A selector without a class of its own, registered under `anchor`: `:is(:where(.btn:not(*)), [data-x])` matches what
 * `[data-x]` matches, with its specificity. A pseudo-element stays outside `:is()`.
 */
function anchored(selector: Complex, anchor: string | null, text: string): string {
  if (!anchor) throw new Error(`${text}: a selector without a class outside a component`);
  const at = selector.findIndex((p) => p.kind === "pseudo" && p.element);
  const head = at < 0 ? selector : selector.slice(0, at);
  const tail = at < 0 ? [] : selector.slice(at);
  const written = head.length ? writeSelector(head, { ...options, key: null }) : "*";
  return `:is(:where(${anchor}), ${written})${tail.length ? writeSelector(tail, { ...options, key: null }) : ""}`;
}

// The styles of @abgin/styles, Glass among them.
interface StyleManifest {
  designs: Record<string, { label: string; css: string; patches: Record<string, string> }>;
}
const styleManifest = JSON.parse(readFileSync(join(STYLES, "styles.json"), "utf8")) as StyleManifest;
const inStyles = (path: string): string => readFileSync(join(STYLES, path.replace(/^@abgin\/styles\//, "")), "utf8");
const glassPack = styleManifest.designs["glass"];
if (!glassPack) throw new Error("@abgin/tailwind: @abgin/styles has no Glass");

// Read every style sheet in the order of a page with Standard and Glass: tokens and base, the components, the glass,
// the utilities.
const tokens = parseCss(read("tokens.css"));
const base = parseCss(read("base.css"));
const glassBaseNodes = parseCss(inStyles(glassPack.css));
const parsed = components.map((meta) => {
  const patch = glassPack.patches[meta.name];
  return { meta, standard: parseCss(read(meta.css)), glass: patch ? parseCss(inStyles(patch)) : null };
});
/** A function has a capital letter in its name and no prefix. */
const anchorFor = (word: string): string => `.${/[A-Z]/.test(word) ? "" : PREFIX}${word}:not(*)`;
const anchorOf = (meta: Meta): string => anchorFor(meta.base);
const standard = parsed.map((c) => {
  const defs: CssObject[] = [];
  return { ...c, defs, rules: entries(c.meta.name, c.standard, anchorOf(c.meta), defs, createdBy(c.meta)) };
});
const glassDefs: CssObject[] = [];
const glassGlobal = entries("glass", glassBaseNodes, ANCHORS, glassDefs);
const glass = parsed.map((c) => {
  const defs: CssObject[] = [];
  return { ...c, defs, rules: c.glass ? entries(c.meta.name, c.glass, anchorOf(c.meta), defs, createdBy(c.meta)) : [] };
});
// The utilities, then the text classes of type.css: each emitted only when Tailwind finds its class.
const utilities = [
  ...entries("utilities", parseCss(read("utilities.css")), null),
  ...entries("utilities", parseCss(read("type.css")), null),
];
if (glassDefs.length || glass.some((c) => c.defs.length)) throw new Error("Definitions in a glass layer");

// The other styles. Each file holds its rules in one nesting gate (packages/styles/scripts/nesting.ts); the converter
// reads them without the nesting, every rule with the gate on the element it styles. A style's base rules are global like
// Glass's, and each patch belongs to its component.
const flat = (path: string): CssNode[] => {
  const file = join(STYLES, path.replace(/^@abgin\/styles\//, ""));
  // Printed by Lightning CSS first, as @abgin/css is, so values are written alike (`.5`, not `0.5`).
  return parseCss(unnest(transform({ filename: file, code: readFileSync(file) }).code.toString()));
};
const metaOf = new Map(components.map((meta) => [meta.name, meta]));
const styleSheets = Object.entries(styleManifest.designs)
  .filter(([name]) => name !== "glass")
  .map(([name, design]) => {
    const defs: CssObject[] = [];
    const global = entries(name, flat(design.css), ANCHORS, defs).map((e) => ({ ...e, family: `${name} base` }));
    const patches = Object.entries(design.patches).map(([component, path]): [string, Entry[]] => {
      const meta = metaOf.get(component);
      if (!meta) throw new Error(`${name}: no component "${component}"`);
      const rules = entries(`${name}:${component}`, flat(path), anchorOf(meta), defs, createdBy(meta));
      return [component, rules.map((e) => ({ ...e, family: name }))];
    });
    return { name, label: design.label, defs, global, patches };
  });

/**
 * What a script writes besides the classes above: those of other components (the round `btn` that closes a gallery), and
 * everything it writes where no element of the page tells of it (`createToaster`). Each such rule is registered once
 * more, under the word in the sources that tells the script runs. A rule that needs a class the script doesn't write
 * stays out.
 */
function borrowed(meta: Meta, rulesOf: (component: string) => readonly Entry[]): (readonly [Entry, Entry])[] {
  const own = createdBy(meta);
  return Object.entries(meta.created ?? {}).flatMap(([words, names]) =>
    words.split(" ").flatMap((word) => {
      const wanted = new Set(word === meta.base ? names.filter((name) => !own.has(name) && name !== meta.base) : names);
      if (!wanted.size) return [];
      const known = new Set([...names, ...own, word]);
      const anchor = anchorFor(word);
      return components.flatMap((other) =>
        rulesOf(other.name)
          .filter(
            (rule) =>
              wanted.has(rule.last ?? other.base) &&
              rule.parsed.every((part) => part.kind !== "class" || known.has(part.name)),
          )
          .map((rule) => [rule, { ...rule, selector: anchored(rule.parsed, anchor, rule.source) }] as const),
      );
    }),
  );
}

// Exclusive modifier families: an element never has two sizes, two colors, two variants, or two shapes of one component.
const exclusive = new Map<string, string>();
for (const meta of components) {
  const families = {
    color: meta.modifiers.color ? [...SEMANTIC_ROLES] : [],
    size: meta.modifiers.size,
    variant: meta.modifiers.variant,
    shape: meta.modifiers.shape,
  };
  for (const [family, names] of Object.entries(families))
    for (const name of names) exclusive.set(`${meta.base}-${name}`, `${meta.name}:${family}`);
}
// Nor two text styles of type.css (TYPE.md): an element takes one, and only type-muted goes with any; type-headings
// is set on a part of the page, not on the text. Without this, every text style would have to beat every one before
// it, one cascade level each.
for (const name of new Set([...read("type.css").matchAll(/\.type-([a-z0-9-]+)/g)].map((m) => m[1] ?? "")))
  if (name !== "muted" && name !== "headings") exclusive.set(`type-${name}`, "type:style");

/** One property of a global rule, or a shorthand with its longhands (propertyGroup). */
interface Piece {
  readonly entry: Entry;
  readonly group: string;
}
/**
 * Which pieces of the global rules a component needs beside its own rules: what one of its rules can set on the same
 * element, and every piece of the same kind that such a piece can meet. They are registered with the component, so its
 * rules and they are weighed against each other. Each global rule is a base style too, written once, which is enough
 * for every other element: so a page with many components doesn't repeat all of them for each. A property's winner is
 * decided for each property alone, so a rule in pieces styles what it styled whole.
 */
function neededBy(rules: readonly Rule[], pieces: readonly Piece[]): ReadonlySet<Piece> {
  const same = (group: string, property: string): boolean =>
    group === "all" || property === "all" || group === propertyGroup(property);
  const needed = new Set(
    pieces.filter(({ entry, group }) =>
      rules.some(
        (rule) => rule.properties.some((p) => same(group, p)) && canMeet(entry.subject, rule.subject, exclusive),
      ),
    ),
  );
  // A set visits what is added while it is read.
  for (const piece of needed) neighbors(piece, pieces).forEach((other) => needed.add(other));
  return needed;
}
const met = new Map<Piece, readonly Piece[]>();
function neighbors(piece: Piece, pieces: readonly Piece[]): readonly Piece[] {
  const { entry, group } = piece;
  const known =
    met.get(piece) ??
    pieces.filter(
      (other) =>
        (other.group === group || other.group === "all" || group === "all") &&
        (other.entry === entry || canMeet(entry.subject, other.entry.subject, exclusive)),
    );
  met.set(piece, known);
  return known;
}

// The global rules of Glass and of every style, weighed together: a page can hold several styles, and a rule of one
// (`:where([data-style])`) can meet the region of another.
const pieces: Piece[] = [...glassGlobal, ...styleSheets.flatMap((sheet) => sheet.global)].flatMap((entry) =>
  [...new Set(entry.properties.map(propertyGroup))].map((group) => ({ entry, group })),
);
const ruleSets = [
  standard.map((c) => [c.meta.name, c.rules] as const),
  glass.map((c) => [c.meta.name, c.rules] as const),
  ...styleSheets.map((sheet) => sheet.patches),
].map((list) => new Map<string, readonly Entry[]>(list));
/** The component a class belongs to: the one with the longest base class it starts with. */
const byLength = [...components].sort((a, b) => b.base.length - a.base.length);
const ownerOf = (name: string): string | undefined =>
  byLength.find((meta) => name === meta.base || name.startsWith(`${meta.base}-`))?.name;
// By the class a rule is registered under, not by the file it stands in: a file may style the parts of two components.
const rulesOf = new Map<string, Entry[]>(components.map((meta) => [meta.name, []]));
for (const rules of ruleSets)
  for (const [file, list] of rules)
    for (const rule of list)
      for (const name of new Set([file, ownerOf(rule.last ?? "") ?? file])) rulesOf.get(name)?.push(rule);
const needed = components.map((meta) =>
  neededBy(
    [
      ...(rulesOf.get(meta.name) ?? []),
      ...ruleSets.flatMap((of) => borrowed(meta, (name) => of.get(name) ?? []).map(([, copy]) => copy)),
    ],
    pieces,
  ),
);
/** The components that need an anchored rule. */
const neededIn = new Map<Entry, ReadonlySet<Meta>>();
/** Global rules in as many parts as there are different sets of components that need them. */
const anchoredOf = (list: readonly Entry[]): Entry[] =>
  list.flatMap((entry) => {
    const parts = new Map<string, string[]>();
    for (const piece of pieces.filter((p) => p.entry === entry)) {
      const who = components.filter((_, index) => needed[index]?.has(piece)).map((meta) => meta.name);
      if (who.length) parts.set(who.join(" "), [...(parts.get(who.join(" ")) ?? []), piece.group]);
    }
    return [...parts].map(([who, groups]) => {
      const kept = entry.declarations.filter(([p]) => groups.includes(propertyGroup(p)));
      const part: Entry = { ...entry, declarations: kept, properties: kept.map(([p]) => p) };
      const names = who.split(" ");
      neededIn.set(part, new Set(components.filter((meta) => names.includes(meta.name))));
      return part;
    });
  });
const glassAnchored = anchoredOf(glassGlobal);
const styles = styleSheets.map((sheet) => ({ ...sheet, anchored: anchoredOf(sheet.global) }));

const all: Entry[] = [
  ...standard.flatMap((c) => c.rules),
  ...glassAnchored,
  ...glass.flatMap((c) => c.rules),
  ...styles.flatMap((style) => [...style.anchored, ...style.patches.flatMap(([, rules]) => rules)]),
  ...utilities,
];
const levels = cascadeLevels(
  all.map((e) => ({ ...e, subject: { ...e.subject, classes: e.subject.classes } })),
  exclusive,
);
const levelOf = new Map(all.map((e, i) => [e, levels[i] ?? 0]));
const depth = Math.max(...levels) + 1;

/** Where the global rules a component needs are registered: under its base class, and under a function that makes it. */
const anchorsOf = (meta: Meta): string[] => [
  ...new Set([meta.base, ...Object.keys(meta.created ?? {}).flatMap((key) => key.split(" "))].map(anchorFor)),
];

// A rule written once more keeps the level of the first.
const again = (meta: Meta, rulesOf: (component: string) => readonly Entry[]): Entry[] =>
  borrowed(meta, rulesOf).map(([rule, copy]) => {
    levelOf.set(copy, levelOf.get(rule) ?? 0);
    return copy;
  });
const rulesIn =
  (list: readonly { meta: Meta; rules: readonly Entry[] }[]) =>
  (name: string): readonly Entry[] =>
    list.find((c) => c.meta.name === name)?.rules ?? [];

/** The anchored rules of `list` that a component needs, by their place in it. */
const needs = (meta: Meta, list: readonly Entry[]): number[] =>
  list.flatMap((e, index) => (neededIn.get(e)?.has(meta) ? [index] : []));

type Compact = [selector: string, level: number, conditions: string[], declarations: CssObject];
const compact = (list: readonly Entry[]): Compact[] =>
  list.map((e) => [e.selector, levelOf.get(e) ?? 0, [...e.conditions], declarations(e.declarations)]);

interface StyleOut {
  label: string;
  base: CssObject[];
  global: Compact[];
  components: Record<string, { rules: Compact[]; anchors: string[]; needs: number[] }>;
}
/**
 * The style's data with its gate (packages/styles/scripts/nesting.ts), which every rule holds, written once as `gate`
 * and named by GATE in the rules: the plugin puts it back.
 */
function gated(name: string, style: StyleOut): StyleOut & { gate: string } {
  const gate = prefixList(gateOf(name));
  const json = JSON.stringify(style);
  const text = JSON.stringify(gate).slice(1, -1);
  if (!json.includes(text)) throw new Error(`${name}: no rule holds the gate`);
  return { ...(JSON.parse(json.replaceAll(text, GATE)) as StyleOut), gate };
}

/** The color tokens, for Tailwind's color utilities (`bg-primary`, `text-base-content/70`). */
const colors = [
  ...new Set([...read("tokens.css").matchAll(/--ab-color-([a-z0-9-]+):/g)].map((m) => m[1] ?? "")),
].sort();

const data = {
  version: (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string }).version,
  prefix: PREFIX,
  anchors: ANCHORS,
  gate: GATE,
  depth,
  colors,
  // The order of Abgin's layers inside Tailwind's base layer, as @abgin/css declares it.
  base: [
    { [`@layer ${GLOBAL_LAYERS.map((l) => `abgin.${l}`).join(", ")}, abgin.design`]: {} },
    ...globalStyles(tokens),
    ...globalStyles(base),
  ],
  glassBase: [
    ...globalStyles(glassBaseNodes),
    {
      "@layer abgin.design": glassGlobal.map((e) => {
        let body: CssObject = declarations(e.declarations);
        for (const condition of [...e.conditions].reverse()) body = { [condition]: body };
        return { [prefixList(e.source)]: body };
      }),
    },
  ],
  glassGlobal: compact(glassAnchored),
  components: Object.fromEntries(
    standard.map((c, index) => [
      c.meta.name,
      {
        base: c.meta.base,
        requires: c.meta.requires ?? [],
        defs: c.defs,
        standard: compact([...c.rules, ...again(c.meta, rulesIn(standard))]),
        glass: compact([...(glass[index]?.rules ?? []), ...again(c.meta, rulesIn(glass))]),
        anchors: anchorsOf(c.meta),
        needs: needs(c.meta, glassAnchored),
      },
    ]),
  ),
  utilities: compact(utilities),
  // The ready-made themes of @abgin/css (themes.json), as base styles: each light and dark one in the tokens layer.
  themes: Object.fromEntries(
    (JSON.parse(read("themes.json")) as { themes: { name: string; label: string; css: string }[] }).themes.map((t) => [
      t.name,
      { label: t.label, base: globalStyles(parseCss(read(t.css))) },
    ]),
  ),
  // What a theme file needs at run time (src/theme-file.ts): the tokens, the ready-made themes, and the attributes the
  // prefix renames.
  themeFiles: {
    tokens: JSON.parse(read("tokens.json")) as unknown,
    themes: Object.fromEntries(
      readdirSync(THEME_FILES)
        .filter((name) => name.endsWith(".theme.json"))
        .map((name) => [
          name.slice(0, -".theme.json".length),
          JSON.parse(readFileSync(join(THEME_FILES, name), "utf8")) as unknown,
        ]),
    ),
    attributes: [...CONFIG_ATTRIBUTES],
  },
  styles: Object.fromEntries(
    styles.map((style) => [
      style.name,
      gated(style.name, {
        label: style.label,
        base: [
          ...style.defs,
          {
            "@layer abgin.design": style.global.map((e) => {
              let body: CssObject = declarations(e.declarations);
              for (const condition of [...e.conditions].reverse()) body = { [condition]: body };
              return { [prefixList(e.source)]: body };
            }),
          },
        ],
        global: compact(style.anchored),
        components: Object.fromEntries(
          components.flatMap((meta) => {
            const patches = new Map(style.patches);
            const own = patches.get(meta.name) ?? [];
            const more = again(meta, (component) => patches.get(component) ?? []);
            const global = needs(meta, style.anchored);
            if (!own.length && !more.length && !global.length) return [];
            return [
              [
                meta.name,
                {
                  rules: compact([...own, ...more]),
                  anchors: anchorsOf(meta),
                  needs: global,
                },
              ],
            ];
          }),
        ),
      }),
    ]),
  ),
};

mkdirSync(join(ROOT, "dist", "engine"), { recursive: true });
// The theme file engine of @abgin/css, as it is built there (src/theme-file.ts and what it imports): the plugin turns a
// theme file into CSS with it, so it needs @abgin/css only to build.
const engine = new Set<string>();
const take = (file: string): void => {
  if (engine.has(file)) return;
  engine.add(file);
  for (const [, next] of read(file).matchAll(/from "\.\/([\w-]+\.js)"/g)) if (next) take(next);
};
take("theme-file.js");
for (const file of engine)
  for (const name of [file, file.replace(/\.js$/, ".d.ts")])
    // Without the source map lines: the maps stay in @abgin/css.
    writeFileSync(join(ROOT, "dist", "engine", name), read(name).replace(/\n\/\/# sourceMappingURL=\S+\s*$/, "\n"));
writeFileSync(
  join(ROOT, "dist", "data.js"),
  `// Generated by scripts/build.ts from @abgin/css ${data.version}; do not edit.\nexport default ${JSON.stringify(data)};\n`,
);
writeFileSync(
  join(ROOT, "dist", "data.d.ts"),
  `// Generated by scripts/build.ts; do not edit.
export type CssObject = { [key: string]: string | string[] | CssObject | CssObject[] };
/** [selector, cascade level, conditions, declarations] */
export type Entry = [selector: string, level: number, conditions: string[], declarations: CssObject];
export interface ComponentData {
  base: string;
  requires: string[];
  /** Keyframes and position options of the component, as base styles. */
  defs: CssObject[];
  standard: Entry[];
  glass: Entry[];
  /** Where Glass's global rules are registered for this component, and which of them, by their place in glassGlobal. */
  anchors: string[];
  needs: number[];
}
export interface Data {
  version: string;
  prefix: string;
  anchors: string;
  /** Stands for a style's gate in its rules. */
  gate: string;
  depth: number;
  /** Names of the color tokens: primary for --ab-color-primary. */
  colors: string[];
  base: CssObject[];
  glassBase: CssObject[];
  glassGlobal: Entry[];
  components: Record<string, ComponentData>;
  utilities: Entry[];
  /** The ready-made themes of @abgin/css, by name. */
  themes: Record<string, { label: string; base: CssObject[] }>;
  /** What a theme file needs: the tokens of @abgin/css, its ready-made theme files, and the attributes a prefix renames. */
  themeFiles: { tokens: unknown; themes: Record<string, unknown>; attributes: string[] };
  /** The styles of @abgin/styles (preview), by name. */
  styles: Record<string, StyleData>;
}
export interface StyleData {
  label: string;
  /** The gate each rule of the style holds; the rules name it by Data.gate. */
  gate: string;
  /** Registered properties and the global rules, as base styles. */
  base: CssObject[];
  /** The global rules a component rule can conflict with, registered under the components that need them. */
  global: Entry[];
  /** The patches of the style, by component, where the global rules are registered for it, and which of them. */
  components: Record<string, { rules: Entry[]; anchors: string[]; needs: number[] }>;
}
declare const data: Data;
export default data;
`,
);
const counts = all.length;
const histogram = levels.reduce<number[]>((h, l) => ((h[l] = (h[l] ?? 0) + 1), h), []);
console.log(
  `@abgin/tailwind: ${String(counts)} rules of ${String(components.length)} components, ${String(depth)} cascade levels ` +
    `(${histogram.map((n, l) => `${String(l)}: ${String(n)}`).join(", ")}).`,
);
