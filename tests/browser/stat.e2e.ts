// Statistic (docs/components/stat.md): a few key figures in a <dl>, one <div> for each, with lines between them. The
// lines are drawn by every figure before and under it, and the surface cuts off the ones at its edges, so they show only
// between figures however the figures wrap. No classes inside, no script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/stat.css"];
const FIGURES = (extra = ""): string =>
  `<dl class="stat ${extra}" id="stat">
    <div><dt>Revenue</dt><dd>$10,980</dd><dd>Up 11% from last week</dd></div>
    <div><dt>Orders</dt><dd>412</dd><dd>Up 6% from last week</dd></div>
    <div><dt>Rating</dt><dd>4.8<small> / 5</small></dd><dd>1,204 reviews</dd></div>
  </dl>`;
// Red lines on a white surface with no edge of its own, so the lines are easy to count. The text is hidden: Chrome on
// Windows draws the edges of letters in color, and an orange edge would count as a line.
const RED_LINES =
  "#stat { --ab-stat-line: rgb(255 0 0); --ab-stat-border: transparent; --ab-stat-bg: #fff } #stat * { color: transparent }";

/** How many separate red lines a one-pixel strip of the screen crosses. */
async function redLines(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<number> {
  // One screen pixel for each CSS pixel, also where the screen is denser, as Safari's is in the tests.
  const png = await page.screenshot({ clip, animations: "disabled", scale: "css" });
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    // Playwright's WebKit on Windows has no OffscreenCanvas.
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let lines = 0;
    let inside = false;
    for (let i = 0; i < pixels.length; i += 4) {
      const red = pixels[i]! > 230 && pixels[i + 1]! < 60 && pixels[i + 2]! < 60;
      if (red && !inside) lines++;
      inside = red;
    }
    return lines;
  }, png.toString("base64"));
}

/** The lines across the middle of a figure, and down through it. */
async function linesThrough(page: Page, index: number): Promise<{ across: number; down: number }> {
  const stat = (await page.locator("#stat").boundingBox())!;
  const figure = (await page.locator("#stat > div").nth(index).boundingBox())!;
  const middle = Math.round(figure.y + figure.height / 2);
  const center = Math.round(figure.x + figure.width / 2);
  return {
    across: await redLines(page, { x: Math.round(stat.x), y: middle, width: Math.round(stat.width), height: 1 }),
    down: await redLines(page, { x: center, y: Math.round(stat.y), width: 1, height: Math.round(stat.height) }),
  };
}

for (const dir of ["ltr", "rtl"]) {
  test(`lines show only between figures, however they wrap (${dir})`, async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, `<div dir="${dir}" id="frame" style="inline-size: 602px">${FIGURES()}</div>`);
    await page.addStyleTag({ content: RED_LINES });
    // One row of three: two lines across it, none at either edge, and none above or below.
    expect(await linesThrough(page, 0)).toEqual({ across: 2, down: 0 });
    // Narrower, two figures fit in a row and the third starts the next one: a line between the two in the first row,
    // one between the rows, also over the gap beside the third figure, and none before the third figure.
    await page.locator("#frame").evaluate((frame) => (frame.style.inlineSize = "402px"));
    expect(await linesThrough(page, 0)).toEqual({ across: 1, down: 1 });
    expect(await linesThrough(page, 1)).toEqual({ across: 1, down: 1 });
    expect(await linesThrough(page, 2)).toEqual({ across: 0, down: 1 });
    expect(errors).toEqual([]);
  });
}

test("the name, the number, and the notes come from the elements", async ({ page }) => {
  await open(page, SHEETS, FIGURES());
  const figure = page.locator("#stat > div").nth(2);
  const style = (selector: string): Promise<{ size: string; weight: string; numbers: string; color: string }> =>
    figure.locator(selector).evaluate((element) => {
      const css = getComputedStyle(element);
      return {
        size: css.fontSize,
        weight: css.fontWeight,
        numbers: css.fontVariantNumeric,
        color: css.color,
      };
    });
  const name = await style("dt");
  const number = await style("dd >> nth=0");
  const unit = await style("small");
  const note = await style("dd >> nth=1");
  expect(name.size).toBe("14px");
  expect(number.size).toBe("24px");
  expect(number.weight).toBe("600");
  expect(number.numbers).toBe("tabular-nums");
  expect(number.color).not.toBe(name.color);
  expect(note.color).toBe(name.color);
  expect(parseFloat(unit.size)).toBeLessThan(parseFloat(number.size));
  expect(unit.color).toBe(name.color);
  // A <dd> has no indent of its own here.
  await expect(figure.locator("dd").first()).toHaveCSS("margin-inline-start", "0px");
});

test("a long number wraps inside its figure instead of spilling out", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div style="inline-size: 320px"><dl class="stat" id="stat">
      <div><dt>Visits</dt><dd>12345678901234567890</dd></div><div><dt>Orders</dt><dd>412</dd></div></dl></div>`,
  );
  await page.locator("#stat").evaluate((stat) => {
    stat.style.setProperty("--ab-stat-min", "8rem");
  });
  const figure = page.locator("#stat > div").first();
  expect(await figure.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test("stat-plain leaves the surface out and keeps the lines", async ({ page }) => {
  await open(page, SHEETS, FIGURES("stat-plain"));
  const stat = page.locator("#stat");
  await expect(stat).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(stat).toHaveCSS("box-shadow", "none");
  await expect(stat).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
  const line = await stat
    .locator("> div")
    .nth(1)
    .evaluate((figure) => getComputedStyle(figure).borderInlineStartColor);
  expect(line).not.toBe("rgba(0, 0, 0, 0)");
});

test("the sizes grow from xs to xl", async ({ page }) => {
  await open(
    page,
    SHEETS,
    ["xs", "sm", "md", "lg", "xl"]
      .map((size) => `<dl class="stat stat-${size}"><div><dt>Orders</dt><dd>412</dd></div></dl>`)
      .join(""),
  );
  const sizes = await page
    .locator("dl > div > dd")
    .evaluateAll((numbers) => numbers.map((number) => parseFloat(getComputedStyle(number).fontSize)));
  for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]!);
  const heights = await page
    .locator("dl")
    .evaluateAll((lists) => lists.map((list) => list.getBoundingClientRect().height));
  for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1]!);
});

test("right to left, the first figure is on the right", async ({ page }) => {
  await open(page, SHEETS, `<div dir="rtl" style="inline-size: 602px">${FIGURES()}</div>`);
  const figures = page.locator("#stat > div");
  expect((await figures.nth(0).boundingBox())!.x).toBeGreaterThan((await figures.nth(1).boundingBox())!.x);
});

test("the figures meet automated accessibility checks", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<main><section aria-label="Key figures">${FIGURES()}</section>
      <section aria-label="Reviews">${FIGURES("stat-plain stat-lg").replace('id="stat"', "")}</section></main>`,
  );
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
  expect(results.violations).toEqual([]);
});
