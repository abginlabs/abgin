// The lint rule abgin/inner-corner (tools/stylelint-inner-corner.js): a corner inside another corner is named and has
// a floor. The configuration of the repository is what is tested, so the rule is on where it should be.

import { join } from "node:path";
import stylelint from "stylelint";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const COMPONENT = join(ROOT, "packages", "css", "src", "components", "example.css");

async function complaints(css: string, file = COMPONENT): Promise<string[]> {
  const { results } = await stylelint.lint({
    code: `.example {\n${css}\n}\n`,
    codeFilename: file,
    configFile: join(ROOT, "stylelint.config.js"),
  });
  return results.flatMap((r) => r.warnings.map((w) => w.text));
}

describe("abgin/inner-corner", () => {
  it("takes a named inner corner with a floor, and any corner that is not worked out", async () => {
    for (const css of [
      "--ab-private-example-inner-radius: max(0px, calc(var(--ab-example-radius) - var(--ab-example-inset)));",
      "--ab-private-example-inner-radius: max(0, calc(var(--ab-example-radius) - var(--ab-gap-tight)));",
      "--ab-example-item-radius: max(var(--ab-radius-indicator), calc(var(--ab-example-radius) - 4px));",
      "border-radius: var(--ab-private-example-inner-radius);",
      "border-radius: calc(var(--ab-radius-container) * 2);",
      "border-radius: var(--ab-radius-control);",
      "inline-size: calc(100% - var(--ab-gap-group));",
    ])
      expect(await complaints(css), css).toEqual([]);
  });

  it("refuses a corner worked out in place, and a named one without a floor", async () => {
    for (const [css, word] of [
      ["border-radius: calc(var(--ab-example-radius) - var(--ab-example-inset));", "works out an inner corner"],
      ["border-start-start-radius: var(--x, calc(var(--ab-card-radius) - 1px));", "works out an inner corner"],
      ["--ab-example-item-radius: calc(var(--ab-example-radius) - var(--ab-gap-tight));", "without a floor"],
    ] as const) {
      const said = await complaints(css);
      expect(said, css).toHaveLength(1);
      expect(said[0], css).toContain(word);
    }
  });

  it("holds for what is shipped, not for the playground's own pages", async () => {
    const css = "border-radius: calc(var(--ab-example-radius) - 2px);";
    expect(await complaints(css, join(ROOT, "packages", "styles", "src", "clay", "patches", "x.css"))).toHaveLength(1);
    expect(await complaints(css, join(ROOT, "apps", "playground", "src", "x.css"))).toEqual([]);
  });
});
