// Back to top (docs/components/to-top.md): when it comes and goes, where it stands, how far one has read, and a box that
// scrolls without the page around it.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/to-top.css"];
const link = '<a class="btn btn-circle btn-xl" href="#top" aria-label="Back to top"></a>';
const PAGE = `<section id="first" style="height: 900px">First</section><section style="height: 2100px">Second</section>`;

async function show(page: Page, body: string, dir = "ltr"): Promise<void> {
  await page.setViewportSize({ width: 800, height: 600 });
  await open(page, SHEETS, body);
  await page.evaluate(async (dir) => {
    document.documentElement.dir = dir;
    document.body.style.margin = "0";
    const { toTop } = await import("@abgin/ui/to-top");
    for (const box of document.querySelectorAll<HTMLElement>(".to-top")) toTop.mount(box);
  }, dir);
}
const go = (page: Page, top: number): Promise<void> =>
  page.evaluate((top) => {
    scrollTo({ top, behavior: "instant" });
  }, top);

for (const dir of ["ltr", "rtl"])
  test(`it comes after one screen with a motion, and goes at the top (${dir})`, async ({ page }) => {
    const errors = pageErrors(page);
    await show(page, `${PAGE}<div class="to-top to-top-ring">${link}</div>`, dir);
    const button = page.locator(".to-top > .btn");
    await go(page, 560);
    await expect(button).toBeHidden();
    await go(page, 1200);
    await expect(button).toHaveCSS("visibility", "visible");
    const moves = await button.evaluate((el) => el.getAnimations().map((a) => (a as CSSTransition).transitionProperty));
    expect(moves, "it moves, and is not just there").toContain("transform");
    await expect.poll(() => button.evaluate((el) => el.getAnimations().length)).toBe(0);
    const box = await button.boundingBox();
    if (!box) throw new Error("no button");
    expect(dir === "ltr" ? box.x > 700 : box.x + box.width < 100, "at the end of the bottom edge").toBe(true);
    expect(box.y + box.height).toBeLessThan(600);

    await go(page, 5000);
    const read = (): Promise<string> =>
      button.evaluate((el) => getComputedStyle(el, "::after").getPropertyValue("--ab-private-to-top-value"));
    if (await page.evaluate(() => window.CSS.supports("animation-timeline: scroll()")))
      await expect.poll(read).toBe("1");

    await button.click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(button).toBeHidden();
    expect(errors).toEqual([]);
  });

test("it comes when one part is gone, or only on the way up", async ({ page }) => {
  await show(
    page,
    `${PAGE.replace("<section", "<section data-to-top-from")}
     <div class="to-top" id="part">${link}</div><div class="to-top to-top-start" id="way" data-to-top="up">${link}</div>`,
  );
  const part = page.locator("#part > .btn");
  const way = page.locator("#way > .btn");
  await go(page, 880);
  await expect(part).toBeHidden();
  await go(page, 1400);
  await expect(part).toBeVisible();
  await expect(way).toBeHidden();
  await go(page, 1300);
  await expect(way).toBeVisible();
  await go(page, 1500);
  await expect(way).toBeHidden();
});

test("in a box it moves the box alone, and the keyboard stays there", async ({ page }) => {
  await show(
    page,
    `<div style="height: 400px"></div><div id="box" tabindex="0" style="height: 300px; overflow: auto">
       <div style="height: 1500px">Long</div><div class="to-top to-top-inside">${link}</div></div>${PAGE}`,
  );
  await go(page, 300);
  const button = page.locator(".to-top > .btn");
  await expect(button).toBeHidden();
  await page.evaluate(() => document.getElementById("box")?.scrollTo(0, 900));
  await expect(button).toBeVisible();
  // Its motion over, or the test itself would scroll the page to reach it.
  await expect.poll(() => button.evaluate((el) => el.getAnimations().length)).toBe(0);
  await button.click();
  await expect.poll(() => page.evaluate(() => document.getElementById("box")?.scrollTop)).toBe(0);
  expect(await page.evaluate(() => [scrollY, document.activeElement?.id])).toEqual([300, "box"]);
});

test("with less motion it only fades, and without its script it is there", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show(page, `${PAGE}<div class="to-top to-top-launch">${link}</div>`);
  const button = page.locator(".to-top > .btn");
  await go(page, 1200);
  await expect(button).toBeVisible();
  const places = await button.evaluate((el) => [getComputedStyle(el).transform, getComputedStyle(el).scale]);
  expect(places).toEqual(["none", "none"]);
  await page.evaluate(async () => {
    const { toTop } = await import("@abgin/ui/to-top");
    toTop.unmount(document.querySelector<HTMLElement>(".to-top") as HTMLElement);
    scrollTo(0, 0);
  });
  await expect(button).toBeVisible();
});
