// The extra layer of each part (docs/LOOK_CONTRACT.md, section 4, rule 2). A part of a component has two pseudo-elements,
// ::before and ::after. What the component draws with one of them is its own; the rest is free, and a style may draw
// with one free pseudo-element per part, never with the component's own. This reads, from CSS, which pseudo-elements
// each class draws with, so components.json can say what each part leaves free and the styles' build can check it.

import { transform, Features } from "lightningcss";

export type Pseudo = "before" | "after";
export const PSEUDOS: readonly Pseudo[] = ["before", "after"];

/** A rule on a pseudo-element: the class it belongs to, the pseudo-element, and the raw properties it sets. */
export interface PseudoRule {
  readonly className: string;
  readonly pseudo: Pseudo;
  readonly raw: readonly string[];
}

const NESTED = /:(?:not|has)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g;
const COMPOUND =
  /((?:[.#][\w-]+|\[[^\]]*\]|:{1,2}[\w-]+(?:\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?|\*|[a-z]+)*)::?(before|after)\b/g;

/** Splits a selector list at its top-level commas. */
function selectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  out.push(list.slice(start));
  return out.map((s) => s.trim());
}

/**
 * Every rule on a pseudo-element of a class that `known` has, with its raw (not custom) properties. Nesting is undone
 * first, so `.knob { &::after {} }` counts; the classes of a `:not()` or `:has()` don't own the pseudo-element, those of
 * an `:is()` or `:where()` do. `&` that only joins a rule to its wrapper (the gate of a style) is dropped.
 */
export function pseudoRules(css: string, known: ReadonlySet<string>): PseudoRule[] {
  const flat = transform({
    filename: "pseudo.css",
    code: Buffer.from(css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(?<=[^\s,{(])&(?=[:\s,{.[])/g, "")),
    include: Features.Nesting,
    errorRecovery: true,
  }).code.toString();
  const out: PseudoRule[] = [];
  for (const [, head = "", body = ""] of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const list = head.trim();
    if (list.startsWith("@") || !/::?(?:before|after)\b/.test(list)) continue;
    const raw = [...body.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g)].map((m) => m[1]!).filter((p) => !p.startsWith("--"));
    for (const selector of selectors(list))
      for (const [, compound = "", pseudo] of selector.matchAll(COMPOUND))
        for (const [, className = ""] of compound.replace(NESTED, "").matchAll(/\.([\w-]+)/g))
          if (known.has(className)) out.push({ className, pseudo: pseudo as Pseudo, raw });
  }
  return out;
}

/** The pseudo-elements each class draws with in `css`: those with a property of any kind. */
export function pseudoUse(css: string, known: ReadonlySet<string>): Map<string, Set<Pseudo>> {
  const used = new Map<string, Set<Pseudo>>();
  for (const { className, pseudo } of pseudoRules(css, known))
    used.set(className, (used.get(className) ?? new Set()).add(pseudo));
  return used;
}

/** What each class that draws with a pseudo-element leaves free; a class not in the map leaves both free. */
export function freeOf(used: ReadonlyMap<string, ReadonlySet<Pseudo>>): Map<string, Pseudo[]> {
  return new Map(
    [...used].sort(([a], [b]) => a.localeCompare(b)).map(([c, own]) => [c, PSEUDOS.filter((p) => !own.has(p))]),
  );
}
