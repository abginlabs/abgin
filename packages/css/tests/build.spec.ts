import { beforeAll, describe, expect, it } from "vitest";
import { buildCss, classesIn, LAYERS, SEMANTIC_ROLES, type BuildOutput } from "../scripts/build.ts";
import { contrast, legibilityFloor, oklchToSrgb } from "../scripts/color.ts";
import { prefixCss } from "../scripts/prefix.ts";
import type { ColorValue } from "../scripts/tokens.ts";

let out: BuildOutput;
beforeAll(() => {
  out = buildCss();
});
const file = (name: string): string => {
  const code = out.files.get(name);
  if (code === undefined) throw new Error(`missing ${name}`);
  return code;
};

describe("entry points (BUILD_AND_DISTRIBUTION.md section 3)", () => {
  it("emits every documented entry point plus glass/base.css", () => {
    for (const name of [
      "abgin.css",
      "standard.css",
      "layers.css",
      "tokens.css",
      "themes/light.css",
      "themes/dark.css",
      "base.css",
      "utilities.css",
      "prose.css",
      "background.css",
      "components/button.css",
      "components/code.css",
      "components/kbd.css",
      "glass.css",
      "glass/base.css",
      "glass/button.css",
      "surfaces.json",
      "classes.json",
      "components.json",
      "tokens.json",
    ]) {
      expect(out.files.has(name), name).toBe(true);
    }
  });

  it("starts every stylesheet with the same layer order statement", () => {
    for (const [name, code] of out.files) {
      if (name.endsWith(".css")) expect(code.startsWith(LAYERS.replace(/, /g, ", ")), name).toBe(true);
    }
  });

  it("keeps glass out of the standard stylesheets", () => {
    for (const name of ["standard.css", "tokens.css", "base.css", "utilities.css", "components/button.css"]) {
      const code = file(name);
      expect(code, name).not.toMatch(
        /backdrop-filter|--ab-private-glass|--ab-private-in-glass|data-material|@property(?!\s+--ab-private-state-mix\s*\{)/,
      );
    }
    expect(file("glass.css")).toMatch(/backdrop-filter/);
  });

  it("publishes Background as a prefixable, explicitly imported stylesheet", () => {
    const name = "background.css";
    const sheet = file(name);
    const classes = [
      "background",
      "background-contain",
      "background-content",
      "background-cover",
      "background-media",
      "background-viewport",
    ];
    expect(classesIn(sheet, name)).toEqual(classes);
    const prefixed = prefixCss(sheet, "ab-", name);
    expect(classesIn(prefixed, name)).toEqual(classes.map((cls) => `ab-${cls}`));
    expect(prefixed).toContain("--ab-background-position");
    expect(sheet).not.toMatch(/@import|backdrop-filter|data-backdrop-source|data-surface|animation:/);
    for (const name of ["standard.css", "glass.css", "abgin.css", "classes.json", "components.json", "surfaces.json"])
      expect(file(name), name).not.toMatch(/--ab-background-(?:image|position)|[."]background-media/);
  });

  it("publishes the surface manifest", () => {
    expect(JSON.parse(file("surfaces.json"))).toEqual({
      version: 1,
      surfaces: [
        { selector: ".accordion", role: "container" },
        { selector: ".alert", role: "container" },
        { selector: ".btn", role: "control" },
        { selector: ".card", role: "container" },
        { selector: ".checkbox", role: "control", layer: false },
        { selector: ".drawer", role: "overlay" },
        { selector: ".dropdown-menu", role: "overlay" },
        { selector: ".input", role: "container" },
        { selector: ".modal-box", role: "overlay" },
        { selector: ".navbar", role: "bar" },
        { selector: ".popover", role: "overlay" },
        { selector: ".radio", role: "control", layer: false },
        { selector: ".range", role: "control", layer: false },
        { selector: ".select", role: "container" },
        { selector: ".table", role: "container" },
        { selector: ".tabs-indicator", role: "control" },
        { selector: ".tabs-list", role: "bar" },
        { selector: ".textarea", role: "container" },
        { selector: ".toast", role: "overlay" },
        { selector: ".toggle", role: "control", layer: false },
        { selector: ".toolbar", role: "bar" },
        { selector: ".tooltip", role: "overlay" },
      ],
    });
  });
});

describe("theme resolution pattern (DESIGN_TOKENS.md)", () => {
  it("puts auto in the light block and in the dark media block", () => {
    const tokens = file("tokens.css");
    expect(tokens).toMatch(/:root, \[data-theme="light"\], \[data-theme="auto"\] \{/);
    expect(tokens).toMatch(/\[data-theme="dark"\] \{/);
    expect(tokens).toMatch(
      /@media \(prefers-color-scheme: dark\) \{\s+:root:not\(\[data-theme\]\), \[data-theme="auto"\] \{/,
    );
  });

  it("declares the complete theme token set in every theme block", () => {
    const tokens = file("tokens.css");
    const blocks = [...tokens.matchAll(/(?:\[data-theme="auto"\]|\[data-theme="dark"\]) \{([^}]*)\}/g)].map(
      (m) => m[1] ?? "",
    );
    expect(blocks.length).toBe(3);
    const names = (block: string): string[] => [...block.matchAll(/(--ab-[a-z0-9-]+):/g)].map((m) => m[1] ?? "").sort();
    const [first, ...rest] = blocks.map(names);
    expect(first!.length).toBeGreaterThan(30);
    for (const other of rest) expect(other).toEqual(first);
  });

  it("redeclares derived material tokens on every boundary that can change their inputs, surfaces included", () => {
    expect(file("glass/base.css")).toMatch(
      /:root, \[data-theme\], \[data-appearance\], \[data-material\], \[data-transparency\], \.btn, (?:\.[a-z-]+, )+\[data-surface\] \{[^}]*--ab-material-control-fill/,
    );
  });

  it("applies the preset's dimming layer in the material filter and sets each preset's optical tokens (D-75)", () => {
    const css = file("glass/base.css");
    expect(css).toMatch(/brightness\(calc\(var\(--ab-material-brightness\) \* \(1 - var\(--ab-material-dim\)\)\)\)/);
    for (const preset of ["clear", "frosted"]) {
      const block = new RegExp(String.raw`\[data-material="${preset}"\] \{([^}]*)\}`).exec(css)?.[1] ?? "";
      for (const token of ["--ab-optics-blur", "--ab-optics-specular", "--ab-optics-rim-light"])
        expect(block, `${preset} ${token}`).toContain(`${token}:`);
    }
  });

  it("redeclares derived theme tokens on every theme boundary, so custom themes get their own values", () => {
    for (const name of ["tokens.css", "themes/light.css", "themes/dark.css"]) {
      expect(file(name), name).toMatch(/:root, \[data-theme\] \{\s*--ab-focus-color: var\(--ab-color-focus\);\s*\}/);
    }
    expect(file("tokens.css").match(/--ab-focus-color:/g)).toHaveLength(1);
  });
});

describe("direction (COMPONENT_STANDARD.md section 8)", () => {
  it("uses :dir() for automatic direction only, so a build that lowers it to languages cannot override dir", () => {
    for (const name of ["tokens.css", "standard.css", "utilities.css", "abgin.css"]) {
      for (const [, selector = ""] of file(name).matchAll(/([^{}]*:dir\([^{}]*)\{/g))
        for (const part of selector.split(","))
          expect(part.trim(), name).toMatch(/^(\[dir="?auto"?\]|bdi:not\(\[dir\]\)):dir\((rtl|ltr)\)$/);
    }
    expect(file("tokens.css")).toMatch(/\[dir="?rtl"?\]\s*\{\s*--ab-direction-sign: -1/);
  });

  it("has no physical properties in components and utilities", () => {
    for (const name of ["base.css", "components/button.css", "utilities.css"])
      expect(file(name), name).not.toMatch(
        /(?:^|[\s;{])(?:margin|padding|border)-(?:left|right)|[\s;{](?:left|right)\s*:|text-align:\s*(?:left|right)/,
      );
  });
});

describe("token checks enforced by the build (D-23, D-58)", () => {
  it("every theme color is in gamut and content colors meet 4.5:1", () => {
    for (const theme of out.model.themes) {
      const rgb = (path: string): [number, number, number] => {
        const v = theme.tokens.get(path)!.value as ColorValue;
        const { rgb: c, inGamut } = oklchToSrgb({
          l: v.components[0],
          c: v.components[1],
          h: v.components[2],
          alpha: 1,
        });
        expect(inGamut, `${theme.name} ${path}`).toBe(true);
        return [...c];
      };
      for (const role of SEMANTIC_ROLES)
        expect(contrast(rgb(`color.${role}-content`), rgb(`color.${role}`))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(rgb("color.focus"), rgb("focus.halo"))).toBeGreaterThanOrEqual(9);
      expect(theme.floors.neutral).toBeGreaterThanOrEqual(
        legibilityFloor(rgb("color.base-content"), rgb("material.tint"), 4.59) - 0.005,
      );
      expect(theme.floors.color).toBe(Math.max(...Object.values(theme.floors.roles)));
    }
  });
});
