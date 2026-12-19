// Floating action button (docs/components/fab.md): a button with the fab class floats in the bottom corner on the end
// side, clear of the safe areas, above a fixed tab bar, and pops in when it appears. No script.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/fab.css"];
const BUTTON = (extra = ""): string =>
  `<button type="button" class="btn btn-primary btn-circle btn-xl fab ${extra}" id="fab" aria-label="New note">+</button>`;
const LONG_PAGE = `<main><h1>Notes</h1><div style="block-size: 3000px"></div></main>`;

/** The page with the button, once it has popped in. */
async function openSettled(page: Page, body: string): Promise<Locator> {
  await open(page, SHEETS, body);
  const fab = page.locator("#fab");
  await fab.evaluate((button) => Promise.all(button.getAnimations().map((animation) => animation.finished)));
  return fab;
}

test.use({ viewport: { width: 390, height: 700 } });

test("it floats in the bottom corner on the end side, 20 px from the edges, and stays there on scroll", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const fab = await openSettled(page, LONG_PAGE + BUTTON());
  const box = (await fab.boundingBox())!;
  expect(box.width).toBe(56);
  expect(box.x + box.width).toBeCloseTo(390 - 20, 0);
  expect(box.y + box.height).toBeCloseTo(700 - 20, 0);
  await page.mouse.wheel(0, 1200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect((await fab.boundingBox())!.y).toBeCloseTo(box.y, 0);
  // It lifts off the page with a shadow.
  expect(await fab.evaluate((button) => getComputedStyle(button, "::after").boxShadow)).not.toBe("none");
  expect(errors).toEqual([]);
});

test("fab-start, and right to left, put it in the other corner", async ({ page }) => {
  expect((await (await openSettled(page, LONG_PAGE + BUTTON("fab-start"))).boundingBox())!.x).toBeCloseTo(20, 0);
  expect(
    (await (await openSettled(page, `<div dir="rtl">${LONG_PAGE}${BUTTON()}</div>`)).boundingBox())!.x,
  ).toBeCloseTo(20, 0);
});

test("it rises above a fixed tab bar", async ({ page }) => {
  const fab = (await (
    await openSettled(
      page,
      `${LONG_PAGE}<div class="tabbar-dock tabbar-fixed"><nav class="tabbar" aria-label="Tabs"></nav></div>${BUTTON()}`,
    )
  ).boundingBox())!;
  // The tab bar's 20 px from the bottom, its 62 px height, and a 12 px gap.
  expect(fab.y + fab.height).toBeCloseTo(700 - 20 - 62 - 12, 0);
});

test("with the keyboard focus, the focus ring takes the place of the shadow", async ({ page }) => {
  await open(page, SHEETS, `<button type="button" id="before">Before</button>${BUTTON()}`);
  const look = (): Promise<{ ring: string; shadow: string }> =>
    page.locator("#fab").evaluate((button) => ({
      ring: getComputedStyle(button).boxShadow,
      shadow: getComputedStyle(button, "::after").boxShadow,
    }));
  expect((await look()).shadow).not.toBe("none");
  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#fab")).toBeFocused();
  const focused = await look();
  expect(focused.ring).not.toBe("none");
  expect(focused.shadow).toBe("none");
});

test("it pops in from half its size when it appears, and at once with reduced motion", async ({ page }) => {
  await open(page, SHEETS, BUTTON().replace("<button", "<button hidden"));
  const scaleWhileAppearing = (): Promise<number> =>
    page.evaluate(async () => {
      const button = document.getElementById("fab")!;
      button.hidden = false;
      // Two frames: in Firefox the first one can come before the pop-in shows in the computed style.
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return new DOMMatrix(getComputedStyle(button).transform).a;
    });
  const early = await scaleWhileAppearing();
  expect(early).toBeGreaterThanOrEqual(0.5);
  expect(early).toBeLessThan(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, BUTTON().replace("<button", "<button hidden"));
  expect(await scaleWhileAppearing()).toBe(1);
});

test("the button meets automated accessibility checks", async ({ page }) => {
  await open(page, SHEETS, `<main><h2>Notes</h2><p>Three notes</p></main>${BUTTON()}`);
  const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one", "region"]).analyze();
  expect(results.violations).toEqual([]);
});
