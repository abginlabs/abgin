// Phase 04: the optical parameter model and the CPU reference of the shader math (packages/glass/src/optics.ts).
// The browser tests compare GPU output with this reference; these tests pin its own behavior and keep the engine
// defaults equal to the CSS token values.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  clampOptics,
  contrast,
  DEFAULT_OPTICS,
  displacement,
  fitRadii,
  lensOffset,
  luminance,
  OPTICAL_PARAMETERS,
  parseToken,
  readOptics,
  readCorners,
  readRadii,
  resolveQuality,
  rimOffset,
  roundedRectField,
  type DeviceOptics,
} from "../src/optics.ts";

const style = (values: Record<string, string>) =>
  ({
    getPropertyValue: (name: string) => values[name] ?? "",
    borderTopLeftRadius: values["tl"] ?? "0px",
    borderTopRightRadius: values["tr"] ?? "0px",
    borderBottomRightRadius: values["br"] ?? "0px",
    borderBottomLeftRadius: values["bl"] ?? "0px",
  }) as unknown as CSSStyleDeclaration;

const OPTICS: DeviceOptics = { bevel: 16, thickness: 12, ior: 1.45, maxShift: 24, lens: 0 };

describe("parameter model", () => {
  it("parses computed token values in canonical units and rejects anything else", () => {
    expect(parseToken("1.45", "")).toBe(1.45);
    expect(parseToken(" 16px", "px")).toBe(16);
    expect(parseToken("0", "px")).toBe(0);
    expect(parseToken("-45deg", "deg")).toBe(-45);
    expect(parseToken("0.5turn", "deg")).toBe(180);
    expect(parseToken(`${Math.PI}rad`, "deg")).toBeCloseTo(180, 10);
    for (const [value, unit] of [
      ["1rem", "px"],
      ["auto", ""],
      ["", ""],
      ["12px", ""],
      ["45", "px"],
    ] as const)
      expect(parseToken(value, unit), value).toBeNull();
  });

  it("clamps every value to its range and fills missing values with defaults", () => {
    const o = clampOptics({ ior: 9, bevel: -4, blur: Number.NaN, tint: 0.4 });
    expect(o.ior).toBe(2);
    expect(o.bevel).toBe(0);
    expect(o.blur).toBe(DEFAULT_OPTICS.blur);
    expect(o.tint).toBe(0.4);
    expect(clampOptics({})).toEqual(DEFAULT_OPTICS);
  });

  it("reads tokens from a computed style; unreadable tokens keep the default", () => {
    const o = readOptics(
      style({
        "--ab-optics-ior": "1.7",
        "--ab-optics-bevel": "20px",
        "--ab-light-angle": "90deg",
        "--ab-optics-lens": "x",
      }),
    );
    expect(o).toMatchObject({ ior: 1.7, bevel: 20, lightAngle: 90, lens: DEFAULT_OPTICS.lens });
  });

  it("raises the label contrast of surfaces with text of any kind, and never lowers it (D-89)", () => {
    const target = (values: Record<string, string>): number => readOptics(style(values)).minContrast;
    const own = "--ab-private-text-contrast";
    expect(target({})).toBe(4.5);
    expect(target({ [own]: "8" })).toBe(8);
    expect(target({ [own]: "8", "--ab-material-min-contrast": "10" })).toBe(10);
    expect(target({ [own]: "2", "--ab-material-min-contrast": "3" })).toBe(4.5);
    expect(target({ [own]: "broken", "--ab-material-min-contrast": "7" })).toBe(7);
  });

  it("documents a range for every parameter, with the default inside it", () => {
    for (const [key, spec] of Object.entries(OPTICAL_PARAMETERS)) {
      expect(spec.min, key).toBeLessThanOrEqual(spec.default);
      expect(spec.max, key).toBeGreaterThanOrEqual(spec.default);
      expect(spec.token, key).toMatch(/^--ab-(optics|material|light)-/);
    }
  });

  it("engine defaults equal the generated CSS token values (packages/css/dist/tokens.json)", () => {
    const tokens = JSON.parse(
      readFileSync(fileURLToPath(new URL("../../css/dist/tokens.json", import.meta.url)), "utf8"),
    ) as { material: Record<string, string> };
    const css = tokens.material;
    for (const [key, spec] of Object.entries(OPTICAL_PARAMETERS)) {
      const path = spec.token.startsWith("--ab-optics-")
        ? `optics.${spec.token.slice("--ab-optics-".length)}`
        : spec.token.startsWith("--ab-light-")
          ? `light.${spec.token.slice("--ab-light-".length)}`
          : ["--ab-material-edge-width", "--ab-material-min-contrast", "--ab-material-adaptivity"].includes(spec.token)
            ? `material.${spec.token.slice("--ab-material-".length)}`
            : `presets.regular.${spec.token.slice("--ab-material-".length)}`;
      const value = css[path];
      expect(value, `${key} (${path})`).toBeDefined();
      expect(parseToken(spec.unit === "deg" ? `${value ?? ""}deg` : (value ?? ""), spec.unit), key).toBe(spec.default);
    }
  });

  it("resolves quality: auto and balanced are balanced; ultra unless capped", () => {
    expect(resolveQuality("auto", undefined)).toBe("balanced");
    expect(resolveQuality("balanced", undefined)).toBe("balanced");
    expect(resolveQuality("ultra", undefined)).toBe("ultra");
    expect(resolveQuality("ultra", "balanced")).toBe("balanced");
    expect(resolveQuality("ultra", "auto")).toBe("ultra");
  });
});

