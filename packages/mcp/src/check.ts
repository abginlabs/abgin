// Reads a finished page and says what is wrong with it: classes, settings and custom properties that don't exist, colors
// and gaps written by hand, two main actions in one place, and controls nobody has given a name. Everything it calls a
// mistake is one. What only may be wrong is listed apart, so an assistant doesn't "repair" what somebody wanted.

import { nearest } from "./find.ts";
import type { Knowledge } from "./knowledge.ts";
import { looks } from "./looks.ts";
import { classesOf, type Element, readMarkup, wordsIn } from "./markup.ts";

export interface Source {
  readonly name: string;
  readonly text: string;
}

export interface Finding {
  /** `mistake` is surely wrong, `look` may be wanted. */
  readonly kind: "mistake" | "look";
  readonly rule: "class" | "property" | "setting" | "color" | "gap" | "main-action" | "name";
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

export interface CheckOptions {
  /** The classes of the version the project has, when it isn't the one this server knows. */
  readonly installed?: ReadonlySet<string> | undefined;
  /** The project's own stylesheets. */
  readonly ownCss?: string;
}

export interface CheckResult {
  readonly findings: readonly Finding[];
  /** The components of Abgin the page uses. */
  readonly used: readonly string[];
}

const SCRIPT = /\.(?:jsx?|tsx?|mjs)$/i;
const STYLESHEET = /\.(?:css|scss|less)$/i;

/** What other libraries call the same thing, part by part. */
const OTHER_WORDS: Readonly<Record<string, string>> = {
  danger: "error",
  destructive: "error",
  large: "lg",
  small: "sm",
  medium: "md",
  tiny: "xs",
  huge: "xl",
  default: "neutral",
  header: "title",
  heading: "title",
  content: "body",
  footer: "actions",
  bordered: "outline",
  outlined: "outline",
  text: "ghost",
};

/** Utilities of Tailwind that begin like a component of Abgin. */
const TAILWIND =
  /^(?:table-(?:auto|fixed|cell|row|caption|column|(?:header|footer|row|column)-group)|list-(?:disc|decimal|none|inside|outside|item|image-.+)|link-.*\/.*|text-.+|divide-.+|screen-.+|stack-\d+|columns?-.+|range-.+:.+|object-.+|content-.+|size-.+|icon-\[.+)$/;
const PALETTE =
  /^(?:bg|text|border(?:-[xytrblse])?|ring|ring-offset|fill|stroke|from|via|to|divide|outline|decoration|accent|caret|placeholder|shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|taupe|mauve|mist|olive)-\d{2,3}|white|black)(?:\/.+)?$/;

const COLOR =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\((?!\s*from\b)[^)]*\)/i;
const SHADOW = /shadow$|^(?:-webkit-)?(?:mask|filter|backdrop-filter)/i;
const GAP_PROPERTY =
  /^(?:(?:row-|column-)?gap|(?:margin|padding)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?)$/;
/** A length of one's own. Hairlines and nothing are fine. */
const LENGTH = /(?:^|[\s(,+*/-])(?!0(?:px|rem|em)?\b|1px\b)\d*\.?\d+(?:px|rem|em)\b/;

/** The areas people take in at one look, and a button filled with a color (COMPONENT_STANDARD.md, "One main action"). */
const AREAS = new Set(
  "modal-box drawer sheet popover dropdown-menu card data-table toolbar navbar appbar hero empty-state alert toast screen".split(
    " ",
  ),
);
const FILLED = new Set("btn-primary btn-secondary btn-accent btn-info btn-success btn-warning btn-error".split(" "));
const QUIET = new Set("btn-soft btn-outline btn-ghost btn-link dock-item".split(" "));

/** A class without the variants of Tailwind: `md:hover:btn-lg` is `btn-lg`. */
const plain = (name: string): string => name.replace(/^(?:[^[\]]*:)?!?/, "").replace(/!$/, "");

/** Text with every comment as empty space, so the lines stay the same. */
const blank = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));

const lineAt = (text: string, at: number): number => text.slice(0, at).split("\n").length;

