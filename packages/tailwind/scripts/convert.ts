// Turns the built @abgin/css style sheets into the data of the Tailwind CSS plugin (D-101). Tailwind registers a rule under
// every class of its selector and sorts the rules it emits by their properties, so the order of the style sheets is not kept.
// The converter therefore registers every rule under one class (the others are written `:not(:not(.x))`, which matches the
// same elements with the same specificity and is not read by Tailwind), and gives every rule a cascade level: the plugin
// nests a rule of a lower level one cascade layer deeper, and a deeper layer loses to its parent whatever the order. The
// levels are the smallest that keep the outcome of every pair of rules that can style the same element (a longest-path
// solution of the order and specificity constraints). Tailwind keeps the order of the rules of one class, and @abgin/css
// guarantees that no component relies on the order of another within one cascade layer (D-88); neither needs a level.

/** A declaration, `[property, value]`. */
export type Declaration = readonly [property: string, value: string];

export type CssNode =
  | { readonly type: "statement"; readonly text: string }
  | {
      readonly type: "at";
      readonly name: string;
      readonly prelude: string;
      readonly declarations: Declaration[];
      readonly children: CssNode[];
    }
  | { readonly type: "rule"; readonly selector: string; readonly declarations: Declaration[] };

/** Parses flat CSS (no nested style rules), as the @abgin/css build writes it. */
export function parseCss(css: string): CssNode[] {
  let i = 0;
  const n = css.length;
  const skip = (): void => {
    for (;;) {
      while (i < n && /\s/.test(css[i] ?? "")) i++;
      if (css.startsWith("/*", i)) {
        const end = css.indexOf("*/", i + 2);
        i = end < 0 ? n : end + 2;
      } else return;
    }
  };
  /** Reads up to (not including) the first of `stops` outside strings, comments, and brackets. */
  const read = (stops: string): string => {
    let out = "";
    let depth = 0;
    while (i < n) {
      const c = css[i] ?? "";
      if (c === '"' || c === "'") {
        const start = i++;
        while (i < n && css[i] !== c) i += css[i] === "\\" ? 2 : 1;
        out += css.slice(start, ++i);
        continue;
      }
      if (css.startsWith("/*", i)) {
        const end = css.indexOf("*/", i + 2);
        i = end < 0 ? n : end + 2;
        continue;
      }
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (depth === 0 && stops.includes(c)) break;
      out += c;
      i++;
    }
    return out.trim();
  };
  const block = (): { declarations: Declaration[]; children: CssNode[] } => {
    const declarations: Declaration[] = [];
    const children: CssNode[] = [];
    for (;;) {
      skip();
      if (i >= n) return { declarations, children };
      if (css[i] === "}") {
        i++;
        return { declarations, children };
      }
      const head = read("{;}");
      if (css[i] !== "{") {
        if (css[i] === ";") i++;
        if (!head) continue;
        if (head.startsWith("@")) children.push({ type: "statement", text: head });
        else {
          const colon = head.indexOf(":");
          if (colon < 0) throw new Error(`Not a declaration: ${head}`);
          declarations.push([head.slice(0, colon).trim(), head.slice(colon + 1).trim()]);
        }
        continue;
      }
      i++;
      const body = block();
      if (head.startsWith("@")) {
        const match = /^@([\w-]+)\s*([\s\S]*)$/.exec(head);
        if (!match) throw new Error(`Not an at-rule: ${head}`);
        children.push({ type: "at", name: match[1] ?? "", prelude: (match[2] ?? "").trim(), ...body });
      } else {
        if (body.children.length) throw new Error(`Nested rules in ${head}`);
        children.push({ type: "rule", selector: head, declarations: body.declarations });
      }
    }
  };
  const { declarations, children } = block();
  if (declarations.length) throw new Error("Declarations outside a rule");
  return children;
}

// Selectors

export type Specificity = readonly [ids: number, classes: number, types: number];

