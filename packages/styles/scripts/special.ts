// The lint of the style files (docs/LOOK_CONTRACT.md, section 4, rule 6). A style fills in slots and tokens; a real
// property it sets on a component, such as `box-shadow` or `text-transform`, is a special case, and every one is listed
// in one place per style, with a line that says why: the `special` field of its manifest (src/glass/special.json for
// Glass). The list is by file, `base` for the style's stylesheet and the name of the component for a patch, and names
// each property. A property the list doesn't name fails the build, and so does a listed one the file no longer sets, so
// the list stays as short as the style.

/** One special case of a style: why it can't be said with slots, and the properties it sets. */
export interface Special {
  readonly why: string;
  readonly properties: readonly string[];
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
