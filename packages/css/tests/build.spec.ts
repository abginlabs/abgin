import { beforeAll, describe, expect, it } from "vitest";
import { buildCss, classesIn, LAYERS, SEMANTIC_ROLES } from "../scripts/build.ts";
import { composite, contrast, legibilityFloor, mixOklab, oklchToSrgb } from "../scripts/color.ts";
import { prefixCss } from "../scripts/prefix.ts";
import { PART_TOKENS } from "./contract.ts";
import { withGlass, type WithGlass } from "./with-glass.ts";
import type { ColorValue } from "../scripts/tokens.ts";

let out: WithGlass;
beforeAll(() => {
  out = withGlass(buildCss());
});
const file = (name: string): string => {
  const code = out.files.get(name);
  if (code === undefined) throw new Error(`missing ${name}`);
  return code;
};

describe("entry points (BUILD_AND_DISTRIBUTION.md section 3)", () => {
  it("emits every documented entry point, and leaves Glass to @abgin/styles", () => {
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
      "type.css",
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
    expect([...out.css.keys()].filter((name) => /^(?:abgin|glass)\.css$|^glass\//.test(name))).toEqual([]);
  });

  it("starts every stylesheet with the same layer order statement", () => {
    for (const [name, code] of out.files) {
      if (name.endsWith(".css")) expect(code.startsWith(LAYERS.replace(/, /g, ", ")), name).toBe(true);
    }
  });

  it("keeps glass out of the standard stylesheets", () => {
    for (const name of ["standard.css", "tokens.css", "base.css", "utilities.css", "components/button.css"]) {
      const code = file(name);
      // Registered here: a few private numbers that move (a field's states too), the three of a label centered by its
      // letters, which no child may inherit (shared/label-line.css), where the thumb of a range is, and the part tokens
      // of the Look Contract.
      const registered = String.raw`--ab-private-(?:state-mix|field-(?:on|hover|wrong|light)|tabs-(?:lead|tail)-(?:start|end)|label-(?:flow|align|room)|range-(?:share|turned|left))|${PART_TOKENS.join("|")}`;
      expect(code, name).not.toMatch(
        new RegExp(
          String.raw`backdrop-filter(?!:\s*var\(--ab-surface-[a-z]+-backdrop,\s*\))|--ab-private-glass|--ab-private-in-glass|data-material|@property(?!\s+(?:${registered})\s*\{)`,
        ),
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
        { selector: ".app-icon-face", role: "control", layer: false },
        { selector: ".app-icon-flap", role: "control", layer: false },
        { selector: ".app-icon-page", role: "control", layer: false },
        { selector: ".appbar-group", role: "bar" },
        { selector: ".badge", role: "container", look: false },
        { selector: ".btn", role: "control" },
        { selector: ".card", role: "container" },
        { selector: ".checkbox", role: "control", layer: false },
        { selector: ".color-field", role: "bar" },
        { selector: ".combobox-list", role: "overlay" },
        { selector: ".command", role: "overlay" },
        { selector: ".context-menu", role: "overlay" },
        { selector: ".date-field-panel", role: "overlay" },
        { selector: ".display-text", role: "text" },
        { selector: ".drawer", role: "overlay" },
        { selector: ".dropdown-menu", role: "overlay" },
        { selector: ".input", role: "container" },
        { selector: ".list", role: "container", look: false },
        { selector: ".modal-box", role: "overlay" },
        { selector: ".navbar", role: "bar" },
        { selector: ".popover", role: "overlay" },
        { selector: ".radio", role: "control", layer: false },
        { selector: ".range", role: "control", layer: false },
        { selector: ".search", role: "bar" },
        { selector: ".segmented", role: "bar" },
        { selector: ".select", role: "container" },
        { selector: ".sheet", role: "overlay" },
        { selector: ".sidebar", role: "bar" },
        { selector: ".sortable-lift", role: "overlay" },
        { selector: ".stepper", role: "bar" },
        { selector: ".tabbar", role: "bar" },
        { selector: ".tabbar-accessory", role: "bar" },
        { selector: ".tabbar-search", role: "bar" },
        { selector: ".table", role: "container" },
        { selector: ".tabs-indicator", role: "control" },
        { selector: ".tabs-list", role: "bar" },
        { selector: ".textarea", role: "container" },
        { selector: ".tile", role: "container", look: false },
        { selector: ".toast", role: "overlay" },
        { selector: ".toggle", role: "control", layer: false },
        { selector: ".toolbar", role: "bar" },
        { selector: ".tooltip", role: "overlay" },
        { selector: ".tour", role: "overlay" },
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
      /:root, \[data-theme\], \[data-style\], \[data-material\], \[data-transparency\], \[data-glass-tint\], \.btn, (?:\.[a-z-]+, )+\[data-surface\] \{[^}]*--ab-material-control-fill/,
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

describe("the vivid material (D-105)", () => {
  it("keeps labels and semantic text at 4.5:1 over the backdrop range its filter leaves, with lower floors", () => {
    const param = (name: string): number => {
      const token = out.model.material.get(`presets.vivid.${name}`);
      if (!token) throw new Error(`missing vivid ${name}`);
      return token.value as number;
    };
    const clamp = (v: number): number => Math.min(1, Math.max(0, v));
    const range = [0, 1].map((v) =>
      clamp((clamp(v * param("brightness") * (1 - param("dim"))) - 0.5) * param("contrast") + 0.5),
    );
    for (const theme of out.model.themes) {
      const color = (path: string) => {
        const v = theme.tokens.get(path)!.value as ColorValue;
        return { l: v.components[0], c: v.components[1], h: v.components[2], alpha: 1 };
      };
      const rgb = (c: ReturnType<typeof color>) => oklchToSrgb(c).rgb;
      const vivid = theme.narrow["vivid"]!;
      const tint = rgb(color("material.tint"));
      const on = (text: ReturnType<typeof color>, floor: number): number =>
        Math.min(...range.map((v) => contrast(rgb(text), composite(tint, floor, [v, v, v]))));
      expect(on(color("color.base-content"), vivid.text), theme.name).toBeGreaterThanOrEqual(4.5);
      for (const role of SEMANTIC_ROLES) {
        const ink = mixOklab(color("color.base-content"), color(`color.${role}`), vivid.ink[role]);
        expect(on(ink, vivid.text), `${theme.name} ${role}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(vivid.text).toBeLessThan(theme.floors.text);
      expect(vivid.neutral).toBeLessThanOrEqual(theme.floors.neutral);
    }
    expect(file("glass/base.css")).toMatch(/contrast\(var\(--ab-material-contrast\)\)/);
    expect(file("glass/vivid.css")).toMatch(
      /\[data-material="vivid"\], :root\[data-material="vivid"\] \{[^}]*--ab-private-floor-text: var\(--ab-private-vivid-floor-text\)/,
    );
    // Opt-in: the glass base and the bundles do not carry it.
    for (const name of ["glass/base.css", "glass.css", "abgin.css"])
      expect(file(name), name).not.toContain('data-material="vivid"');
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