export type Part =
  | { readonly kind: "class"; readonly name: string }
  | { readonly kind: "attribute"; readonly name: string; readonly rest: string }
  | { readonly kind: "simple"; readonly text: string; readonly specificity: Specificity; readonly element?: string }
  | {
      readonly kind: "pseudo";
      /** With its colons: `:where`, `::before`. */
      readonly name: string;
      readonly element: boolean;
      /** Selector arguments (`:is()`, `:where()`, `:not()`, `:has()`, the `of` list of `:nth-child()`), or null. */
      readonly list: Complex[] | null;
      /** Any other argument, verbatim (`:dir(rtl)`, `2n+1 of`), or null. */
      readonly argument: string | null;
    }
  | { readonly kind: "combinator"; readonly text: string };

export type Complex = readonly Part[];

const LIST = new Set([
  ":is",
  ":where",
  ":not",
  ":has",
  ":matches",
  ":-webkit-any",
  ":host",
  ":host-context",
  "::slotted",
]);
const LEGACY_ELEMENTS = new Set([":before", ":after", ":first-line", ":first-letter"]);
const IDENT = /^-?(?:[_a-zA-Z\u00a0-\uffff]|\\.)(?:[-\w\u00a0-\uffff]|\\.)*/;

/** Splits at top-level commas (outside brackets and strings). */
export function splitList(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? "";
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

function balanced(text: string, from: number, open: string, close: string): number {
  let depth = 0;
  let quote = "";
  for (let i = from; i < text.length; i++) {
    const c = text[i] ?? "";
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return i;
  }
  throw new Error(`Unbalanced ${open} in ${text}`);
}

/** Parses one complex selector (a relative one, for `:has()`, may start with a combinator). */
export function parseSelector(text: string): Complex {
  const parts: Part[] = [];
  let i = 0;
  const s = text.trim();
  while (i < s.length) {
    const c = s[i] ?? "";
    if (/\s|[>+~]/.test(c)) {
      let j = i;
      while (j < s.length && /\s/.test(s[j] ?? "")) j++;
      let comb = " ";
      if (/[>+~]/.test(s[j] ?? "")) {
        comb = s[j] ?? "";
        j++;
        while (j < s.length && /\s/.test(s[j] ?? "")) j++;
      }
      parts.push({ kind: "combinator", text: comb });
      i = j;
      continue;
    }
    if (c === ".") {
      const name = IDENT.exec(s.slice(i + 1))?.[0];
      if (!name) throw new Error(`Bad class in ${s}`);
      parts.push({ kind: "class", name });
      i += 1 + name.length;
      continue;
    }
    if (c === "#") {
      const name = IDENT.exec(s.slice(i + 1))?.[0] ?? "";
      parts.push({ kind: "simple", text: `#${name}`, specificity: [1, 0, 0] });
      i += 1 + name.length;
      continue;
    }
    if (c === "[") {
      const end = balanced(s, i, "[", "]");
      const inner = s.slice(i + 1, end);
      const name = /^\s*([-\w]+)/.exec(inner)?.[1] ?? "";
      parts.push({ kind: "attribute", name, rest: inner.slice(inner.indexOf(name) + name.length) });
      i = end + 1;
      continue;
    }
    if (c === "*" || c === "&") {
      parts.push({ kind: "simple", text: c, specificity: [0, 0, 0] });
      i++;
      continue;
    }
    if (c === ":") {
      const colons = s[i + 1] === ":" ? "::" : ":";
      const ident = IDENT.exec(s.slice(i + colons.length))?.[0] ?? "";
      const name = `${colons}${ident}`;
      i += name.length;
      const element = colons === "::" || LEGACY_ELEMENTS.has(name);
      // `a > ::before` is `a > *::before`: what stands before the pseudo-element is wrapped, and `:is(a >)` is no selector.
      if (element && parts.at(-1)?.kind === "combinator")
        parts.push({ kind: "simple", text: "*", specificity: [0, 0, 0] });
      if (s[i] !== "(") {
        parts.push({ kind: "pseudo", name, element, list: null, argument: null });
        continue;
      }
      const end = balanced(s, i, "(", ")");
      const inner = s.slice(i + 1, end).trim();
      i = end + 1;
      if (LIST.has(name)) {
        parts.push({ kind: "pseudo", name, element, list: splitList(inner).map(parseSelector), argument: null });
      } else if (name === ":nth-child" || name === ":nth-last-child") {
        const of = /^(.*?)\s+of\s+(.*)$/s.exec(inner);
        parts.push({
          kind: "pseudo",
          name,
          element,
          list: of ? splitList(of[2] ?? "").map(parseSelector) : null,
          argument: of ? `${(of[1] ?? "").trim()} of` : inner,
        });
      } else parts.push({ kind: "pseudo", name, element, list: null, argument: inner });
      continue;
    }
    const type = IDENT.exec(s.slice(i))?.[0];
    if (!type) throw new Error(`Cannot parse ${s} at ${String(i)}`);
    parts.push({ kind: "simple", text: type, specificity: [0, 0, 1], element: type.toLowerCase() });
    i += type.length;
  }
  return parts;
}

const add = (a: Specificity, b: Specificity): Specificity => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const compareSpecificity = (a: Specificity, b: Specificity): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const max = (list: Specificity[]): Specificity =>
  list.reduce<Specificity>((m, s) => (compareSpecificity(s, m) > 0 ? s : m), [0, 0, 0]);

export function specificity(selector: Complex): Specificity {
  let total: Specificity = [0, 0, 0];
  for (const part of selector) {
    if (part.kind === "class" || part.kind === "attribute") total = add(total, [0, 1, 0]);
    else if (part.kind === "simple") total = add(total, part.specificity);
    else if (part.kind === "pseudo") {
      const inner = part.list ? max(part.list.map(specificity)) : ([0, 0, 0] as Specificity);
      if (part.name === ":where") continue;
      if ([":is", ":not", ":has", ":matches", ":-webkit-any"].includes(part.name)) total = add(total, inner);
      else if (part.element) total = add(total, add([0, 0, 1], inner));
      else total = add(total, add([0, 1, 0], inner));
    }
  }
  return total;
}

/** Classes of the compounds themselves (not of pseudo-class arguments): an element must have them all to match. */
export function requiredClasses(selector: Complex): string[] {
  return selector.flatMap((p) => (p.kind === "class" ? [p.name] : []));
}

/**
 * Classes of which the page must have one for a selector to match: the last of its last compound, those of a list there,
 * as in `[data-x] :where(.card, .alert)`, or one around it. Null when it can match without a class.
 */
export function oneOfClasses(selector: Complex): string[] | null {
  const compound = selector.slice(selector.findLastIndex((p) => p.kind === "combinator") + 1);
  const own = requiredClasses(compound);
  if (own.length) return own.slice(-1);
  for (const part of compound) {
    if (part.kind !== "pseudo" || !part.list || (part.name !== ":is" && part.name !== ":where")) continue;
    const found = part.list.map(oneOfClasses);
    if (found.every((classes) => classes !== null)) return [...new Set(found.flat())];
  }
  const around = requiredClasses(selector);
  return around.length ? around.slice(-1) : null;
}

/** `selector` for the classes of its list that `keep` takes alone. Null when that changes its specificity. */
export function narrowed(selector: Complex, keep: (name: string) => boolean): Complex | null {
  const start = selector.findLastIndex((p) => p.kind === "combinator") + 1;
  const at = selector.findIndex(
    (part, index) =>
      index >= start &&
      part.kind === "pseudo" &&
      (part.name === ":is" || part.name === ":where") &&
      part.list?.every((s) => oneOfClasses(s) !== null),
  );
  const part = selector[at];
  if (requiredClasses(selector.slice(start)).length || part?.kind !== "pseudo" || !part.list) return selector;
  const list = part.list
    .filter((s) => oneOfClasses(s)?.some(keep))
    .map((s) => narrowed(s, keep))
    .filter((s) => s !== null);
  const out = [...selector.slice(0, at), { ...part, list }, ...selector.slice(at + 1)];
  return compareSpecificity(specificity(out), specificity(selector)) === 0 ? out : null;
}

/** Whether an element needs the attribute `name` to match. */
export function needsAttribute(selector: Complex, name: string): boolean {
  const compound = selector.slice(selector.findLastIndex((p) => p.kind === "combinator") + 1);
  return compound.some(
    (part) =>
      (part.kind === "attribute" && part.name === name) ||
      (part.kind === "pseudo" &&
        (part.name === ":is" || part.name === ":where") &&
        (part.list?.every((s) => needsAttribute(s, name)) ?? false)),
  );
}

export interface Subject {
  readonly classes: readonly string[];
  readonly element: string | null;
  readonly pseudoElement: string | null;
  /** The design whose region the selector starts with (`[data-style="clay"] .btn`): rules of two designs never meet. */
  readonly design?: string | null;
}

/** What the selector styles: the last compound's classes, element type, and pseudo-element. */
export function subject(selector: Complex): Subject {
  let start = 0;
  selector.forEach((p, index) => {
    if (p.kind === "combinator") start = index + 1;
  });
  const compound = selector.slice(start);
  const pseudo = compound.find((p) => p.kind === "pseudo" && p.element);
  const type = compound.find((p) => p.kind === "simple" && p.element);
  const first = selector[0];
  const design =
    first?.kind === "attribute" && first.name === "data-style"
      ? (/^="([^"]*)"$/.exec(first.rest.trim())?.[1] ?? null)
      : null;
  return {
    design,
    classes: requiredClasses(compound),
    element: type?.kind === "simple" ? (type.element ?? null) : null,
    pseudoElement: pseudo?.kind === "pseudo" ? pseudo.name.replace(/^:+/, "::") : null,
  };
}

