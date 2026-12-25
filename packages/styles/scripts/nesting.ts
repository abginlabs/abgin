// A region of another design inside a style (Standard, Glass, another style) must look and move as it does on its
// own. Two things would carry the style into it, and the build takes both away:
//
//   1. The style's rules. All of them sit in one gate, a rule in :where() that holds them by CSS nesting, and each
//      one ends its subject with &: [data-style="clay"] .btn& styles a button only where the gate lets it, which is
//      not inside a region of another design within the style, unless the style starts again in there. The gate weighs
//      nothing, so no rule weighs more than it did, and it is written once a file, not once a rule. Like Glass, it is
//      exact for two levels of nesting.
//   2. The tokens the style sets on its region, which are inherited: its colors, its motion, its typeface. A region of
//      another design inside the style takes the values of the theme and of Standard again. A theme made with
//      @abgin/css/theme keeps a second copy of its values under names no style sets (--ab-private-theme-*), and the
//      region reads those; without one it takes the built-in themes' values. Colors come from light-dark(), so they
//      follow the theme in effect; a region that names its own theme keeps that theme.

import { keptName } from "../../css/src/kept.ts";

const PSEUDO_ELEMENT = "::";

/** The top-level parts of `text` split at `separator`, outside parentheses, brackets, strings and comments. */
function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      i = text.indexOf(c, i + 1);
      continue;
    }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0 && text.startsWith(separator, i)) {
      parts.push(text.slice(start, i));
      start = i + separator.length;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** Where the first compound of a selector ends: at the first top-level space or combinator. */
function compoundEnd(selector: string): number {
  let depth = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]!;
    if (c === '"' || c === "'") i = selector.indexOf(c, i + 1);
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0 && /[\s>+~]/.test(c)) return i;
  }
  return selector.length;
}

/** Where the last top-level pseudo-element of a selector starts, or -1. */
function pseudoElementAt(selector: string): number {
  const parts = splitTop(selector, PSEUDO_ELEMENT);
  return parts.length > 1 ? selector.length - parts.at(-1)!.length - PSEUDO_ELEMENT.length : -1;
}

/** The selector of a region of the style, and of a region of any other design inside it. */
export function regionOf(style: string): { region: string; other: string } {
  const region = `[data-style="${style}"]`;
  return { region, other: `${region} [data-style]:not(${region})` };
}

/** The gate that holds the rules of the style: the elements they may style. */
export function gateOf(style: string): string {
  const { region, other } = regionOf(style);
  return `:where(:not(${other}, ${other} *), ${other} ${region}, ${other} ${region} *)`;
}

/** Puts the rules of every design layer of a file inside the gate; @property stays at the top, where it must be. */
function wrap(css: string, gateText: string): string {
  const head = "@layer abgin.design {";
  let out = "";
  let copied = 0;
  for (let open = css.indexOf(head); open >= 0; open = css.indexOf(head, copied)) {
    const start = open + head.length;
    const end = closing(css, start);
    out += css.slice(copied, start) + wrapBody(css.slice(start, end), gateText);
    copied = end;
  }
  return out + css.slice(copied);
}

