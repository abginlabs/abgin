// Skeleton (docs/components/skeleton.md): gray shapes that hold the place of content while it loads. An empty one is a
// line-tall bar, text inside one turns into a bar for each line, and one around a picture keeps its size. It pulses
// slowly, and stays still with reduced motion.

import { expect, test } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/skeleton.css"];
const PICTURE =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="tan"/></svg>',
  );

test("an empty one is a gray bar one line tall and as wide as it can be", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<div style="inline-size: 300px; line-height: 24px"><div class="skeleton" id="bar"></div></div>`,
  );
  const look = await page.locator("#bar").evaluate((element) => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return { width: box.width, height: box.height, fill: style.backgroundColor, radius: style.borderTopLeftRadius };
  });
  expect(look.width).toBe(300);
  expect(look.height).toBe(24);
  expect(look.fill).not.toBe("rgba(0, 0, 0, 0)");
  expect(parseFloat(look.radius)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("text inside turns into one bar for each line, and the letters don't show", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<p style="inline-size: 160px"><span class="skeleton" id="text">A placeholder long enough to wrap onto a few lines</span></p>`,
  );
  const text = page.locator("#text");
  await expect(text).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(text).toHaveCSS("pointer-events", "none");
  const look = await text.evaluate((element) => ({
    lines: element.getClientRects().length,
    // Each line gets its own rounded ends.
    clone:
      getComputedStyle(element).getPropertyValue("box-decoration-break") ||
      getComputedStyle(element).getPropertyValue("-webkit-box-decoration-break"),
  }));
  expect(look.lines).toBeGreaterThan(1);
  expect(look.clone).toBe("clone");
});

test("around a picture it keeps the picture's size and hides it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="skeleton" id="box" style="inline-size: fit-content"><img src="${PICTURE}" alt="" id="picture" /></div>`,
  );
  await expect(page.locator("#picture")).toHaveCSS("visibility", "hidden");
  const box = await page.locator("#box").boundingBox();
  expect(box?.width).toBe(120);
  expect(box?.height).toBeGreaterThanOrEqual(80);
});

test("skeleton-circle is round and as big as a medium avatar", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<span class="skeleton skeleton-circle" id="circle"></span>
     <span id="medium" style="display: inline-block; inline-size: var(--ab-control-height-md)"></span>`,
  );
  const circle = await page.locator("#circle").evaluate((element) => ({
    width: element.getBoundingClientRect().width,
    height: element.getBoundingClientRect().height,
    radius: parseFloat(getComputedStyle(element).borderTopLeftRadius),
  }));
  const medium = await page.locator("#medium").boundingBox();
  // Firefox measures the two boxes a hair apart, such as 40 and 39.999996.
  expect(circle.width).toBeCloseTo(medium?.width ?? 0, 2);
  expect(circle.height).toBe(circle.width);
  expect(circle.radius).toBeGreaterThanOrEqual(circle.width / 2);
});

test("it pulses slowly, and stays still with reduced motion", async ({ page }) => {
  await open(page, SHEETS, `<div class="skeleton" id="bar"></div>`);
  const bar = page.locator("#bar");
  await expect(bar).toHaveCSS("animation-name", "ab-skeleton");
  await expect(bar).toHaveCSS("animation-duration", "1.6s");
  // Somewhere in the pulse it is dimmer than at the start.
  await expect
    .poll(() => bar.evaluate((element) => Number(getComputedStyle(element).opacity)), { timeout: 2000 })
    .toBeLessThan(0.9);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, `<div class="skeleton" id="bar"></div>`);
  await expect(bar).toHaveCSS("animation-duration", "0s");
  await expect(bar).toHaveCSS("opacity", "1");
});
