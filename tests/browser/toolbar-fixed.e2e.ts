// A floating toolbar (docs/components/toolbar.md): `data-show-after` lets it come when a part of the page is gone.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const go = (page: Page, top: number): Promise<void> =>
  page.evaluate((top) => {
    scrollTo({ top, behavior: "instant" });
  }, top);

for (const [after, before, past] of [
  ["product", 250, 350],
  ["", 550, 700],
] as const)
  test(`it comes ${after ? "when the part is gone" : "after one screen"}, goes when it is back, and stays for the keyboard`, async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await page.setViewportSize({ width: 800, height: 600 });
    await open(
      page,
      [CSS.all],
      `<section id="product" style="height: 300px">Product</section><section style="height: 2000px"></section>
       <div class="toolbar toolbar-fixed" role="toolbar" aria-label="Your choice" data-show-after="${after}">
         <button class="btn btn-ghost">Fig</button><button class="btn btn-primary">Add to bag</button></div>`,
    );
    const bar = page.getByRole("toolbar", { name: "Your choice" });
    const box = page.locator(".toolbar");
    await page.evaluate(async () => {
      document.body.style.margin = "0";
      const { showAfter } = await import("@abgin/ui/show-after");
      showAfter.mount(document.querySelector<HTMLElement>(".toolbar")!);
    });
    await expect(box).toBeHidden();
    await go(page, before);
    await expect(box).toHaveJSProperty("inert", true);
    await go(page, past);
    await expect(bar).toBeVisible();
    // In the middle of the page, beside a scroll bar where the browser has one.
    await expect
      .poll(() =>
        box.evaluate((el) => {
          const at = el.getBoundingClientRect();
          return [
            Math.abs(Math.round(at.left + at.right - document.documentElement.clientWidth)),
            Math.round(at.bottom),
          ];
        }),
      )
      .toEqual([0, 580]);

    // Back up with the keyboard in the bar: it waits until people leave it.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Fig" })).toBeFocused();
    await go(page, 0);
    await page.waitForTimeout(100);
    await expect(box).toHaveJSProperty("inert", false);
    await page.getByRole("button", { name: "Fig" }).blur();
    await expect(box).toBeHidden();

    // A jump from above the part to far below it.
    await page.evaluate(() => {
      document.body.style.paddingTop = "1000px";
    });
    await page.waitForTimeout(100);
    await go(page, 2000);
    await expect(bar).toBeVisible();
    expect(errors).toEqual([]);
  });