export interface WriteOptions {
  /** Written before class names and the configuration attributes. */
  readonly prefix: string;
  /** Configuration attributes that take the prefix (`data-theme` -> `data-<prefix>theme`). */
  readonly attributes: readonly string[];
  /** The class occurrence Tailwind registers the rule under; every other class is hidden from Tailwind. */
  readonly key?: Part | null;
}

/** Serializes a selector; classes other than `key` are written `:not(:not(.x))` when `key` is given. */
export function writeSelector(selector: Complex, options: WriteOptions, inNot = false): string {
  return selector
    .map((part) => {
      switch (part.kind) {
        case "class": {
          const text = `.${options.prefix}${part.name}`;
          return options.key === undefined || part === options.key || inNot ? text : `:not(:not(${text}))`;
        }
        case "attribute": {
          const name = options.attributes.includes(part.name)
            ? part.name.replace(/^data-/, `data-${options.prefix}`)
            : part.name;
          return `[${name}${part.rest}]`;
        }
        case "simple":
          return part.text;
        case "combinator":
          return part.text === " " ? " " : ` ${part.text} `;
        case "pseudo": {
          if (!part.list && part.argument === null) return part.name;
          // Tailwind does not read the arguments of :not() and :nth-child(); classes there need no hiding.
          const skip = inNot || part.name === ":not" || part.name.startsWith(":nth-");
          const list = part.list?.map((s) => writeSelector(s, options, skip).trim()).join(", ") ?? "";
          const argument = part.argument === null ? list : list ? `${part.argument} ${list}` : part.argument;
          return `${part.name}(${argument})`;
        }
      }
    })
    .join("")
    .trim();
}

