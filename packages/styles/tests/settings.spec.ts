// What a style sets on a part, something reads (the Look Contract). A style fills in the slots of a component, such as
// --ab-checkbox-depth; the component's own rule in @abgin/css reads them. A slot that only one style's files read
// works on a page that loads that style and does nothing on one that loads another: Neumorphism, Clay, Jelly and Skeuo
// once set the depth of checkboxes, radios and toggles that only Glass read, so without Glass the controls were flat.
// Checked on the built files: @abgin/css with no theme, and the whole of each style. The settings of the whole page
// that a script reads, such as the springs, the light, the stretch of a drag and Glass's motion, are tokens, not
// settings of a part, so they are not counted here; no setting of a part is read by a script alone.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIST = join(import.meta.dirname, "..", "dist");
const CORE = join(import.meta.dirname, "..", "..", "css", "dist");

const cssFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? entry.name === "themes"
        ? []
        : cssFiles(join(dir, entry.name))
      : entry.name.endsWith(".css")
        ? [join(dir, entry.name)]
        : [],
  );
const text = (file: string): string => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const read = (css: string): Set<string> => new Set([...css.matchAll(/var\(\s*(--ab-[\w-]+)/g)].map((m) => m[1]!));
const set = (css: string): Set<string> =>
  new Set(
    [...css.matchAll(/(?<![\w-])(--ab-[\w-]+)\s*:/g)].map((m) => m[1]!).filter((n) => !n.startsWith("--ab-private-")),
  );

const components = (
  JSON.parse(readFileSync(join(CORE, "components.json"), "utf8")) as { components: { base: string }[] }
).components.map((c) => c.base);
/** A setting of a part: it starts with the name of a component, as --ab-toggle-depth does. */
const ofAPart = (name: string): boolean => components.some((base) => name.startsWith(`--ab-${base}-`));

const coreReads = new Set(cssFiles(CORE).flatMap((file) => [...read(text(file))]));
const styles = Object.keys(
  (JSON.parse(readFileSync(join(DIST, "styles.json"), "utf8")) as { designs: Record<string, unknown> }).designs,
);

describe("what a style sets on a part", () => {
  it("knows the styles and the components", () => {
    expect(styles.length).toBeGreaterThanOrEqual(5);
    expect(components).toContain("checkbox");
  });

  for (const name of styles) {
    it(`${name}: every setting of a part is read by @abgin/css or by ${name} itself`, () => {
      const css = text(join(DIST, `${name}.css`));
      const own = read(css);
      const unread = [...set(css)].filter(ofAPart).filter((setting) => !coreReads.has(setting) && !own.has(setting));
      expect(unread).toEqual([]);
    });
  }
});
