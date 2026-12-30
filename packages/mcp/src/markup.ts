// Reads the elements of a page as people write them: HTML, JSX, Vue, Svelte, Astro, Blade, Django and others. It is no
// full parser of any of them. It finds the tags, their attributes and what stands in what, and takes everything a
// template fills in later as "something", so the checks can stay quiet about what they can't know.

export interface Element {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly parent: Element | undefined;
  readonly children: (Element | string)[];
  /** The line it starts on, from 1. */
  readonly line: number;
  /** It is the other half of a choice (`@else`, `v-else`, `: (`), so it is never there together with the first half. */
  readonly other: boolean;
  /** Attributes come from somewhere else too: `{...props}`, `{{ $attributes }}`. */
  readonly open: boolean;
}

export interface Markup {
  readonly elements: readonly Element[];
  /** What stands in `<style>` elements, and the line it starts on. */
  readonly styles: readonly { readonly text: string; readonly line: number }[];
}

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "));
/** The start of an expression in one of the languages, and what ends it. */
const PAIRS: readonly (readonly [string, string])[] = [
  ["{{--", "--}}"],
  ["{#", "#}"],
  ["{{", "}}"],
  ["{!!", "!!}"],
  ["{%", "%}"],
  ["<?", "?>"],
  ["<%", "%>"],
];
const OTHER =
  /(?:@else(?:if\b[^\n]*)?|\{%\s*el(?:se|if)\b[^%]*%\}|\{:else[^}]*\}|<\?php\s+else[^?]*\?>|[)>]\s*:\s*\(?)\s*$/;

/** Where the expression that starts at `at` ends, or -1 when none starts there. */
function skipExpression(text: string, at: number): number {
  for (const [start, end] of PAIRS)
    if (text.startsWith(start, at)) {
      const close = text.indexOf(end, at + start.length);
      // `{{` is an object in JSX (`style={{ … }}`), which ends with `}}` too.
      if (close >= 0) return close + end.length;
    }
  return -1;
}

/** Where a pair of braces or brackets ends. Strings in it may hold braces. */
function skipBraces(text: string, at: number): number {
  const close: Readonly<Record<string, string>> = { "{": "}", "(": ")", "[": "]" };
  const open: string[] = [];
  for (let i = at; i < text.length; i++) {
    const char = text[i] ?? "";
    if (char === '"' || char === "'" || char === "`") {
      const end = text.indexOf(char, i + 1);
      if (end < 0) return text.length;
      i = end;
    } else if (close[char]) open.push(close[char]);
    else if (char === open.at(-1)) {
      open.pop();
      if (open.length === 0) return i + 1;
    }
  }
  return text.length;
}

interface Tag {
  readonly attributes: Map<string, string>;
  readonly end: number;
  readonly closed: boolean;
  readonly open: boolean;
}

