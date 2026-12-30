// What the server knows about Abgin. `scripts/build.ts` writes it to dist/knowledge.json from the pages of the
// documentation and from the built packages, so an answer says what the release it came with says.

import { readFileSync } from "node:fs";

/** One page of the documentation. */
export interface KnownPage {
  /** The name of its file, and what the assistant asks for: `button`, `widget-gauge`, `setup-vue`. */
  readonly id: string;
  readonly title: string;
  readonly kind: "component" | "widget" | "guide";
  /** The group it has in the sidebar. */
  readonly group: string;
  readonly lead: string;
  /** The version the page is written for. */
  readonly since: string;
  /** Other words people use for it. */
  readonly also: string;
  /** What to import besides `@abgin/css/standard.css`. */
  readonly sheets: readonly string[];
  /** Its behavior, and whether it does nothing without it. */
  readonly script?: { readonly module: string; readonly needed: boolean };
  /** The page as Markdown, without its title. */
  readonly text: string;
}

export interface KnownTheme {
  readonly name: string;
  readonly label: string;
  readonly about: string;
}

export interface Knowledge {
  readonly version: string;
  readonly pages: readonly KnownPage[];
  /** Every class of every package, and the page that explains it. */
  readonly classes: Readonly<Record<string, string>>;
  /** Every public custom property, `--ab-color-primary`. */
  readonly properties: readonly string[];
  /** The import path of each component that `standard.css` leaves out. */
  readonly extra: Readonly<Record<string, string>>;
  readonly themes: readonly KnownTheme[];
}

export function readKnowledge(): Knowledge {
  return JSON.parse(readFileSync(new URL("./knowledge.json", import.meta.url), "utf8")) as Knowledge;
}
