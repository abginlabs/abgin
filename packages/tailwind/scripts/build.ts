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
      out.push({
        selector: key ? writeSelector(selector, { ...options, key }) : anchored(selector, anchor, text),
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
      });
    }
  }
  return out;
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

/**
 * Splits global rules by what a component rule can conflict with, property by property: the declarations of a property
 * that a rule of `against` can set on the same element are registered under the base class of every component the
 * plugin includes (one copy each), as is a property of the same kind that such a declaration can meet; the rest of the
 * rule is a base style, written once. A property's winner is decided for each property alone, so a rule split in two
 * styles what it styled whole.
 */
function splitGlobal(
  global: readonly Entry[],
  against: readonly Rule[],
): Map<Entry, { anchored?: Entry; design?: Entry }> {
  const groupsOf = (e: Rule): Set<string> => new Set(e.properties.map(propertyGroup));
  const touches = (group: string, other: Rule): boolean =>
    group === "all" || other.properties.some((p) => p === "all" || propertyGroup(p) === group);
  const held = new Map<Entry, Set<string>>(global.map((e) => [e, new Set<string>()]));
  for (const e of global)
    for (const group of groupsOf(e))
      if (against.some((o) => touches(group, o) && canMeet(e.subject, o.subject, exclusive))) held.get(e)?.add(group);
  // A property that can meet an anchored one of its kind must stay in the same layer as it.
  for (let grown = true; grown;) {
    grown = false;
    for (const e of global)
      for (const group of groupsOf(e)) {
        if (held.get(e)?.has(group)) continue;
        const meets = global.some(
          (f) =>
            f !== e &&
            [...(held.get(f) ?? [])].some((g) => g === group || g === "all" || group === "all") &&
            canMeet(e.subject, f.subject, exclusive),
        );
        if (meets) {
          held.get(e)?.add(group);
          grown = true;
        }
      }
  }
  const part = (e: Entry, keep: (property: string) => boolean): Entry => {
    const declarations = e.declarations.filter(([p]) => keep(p));
    return { ...e, declarations, properties: declarations.map(([p]) => p) };
  };
  const parts = new Map<Entry, { anchored?: Entry; design?: Entry }>();
  for (const e of global) {
    const groups = held.get(e) ?? new Set<string>();
    const isHeld = (p: string): boolean => groups.has("all") || groups.has(propertyGroup(p));
    const inAnchor = part(e, isHeld);
    const inBase = part(e, (p) => !isHeld(p));
    parts.set(e, {
      ...(inAnchor.declarations.length ? { anchored: inAnchor } : {}),
      ...(inBase.declarations.length ? { design: inBase } : {}),
    });
  }
  return parts;
}

// The global rules of Glass and of every style, split together, against the component rules and the styles' patches:
// a page can hold several styles, and a rule of one (`:where([data-style])`) can meet the region of another. What no
// component rule can conflict with is a base style, in a layer after the tokens.
const componentRules = [...standard.flatMap((c) => c.rules), ...glass.flatMap((c) => c.rules), ...utilities];
const split = splitGlobal(
  [...glassGlobal, ...styleSheets.flatMap((sheet) => sheet.global)],
  [...componentRules, ...styleSheets.flatMap((sheet) => sheet.patches.flatMap(([, rules]) => rules))],
);
const anchoredOf = (list: readonly Entry[]): Entry[] => list.flatMap((e) => split.get(e)?.anchored ?? []);
const designOf = (list: readonly Entry[]): Entry[] => list.flatMap((e) => split.get(e)?.design ?? []);
const glassAnchored = anchoredOf(glassGlobal);
const glassDesign = designOf(glassGlobal);
const styles = styleSheets.map((sheet) => ({
  ...sheet,
  anchored: anchoredOf(sheet.global),
  design: designOf(sheet.global),
}));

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

/**
 * Where a style's global rules are registered for a component it draws: under the base class, and under a function
 * whose elements it draws too.
 */
const anchorsOf = (meta: Meta, own: number, more: readonly Entry[]): string[] => {
  const words = Object.keys(meta.created ?? {}).flatMap((key) => key.split(" "));
  return [
    ...(own ? [anchorOf(meta)] : []),
    ...words.map(anchorFor).filter((a) => !(own && a === anchorOf(meta)) && more.some((e) => e.selector.includes(a))),
  ];
};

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

type Compact = [selector: string, level: number, conditions: string[], declarations: CssObject];
const compact = (list: readonly Entry[]): Compact[] =>
  list.map((e) => [e.selector, levelOf.get(e) ?? 0, [...e.conditions], declarations(e.declarations)]);

interface StyleOut {
  label: string;
  base: CssObject[];
  global: Compact[];
  components: Record<string, { rules: Compact[]; anchors: string[] }>;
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
      "@layer abgin.design": glassDesign.map((e) => {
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
        ...((own, more) => ({ glass: compact([...own, ...more]), anchors: anchorsOf(c.meta, own.length, more) }))(
          glass[index]?.rules ?? [],
          again(c.meta, rulesIn(glass)),
        ),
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
            "@layer abgin.design": style.design.map((e) => {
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
            if (!own.length && !more.length) return [];
            return [[meta.name, { rules: compact([...own, ...more]), anchors: anchorsOf(meta, own.length, more) }]];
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
  /** Where Glass's global rules are registered for this component. */
  anchors: string[];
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
  /** Registered properties and the rules no component rule conflicts with, as base styles. */
  base: CssObject[];
  /** Global rules registered under every component the style patches that the plugin includes. */
  global: Entry[];
  /** The patches of the style, by component, and where the global rules are registered for it. */
  components: Record<string, { rules: Entry[]; anchors: string[] }>;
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
