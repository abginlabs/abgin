// The parts of a taste that need no page: the lines its edge grows along, and the build that turns a folder of drawings
// into a taste. A folder that breaks a rule is refused with a line that says which.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { placesOf, problemsOf, readFolder, type Folder } from "../scripts/build.ts";
import type { Effect, Stage } from "../src/air.ts";
import { hearts } from "../src/effects/hearts.ts";
import { arils } from "../src/effects/arils.ts";
import { bats } from "../src/effects/bats.ts";
import { petals } from "../src/effects/petals.ts";
import { rain } from "../src/effects/rain.ts";
import { seeds } from "../src/effects/seeds.ts";
import { slices } from "../src/effects/slices.ts";
import { snow } from "../src/effects/snow.ts";
import { stars } from "../src/effects/stars.ts";
import { cloth } from "../src/cloth.ts";
import { lace } from "../src/lace.ts";
import { pour } from "../src/pour.ts";
import { run } from "../src/run.ts";
import { wreath } from "../src/wreath.ts";
import { cornerPower, edgeLine, hillAt, hillLine, seeded, walk } from "../src/shape.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TASTES = readdirSync(join(ROOT, "tastes"));

describe("the edge of a panel", () => {
  it("knows the corner of each browser and style", () => {
    expect(cornerPower("round")).toBe(2);
    expect(cornerPower("")).toBe(2);
    expect(cornerPower("superellipse(2)")).toBe(4);
    expect(cornerPower("squircle")).toBe(4);
    expect(cornerPower("superellipse(infinity)")).toBe(64);
  });

  it("follows a round corner a part of the way down, the same on both sides", () => {
    const line = edgeLine(300, 28, 2);
    const [first, last] = [line[0]!, line.at(-1)!];
    expect(first[0]).toBeGreaterThan(0);
    expect(first[1]).toBeGreaterThan(5);
    expect(first[1]).toBeLessThan(28);
    expect(last[0]).toBeCloseTo(300 - first[0]);
    expect(last[1]).toBeCloseTo(first[1]);
    for (const [x, y, upX, upY] of line) {
      expect(Math.hypot(upX, upY)).toBeCloseTo(1);
      // On the circle, or on the straight line between the two.
      const side = x < 150 ? 28 - x : x - 272;
      expect(Math.hypot(side, 28 - y)).toBeCloseTo(28);
    }
  });

  it("runs from end to end where a corner is square", () => {
    const line = edgeLine(300, 0, 2);
    expect(line[0]!.slice(0, 2)).toEqual([0, 0]);
    expect(line.at(-1)!.slice(0, 2)).toEqual([300, 0]);
  });

  it("puts its blades the same way apart all along", () => {
    const points = walk(edgeLine(300, 28, 2), 3);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThan(2.7);
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeLessThan(3.1);
    }
  });

  it.each(["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"])(
    "lets the snow, the juice, the lace, the wreath and the cloth of %s hang no further than the first words allow",
    (material) => {
      const snow = pour([1, 0, 0], [0.9, 0.035, 245]);
      const juice = pour([0.8, 0.16, 68], [0.7, 0.18, 50], run);
      const sewn = lace(
        [0.9, 0.06, 8],
        [0.6, 0.215, 16],
        [
          [0.94, 0.035, 8],
          [0.84, 0.085, 8],
        ],
      );
      const fall = (deep: number, what = snow): number => {
        const drawn = what(edgeLine(300, 28, 2), { material, tall: 0.8, deep, random: seeded(7) });
        const path = [...drawn.matchAll(/ d="([^"]+)Z"/g)].map(([, d]) => d).join(" ");
        const numbers = (path.match(/-?\d*\.?\d+/g) ?? []).map(Number);
        // Between the corners, where the panel begins at 0.
        return Math.max(...numbers.filter((_, i) => i % 2 && numbers[i - 1]! > 40 && numbers[i - 1]! < 260));
      };
      expect(fall(20)).toBeGreaterThan(5);
      expect(fall(8)).toBeLessThanOrEqual(8);
      expect(fall(20, juice)).toBeGreaterThan(8);
      expect(fall(8, juice)).toBeLessThanOrEqual(8);
      // A scallop is half an ellipse below the ribbon, and there is none where it would touch a word.
      const hang = (deep: number): number => {
        const drawn = sewn(edgeLine(300, 28, 2), { material, tall: 0.8, deep, random: seeded(7) });
        const [, top = 0, high = 0] = /"M\S+ (\S+)a\S+ (\S+) 0 0 0/.exec(drawn)?.map(Number) ?? [];
        return top + high;
      };
      expect(hang(20)).toBeGreaterThan(8);
      expect(hang(8)).toBeLessThanOrEqual(8);
      // The lower end of each tassel.
      const hem = cloth(
        [0.44, 0.17, 18],
        [0.82, 0.14, 84],
        [
          [0.5, 0.11, 272],
          [0.35, 0.1, 276],
        ],
      );
      const woven = hem(edgeLine(300, 28, 2), { material, tall: 0.8, deep: 12, random: seeded(7) });
      const tassels = [...woven.matchAll(/M\S+ (\S+)q\S+ \S+ \S+ (\S+)q\S+ (\S+)/g)];
      expect(tassels.length).toBeGreaterThan(8);
      for (const [, y, long, round] of tassels)
        expect(Number(y) + Number(long) + Number(round)).toBeLessThanOrEqual(12);
      // The tips of its leaves, and the lowest petal of each flower.
      const bound = wreath(
        [
          [0.5, 0.1, 145],
          [0.6, 0.1, 140],
          [0.7, 0.1, 133],
        ],
        [{ petals: [1, 0, 0], heart: [0.8, 0.1, 90], count: 10 }],
        [
          [0.7, 0.1, 130],
          [0.6, 0.1, 140],
        ],
      );
      const drawn = bound(edgeLine(300, 28, 2), { material, tall: 0.8, deep: 12, random: seeded(7) });
      const tips = [...drawn.matchAll(/Q\S+ \S+ (\S+) ([-\d.]+)Q/g)].map(([, x, y]) => [Number(x), Number(y)] as const);
      const petals = [...drawn.matchAll(/translate\(\S+ (\S+)\) rotate\(\d+\) scale\((\S+)\)/g)];
      expect(tips.length).toBeGreaterThan(20);
      expect(petals.length).toBeGreaterThan(4);
      for (const [x, y] of tips) if (x > 40 && x < 260) expect(y).toBeLessThanOrEqual(12);
      for (const [, y, r] of petals.slice(1, -1)) expect(Number(y) + Number(r)).toBeLessThanOrEqual(12);
    },
  );

  it("draws the same grass for the same card every time", () => {
    const [a, b] = [seeded(7), seeded(7)];
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("the ground of a hero", () => {
  it("is level on top and comes down at both ends", () => {
    expect(hillAt(0, 0.1)).toBe(0);
    expect(hillAt(1, 0.1)).toBe(0);
    for (const at of [0.1, 0.3, 0.5, 0.9]) expect(hillAt(at, 0.1)).toBeCloseTo(1);
    const line = hillLine(800, 40, 0.1);
    expect(line[0]![1]).toBeCloseTo(0);
    expect(line[Math.floor(line.length / 2)]!.slice(1)).toEqual([-40, 0, -1].map((v) => expect.closeTo(v) as number));
    expect(line[0]![2], "grass leans out on the way down").toBeLessThan(0);
    expect(line.at(-1)![2]).toBeGreaterThan(0);
  });
});

describe("a taste is a folder of drawings", () => {
  const nowruz = readFolder("nowruz");
  const wrong = (change: Partial<Folder>): string => problemsOf("nowruz", { ...nowruz, ...change }).join("\n");
  const draw = (inside: string): Partial<Folder> => ({
    pictures: {
      ...nowruz.pictures,
      "apple.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">${inside}</svg>`,
    },
  });

  it.each(TASTES)("%s is well made", (name) => {
    expect(problemsOf(name, readFolder(name))).toEqual([]);
  });

  it("refuses what could move a page or change its style", () => {
    expect(wrong({ template: { ...nowruz.template!, size: "lg" } as never })).toMatch(/sets "size"/);
    expect(wrong({ template: { ...nowruz.template!, font: {} } })).toMatch(/sets "font"/);
  });

  it("refuses a picture that is more than shapes and paint", () => {
    expect(wrong(draw(`<script>1</script>`))).toMatch(/<script/);
    expect(wrong(draw(`<image href="https://example.com/a.png"/>`))).toMatch(/<image/);
    expect(wrong(draw(`<path onclick="go()"/>`))).toMatch(/onclick/);
    expect(wrong(draw(`<text>Hello</text>`))).toMatch(/<text/);
    expect(wrong(draw(`<path fill="#ff0000"/>`))).toMatch(/oklch/);
    expect(wrong(draw(`<path fill="url(#leaf)"/>`))).toBe("");
  });

  it("refuses snow in anything but two colors", () => {
    const winter = readFolder("winter");
    const edge = (change: object): string =>
      problemsOf("winter", {
        ...winter,
        file: { ...winter.file, edge: { ...winter.file.edge!, ...change } },
      }).join("\n");
    expect(edge({})).toBe("");
    expect(edge({ colors: ["oklch(100% 0 0)"] })).toMatch(/two colors/);
  });

  it("refuses a ground or a liquid where nothing is poured, and slices without their four colors", () => {
    const edge = nowruz.file.edge!;
    expect(wrong({ file: { ...nowruz.file, edge: { ...edge, wet: true } } })).toMatch(/can be wet/);
    expect(wrong({ file: { ...nowruz.file, edge: { ...edge, ground: edge.colors.slice(0, 2) } } })).toMatch(/ground/);
    expect(wrong({ file: { ...nowruz.file, air: { make: "slices", colors: ["oklch(60% 0.1 50)"] } } })).toMatch(/four/);
  });

  it("refuses a picture that is missing, and one without a place", () => {
    const { "apple.svg": apple, ...rest } = nowruz.pictures;
    expect(apple).toBeDefined();
    expect(wrong({ pictures: rest })).toMatch(/handle: apple\.svg is missing/);
    expect(wrong({ pictures: { ...nowruz.pictures, "extra.svg": nowruz.pictures["apple.svg"]! } })).toMatch(
      /extra\.svg has no place/,
    );
  });
});

describe("an effect of its own", () => {
  const nowruz = readFolder("nowruz");
  const wrong = (change: object): string =>
    problemsOf("snow", { ...readFolder("snow"), file: { ...readFolder("snow").file, ...change } }).join("\n");

  it("only fills the air", () => {
    expect(wrong({ sitter: "apple.svg" })).toMatch(/only fills the air, and this one has "sitter"/);
    expect(wrong({ air: undefined })).toMatch(/needs air/);
  });

  it("has colors that every screen can show", () => {
    expect(wrong({ air: { make: "snow", colors: ["oklch(94% 0.05 8)"] } })).toMatch(/more than a screen can show/);
    expect(problemsOf("nowruz", nowruz)).toEqual([]);
  });

  const stage: Stage = { width: 1200, height: 800, dark: false, ledges: [[200, 600, 400]] };
  const light = ["oklch(60% 0.1 240)"];
  const dark = ["oklch(95% 0.02 240)"];
  /** A pen that only remembers which colors it had. */
  const penOf = (): { pen: CanvasRenderingContext2D; colors: Set<unknown> } => {
    const colors = new Set<unknown>();
    const gradient = {
      addColorStop: (_: number, color: string) => {
        colors.add(color);
      },
    };
    const pen = new Proxy(
      {},
      {
        get: (_, name) => (String(name).startsWith("create") ? () => gradient : () => undefined),
        set: (_, name, value) => {
          if (name === "fillStyle" || name === "strokeStyle") colors.add(value);
          return true;
        },
      },
    );
    return { pen: pen as unknown as CanvasRenderingContext2D, colors };
  };

  describe.each([
    ["petals", petals([...light, ...dark])],
    ["arils", arils([...light, ...dark])],
    ["hearts", hearts([...light, ...dark])],
    ["slices", slices([...light, ...light, ...dark, ...dark])],
    ["seeds", seeds(light, dark)],
    ["bats", bats(light, dark)],
    ["snow", snow(light, dark)],
    ["rain", rain(light, dark)],
    ["stars", stars(light, dark)],
  ] satisfies [string, Effect][])("%s", (name, effect: Effect) => {
    it("ends by itself, wherever a bit begins", () => {
      const { pen } = penOf();
      const frames = (bit: unknown): number => {
        let n = 0;
        while (effect.draw(bit, pen, stage, 1 / 30) && n < 3000) n++;
        return n;
      };
      for (let i = 0; i < 40; i++) expect(frames(effect.born(stage, i % 2 === 0))).toBeLessThan(3000);
      for (let i = 0; i < 40 && effect.thrown; i++) expect(frames(effect.thrown(600, 260, stage))).toBeLessThan(3000);
    });

    it("has a color for a light page and one for a dark page, and petals, arils, hearts and slices the same for both", () => {
      for (const night of [false, true]) {
        const { pen, colors } = penOf();
        for (let i = 0; i < 40; i++) {
          const bit = effect.born(stage, true);
          for (let frame = 0; frame < 60; frame++) if (!effect.draw(bit, pen, { ...stage, dark: night }, 1 / 30)) break;
        }
        const used = [...colors].join(" ");
        expect(used).toContain((night ? dark : light)[0]);
        if (["petals", "arils", "hearts", "slices"].includes(name)) expect(used).toContain((night ? light : dark)[0]);
        else expect(used).not.toContain((night ? light : dark)[0]);
      }
    });
  });

  it("throws nothing up when it is rain", () => {
    expect("thrown" in rain(light, dark)).toBe(false);
  });
});

describe("the stylesheet of a taste", () => {
  const css = readFileSync(join(ROOT, "dist", "nowruz.css"), "utf8");

  it("shows nothing on a page or in a part that turned it off", () => {
    expect(placesOf("@layer a { .card::after, .bar { color: red; } } @keyframes b { from { opacity: 0; } }")).toContain(
      `:root:not([data-taste="off"]) .card:not([data-taste="off"], [data-taste="off"] *)::after`,
    );
  });

  it("gives its template only to a page that wears it, and never writes over the app's own theme", () => {
    expect(css).toContain(':root[data-theme-over="nowruz"]');
    expect(css).not.toContain('data-theme="nowruz');
  });

  it("sets no size, no font and no corner but the card's, so the page keeps its layout", () => {
    expect(css).not.toMatch(/--ab-theme-(?:size|font|border|radius-box|spacing)[\w-]*:/);
    expect(css).toMatch(/\.card:not\(\.widget\)[^{]*\{\s*--ab-card-radius:/);
  });
});