/** Whether an attribute is there, in plain HTML or as a binding: `:aria-label`, `[attr.aria-label]`. */
function given({ attributes }: Element, name: string): boolean {
  return [name, `:${name}`, `v-bind:${name}`, `x-bind:${name}`, `[${name}]`, `[attr.${name}]`].some((key) => {
    const value = attributes.get(key);
    return value !== undefined && value.trim() !== "";
  });
}

function ancestor(element: Element, fits: (element: Element) => boolean): Element | undefined {
  let at = element.parent;
  while (at && !fits(at)) at = at.parent;
  return at;
}

const hidden = ({ attributes }: Element): boolean =>
  attributes.has("inert") || /^(?:true|\{true\})$/.test(attributes.get("aria-hidden") ?? "");

export function checkSources(
  { classes, properties, themes }: Knowledge,
  sources: readonly Source[],
  { installed, ownCss = "" }: CheckOptions = {},
): CheckResult {
  const findings: Finding[] = [];
  const used = new Set<string>();
  const known = new Set(Object.keys(classes));
  const properNames = new Set(properties);
  // The first word of every family of classes: `btn` of `btn-primary`.
  const families = new Map<string, string[]>();
  for (const name of known) {
    const family = name.split("-")[0] ?? name;
    families.set(family, [...(families.get(family) ?? []), name]);
  }

  const markups = sources
    .filter(({ name }) => !STYLESHEET.test(name))
    .map((source) => ({ source, markup: readMarkup(source.text, SCRIPT.test(source.name)) }));
  const css = [
    ownCss,
    ...sources.filter(({ name }) => STYLESHEET.test(name)).map(({ text }) => text),
    ...markups.flatMap(({ markup }) => markup.styles.map(({ text }) => text)),
  ].join("\n");
  const own = new Set([...blank(css).matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map(([, name = ""]) => name));
  const defined = new Set(
    [...`${css}\n${sources.map(({ text }) => text).join("\n")}`.matchAll(/(--ab-[\w-]+)["']?\s*[:,]\s*(?!\s*\))/g)].map(
      ([, name = ""]) => name,
    ),
  );

  /** The custom property that was meant. The right words in the wrong order are common: `--ab-separator-color`. */
  const propertyMeant = (name: string): string | undefined => {
    const wordsOf = (text: string): string => text.slice(2).split("-").sort().join(" ");
    const translated = name.replace(/-base$/, "-md");
    return (
      (properNames.has(translated) ? translated : undefined) ??
      properties.find((other) => wordsOf(other) === wordsOf(name)) ??
      nearest(name, properNames)
    );
  };

  /** What was meant by a class that isn't there. */
  const meant = (name: string): string | undefined => {
    const parts = name.split("-");
    const translated = parts.map((part) => OTHER_WORDS[part] ?? part).join("-");
    if (translated !== name && known.has(translated)) return translated;
    return nearest(name, families.get(parts[0] ?? "") ?? []) ?? nearest(name, known);
  };

  function checkClass(name: string, add: (kind: Finding["kind"], rule: Finding["rule"], text: string) => void): void {
    const bare = plain(name);
    if (PALETTE.test(bare)) {
      add("look", "color", `\`${name}\` is a fixed color, so no theme can change it, and dark mode doesn’t either.`);
      return;
    }
    if (/\[[^\]]*\]/.test(bare)) {
      const color = COLOR.exec(bare);
      if (color) add("look", "color", `\`${name}\` holds a color written by hand (${color[0]}).`);
      return;
    }
    if (known.has(bare)) {
      const page = classes[bare];
      if (page) used.add(page);
      // The server may be newer than the project.
      if (installed && !installed.has(bare) && installed.size > 0 && page && !page.startsWith("widget"))
        if ([...installed].some((other) => other.split("-")[0] === bare.split("-")[0]))
          add(
            "mistake",
            "class",
            `\`${bare}\` is newer than the Abgin this project has. Update Abgin, or leave it out.`,
          );
      return;
    }
    if (own.has(bare) || own.has(name) || TAILWIND.test(bare) || /[^\w-]/.test(bare)) return;
    const family = bare.split("-")[0] ?? "";
    // `card` alone is a family. A short first word such as `is` or `my` is none.
    const mine = families.has(family) && known.has(family);
    const suggestion = mine || family === "btn" ? meant(bare) : undefined;
    if (suggestion) add("mistake", "class", `\`${bare}\` doesn’t exist. Did you mean \`${suggestion}\`?`);
    else if (mine && bare !== family)
      add(
        "look",
        "class",
        `\`${bare}\` is no class of Abgin. Read the page \`${classes[family] || family}\` for the classes it has. If it is ` +
          "a class of your own, give it a name that doesn’t begin like a component.",
      );
  }

  function checkCss(text: string, file: string, firstLine: number): void {
    const code = blank(text);
    // Drawings and fonts in a stylesheet are data.
    const rest = code.replace(/url\([^)]*\)/g, (url) => url.replace(/[^\n]/g, " "));
    for (const match of rest.matchAll(/(?<=[;{\s]|^)(-?-?[a-z][\w-]*)\s*:\s*([^;{}]+)(?=[;}]|$)/gi)) {
      const [, property = "", value = ""] = match;
      // A custom property is the place to keep a value of one's own, such as the color of a brand.
      if (property.startsWith("--")) continue;
      const line = firstLine - 1 + lineAt(rest, match.index);
      const color = COLOR.exec(value);
      // A shadow is light and dark, whatever the theme is.
      if (color && !SHADOW.test(property))
        findings.push({
          kind: "look",
          rule: "color",
          file,
          line,
          text: `\`${property}: ${value.trim()}\` has a color written by hand.`,
        });
      if (GAP_PROPERTY.test(property.toLowerCase()) && LENGTH.test(value.replace(/var\([^)]*\)/g, "")))
        findings.push({
          kind: "look",
          rule: "gap",
          file,
          line,
          text: `\`${property}: ${value.trim()}\` is a gap of its own.`,
        });
    }
  }

  function checkProperties({ name: file, text }: Source): void {
    const seen = new Set<string>();
    for (const match of text.matchAll(/var\(\s*(--ab-[a-z][\w-]*)(?![\w-]*[$#{])/g)) {
      const [, name = ""] = match;
      if (properNames.has(name) || defined.has(name) || name.startsWith("--ab-private-") || seen.has(name)) continue;
      if (name.endsWith("-")) continue;
      seen.add(name);
      const suggestion = propertyMeant(name);
      findings.push({
        kind: "mistake",
        rule: "property",
        file,
        line: lineAt(text, match.index),
        text: `\`${name}\` doesn’t exist.${suggestion ? ` Did you mean \`${suggestion}\`?` : ""}`,
      });
    }
  }

  const styleNames = new Set(looks.map(({ name }) => name));
  // `tint` colors a widget after its photo.
  const themeNames = new Set([
    "auto",
    "light",
    "dark",
    "tint",
    ...themes.flatMap(({ name }) => [name, `${name}-light`, `${name}-dark`]),
  ]);

  for (const source of sources) {
    checkProperties(source);
    if (STYLESHEET.test(source.name)) checkCss(source.text, source.name, 1);
  }
  for (const { source, markup } of markups) {
    const file = source.name;
    const labelled = new Set(
      markup.elements.map(({ attributes }) => attributes.get("for") ?? attributes.get("htmlFor")),
    );
    const openLabel = markup.elements.some(({ attributes }) =>
      [...attributes].some(
        ([name, value]) => /^(?::for|v-bind:for|for|htmlFor)$/.test(name) && /[{$<]|^:/.test(name + value),
      ),
    );
    const mains = new Map<Element, Element[]>();
    const classesOfElement = new Map(markup.elements.map((element) => [element, classesOf(element).map(plain)]));
    const has = (element: Element, names: ReadonlySet<string>): boolean =>
      (classesOfElement.get(element) ?? []).some((name) => names.has(name));

    for (const { text, line } of markup.styles) checkCss(text, file, line);
    for (const element of markup.elements) {
      const { attributes, line, name } = element;
      const add = (kind: Finding["kind"], rule: Finding["rule"], text: string): void => {
        findings.push({ kind, rule, file, line, text });
      };
      for (const found of new Set(classesOf(element))) checkClass(found, add);

      const style = attributes.get("style");
      if (style && !style.startsWith("{")) checkCss(style, file, line);

      const look = attributes.get("data-style");
      if (look && /^[a-z-]+$/i.test(look) && !styleNames.has(look))
        add("mistake", "setting", `There is no style \`${look}\`. The styles are ${[...styleNames].join(", ")}.`);
      const theme = attributes.get("data-theme");
      if (
        theme &&
        /^[a-z-]+$/i.test(theme) &&
        !themeNames.has(theme) &&
        !css.includes(`data-theme="${theme}"`) &&
        !css.includes(`data-theme=${theme}`)
      )
        add(
          "look",
          "setting",
          `\`${theme}\` is no theme of Abgin. That is right if it is your own theme. The tool abgin_look lists the others.`,
        );

      // One main action. The second half of a choice never stands beside the first one.
      if (
        /^(?:button|a|input)$|[A-Z]/.test(name) &&
        has(element, FILLED) &&
        !has(element, QUIET) &&
        !ancestor(element, (at) => has(at, new Set(["swipe-actions"])))
      ) {
        const area = ancestor(element, (at) => /^(?:dialog|form)$/.test(at.name) || has(at, AREAS));
        let at: Element | undefined = element;
        let other = false;
        while (at && at !== area) {
          other ||= at.other;
          at = at.parent;
        }
        if (area && !other) mains.set(area, [...(mains.get(area) ?? []), element]);
      }

      // Names for people who can't see the page. What is hidden from them needs none.
      if (hidden(element) || ancestor(element, hidden)) continue;
      const named = ["aria-label", "aria-labelledby", "title"].some((label) => given(element, label));
      const filled = [
        "v-text",
        "v-html",
        "x-text",
        "x-html",
        "dangerouslySetInnerHTML",
        "innerHTML",
        "[innerHTML]",
        "wire:text",
      ].some((key) => attributes.has(key));
      if ((name === "button" || (name === "a" && attributes.has("href"))) && !named && !element.open && !filled)
        if (wordsIn(element) === "")
          add(
            "mistake",
            "name",
            `This ${name === "a" ? "link" : "button"} has no words. Give it an \`aria-label\` that says what it does.`,
          );
      if (
        /^(?:input|select|textarea)$/.test(name) &&
        !/^(?:hidden|submit|button|reset|image)$/.test(attributes.get("type") ?? "") &&
        !named &&
        !element.open &&
        !ancestor(element, (at) => at.name.toLowerCase() === "label")
      ) {
        const id = attributes.get("id");
        const unsure = [...attributes].some(
          ([key, value]) => /^(?::id|v-bind:id|\[id\])$/.test(key) || (key === "id" && /[{$<]/.test(value)),
        );
        if (!unsure && !(id && (labelled.has(id) || openLabel)))
          add(
            "mistake",
            "name",
            `This \`<${name}>\` has no label. Give it a \`<label for>\` with its id, or an \`aria-label\`.`,
          );
      }
      if (
        name === "img" &&
        !["alt", ":alt", "v-bind:alt", "[alt]", "[attr.alt]"].some((key) => attributes.has(key)) &&
        !element.open
      )
        add(
          "mistake",
          "name",
          'This picture has no `alt`. Say what it shows, or write `alt=""` when it only decorates.',
        );
    }
    for (const [area, buttons] of mains)
      if (buttons.length > 1) {
        const what = /^(?:dialog|form)$/.test(area.name)
          ? area.name
          : ((classesOfElement.get(area) ?? []).find((name) => AREAS.has(name)) ?? area.name);
        findings.push({
          kind: "look",
          rule: "main-action",
          file,
          line: area.line,
          text:
            `This \`${what}\` has ${String(buttons.length)} filled buttons (lines ${buttons.map(({ line }) => String(line)).join(", ")}). ` +
            "Keep the main one, and make the others `btn-soft`, `btn-outline` or `btn-ghost`.",
        });
      }
  }
  return { findings, used: [...used].sort() };
}

const ADVICE: Partial<Record<Finding["rule"], string>> = {
  color:
    "Colors: take them from the theme, so every theme and dark mode work: `btn-primary`, `var(--ab-color-primary)`, " +
    "`var(--ab-color-base-content)`. With Tailwind: `bg-primary`, `text-base-content`. A color of the brand belongs in a theme (page `themes`).",
  gap:
    "Gaps: use the five named ones: `var(--ab-gap-tight)`, `-related`, `-group`, `-section`, `-page`. With Tailwind: `gap-related`, " +
    "`p-group`. The gap between two groups is at least twice the gap inside one.",
};
/** After so many of one kind, the rest is a number. */
const MOST = 12;
/** `import { start, tabs } from "@abgin/abgin"`. */
const STARTS = /\bstart\b[^;]*from\s*["']@abgin\/abgin["']/;

const places = (findings: readonly Finding[], several: boolean): string[] => {
  const byText = new Map<string, Finding[]>();
  for (const finding of findings) byText.set(finding.text, [...(byText.get(finding.text) ?? []), finding]);
  const lines = [...byText].map(([text, same]) => {
    const where = [...new Set(same.map(({ file, line }) => (several ? `${file}:${String(line)}` : String(line))))];
    const shown = where.slice(0, 6).join(", ");
    return `- ${several ? "" : where.length > 1 ? "Lines " : "Line "}${shown}${where.length > 6 ? ` and ${String(where.length - 6)} more` : ""}: ${text}`;
  });
  return lines.length > MOST
    ? [...lines.slice(0, MOST), `- And ${String(lines.length - MOST)} more like these.`]
    : lines;
};

/** The result in words. */
export function checkAnswer(
  { pages, extra }: Knowledge,
  sources: readonly Source[],
  { findings, used }: CheckResult,
): string {
  const several = sources.length > 1;
  const mistakes = findings.filter(({ kind }) => kind === "mistake");
  const rest = findings.filter(({ kind }) => kind === "look");
  const parts: string[] = [];
  if (findings.length === 0) parts.push("No mistakes found.");
  if (mistakes.length > 0) parts.push(`# Mistakes\n\n${places(mistakes, several).join("\n")}`);
  if (rest.length > 0) {
    const rules = ["class", "setting", "main-action", "color", "gap"] as const;
    parts.push(
      `# Look at these\n\nThey are not always wrong. Leave what people asked for.\n\n${rules
        .map((rule) => rest.filter((finding) => finding.rule === rule))
        .filter((group) => group.length > 0)
        .map((group) => [...places(group, several), ADVICE[group[0]?.rule ?? "class"] ?? ""].filter(Boolean).join("\n"))
        .join("\n\n")}`,
    );
  }
  // What the files load already needs no word.
  const loads = (text: string): boolean => sources.some((source) => source.text.includes(text));
  const sheets = loads("css/all.css")
    ? []
    : used.flatMap((id) => extra[id] ?? []).filter((sheet) => !loads(sheet.replace("@abgin/abgin/css/", "")));
  const scripts =
    loads("autoInit") || loads("abgin.js") || sources.some(({ text }) => STARTS.test(text))
      ? []
      : pages.filter(({ id, script }) => used.includes(id) && script?.needed).map(({ id }) => id);
  const needs = [
    sheets.length > 0 &&
      `These stylesheets are not in \`standard.css\`, so load them too (Tailwind and the Vite plugin bring them by themselves; without a build, the folder \`components\` is beside \`standard.css\`): ${sheets.map((sheet) => `\`${sheet}\``).join(", ")}.`,
    scripts.length > 0 &&
      `These do nothing without their script: ${scripts.join(", ")}. \`start()\` from \`@abgin/abgin\` starts them all.`,
  ].filter((text) => text !== false);
  if (needs.length > 0) parts.push(`# What this page needs\n\n${needs.map((text) => `- ${text}`).join("\n")}`);
  parts.push(
    "This check reads the code. It can’t see the page, so look at it too: light and dark, wide and on a phone.",
  );
  return parts.join("\n\n");
}
