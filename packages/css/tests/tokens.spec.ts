import { describe, expect, it } from "vitest";
import { composite, contrast, legibilityFloor, luminance, oklchToSrgb, ratio, type Rgb } from "../scripts/color.ts";
import { prefixCss } from "../scripts/prefix.ts";
import { hostsMaterial, manifest, nestedSurfaceCss } from "../scripts/surfaces.ts";
import { cssName, cssValue, resolveTokens, springEasing } from "../scripts/tokens.ts";

describe("token compiler (DTCG 2025.10 subset)", () => {
  it("resolves aliases across files, inherits group types, and maps $root to the group name", () => {
    const set = resolveTokens({
      "a.json": { palette: { $type: "color", blue: { $value: { colorSpace: "oklch", components: [0.5, 0.1, 260] } } } },
      "b.json": {
        color: { $type: "color", primary: { $value: "{palette.blue}" } },
        "border-width": {
          $type: "dimension",
          $root: { $value: { value: 1, unit: "px" } },
          strong: { $value: { value: 2, unit: "px" } },
        },
      },
    });
    expect(cssValue(set.get("color.primary")!)).toBe("oklch(50% 0.1 260)");
    expect(cssName("border-width")).toBe("--ab-border-width");
    expect(set.has("border-width")).toBe(true);
    expect(cssValue(set.get("border-width.strong")!)).toBe("2px");
  });

  it("rejects cycles, unknown aliases, missing types, and invalid values", () => {
    expect(() =>
      resolveTokens({ x: { a: { $type: "number", $value: "{b}" }, b: { $type: "number", $value: "{a}" } } }),
    ).toThrow(/cycle/);
    expect(() => resolveTokens({ x: { a: { $type: "number", $value: "{nope}" } } })).toThrow(/unknown token/);
    expect(() => resolveTokens({ x: { a: { $value: 1 } } })).toThrow(/no \$type/);
    expect(() => resolveTokens({ x: { a: { $type: "dimension", $value: { value: 1, unit: "em" } } } })).toThrow(
      /invalid dimension/,
    );
    expect(() => resolveTokens({ x: { Bad: { $type: "number", $value: 1 } } })).toThrow(/invalid name/);
  });

  it("serializes shadows, font families, durations, and cubic Béziers", () => {
    const set = resolveTokens({
      x: {
        s: {
          $type: "shadow",
          $value: [
            {
              color: { colorSpace: "oklch", components: [0, 0, 0], alpha: 0.5 },
              offsetX: { value: 0, unit: "px" },
              offsetY: { value: 2, unit: "px" },
              blur: { value: 6, unit: "px" },
              spread: { value: 0, unit: "px" },
            },
          ],
        },
        f: { $type: "fontFamily", $value: ["system-ui", "Segoe UI", "sans-serif"] },
        d: { $type: "duration", $value: { value: 120, unit: "ms" } },
        e: { $type: "cubicBezier", $value: [0.2, 0, 0, 1] },
      },
    });
    expect(cssValue(set.get("s")!)).toBe("0px 2px 6px 0px oklch(0% 0 0 / 0.5)");
    expect(cssValue(set.get("f")!)).toBe('system-ui, "Segoe UI", sans-serif');
    expect(cssValue(set.get("d")!)).toBe("120ms");
    expect(cssValue(set.get("e")!)).toBe("cubic-bezier(0.2, 0, 0, 1)");
  });

  it("generates spring easing that starts at 0, ends at 1, and settles later for softer springs", () => {
    const snappy = springEasing(0.3, 0.86);
    const smooth = springEasing(0.45, 1);
    expect(snappy.easing.startsWith("linear(0, ")).toBe(true);
    expect(snappy.easing.endsWith(", 1)")).toBe(true);
    expect(smooth.duration).toBeGreaterThan(snappy.duration);
    expect(() => springEasing(0.3, 1.2)).toThrow();
  });
});

