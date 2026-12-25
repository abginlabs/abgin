// How the text of a sample is read, for the checks. The website reads it the same way.

import type { Sample } from "./page.ts";

/** The code without the marks of what is bold. */
export const withoutMarks = (code: string) => code.replace(/\[\[([\s\S]*?)\]\]/g, "$1");

/** The markup that becomes the component on the page. Scripts in it are for the reader's own app and don't run there. */
export const markupOf = ({ code, live }: Pick<Sample, "code" | "live">) =>
  withoutMarks(live ?? code).replace(/<script[\s\S]*?<\/script>/g, "");

/** Every icon a text names, as in `{{plus}}` or `{{plus.icon}}`. */
export const iconsIn = (text: string) =>
  new Set([...text.matchAll(/\{\{([a-z-]+)(?:\.[a-z -]+)?\}\}/g)].map(([, name = ""]) => name));

/** The id of a heading, and so the address of the sample. */
export const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Every class name in a piece of markup. */
export function classesIn(code: string) {
  const names = new Set<string>();
  for (const [, value = ""] of withoutMarks(code).matchAll(/class="([^"]*)"/g)) {
    for (const name of value.split(/\s+/)) if (name) names.add(name);
  }
  return names;
}