/** The index of the brace that closes the block whose body starts at `start`. */
function closing(css: string, start: number): number {
  let depth = 1;
  for (let i = start; i < css.length; i++) {
    const c = css[i]!;
    if (c === "/" && css[i + 1] === "*") i = css.indexOf("*/", i + 2) + 1;
    else if (c === '"' || c === "'") i = css.indexOf(c, i + 1);
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  throw new Error("A design layer is not closed");
}

function wrapBody(body: string, gateText: string): string {
  const kept: string[] = [];
  let rest = "";
  let depth = 0;
  let from = 0;
  let item = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c === "/" && body[i + 1] === "*") {
      i = body.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      const text = body.slice(item, i + 1);
      if (/^\s*@property\b/.test(text.replace(/\/\*[\s\S]*?\*\//g, ""))) {
        rest += body.slice(from, item);
        kept.push(text.trim());
        from = i + 1;
      }
      item = i + 1;
    } else if (c === ";" && depth === 0) item = i + 1;
  }
  rest += body.slice(from);
  const properties = kept.length ? `\n  ${kept.join("\n  ")}\n` : "";
  return `${properties}\n  ${gateText} {${rest.trimEnd()}\n  }\n`;
}

export interface GatedCss {
  readonly css: string;
  /** Custom properties the style sets on its region (or where a theme starts inside it): they are inherited. */
  readonly inherited: Set<string>;
  readonly problems: string[];
}

/** Puts the gate on every rule of a style that reaches into its region, and finds what the region passes down. */
export function gate(css: string, style: string): GatedCss {
  const { region } = regionOf(style);
  const inherited = new Set<string>();
  const problems: string[] = [];
  const stack: ("at" | "rule")[] = [];
  let out = "";
  let copied = 0;
  let prelude = 0;
  const state = { passesDown: false };
  let body = 0;

  const rewrite = (text: string): string =>
    splitTop(text, ",")
      .map((part) => {
        const lead = /^(\s|\/\*[\s\S]*?\*\/)*/.exec(part)![0];
        const selector = part.slice(lead.length).trimEnd();
        const tail = part.slice(lead.length + selector.length);
        if (!selector.startsWith(region)) {
          problems.push(`a rule outside the region: ${selector}`);
          return part;
        }
        // The region's own compound: [data-style="clay"], [data-style="clay"][data-theme="dark"], and so on.
        const rest = selector.slice(region.length);
        const compound = rest.slice(0, compoundEnd(rest));
        const after = rest.slice(compound.length).trim();
        if (!after || (/^\[data-theme(=[^\]]*)?\]$/.test(after) && !compound.includes(PSEUDO_ELEMENT)))
          state.passesDown = true;
        const at = pseudoElementAt(selector);
        const gated = at < 0 ? `${selector}&` : `${selector.slice(0, at)}&${selector.slice(at)}`;
        return lead + gated + tail;
      })
      .join(",");

  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === "/" && css[i + 1] === "*") {
      i = css.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      i = css.indexOf(c, i + 1);
      continue;
    }
    if (c === "{") {
      const text = css.slice(prelude, i);
      const bare = text.replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (bare.startsWith("@")) stack.push("at");
      else {
        stack.push("rule");
        state.passesDown = false;
        out += css.slice(copied, prelude) + rewrite(text);
        copied = i;
        body = i + 1;
      }
      prelude = i + 1;
    } else if (c === "}") {
      if (stack.pop() === "rule" && state.passesDown)
        for (const [, name] of css.slice(body, i).matchAll(/(--[\w-]+)\s*:/g)) inherited.add(name!);
      prelude = i + 1;
    } else if (c === ";") prelude = i + 1;
  }
  return { css: wrap(out + css.slice(copied), gateOf(style)), inherited, problems };
}

/** The declarations of one block of the built tokens.css, by the start of its selector line. */
function block(tokens: string, head: string): Map<string, string> {
  const start = tokens.indexOf(`\n  ${head} {`);
  if (start < 0) throw new Error(`tokens.css has no block "${head}"`);
  const end = tokens.indexOf("\n  }", start);
  const values = new Map<string, string>();
  for (const [, name, value] of tokens.slice(start, end).matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm))
    values.set(name!, value!.trim());
  return values;
}

/** The theme's own value of a token, from the copy it keeps under another name, or the built-in one. */
const themed = (name: string, builtIn?: string): string =>
  `var(${keptName(name) ?? name}${builtIn === undefined ? "" : `, ${builtIn}`})`;

/** One value for a light and a dark one that differ in their color only (a color, a shadow), or null. */
function bothOf(light: string, dark: string): string | null {
  if (light === dark) return light;
  const [, before, l] = /^(.*?)(oklch\([^)]*\))$/.exec(light) ?? [];
  const [, same, d] = /^(.*?)(oklch\([^)]*\))$/.exec(dark) ?? [];
  return l && d && before === same ? `${before}light-dark(${l}, ${d})` : null;
}

/**
 * The rules that give a region of another design inside the style the values of Standard again, for every token the
 * style passes down. Colors and shadows follow the theme by light-dark(), shares by the copies each theme keeps.
 */
