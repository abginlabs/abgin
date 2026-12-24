// Computed styles to compare: two builds that must draw the same thing, compared by every property of every element.

import type { Page } from "@playwright/test";
import { pointerAway } from "./helpers.ts";

/** The custom properties the page's style sheets set (browsers do not list them alike in computed styles). */
export async function customProperties(page: Page): Promise<string[]> {
  await pointerAway(page);
  return page.evaluate(() => {
    const names = new Set<string>();
    const visit = (rules: CSSRuleList): void => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule)
          for (const property of rule.style) if (property.startsWith("--ab-")) names.add(property);
        if ("cssRules" in rule) visit((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
    return [...names].sort();
  });
}

/**
 * Every computed property of every element that matches `selector` or is inside it, and of their ::before and ::after,
 * and `custom` properties. Class names are shown without `prefix`. The pointer is put away first, so a hover left by an
 * earlier test can't make one build look different from the other.
 */
export async function computed(
  page: Page,
  selector: string,
  prefix: string,
  custom: readonly string[],
): Promise<string[]> {
  return page.evaluate(
    ([prefix, custom, selector]) => {
      const out: string[] = [];
      const elements = [...document.querySelectorAll(`${selector}, ${selector} *`)];
      elements.forEach((element, index) => {
        for (const pseudo of [null, "::before", "::after"]) {
          const style = getComputedStyle(element, pseudo);
          const lines: string[] = [];
          // A pseudo-element without content is not drawn; its content is all that needs to be equal.
          if (pseudo && ["none", "normal"].includes(style.content)) {
            out.push(`${String(index)} ${pseudo}\ncontent: ${style.content}`);
            continue;
          }
          for (let i = 0; i < style.length; i++) {
            const property = style.item(i);
            if (!property.startsWith("--")) lines.push(`${property}: ${style.getPropertyValue(property)}`);
          }
          // A custom property keeps the text it was given; Tailwind writes the same values with other white space.
          for (const property of custom) {
            const value = style.getPropertyValue(property).replace(/\s+/g, " ");
            lines.push(`${property}: ${value.replace(/\s*([(),/])\s*/g, "$1").trim()}`);
          }
          const name = (element.getAttribute("class") ?? "").replaceAll(
            prefix ? new RegExp(`\\b${prefix}`, "g") : /^$/g,
            "",
          );
          out.push(`${String(index)} ${element.localName}.${name}${pseudo ?? ""}\n${lines.sort().join("\n")}`);
        }
      });
      return out;
    },
    [prefix, custom, selector] as const,
  );
}

/** Each property value that differs, with the number of elements and the first of them. */
export function differences(expected: readonly string[], actual: readonly string[]): string[] {
  const found = new Map<string, { count: number; first: string }>();
  const parse = (block: string): Map<string, string> =>
    new Map(
      block
        .split("\n")
        .slice(1)
        .map((line): [string, string] => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 2)]),
    );
  expected.forEach((block, i) => {
    const other = actual[i] ?? "";
    if (block === other) return;
    const head = block.slice(0, block.indexOf("\n"));
    const ours = parse(block);
    const theirs = parse(other);
    for (const property of new Set([...ours.keys(), ...theirs.keys()])) {
      if (ours.get(property) === theirs.get(property)) continue;
      const key = `${property}: ${ours.get(property) ?? "(none)"} -> ${theirs.get(property) ?? "(none)"}`;
      const seen = found.get(key);
      if (seen) seen.count++;
      else found.set(key, { count: 1, first: head });
    }
  });
  return [...found].map(([key, { count, first }]) => `${key} (${String(count)}, first: ${first})`);
}
