// The lint rule abgin/named-gap (tools/stylelint-named-gap.js): a distance between two things has a name, and one
// without a name says why. The configuration of the repository is what is tested, so the rule is on where it should be.

import { join } from "node:path";
import stylelint from "stylelint";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const COMPONENT = join(ROOT, "packages", "css", "src", "components", "example.css");

/** What the rule says about declarations in a component's stylesheet. */
async function complaints(css: string, file = COMPONENT): Promise<string[]> {
  const { results } = await stylelint.lint({
    code: `.example {\n${css}\n}\n`,
    codeFilename: file,
    configFile: join(ROOT, "stylelint.config.js"),
  });
  return results.flatMap((r) => [...r.warnings.map((w) => w.text), ...r.invalidOptionWarnings.map((w) => w.text)]);
}

describe("abgin/named-gap", () => {
  it("takes the named gaps, tokens made from them, and no distance at all", async () => {
    for (const css of [
      "gap: var(--ab-gap-group);",
      "gap: var(--ab-gap-tight) var(--ab-gap-group);",
      "gap: var(--ab-card-gap);",
      "--ab-card-gap: var(--ab-gap-group);",
      "margin: 0 auto;",
      "margin-block-start: calc(var(--ab-gap-group) * -0.5);",
      "margin-block-end: calc(var(--ab-border-width) * -1);",
      "margin-inline: max(var(--ab-gap-group), env(safe-area-inset-left, 0px));",
      "--ab-shell-gap: 0px;",
      "padding: 1rem;",
      "inline-size: 2rem;",
    ])
      expect(await complaints(css), css).toEqual([]);
  });

  it("refuses a length of its own, and the bare step of the scale", async () => {
    for (const [css, found] of [
      ["gap: 1rem;", "1rem"],
      ["row-gap: 6px;", "6px"],
      ["margin-block-start: -0.5em;", "-0.5em"],
      ["gap: calc(var(--ab-space) * 3);", "var(--ab-space)"],
      ["margin: var(--ab-gap-group) 12px;", "12px"],
      ["--ab-card-gap: 0.75rem;", "0.75rem"],
      ["--ab-fab-margin: max(1.25rem, env(safe-area-inset-left));", "1.25rem"],
    ] as const) {
      const said = await complaints(css);
      expect(said, css).toHaveLength(1);
      expect(said[0]).toContain(`uses ${found}.`);
    }
  });

  it("allows an exception that says why, and only as long as it is needed", async () => {
    const next = "/* stylelint-disable-next-line abgin/named-gap";
    expect(await complaints(`${next} -- between the bars of a chart */\ngap: 2px;`)).toEqual([]);
    expect(await complaints(`${next} */\ngap: 2px;`)).toHaveLength(1);
    expect(await complaints(`${next} -- not needed any more */\ngap: 0;`)).toHaveLength(1);
  });

  it("holds the styles and the starters to it, not the playground's own pages", async () => {
    for (const file of ["packages/styles/src/clay/patches/card.css", "examples/documentation/src/catalog/landing.css"])
      expect(await complaints("gap: 1rem;", join(ROOT, file)), file).toHaveLength(1);
    expect(await complaints("gap: 1rem;", join(ROOT, "apps/playground/src/layout.css"))).toEqual([]);
  });
});
