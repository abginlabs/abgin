// The names of the page. A build with a class prefix (`ab-`) says `.ab-card` for a card and data-ab-taste for a setting
// (BUILD_AND_DISTRIBUTION.md, section 5). Everything else here says the names without one, and asks for them this way.

import { readPrefix } from "@abgin/core/config";

/** The settings that take the prefix. What a taste writes itself, such as data-taste-edge, never has one. */
const SETTINGS = /data-(?=(?:taste|taste-template|taste-effect|theme|style|shape|density|motion)(?![\w-]))/g;

/** Turns the classes and settings of a selector, or the name of a setting, into those of this page. */
export type Names = (text: string) => string;

export function namesOf(root: Element): Names {
  const prefix = readPrefix(root);
  return (text) =>
    prefix ? text.replaceAll(/\.(?=[a-z])/g, `.${prefix}`).replaceAll(SETTINGS, `data-${prefix}`) : text;
}

/** Gives every rule of a stylesheet the names of this page. */
export function rename(rules: CSSRuleList, names: Names): void {
  for (const rule of rules) {
    if ("selectorText" in rule) (rule as CSSStyleRule).selectorText = names((rule as CSSStyleRule).selectorText);
    if ("cssRules" in rule) rename((rule as CSSGroupingRule).cssRules, names);
  }
}