/** The attributes of a tag, from the place after its name. */
function readTag(text: string, from: number): Tag | undefined {
  const attributes = new Map<string, string>();
  let open = false;
  let at = from;
  while (at < text.length) {
    const char = text[at] ?? "";
    if (/\s/.test(char)) at++;
    else if (char === ">") return { attributes, end: at + 1, closed: false, open };
    else if (text.startsWith("/>", at)) return { attributes, end: at + 2, closed: true, open };
    else if (char === "/") at++;
    else if (char === "<" && !/^<[?%]/.test(text.slice(at, at + 2))) return undefined;
    else {
      const expression = skipExpression(text, at);
      if (expression > 0 || char === "{") {
        const end = expression > 0 ? expression : skipBraces(text, at);
        // `{#if}` and `{% if %}` choose between attributes; `{...props}` and `{{ $attributes }}` bring some we can't see.
        open = true;
        at = end;
        continue;
      }
      const name = /^[^\s=>/("'{]+/.exec(text.slice(at, at + 200))?.[0];
      if (!name) {
        at++;
        continue;
      }
      at += name.length;
      // Blade: `@class([...])`.
      if (text[at] === "(") {
        const end = skipBraces(text, at);
        attributes.set(name, text.slice(at, end));
        at = end;
        continue;
      }
      const equals = /^\s*=\s*/.exec(text.slice(at, at + 50))?.[0];
      if (!equals) {
        attributes.set(name, "");
        continue;
      }
      at += equals.length;
      const quote = text[at] ?? "";
      let end: number;
      if (quote === '"' || quote === "'") {
        end = at + 1;
        while (end < text.length && text[end] !== quote) {
          const inner = skipExpression(text, end);
          end = inner > 0 ? inner : end + 1;
        }
        attributes.set(name, text.slice(at + 1, end));
        end++;
      } else if (quote === "{" || quote === "`") {
        end = quote === "`" ? text.indexOf("`", at + 1) + 1 || text.length : skipBraces(text, at);
        // The braces stay, so the value is known as code: `{active ? "tab" : ""}`.
        attributes.set(name, text.slice(at, end));
      } else {
        end = at + (/^[^\s>]+/.exec(text.slice(at, at + 2000))?.[0].length ?? 0);
        attributes.set(name, text.slice(at, end));
      }
      at = Math.max(end, at + 1);
    }
  }
  return undefined;
}

export function readMarkup(text: string, isScript = false): Markup {
  const elements: Element[] = [];
  const styles: { text: string; line: number }[] = [];
  const lines: number[] = [0];
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) lines.push(at + 1);
  const lineOf = (at: number): number => {
    let low = 0;
    let high = lines.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((lines[middle] ?? 0) <= at) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };

  let current: Element | undefined;
  let written = 0;
  const words = (until: number): void => {
    const piece = text.slice(written, until);
    if (current && piece.trim()) current.children.push(piece);
  };
  let at = 0;
  while (at < text.length) {
    if (text.startsWith("<!--", at) || text.startsWith("{/*", at)) {
      const [end, size] = text[at] === "<" ? ["-->", 3] : ["*/}", 3];
      words(at);
      const close = text.indexOf(end, at);
      at = written = close < 0 ? text.length : close + size;
      continue;
    }
    if (text[at] !== "<") {
      // An expression between tags may hold tags of its own only in JSX, where it has one brace.
      const end =
        text.startsWith("{{--", at) || text.startsWith("{%", at) || text.startsWith("{#", at)
          ? skipExpression(text, at)
          : -1;
      at = end > 0 ? end : at + 1;
      continue;
    }
    if (/^<[?%]/.test(text.slice(at, at + 2))) {
      const end = skipExpression(text, at);
      at = end > 0 ? end : at + 1;
      continue;
    }
    const closing = /^<\/([A-Za-z][\w.:-]*)?\s*>/.exec(text.slice(at, at + 120));
    if (closing) {
      words(at);
      let open = current;
      while (open && open.name !== (closing[1] ?? "")) open = open.parent;
      if (open) current = open.parent;
      at = written = at + closing[0].length;
      continue;
    }
    const name = /^<([A-Za-z][\w.:-]*)/.exec(text.slice(at, at + 120))?.[1];
    // `useState<string>()` and `a < b` are no tags.
    if (!name || (isScript && /[\w)]/.test(text[at - 1] ?? ""))) {
      at++;
      continue;
    }
    const tag = readTag(text, at + 1 + name.length);
    if (!tag) {
      at++;
      continue;
    }
    words(at);
    const element: Element = {
      name,
      attributes: tag.attributes,
      parent: current,
      children: [],
      line: lineOf(at),
      other:
        OTHER.test(text.slice(Math.max(0, at - 120), at)) ||
        tag.attributes.has("v-else") ||
        tag.attributes.has("v-else-if"),
      open: tag.open,
    };
    elements.push(element);
    current?.children.push(element);
    at = written = tag.end;
    if (/^(?:script|style)$/i.test(name) && !tag.closed) {
      const end = text.toLowerCase().indexOf(`</${name.toLowerCase()}`, at);
      const inner = text.slice(at, end < 0 ? text.length : end);
      if (/^style$/i.test(name)) styles.push({ text: inner, line: lineOf(at) });
      const close = end < 0 ? -1 : text.indexOf(">", end);
      at = written = close < 0 ? text.length : close + 1;
    } else if (!tag.closed && !VOID.has(name.toLowerCase())) current = element;
  }
  return { elements, styles };
}

/** Attributes that hold classes, in every framework. */
const CLASS =
  /^(?:class|className|classList|ngClass|\[class\]|\[ngClass\]|:class|v-bind:class|class:list|x-bind:class|@class)$/;
const EXPRESSION =
  /\{\{[\s\S]*?\}\}|\{!![\s\S]*?!!\}|\{%[\s\S]*?%\}|<\?[\s\S]*?\?>|<%[\s\S]*?%>|\$\{[^}]*\}|\{[^{}]*\}/g;
const STRING = /(["'`])((?:(?!\1)[\s\S])*)\1/g;

/** The classes an element surely or maybe has. A name that is put together (`btn-${color}`) is left out. */
export function classesOf({ attributes }: Element): readonly string[] {
  const names: string[] = [];
  const fromText = (value: string): void => {
    for (const [expression] of value.matchAll(EXPRESSION)) fromCode(expression.slice(1, -1));
    for (const name of value.replace(EXPRESSION, "\0").split(/\s+/)) if (name && !name.includes("\0")) names.push(name);
  };
  const fromCode = (code: string): void => {
    // What is compared is no class: `size === "lg"`.
    const rest = code.replace(/[=!]==?\s*(["'`])(?:(?!\1)[\s\S])*\1/g, "");
    for (const [, , inner = ""] of rest.matchAll(STRING)) fromText(inner);
  };
  for (const [name, value] of attributes) {
    if (name.startsWith("class:") && name !== "class:list") names.push(name.slice("class:".length));
    else if (!CLASS.test(name)) continue;
    else if (/^(?:class|className)$/.test(name) && !/^[{`]/.test(value)) fromText(value);
    else fromCode(value);
  }
  return names;
}

/** What a screen reader could read out, or `undefined` when a template decides it. */
export function wordsIn(element: Element): string | undefined {
  let words = "";
  for (const child of element.children) {
    if (typeof child === "string") {
      if (/[{<]|@/.test(child)) return undefined;
      words += child;
      continue;
    }
    if (child.attributes.get("aria-hidden") === "true" || /^(?:svg|style|script)$/.test(child.name)) continue;
    const label = child.attributes.get("aria-label") ?? child.attributes.get("alt");
    if (label) words += label;
    // A component of the project: an icon has no words, and nobody knows about the others.
    else if (/[A-Z.-]|^slot$/.test(child.name) && child.children.length === 0) {
      if (!/icon|svg/i.test(child.name)) return undefined;
    } else {
      const inner = wordsIn(child);
      if (inner === undefined) return undefined;
      words += inner;
    }
  }
  return words.trim();
}