describe("color math", () => {
  it("matches WCAG reference values", () => {
    const black: Rgb = [0, 0, 0];
    const white: Rgb = [1, 1, 1];
    expect(contrast(black, white)).toBeCloseTo(21, 5);
    expect(contrast(black, black)).toBe(1);
    expect(luminance(white)).toBeCloseTo(1, 10);
    expect(ratio(0.2, 0.5)).toBeCloseTo(ratio(0.5, 0.2), 10);
  });

  it("converts OKLCH to sRGB and detects out-of-gamut colors", () => {
    expect(oklchToSrgb({ l: 1, c: 0, h: 0, alpha: 1 }).rgb.map((v) => Number(v.toFixed(3)))).toEqual([1, 1, 1]);
    expect(oklchToSrgb({ l: 0, c: 0, h: 0, alpha: 1 }).rgb).toEqual([0, 0, 0]);
    const [r, g, b] = oklchToSrgb({ l: 0.6, c: 0, h: 0, alpha: 1 }).rgb;
    expect(r).toBeCloseTo(g, 9);
    expect(g).toBeCloseTo(b, 9);
    expect(oklchToSrgb({ l: 0.5, c: 0.4, h: 140, alpha: 1 }).inGamut).toBe(false);
    expect(oklchToSrgb({ l: 0.5, c: 0.05, h: 140, alpha: 1 }).inGamut).toBe(true);
  });

  it("the legibility floor holds over black, white, and random backdrops", () => {
    const cases: { foreground: Rgb; tint: Rgb }[] = [
      { foreground: [0.93, 0.94, 0.95], tint: [0.16, 0.17, 0.19] },
      { foreground: [0.05, 0.06, 0.08], tint: [0.98, 0.98, 0.99] },
      { foreground: [0.98, 0.98, 1], tint: [0.12, 0.33, 0.8] },
    ];
    let seed = 7;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const backdrops: Rgb[] = [
      [0, 0, 0],
      [1, 1, 1],
    ];
    for (let i = 0; i < 5000; i++) backdrops.push([random(), random(), random()]);
    for (const { foreground, tint } of cases) {
      const floor = legibilityFloor(foreground, tint, 4.6);
      const text = luminance(foreground);
      for (const backdrop of backdrops)
        expect(ratio(luminance(composite(tint, floor, backdrop)), text)).toBeGreaterThanOrEqual(4.6 - 1e-6);
    }
    expect(legibilityFloor([0.5, 0.5, 0.5], [0.55, 0.55, 0.55], 4.5)).toBe(1);
  });
});

describe("surface manifest and nested-surface block", () => {
  it("lists component selectors and never emits an empty :is()", () => {
    const m = manifest([{ name: "button", surfaces: [{ selector: ".btn", role: "control" }] }]);
    expect(m).toEqual({ version: 1, surfaces: [{ selector: ".btn", role: "control" }] });
    const css = nestedSurfaceCss(m.surfaces);
    expect(css).toContain(
      ':where(:is(.btn):not([data-surface]), [data-surface="bar"], [data-surface="control"], [data-surface="overlay"]) > *',
    );
    expect(css).toContain(':where([data-surface="overlay"]):where(:popover-open, :modal)');
    expect(css).not.toContain(":is()");
    expect(css.indexOf("> * { --ab-private-in-glass: var(--ab-private-parent-glass); }")).toBeLessThan(
      css.indexOf(":where(:popover-open, :modal)"),
    );
  });

  it("gives letters (the text role) none of the rules of a glass box", () => {
    expect(hostsMaterial({ selector: ".display-text", role: "text" })).toBe(false);
    expect(hostsMaterial({ selector: ".card", role: "container" })).toBe(false);
    expect(hostsMaterial({ selector: ".checkbox", role: "control", layer: false })).toBe(false);
    expect(hostsMaterial({ selector: ".btn", role: "control" })).toBe(true);
    const css = nestedSurfaceCss([
      { selector: ".btn", role: "control" },
      { selector: ".display-text", role: "text" },
    ]);
    expect(css).not.toContain("display-text");
    expect(css).not.toContain('"text"');
  });
});

describe("prefix transform", () => {
  it("prefixes classes and configuration attributes, keeps custom properties, declares --ab-prefix", () => {
    const out = prefixCss(
      ':root { --ab-prefix: ""; } [data-theme="dark"] .x, :where(.btn:not([data-surface])) { --ab-color: red; } [dir="rtl"] { color: red; } [data-unrelated] { color: blue; }',
      "ab-",
    );
    expect(out).toContain('--ab-prefix: "ab-"');
    expect(out).toContain('[data-ab-theme="dark"] .ab-x');
    expect(out).toContain(":where(.ab-btn:not([data-ab-surface]))");
    expect(out).toContain("--ab-color: red");
    expect(out).toContain('[dir="rtl"]');
    expect(out).toContain("[data-unrelated]");
  });

  it("prefixes the settings of a taste, and not what the taste writes itself", () => {
    const out = prefixCss('[data-taste="off"] .card, .card[data-taste-edge] { color: red; }', "ab-");
    expect(out).toContain('[data-ab-taste="off"] .ab-card');
    expect(out).toContain(".ab-card[data-taste-edge]");
  });

  it("is idempotent and rejects invalid prefixes", () => {
    const once = prefixCss(".btn { color: red; }", "ab-");
    expect(prefixCss(once, "ab-")).toBe(once);
    expect(() => prefixCss(".btn {}", "AB")).toThrow(TypeError);
  });
});