describe("corner radii", () => {
  it("reduces overlapping radii as CSS does (pills become half the height)", () => {
    expect(fitRadii([9999, 9999, 9999, 9999], 120, 40)).toEqual([20, 20, 20, 20]);
    expect(fitRadii([10, 20, 10, 20], 200, 100)).toEqual([10, 20, 10, 20]);
  });

  it("reads lengths, percentages, and elliptical corners (the smaller axis)", () => {
    expect(readRadii(style({ tl: "8px", tr: "50%", br: "12px 4px", bl: "0px" }), 100, 40)).toEqual([8, 20, 4, 0]);
  });

  describe("supported corner geometry (D-77)", () => {
    const corners = (
      radii: [string, string, string, string],
      shapes: [string, string, string, string] = ["", "", "", ""],
      smoothing = "",
    ) =>
      ({
        borderTopLeftRadius: radii[0],
        borderTopRightRadius: radii[1],
        borderBottomRightRadius: radii[2],
        borderBottomLeftRadius: radii[3],
        getPropertyValue: (name: string) =>
          ({
            "corner-top-left-shape": shapes[0],
            "corner-top-right-shape": shapes[1],
            "corner-bottom-right-shape": shapes[2],
            "corner-bottom-left-shape": shapes[3],
            "--ab-glass-corner-smoothing": smoothing,
          })[name] ?? "",
      }) as unknown as CSSStyleDeclaration;
    const same = (v: string): [string, string, string, string] => [v, v, v, v];

    it("draws any combination of circular radii, with CSS overlap scaling", () => {
      expect(readCorners(corners(["10px", "0px", "30px", "0px"]), 100, 40)).toEqual({
        radii: [10, 0, 30, 0],
        exponent: 2,
        supported: true,
      });
      expect(readCorners(corners(["80px", "0px", "0px", "0px"]), 100, 100)).toMatchObject({
        radii: [80, 0, 0, 0],
        supported: true,
      });
      const overlap = readCorners(corners(["80px", "60px", "40px", "20px"]), 120, 60);
      expect(overlap.supported).toBe(true);
      [48, 36, 24, 12].forEach((v, i) => {
        expect(overlap.radii[i]).toBeCloseTo(v, 12);
      });
      expect(readCorners(corners(same("9999px")), 160, 44)).toMatchObject({ radii: [22, 22, 22, 22], supported: true });
      expect(readCorners(corners(same("3.35544e+07px")), 160, 44).supported).toBe(true);
      expect(readCorners(corners(same("50%")), 64, 64)).toMatchObject({ radii: [32, 32, 32, 32], supported: true });
      // Equal after scaling: a layout rounding difference far below a pixel.
      expect(readCorners(corners(same("50%")), 64, 64.1).supported).toBe(true);
      // A zero radius on one axis is a square corner in CSS.
      expect(readCorners(corners(["0px 20px", "8px", "8px", "8px"]), 100, 40)).toMatchObject({
        radii: [0, 8, 8, 8],
        supported: true,
      });
    });

    it("rejects elliptical corners and values it cannot resolve", () => {
      for (const radius of ["50%", "40px 20px", "calc(50% - 10px)", "max(10px, 20%)", "", "auto"])
        expect(readCorners(corners(same(radius)), 100, 40).supported, radius).toBe(false);
      expect(readCorners(corners(["12px", "12px", "30px 20px", "12px"]), 120, 60).supported).toBe(false);
    });

    it("takes one superellipse from the computed corner shape, and rejects other and mixed corner shapes", () => {
      const round = same("superellipse(1)");
      expect(readCorners(corners(same("20px"), round), 100, 60)).toMatchObject({ exponent: 2, supported: true });
      expect(readCorners(corners(same("20px"), same("round")), 100, 60).exponent).toBe(2);
      expect(readCorners(corners(same("20px"), same("superellipse(2)")), 100, 60).exponent).toBe(4);
      expect(readCorners(corners(same("20px"), same("squircle")), 100, 60).exponent).toBe(4);
      expect(readCorners(corners(same("20px"), same("superellipse(1.5)")), 100, 60).exponent).toBeCloseTo(2 ** 1.5, 12);
      for (const shape of [
        "superellipse(0)",
        "superellipse(0.5)",
        "superellipse(-1)",
        "superellipse(infinity)",
        "superellipse(4)",
        "bevel",
      ])
        expect(readCorners(corners(same("20px"), same(shape)), 100, 60).supported, shape).toBe(false);
      expect(
        readCorners(
          corners(same("20px"), ["superellipse(1)", "superellipse(2)", "superellipse(1)", "superellipse(2)"]),
          100,
          60,
        ).supported,
      ).toBe(false);
      // Only rounded corners have a shape; the computed CSS wins over the token where the browser has corner shapes.
      expect(
        readCorners(
          corners(["20px", "0px", "20px", "0px"], ["superellipse(2)", "superellipse(0)", "superellipse(2)", "bevel"]),
          100,
          60,
        ),
      ).toMatchObject({ exponent: 4, supported: true });
      expect(readCorners(corners(same("20px"), round, "1"), 100, 60).exponent).toBe(2);
      // Browsers without corner-shape: the token.
      expect(readCorners(corners(same("20px"), same(""), "1"), 100, 60)).toMatchObject({
        exponent: 4,
        supported: true,
      });
    });
  });
});

