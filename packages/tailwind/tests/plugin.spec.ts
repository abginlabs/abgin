// @abgin/tailwind with the real Tailwind CSS compiler (D-101): what it emits for the classes a project uses, variants, the
// prefix, the component selection, glass, the cascade layers, and explicit inclusion with `@source inline()`. That the
// output draws what @abgin/css draws is tested in the browsers (tests/browser/tailwind.e2e.ts).

import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { selectComponents, styles } from "../src/index.ts";
import { build } from "./compile.ts";

const css = (options = ""): string =>
  `@layer theme, base, components, utilities;
   @import "tailwindcss/theme.css" layer(theme);
   @import "tailwindcss/utilities.css" layer(utilities);
   @plugin "@abgin/tailwind"${options ? ` { ${options} }` : ""};`;
/** Selectors of the style rules in `out`, without nesting (`&` resolved one level). */
const selectors = (out: string): string[] => [...out.matchAll(/^\s*([^@\s{}][^{}]*?)\s*\{/gm)].map((m) => m[1] ?? "");

describe("@abgin/tailwind", () => {
  it("emits the rules of the classes a project uses, each once", async () => {
    const out = await build(css(), ["btn", "btn-square", "btn-bead"]);
    expect(out).toContain(".btn {");
    expect(out).toContain(".btn-square");
    expect(out).not.toMatch(/\.card\b/);
    expect(out).not.toMatch(/\.btn-primary\b/);
    // `.btn:where(.btn-square, .btn-circle) > .btn-bead` names several classes; it is registered under one of them only.
    const list = selectors(out).filter((s) => s.includes("btn-circle"));
    expect(list.length).toBeGreaterThan(0);
    expect(new Set(list).size).toBe(list.length);
  });

  it("has no class with the name of a Tailwind utility, which would overrule it", async () => {
    const { components } = JSON.parse(
      readFileSync(new URL("../../css/dist/classes.json", import.meta.url), "utf8"),
    ) as { components: Record<string, { classes: string[] }> };
    const names = Object.values(components).flatMap((component) => component.classes);
    const tailwind = await build('@import "tailwindcss/utilities.css";', names);
    // Tailwind's .table says display: table, as every table does.
    expect([...tailwind.matchAll(/^\s*\.([\w-]+) \{/gm)].map(([, name]) => name)).toEqual(["table"]);
  });

  it("emits a text class of type.css only where it is used", async () => {
    const out = await build(css(), ["type-title-1", "type-headings"]);
    expect(out).toContain(".type-title-1");
    expect(out).toContain(".type-headings");
    expect(out).not.toMatch(/\.type-(?:lead|caption-2|body)\b/);
    expect(await build(css(), ["btn"])).not.toMatch(/\.type-/);
  });

  it("emits selective Code and Kbd classes without automatically loading Prose", async () => {
    const unused = await build(css(), ["btn", "prose"]);
    expect(unused).not.toMatch(/\.(?:prose|code-inline|code-block|kbd)\b/);

    const inline = await build(css('prefix: "ab-";'), ["ab-code-inline"]);
    expect(inline).toContain(".ab-code-inline");
    expect(inline).not.toMatch(/\.ab-code-block\b/);

    const block = await build(css('components: "code,kbd"; prefix: "ab-";'), [
      "ab-code-block",
      "ab-code-block-numbered",
      "ab-code-scroll",
      "ab-code-line",
      "ab-code-line-added",
      "ab-kbd",
      "ab-kbd-lg",
    ]);
    expect(block).toContain(".ab-code-block");
    expect(block).toContain(".ab-code-block-numbered");
    expect(block).toContain(".ab-code-scroll");
    expect(block).toContain(".ab-code-line-added");
    expect(block).toContain(".ab-kbd-lg");
    expect(block).not.toContain(".ab-code-inline");
  });

  it("uses Background alongside the plugin through a separate CSS import", async () => {
    const candidates = ["background", "background-media", "btn"];
    const automatic = await build(css(), candidates);
    expect(automatic).not.toContain("--ab-background-image");

    const explicit = await build(`@import "@abgin/css/background.css";\n${css()}`, candidates);
    expect(explicit).toContain("--ab-background-image");
    expect(explicit).toContain(".background-media");
    expect(explicit).toContain(".btn {");
  });

  it("adds the tokens, themes, and base styles to Tailwind's base layer, in Abgin's layers", async () => {
    const out = await build(css(), []);
    expect(out).toMatch(/@layer base \{\s*@layer abgin\.reset, abgin\.tokens, abgin\.base, abgin\.design;/);
    expect(out).toContain("@layer abgin.tokens");
    expect(out).toContain('[data-theme="dark"]');
    expect(out).toContain("@media (prefers-color-scheme: dark)");
    expect(out).not.toContain("--ab-material-opacity");
  });

  it("puts component rules in Tailwind's utilities layer, below Tailwind's own utilities", async () => {
    const out = await build(css(), ["btn", "p-4"]);
    const utilities = out.slice(out.indexOf("@layer utilities"));
    expect(utilities).toMatch(/@layer abgin \{[\s\S]*\.btn \{/);
    // Tailwind's utility is a direct rule of the layer; the component is inside a nested layer, so the utility wins.
    expect(utilities).toMatch(/^ {2}\.p-4 \{/m);
  });

  it("keeps the margins of dialogs and panels from space-y, which has no specificity", async () => {
    const out = await build(css('prefix: "ab-";'), ["ab-modal", "ab-drawer", "ab-popover", "space-y-4"]);
    for (const name of ["modal", "drawer", "popover"])
      expect(out).toMatch(new RegExp(`^ {2}html :where\\(\\.ab-${name}\\) \\{\\s*margin: revert-layer;`, "m"));
  });

  it("supports variants on component classes", async () => {
    const out = await build(css(), ["btn", "md:btn-lg", "hover:btn-primary"]);
    expect(out).toMatch(/@media \(width >= 48rem\) \{[\s\S]*\.md\\:btn-lg/);
    expect(out).toMatch(/\.hover\\:btn-primary:hover/);
  });

  it("adds the color tokens to Tailwind's colors", async () => {
    const out = await build(css(), ["bg-primary", "text-base-content/70", "border-error"]);
    expect(out).toContain("background-color: var(--ab-color-primary)");
    expect(out).toMatch(/color: color-mix\(in oklab, var\(--ab-color-base-content\) 70%, transparent\)/);
    expect(out).toContain("border-color: var(--ab-color-error)");
  });

  it("applies the prefix to classes, configuration attributes, and --ab-prefix", async () => {
    const out = await build(css('prefix: "ab-";'), ["ab-btn", "ab-btn-primary", "btn"]);
    expect(out).toContain(".ab-btn {");
    expect(out).toContain('--ab-prefix: "ab-"');
    expect(out).toContain('[data-ab-theme="dark"]');
    expect(out).not.toMatch(/\.btn\b/);
    expect(out).not.toMatch(/\[data-theme=/);
    await expect(build(css('prefix: "AB";'), [])).rejects.toThrow(/invalid prefix/);
  });

  it("compiles CSS-only components under both Tailwind and Abgin prefixes", async () => {
    const out = await build(
      '@import "tailwindcss" prefix(tw); @plugin "@abgin/tailwind" { prefix: "ab-"; components: button; languages: glass; }',
      ["tw:ab-btn", "tw:ab-btn-primary", "tw:hover:ab-btn-outline", "tw:px-8", "tw:bg-primary", "ab-btn"],
    );
    expect(out).toContain(".tw\\:ab-btn {");
    expect(out).toContain(".tw\\:ab-btn-primary");
    expect(out).toContain(".tw\\:hover\\:ab-btn-outline:hover");
    expect(out).toContain(".tw\\:px-8");
    expect(out).toContain("background-color: var(--ab-color-primary)");
    expect(out).toContain('[data-ab-style="glass"]');
    expect(out).not.toContain(".ab-btn {");
  });

  it("includes only the selected components and what they require", async () => {
    expect(selectComponents(["toast"])).toEqual(["button", "toast"]);
    expect(selectComponents("modal, tabs")).toEqual(["modal", "tabs"]);
    expect(() => selectComponents(["nope"])).toThrow(/unknown component "nope"/);
    expect(() => styles({ languages: "glass, neon" })).toThrow(/unknown design pack "neon"/);
    const out = await build(css("components: modal;"), ["modal", "modal-box", "card", "btn"]);
    expect(out).toContain(".modal-box");
    expect(out).not.toMatch(/\.card\b/);
    expect(out).not.toMatch(/\.btn \{/);
  });

  it("adds glass only when asked", async () => {
    const standard = await build(css(), ["btn", "navbar"]);
    // The test of the standard-only size fixtures (tools/size.ts).
    expect(standard).not.toMatch(
      /backdrop-filter(?!:\s*var\(--ab-surface-[a-z]+-backdrop,\s*\))|--ab-private-glass|--ab-private-in-glass|data-material/,
    );
    const glass = await build(css("languages: glass;"), ["btn", "navbar"]);
    expect(glass).toContain("@property --ab-material-opacity");
    expect(glass).toContain('[data-style="glass"]');
    expect(glass).toContain("backdrop-filter");
  });

  // Tailwind reads `progress!` in TypeScript, and `!card` in any script, as an important class.
  it("styles no other component with an important class", async () => {
    for (const word of ["progress!", "!card", "!badge"]) {
      const made = await build(css("languages: jelly;"), [word]);
      const name = word.replace("!", "\\!");
      const important = [...made.matchAll(/([^{};]+)\{[^{}]*!important/g)].map(([, selector = ""]) => selector.trim());
      expect(important.length, word).toBeGreaterThan(10);
      expect(important.filter((selector) => selector.includes(`:where(.${name}:not(*))`))).toEqual([]);
    }
  });

  it("adds a style of @abgin/styles by name, with its patches for the components used", async () => {
    const standard = await build(css(), ["btn", "navbar"]);
    expect(standard).not.toContain('data-style="clay"');
    const clay = await build(css("languages: clay;"), ["btn"]);
    // The region's material is a base style. The button is a control: its look is on the control role in the style
    // (the Look Contract), behind the style's gate.
    expect(clay).toContain("--cl-page");
    expect(clay).toMatch(/\[data-style="clay"\] :is\(\.btn\):where\(:not\(\[data-style="clay"\] \[data-style\]/);
    const prefixed = await build(css(`languages: clay; prefix: "ab-";`), ["ab-btn"]);
    expect(prefixed).toMatch(/\[data-ab-style="clay"\] :is\(\.ab-btn\)/);
    expect(prefixed).not.toMatch(/\[data-style=|[^-]\.btn\b/);
    expect(() => styles({ languages: "clay, glass, jelly, neumorphism, skeuo" })).not.toThrow();
    expect(() => styles({ languages: "clay, neon" })).toThrow(/known: glass, clay, jelly, neumorphism, skeuo/);
  });

  it("adds a theme file of your own, after the ready-made themes, and says what is wrong in one", async () => {
    // As THEMES.md shows it: a plugin file of your own that imports the theme file, loaded with @plugin.
    const dir = mkdtempSync(join(tmpdir(), "abgin-tailwind-"));
    const brand = { name: "brand", extends: "zarin", radius: { box: "1.5rem" } };
    writeFileSync(join(dir, "brand.theme.json"), JSON.stringify(brand));
    const plugin = join(dir, "abgin.mjs");
    writeFileSync(
      plugin,
      `import abgin from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, "..", "dist", "index.js")).href)};
import brand from "./brand.theme.json" with { type: "json" };
export default abgin({ themes: "zarin", themeFile: brand, prefix: "ab-" });`,
    );
    const out = await build(
      css().replace('@plugin "@abgin/tailwind"', `@plugin ${JSON.stringify(plugin.replaceAll("\\", "/"))}`),
      ["ab-btn"],
    );
    expect(out).toContain('[data-ab-theme="brand-dark"]');
    expect(out).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*(@layer [^{]+\{\s*)*\[data-ab-theme="brand"\]/);
    expect(out).toContain("--ab-theme-radius-box: 1.5rem;");
    expect(out.lastIndexOf('[data-ab-theme="brand"]')).toBeGreaterThan(out.lastIndexOf('[data-ab-theme="zarin"]'));
    expect(
      styles({ themeFile: [brand, { name: "two", light: { primary: "oklch(48.046% 0.18931 261.92)" } }] }).base.length,
    ).toBe(styles({}).base.length + 2);
    expect(() => styles({ themeFile: { name: "brand", depth: 9, extends: "zarin" } })).toThrow(
      /@abgin\/tailwind: the theme file "brand" has 1 problem:\n- depth: 9/,
    );
  });

  it("adds a ready-made theme of @abgin/css by name, after the tokens it sets", async () => {
    const standard = await build(css(), ["btn"]);
    expect(standard).not.toContain('data-theme="nilufar"');
    const nilufar = await build(css("themes: nilufar;"), ["btn"]);
    expect(nilufar).toContain('[data-theme="nilufar"]');
    expect(nilufar).toContain('[data-theme="nilufar-dark"]');
    // Its name follows the device; -light and -dark hold a mode.
    expect(nilufar).toContain('[data-theme="nilufar-light"]');
    expect(nilufar).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*(@layer [^{]+\{\s*)*\[data-theme="nilufar"\]/);
    expect(nilufar.lastIndexOf('[data-theme="nilufar"]')).toBeGreaterThan(nilufar.indexOf('[data-theme="dark"]'));
    const prefixed = await build(css(`themes: nilufar; prefix: "ab-";`), ["ab-btn"]);
    expect(prefixed).toContain('[data-ab-theme="nilufar"]');
    expect(prefixed).not.toContain('[data-theme="nilufar"]');
    expect(() => styles({ themes: "sadaf, nilufar, simin" })).not.toThrow();
    expect(() => styles({ themes: "sadaf, sunset" })).toThrow(/unknown theme "sunset"/);
  });

  describe("what a script of Abgin writes", () => {
    const dist = new URL("../../css/dist/", import.meta.url);
    const { components } = JSON.parse(readFileSync(new URL("components.json", dist), "utf8")) as {
      components: { css: string; created: Record<string, string[]> }[];
    };

    it("comes with the word in the sources that tells it runs", async () => {
      const rules = components.map((c) => readFileSync(new URL(c.css, dist), "utf8")).join("");
      const has = (text: string, name: string): boolean => new RegExp(`\\.${name}(?![\\w-])`).test(text);
      for (const { created } of components)
        for (const [words, classes] of Object.entries(created))
          for (const word of words.split(" ")) {
            const out = await build(css(), [word]);
            for (const name of classes) if (has(rules, name)) expect(has(out, name), `${name} with ${word}`).toBe(true);
          }
    }, 60_000);

    it("is listed as `created` in the component's JSON", () => {
      const known = new Set(components.flatMap((c) => Object.values(c.created).flat()));
      const ui = new URL("../../ui/src/", import.meta.url);
      const missing = readdirSync(ui).flatMap((file) =>
        readFileSync(new URL(file, ui), "utf8")
          .split("\n")
          .filter((line) => /className = |classList\.add\(/.test(line))
          .flatMap((line) => [...line.matchAll(/\$\{prefix\}([a-z][a-z-]*[a-z])(?=[ `])/g)].map((m) => m[1] ?? ""))
          .filter((name) => !known.has(name))
          .map((name) => `${file}: ${name}`),
      );
      expect(missing).toEqual([]);
    });
  });

  it("names the gaps, the corners and the fonts of Abgin for Tailwind", async () => {
    const out = await build('@import "tailwindcss"; @plugin "@abgin/tailwind";', ["gap-related", "rounded-box"]);
    expect(out).toContain("gap: var(--ab-gap-related)");
    expect(out).toContain("border-radius: var(--ab-radius-container)");
    expect(out).toMatch(/html, :host \{[^}]*font-family: var\(--ab-theme-font-text, var\(--ab-font-sans/);
  });

  it("includes classes that no source contains with @source inline()", async () => {
    const out = await build(`${css()} @source inline("toast toast-success toast-region");`, []);
    expect(out).toContain(".toast-success");
    expect(out).toContain(".toast-region");
  });

  it("keeps rules of one selector apart and definitions once", () => {
    const { base, components } = styles({ components: ["dropdown", "popover", "tooltip"] });
    expect(base.filter((rule) => "@position-try --ab-fit" in rule)).toHaveLength(1);
    expect(components.length).toBeGreaterThan(10);
  });
});
