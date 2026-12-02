// Theme resolution in real browsers: every combination of root, region, and nested `data-theme`, under light and
// dark system preferences, with and without a class prefix. Values are computed styles, compared with reference
// elements and with the generated token values (tokens.json).

import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

type Scheme = "light" | "dark";
type Theme = Scheme | "auto";
const THEMES: (Theme | null)[] = [null, "light", "dark", "auto"];
const tokens = JSON.parse(readFileSync(new URL("../../packages/css/dist/tokens.json", import.meta.url), "utf8")) as {
  themes: Record<Scheme, { tokens: Record<string, string> }>;
};

interface Sample {
  scheme: string;
  bg: string;
  fg: string;
  primary: string;
}

/** Inline style of every probe: base surface, content color, and the primary color. */
const PROBE = "background-color: var(--ab-color-base-100); border: 1px solid var(--ab-color-primary)";

for (const prefix of ["", "ab-"]) {
  for (const system of ["light", "dark"] as const) {
    test.describe(`themes (${prefix ? "prefix ab-" : "no prefix"}, system ${system})`, () => {
      test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ colorScheme: system });
        await open(page, [prefix ? CSS.prefixed : CSS.all]);
      });

      test("reference themes match the generated token values", async ({ page }) => {
        const result = await page.evaluate(
          ({ attribute, probe, expected }) => {
            const out: Record<string, { bg: boolean; fg: boolean; primary: boolean; scheme: string }> = {};
            for (const scheme of ["light", "dark"] as const) {
              const el = document.createElement("div");
              el.setAttribute(attribute, scheme);
              el.style.cssText = probe;
              document.body.append(el);
              const style = getComputedStyle(el);
              const same = (actual: string, token: string): boolean => {
                const a = window.probe.rgba(actual);
                const b = window.probe.rgba(token);
                return a.every((v, i) => Math.abs(v - (b[i] ?? Number.NaN)) <= (i === 3 ? 0.01 : 1));
              };
              const t = expected[scheme];
              out[scheme] = {
                scheme: style.colorScheme,
                bg: same(style.backgroundColor, t["--ab-color-base-100"] ?? ""),
                fg: same(style.color, t["--ab-color-base-content"] ?? ""),
                primary: same(style.borderTopColor, t["--ab-color-primary"] ?? ""),
              };
              el.remove();
            }
            return out;
          },
          {
            attribute: `data-${prefix}theme`,
            probe: PROBE,
            expected: { light: tokens.themes.light.tokens, dark: tokens.themes.dark.tokens },
          },
        );
        expect(result).toEqual({
          light: { scheme: "light", bg: true, fg: true, primary: true },
          dark: { scheme: "dark", bg: true, fg: true, primary: true },
        });
      });

      test("every root x region x nested combination resolves to the nearest theme", async ({ page }) => {
        const { refs, samples } = await page.evaluate(
          ({ attribute, probe, themes }) => {
            const read = (el: Element): Sample => {
              const s = getComputedStyle(el);
              return { scheme: s.colorScheme, bg: s.backgroundColor, fg: s.color, primary: s.borderTopColor };
            };
            const refs: Record<string, Sample> = {};
            for (const scheme of ["light", "dark"]) {
              const el = document.createElement("div");
              el.setAttribute(attribute, scheme);
              el.style.cssText = probe;
              document.body.append(el);
              refs[scheme] = read(el);
              el.remove();
            }
            const html = document.documentElement;
            const samples: (Sample & { root: string | null; outer: string | null; nested: string | null })[] = [];
            for (const root of themes) {
              if (root) html.setAttribute(attribute, root);
              else html.removeAttribute(attribute);
              for (const outer of themes) {
                for (const nested of themes) {
                  const region = document.createElement("div");
                  if (outer) region.setAttribute(attribute, outer);
                  const el = document.createElement("div");
                  if (nested) el.setAttribute(attribute, nested);
                  el.style.cssText = probe;
                  region.append(el);
                  document.body.append(region);
                  samples.push({ root, outer, nested, ...read(el) });
                  region.remove();
                }
              }
            }
            html.removeAttribute(attribute);
            return { refs, samples };
          },
          { attribute: `data-${prefix}theme`, probe: PROBE, themes: THEMES },
        );
        expect(refs["light"]?.bg).not.toBe(refs["dark"]?.bg);
        const mismatches = samples.filter((s) => {
          const explicit = s.nested ?? s.outer ?? s.root;
          const scheme: Scheme = explicit === "light" || explicit === "dark" ? explicit : system;
          const ref = refs[scheme];
          return s.scheme !== scheme || s.bg !== ref?.bg || s.fg !== ref.fg || s.primary !== ref.primary;
        });
        expect(samples).toHaveLength(64);
        expect(mismatches).toEqual([]);
      });

      test("alternating boundaries and nested auto follow the nearest theme at every depth", async ({ page }) => {
        const chain: Theme[] = ["light", "dark", "light", "dark", "auto", "dark", "auto", "light", "auto"];
        const schemes = await page.evaluate(
          ({ attribute, chain }) => {
            let parent: Element = document.body;
            const levels: Element[] = [];
            for (const theme of chain) {
              const el = document.createElement("div");
              el.setAttribute(attribute, theme);
              parent.append(el);
              levels.push(el);
              parent = el;
            }
            const leaf = document.createElement("span");
            parent.append(leaf);
            return [...levels, leaf].map((el) => getComputedStyle(el).colorScheme);
          },
          { attribute: `data-${prefix}theme`, chain },
        );
        const expected = chain.map((t) => (t === "auto" ? system : t));
        expect(schemes).toEqual([...expected, expected.at(-1)]);
      });
    });
  }
}

test("auto follows a system preference change without a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(
    page,
    [CSS.all],
    '<div data-theme="dark"><div id="auto" data-theme="auto"></div></div><div id="plain"></div>',
  );
  const read = () =>
    page.evaluate(() => ["auto", "plain"].map((id) => getComputedStyle(document.getElementById(id)!).colorScheme));
  expect(await read()).toEqual(["light", "light"]);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await read()).toEqual(["dark", "dark"]);
});

test("named cases: light in dark, dark in light, auto in light and in dark", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(
    page,
    [CSS.all],
    `<div data-theme="dark"><p id="light-in-dark" data-theme="light"></p><p id="auto-in-dark" data-theme="auto"></p></div>
     <div data-theme="light"><p id="dark-in-light" data-theme="dark"></p><p id="auto-in-light" data-theme="auto"></p></div>`,
  );
  const result = await page.evaluate(() =>
    Object.fromEntries(
      ["light-in-dark", "dark-in-light", "auto-in-dark", "auto-in-light"].map((id) => [
        id,
        getComputedStyle(document.getElementById(id)!).colorScheme,
      ]),
    ),
  );
  // System preference is dark, so both auto regions are dark whatever their parent is.
  expect(result).toEqual({
    "light-in-dark": "light",
    "dark-in-light": "dark",
    "auto-in-dark": "dark",
    "auto-in-light": "dark",
  });
});