describe("CPU reference of the optical model", () => {
  const radii = [10, 10, 10, 10] as const;

  it("signed distance and outward normal of the rounded rectangle", () => {
    const center = roundedRectField(50, 20, 100, 40, radii);
    expect(center.d).toBe(-20);
    const left = roundedRectField(2, 20, 100, 40, radii);
    expect(left).toEqual({ d: -2, gx: -1, gy: 0 });
    const corner = roundedRectField(0, 0, 100, 40, radii);
    expect(corner.d).toBeCloseTo(Math.SQRT2 * 10 - 10, 10);
    expect(corner.gx).toBeCloseTo(-Math.SQRT1_2, 10);
    expect(corner.gy).toBeCloseTo(-Math.SQRT1_2, 10);
  });

  it("refraction happens only inside the rim, toward the edge, and vanishes for ior 1", () => {
    const rim = rimOffset(roundedRectField(4, 20, 100, 40, radii), OPTICS);
    expect(Math.abs(rim[0])).toBeGreaterThan(0.5);
    expect(rim[1]).toBeCloseTo(0, 12);
    expect(rimOffset(roundedRectField(50, 20, 100, 40, radii), OPTICS)).toEqual([0, 0]);
    expect(rimOffset(roundedRectField(4, 20, 100, 40, radii), { ...OPTICS, ior: 1 })).toEqual([0, 0]);
  });

  it("matches Snell's law across the capsule rim and leaves the flat interior and exterior unchanged", () => {
    const capsule = [22, 22, 22, 22] as const;
    expect(displacement(100, 22, 200, 44, capsule, OPTICS)).toEqual([0, 0]);
    expect(displacement(100, -3, 200, 44, capsule, OPTICS)).toEqual([0, 0]);
    for (const depth of [3, 8, 15]) {
      const t = depth / OPTICS.bevel;
      const incident = Math.atan((2 * OPTICS.thickness * (1 - t)) / OPTICS.bevel);
      const transmitted = Math.asin(Math.sin(incident) / OPTICS.ior);
      const height = OPTICS.thickness * (2 * t - t * t);
      const [dx, dy] = displacement(100, depth, 200, 44, capsule, OPTICS);
      expect(dx).toBeCloseTo(0, 10);
      expect(dy).toBeCloseTo(height * Math.tan(incident - transmitted), 10);
    }
  });

  it("is mirror-symmetric, so RTL layouts sample mirrored regions", () => {
    const [lx, ly] = displacement(5.5, 17.5, 100, 40, radii, { ...OPTICS, lens: 0.3 });
    const [rx, ry] = displacement(100 - 5.5, 17.5, 100, 40, radii, { ...OPTICS, lens: 0.3 });
    expect(rx).toBeCloseTo(-lx, 10);
    expect(ry).toBeCloseTo(ly, 10);
  });

  it("lens magnification pulls samples toward the center; the displacement is bounded by max-shift", () => {
    const [cx, cy] = lensOffset(50, 20, 100, 40, 0.5);
    expect(Math.abs(cx) + Math.abs(cy)).toBe(0);
    const [x] = lensOffset(90, 20, 100, 40, 0.5);
    expect(x).toBeLessThan(0);
    for (let px = 0.5; px < 100; px += 3) {
      const [dx, dy] = displacement(px, 3.5, 100, 40, radii, { ...OPTICS, maxShift: 4, lens: 1 });
      expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(4 + 1e-9);
    }
  });

  it("contrast uses WCAG relative luminance", () => {
    expect(contrast(luminance(1, 1, 1), luminance(0, 0, 0))).toBeCloseTo(21, 10);
    expect(luminance(0.5, 0.5, 0.5)).toBeCloseTo(0.214, 3);
  });
});