export function resetOf(
  style: string,
  inherited: ReadonlySet<string>,
  tokens: string,
): { css: string; problems: string[] } {
  const system = block(tokens, ":root");
  const light = block(tokens, ':root, [data-theme="light"], [data-theme="auto"]');
  const dark = block(tokens, '[data-theme="dark"]');
  const neutrals = block(tokens, ":is(:root, [data-theme])");
  // The dials are worked out again on every region by @abgin/css itself, from --ab-roundness, --ab-density,
  // and --ab-gap-scale.
  const dials = block(tokens, ":root, [data-theme], [data-style], [data-shape], [data-density]");
  const { other } = regionOf(style);
  const everywhere: string[] = [];
  const unthemed: string[] = [];
  const problems: string[] = [];
  // Quiet text and lines are mixed from the text color and the page's fill, so they go back with those two. Their place
  // in the list only decides how well the file packs: after the page's fills it is the smallest.
  const mixed = ["--ab-color-base-100", "--ab-color-base-content"].some((name) => inherited.has(name));
  const names = [...inherited].filter((name) => !mixed || !neutrals.has(name)).sort();
  const place = names.findIndex((name) => name > "--ab-color-c");
  if (mixed) names.splice(place < 0 ? names.length : place, 0, ...neutrals.keys());
  for (const name of names) {
    if (name.startsWith("--ab-surface-") || !name.startsWith("--ab-") || dials.has(name)) continue;
    // Without a theme that sets the dial, the copy is not there either, and the dial is unset, as in Standard.
    if (name === "--ab-roundness") everywhere.push(`${name}: ${themed(name)};`);
    // A style's own limits (--ab-style-*) hold in its region only.
    else if (name === "--ab-density" || name === "--ab-gap-scale" || name.startsWith("--ab-style-"))
      everywhere.push(`${name}: initial;`);
    else if (system.has(name)) everywhere.push(`${name}: ${system.get(name)!};`);
    else if (neutrals.has(name)) unthemed.push(`${name}: ${neutrals.get(name)!};`);
    else if (light.has(name) && dark.has(name)) {
      const [l, d] = [light.get(name)!, dark.get(name)!];
      // A share has no light-dark(): the built-in themes keep a copy of one that differs, so a dark region finds its own.
      unthemed.push(`${name}: ${themed(name, bothOf(l, d) ?? l)};`);
    } else problems.push(`${style} sets ${name} on its region, and a region inside it can't take it back`);
  }
  const rule = (selector: string, lines: string[]): string =>
    lines.length ? `  ${selector} {\n${lines.map((l) => `    ${l}`).join("\n")}\n  }\n` : "";
  // A region that names its own theme keeps that theme's colors; the motion and the typeface go back either way.
  const fresh = `${other}:not([data-theme])`;
  const css = [rule(`:where(${other})`, everywhere), rule(`:where(${fresh})`, unthemed)].join("");
  return {
    css: css
      ? `/* A region of another design inside ${style} takes the values of Standard again (made by the build). */\n@layer abgin.design {\n${css}}\n`
      : "",
    problems,
  };
}

/**
 * The same CSS without the nesting: the gate goes back on each rule that held &, and its wrappers go. For tools that read
 * the rules one by one (the Tailwind plugin's build); the text of every value stays as it is.
 */
export function unnest(css: string): string {
  const stack: ("at" | "gate" | "rule")[] = [];
  let gateText = "";
  let out = "";
  let copied = 0;
  let prelude = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === "/" && css[i + 1] === "*") {
      i = css.indexOf("*/", i + 2) + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      i = css.indexOf(c, i + 1);
      continue;
    }
    if (c === "{") {
      const text = css.slice(prelude, i);
      const bare = text.replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (bare.startsWith("@")) stack.push("at");
      else if (!stack.includes("gate") && bare.startsWith(":where(:not(")) {
        // The gate itself: its braces go, its text goes onto the rules inside.
        stack.push("gate");
        gateText = bare;
        out += css.slice(copied, prelude);
        copied = i + 1;
      } else {
        stack.push("rule");
        out += css.slice(copied, prelude) + text.replaceAll("&", gateText);
        copied = i;
      }
      prelude = i + 1;
    } else if (c === "}") {
      if (stack.pop() === "gate") {
        out += css.slice(copied, i);
        copied = i + 1;
      }
      prelude = i + 1;
    } else if (c === ";") prelude = i + 1;
  }
  if (stack.length) throw new Error("unnest: unbalanced braces");
  return out + css.slice(copied);
}