// Cascade levels

export interface Rule {
  /** Position in the cascade layer order of @abgin/css: components 0, design 1, utilities 2. */
  readonly layer: number;
  /** The component (or another source) the rule belongs to. */
  readonly group: string;
  /**
   * Rules of two groups of one family may come in any order when their specificity is equal, as two components of
   * @abgin/css may (the default family); rules of two families keep the order of the style sheet. Each style of
   * @abgin/styles is a family of its patches, and its base rules are one of their own.
   */
  readonly family?: string;
  /** The class Tailwind registers the rule under; rules of one class keep their order. */
  readonly key: string;
  /** Source order within the complete style sheet. */
  readonly order: number;
  readonly specificity: Specificity;
  readonly subject: Subject;
  readonly properties: readonly string[];
}

const GROUPS: Record<string, string> = {
  gap: "gap",
  "row-gap": "gap",
  "column-gap": "gap",
  top: "inset",
  right: "inset",
  bottom: "inset",
  left: "inset",
  width: "size",
  height: "size",
  "inline-size": "size",
  "block-size": "size",
  translate: "transform",
  rotate: "transform",
  scale: "transform",
  place: "align",
  justify: "align",
  min: "size",
  max: "size",
};

/** The group of properties a property can conflict with, coarsely: shorthands and their longhands share one. */
export function propertyGroup(property: string): string {
  if (property.startsWith("--")) return property;
  const name = property.replace(/^-(webkit|moz|ms)-/, "");
  return GROUPS[name] ?? GROUPS[name.split("-")[0] ?? ""] ?? name.split("-")[0] ?? name;
}

