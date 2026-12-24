// Scroll bars (packages/css/src/base.css): a thin rounded thumb of the theme's ink on a clear track, for the page and
// every part that scrolls, set by --ab-scrollbar-color, --ab-scrollbar-thickness and --ab-scrollbar-radius. Chrome, Edge
// and Safari draw it from ::-webkit-scrollbar, Firefox from scrollbar-color and scrollbar-width. The thumb stands out
// 3:1 from the deepest surface of the theme, light and dark.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const AREA = (style = ""): string =>
  `<div id="s" style="block-size: 100px; overflow: auto; background: var(--ab-color-base-300); ${style}"><div style="block-size: 1000px"></div></div>`;

/** The thumb's color and corners and the width of the bar, or Firefox's scrollbar-color and scrollbar-width. */
const bar = (page: Page) =>
  page.locator("#s").evaluate((el) => {
    const thumb = getComputedStyle(el, "::-webkit-scrollbar-thumb");
    const track = getComputedStyle(el, "::-webkit-scrollbar");
    const own = getComputedStyle(el);
    return {
      thumb: thumb.backgroundColor,
      radius: thumb.borderTopLeftRadius,
      width: Number.parseFloat(track.width),
      color: own.scrollbarColor,
    };
  });

test("the three settings change the thumb, its thickness and its corners", async ({ page, browserName }) => {
  await open(
    page,
    [CSS.all],
    `${AREA()}${AREA("--ab-scrollbar-color: oklch(55% 0.2 30); --ab-scrollbar-thickness: 10px; --ab-scrollbar-radius: 2px").replace('id="s"', 'id="t"')}`,
  );
  const plain = await bar(page);
  const set = await page.locator("#t").evaluate((el) => {
    const thumb = getComputedStyle(el, "::-webkit-scrollbar-thumb");
    return {
      thumb: thumb.backgroundColor,
      radius: thumb.borderTopLeftRadius,
      width: Number.parseFloat(getComputedStyle(el, "::-webkit-scrollbar").width),
      color: getComputedStyle(el).scrollbarColor,
    };
  });
  if (browserName === "firefox") {
    // Firefox has no other way: the theme's ink on a clear track. (Playwright's Firefox hides every bar, so it says
    // none for any scrollbar-width.)
    expect(plain.color).toMatch(/(transparent|rgba\(0, 0, 0, 0\))$/);
    expect(set.color).not.toBe(plain.color);
    return;
  }
  expect(set.thumb).not.toBe(plain.thumb);
  // A pill by default, the corners asked for otherwise.
  expect(Number.parseFloat(plain.radius)).toBeGreaterThan(100);
  expect(set.radius).toBe("2px");
  // The bar a pointer grabs is wider than the thumb it sees, by the same room on both sides.
  expect(set.width - plain.width).toBeCloseTo(4, 1);
});

for (const theme of ["light", "dark"])
  test(`the thumb stands out 3:1 from the deepest surface, ${theme}`, async ({ page, browserName }) => {
    test.skip(browserName === "firefox", "Firefox gives the color of its own bar, not what it draws");
    await open(page, [CSS.all], AREA());
    await page.locator("html").evaluate((html, t) => {
      html.dataset["theme"] = t;
    }, theme);
    const ratio = await page.locator("#s").evaluate((el) => {
      const probe = window.probe;
      const ground = probe.rgba(getComputedStyle(el).backgroundColor);
      const thumb = probe.rgba(getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor);
      return probe.ratio(probe.over(thumb, ground), ground);
    });
    expect(ratio).toBeGreaterThanOrEqual(3);
  });
