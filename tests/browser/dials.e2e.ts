// The shape and density dials (D-113, DESIGN_TOKENS.md "Dials"): data-shape scales the radii, data-density moves control
// heights, padding, and spacing a step at a time. Both work in every design and in any region of the page, a design
// pack may give them defaults, and an attribute the application sets wins over the pack.

import { expect, test, type Page } from "@playwright/test";
import tokens from "../../packages/css/dist/tokens.json" with { type: "json" };
import { createTheme, themeCss } from "../../packages/css/src/theme.ts";
import { CSS, open } from "./helpers.ts";

const PARTS = `<button type="button" class="btn" id="btn">Save</button><input class="input" id="input" aria-label="Name"><div class="card" id="card">Card</div>`;

/** Button radius and height, input height, and card radius, in px. */
async function measure(
  page: Page,
  scope = "body",
): Promise<{ btn: number; height: number; input: number; card: number }> {
  return page.locator(scope).evaluate((root) => {
    const get = (id: string) => root.querySelector<HTMLElement>(`[id="${id}"]`)!;
    const px = (v: string) => Number.parseFloat(v);
    return {
      btn: px(getComputedStyle(get("btn")).borderStartStartRadius),
      height: get("btn").getBoundingClientRect().height,
      input: get("input").getBoundingClientRect().height,
      card: px(getComputedStyle(get("card")).borderStartStartRadius),
    };
  });
}

for (const design of ["standard", "glass"]) {
  test.describe(design, () => {
    test("data-shape scales the radii, from square to twice the built-in ones", async ({ page }) => {
      await open(page, [CSS.all], `<div data-design="${design}">${PARTS}</div>`);
      const region = page.locator("body > div");
      const base = await measure(page);
      expect(base.btn).toBe(8);
      expect(base.card).toBe(16);
      for (const [shape, scale] of [
        ["square", 0],
        ["soft", 0.5],
        ["round", 2],
        ["regular", 1],
      ] as const) {
        await region.evaluate((el, s) => {
          el.setAttribute("data-shape", s);
        }, shape);
        const m = await measure(page);
        expect([m.btn, m.card], shape).toEqual([8 * scale, 16 * scale]);
      }
    });

    test("data-density moves control heights a step down or up", async ({ page }) => {
      await open(page, [CSS.all], `<div data-design="${design}">${PARTS}</div>`);
      const region = page.locator("body > div");
      const base = await measure(page);
      expect(base.height).toBe(40);
      for (const [density, height] of [
        ["compact", 36],
        ["roomy", 44],
        ["regular", 40],
      ] as const) {
        await region.evaluate((el, d) => {
          el.setAttribute("data-density", d);
        }, density);
        const m = await measure(page);
        expect(m.height, density).toBe(height);
        expect(m.input, density).toBeGreaterThanOrEqual(height);
      }
    });
  });
}

test("each region follows its own dials", async ({ page }) => {
  await open(
    page,
    [CSS.standard],
    `<div data-shape="round" data-density="roomy" id="outer">${PARTS}<section data-shape="square" data-density="compact" id="inner">${PARTS.replaceAll('id="', 'id="in-')}</section></div>`,
  );
  const m = await page.evaluate(() => {
    const radius = (id: string) =>
      Number.parseFloat(getComputedStyle(document.getElementById(id)!).borderStartStartRadius);
    const height = (id: string) => document.getElementById(id)!.getBoundingClientRect().height;
    return { outer: [radius("btn"), height("btn")], inner: [radius("in-btn"), height("in-btn")] };
  });
  expect(m.outer).toEqual([16, 44]);
  expect(m.inner).toEqual([0, 36]);
});

test("a design pack may set the dials, and the application's attribute wins", async ({ page }) => {
  await open(page, [CSS.standard], `<div data-design="puffy" id="pack">${PARTS}</div>`);
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = `@layer abgin.design { [data-design="puffy"] { --ab-roundness: 2; --ab-density: 1; } }`;
    document.head.append(style);
  });
  expect(await measure(page)).toMatchObject({ btn: 16, height: 44 });
  await page.locator("#pack").evaluate((el) => {
    el.setAttribute("data-shape", "square");
    el.setAttribute("data-density", "compact");
  });
  expect(await measure(page)).toMatchObject({ btn: 0, height: 36 });
});

test("a theme from the theme maker sets the same two numbers", async ({ page }) => {
  await open(page, [CSS.standard], PARTS);
  const css = themeCss(createTheme({ roundness: 1.5, density: "compact" }, tokens));
  expect(css).toContain("--ab-roundness: 1.5;");
  expect(css).toContain("--ab-density: -1;");
  await page.evaluate((text) => {
    const style = document.createElement("style");
    style.textContent = text;
    document.head.append(style);
  }, css);
  expect(await measure(page)).toMatchObject({ btn: 12, height: 36 });
});

test("prefixed CSS reads prefixed dial attributes only", async ({ page }) => {
  await open(
    page,
    [CSS.prefixed],
    `<div data-ab-shape="square" data-ab-density="roomy"><button type="button" class="ab-btn" id="prefixed">A</button></div>
     <div data-shape="square" data-density="roomy"><button type="button" class="ab-btn" id="plain">A</button></div>`,
  );
  const m = await page.evaluate(() =>
    ["prefixed", "plain"].map((id) => {
      const el = document.getElementById(id)!;
      return [Number.parseFloat(getComputedStyle(el).borderStartStartRadius), el.getBoundingClientRect().height];
    }),
  );
  expect(m).toEqual([
    [0, 44],
    [8, 40],
  ]);
});

test("lists and sheets follow the shape dial; pills and circles keep their shape", async ({ page }) => {
  await open(
    page,
    [CSS.standard, "/packages/css/dist/components/list.css", "/packages/css/dist/components/sheet.css"],
    `<div data-shape="square"><ul class="list" id="list"><li><span class="list-item">A</span></li></ul>
     <span class="badge" id="badge">1</span><input type="radio" class="radio" id="radio" aria-label="R" /></div>`,
  );
  const radius = (id: string) =>
    page.locator(`#${id}`).evaluate((el) => Number.parseFloat(getComputedStyle(el).borderStartStartRadius));
  expect(await radius("list")).toBe(0);
  expect(await radius("badge")).toBeGreaterThan(100);
  expect(await radius("radio")).toBeGreaterThan(5);
});