/**
 * Whether two rules can style the same element: not when they style different pseudo-elements or element types, or
 * when they need two classes that `exclusive` maps to one family (two sizes of one component).
 */
export function canMeet(a: Subject, b: Subject, exclusive: ReadonlyMap<string, string>): boolean {
  if (a.pseudoElement !== b.pseudoElement) return false;
  if (a.design && b.design && a.design !== b.design) return false;
  if (a.element && b.element && a.element !== b.element) return false;
  const families = new Map<string, string>();
  for (const cls of [...a.classes, ...b.classes]) {
    const family = exclusive.get(cls);
    if (!family) continue;
    const seen = families.get(family);
    if (seen !== undefined && seen !== cls) return false;
    families.set(family, cls);
  }
  return true;
}

/** Whether `rule` can style an element that one of `others` styles, with related properties. */
export function conflicts(rule: Rule, others: readonly Rule[], exclusive: ReadonlyMap<string, string>): boolean {
  const groups = new Set(rule.properties.map(propertyGroup));
  return others.some(
    (other) =>
      other.properties.some((p) => groups.has(propertyGroup(p)) || groups.has("all") || p === "all") &&
      canMeet(rule.subject, other.subject, exclusive),
  );
}

/** Which of two rules wins in @abgin/css on an element both style: 1 for `a`, -1 for `b`, 0 when it does not matter. */
export function winner(a: Rule, b: Rule): -1 | 0 | 1 {
  if (a.layer !== b.layer) return a.layer > b.layer ? 1 : -1;
  const bySpecificity = compareSpecificity(a.specificity, b.specificity);
  if (bySpecificity !== 0) return bySpecificity > 0 ? 1 : -1;
  // Within a layer, the order of two components does not matter; only their specificity does.
  if (a.group !== b.group && (a.family ?? "") === (b.family ?? "")) return 0;
  return Math.sign(a.order - b.order) as -1 | 0 | 1;
}

/**
 * Levels (0 = lowest) such that, for every two rules that can style one element and set related properties, the rule
 * that wins in @abgin/css also wins when the rules are sorted in any order within a level: it is on a higher level, or on
 * the same level with a higher specificity.
 */
export function cascadeLevels(rules: readonly Rule[], exclusive: ReadonlyMap<string, string>): number[] {
  const byGroup = new Map<string, number[]>();
  rules.forEach((rule, index) => {
    for (const group of new Set(rule.properties.map(propertyGroup))) {
      let list = byGroup.get(group);
      if (!list) byGroup.set(group, (list = []));
      list.push(index);
    }
  });
  const all = byGroup.get("all") ?? [];
  const edges = new Map<number, [winner: number, weight: number][]>();
  const seen = new Set<number>();
  const pair = (x: number, y: number): void => {
    const [i, j] = x < y ? [x, y] : [y, x];
    const id = i * rules.length + j;
    if (i === j || seen.has(id)) return;
    seen.add(id);
    const a = rules[i];
    const b = rules[j];
    if (!a || !b || !canMeet(a.subject, b.subject, exclusive)) return;
    const order = winner(a, b);
    if (order === 0) return;
    const [winning, loser] = order > 0 ? [i, j] : [j, i];
    const w = rules[winning];
    const l = rules[loser];
    if (!w || !l) return;
    const ordered = w.layer === l.layer && w.key === l.key;
    const weight = compareSpecificity(w.specificity, l.specificity) > 0 || ordered ? 0 : 1;
    let list = edges.get(loser);
    if (!list) edges.set(loser, (list = []));
    list.push([winning, weight]);
  };
  for (const [group, members] of byGroup) {
    for (let x = 0; x < members.length; x++) {
      for (let y = x + 1; y < members.length; y++) pair(members[x] ?? 0, members[y] ?? 0);
      if (group !== "all") for (const other of all) pair(members[x] ?? 0, other);
    }
  }
  const level = rules.map(() => 0);
  for (let round = 0; ; round++) {
    if (round > rules.length) throw new Error("The cascade constraints contain a cycle");
    let changed = false;
    for (const [loser, list] of edges) {
      for (const [winner, weight] of list) {
        const need = (level[loser] ?? 0) + weight;
        if ((level[winner] ?? 0) < need) {
          level[winner] = need;
          changed = true;
        }
      }
    }
    if (!changed) return level;
  }
}
