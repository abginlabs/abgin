// The Glass check (apps/playground/device-check.html): five scrolling runs, from Standard to optical glass with
// automatic quality, and a plain verdict with results to copy. Made for real phones; here it only has to run through.

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

test("the Glass check runs all five scenes and says how each felt", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/apps/playground/dist/device-check.html?software&seconds=0.5");
  const frame = page.locator("#scene");
  await expect(frame).toBeHidden();
  await expect(page.getByRole("button", { name: "Copy results" })).toBeDisabled();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(frame).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Done. Copy the results and send them over.", { timeout: 60_000 });
  await expect(frame).toBeHidden();

  const rows = page.locator("#rows tr");
  await expect(rows.locator("th")).toHaveText([
    "Standard",
    "Glass",
    "Glass without blur",
    "Optical glass, full quality",
    "Optical glass, automatic quality",
  ]);
  for (const cells of await rows.all()) {
    expect(Number(await cells.locator("td").nth(0).textContent())).toBeGreaterThan(0);
    await expect(cells.locator("td").nth(1)).toHaveText(/^\d+%$/);
    await expect(cells.locator("td").nth(2)).toHaveText(/^(Smooth|A few hitches|Stutters)/);
  }
  await expect(rows.last().locator("td").nth(2)).toContainText("Automatic quality");
  await expect(page.locator("#summary")).not.toBeEmpty();
  const text = await page.locator("#text").inputValue();
  expect(text).toMatch(/^Abgin Glass check\nBrowser: /);
  expect(text).toContain("Optical glass, automatic quality: ");
  await expect(page.getByRole("button", { name: "Copy results" })).toBeEnabled();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test("the app scene blurs its bars in Glass, and the run without blur has none", async ({ page }) => {
  const filters = async (query: string) => {
    await page.goto(`/apps/playground/dist/device-scene.html?${query}`);
    await page.evaluate(() => window.scene.ready);
    return page.evaluate(() =>
      [".appbar", ".tabbar"].map((selector) => {
        const element = document.querySelector(selector)!;
        const style = getComputedStyle(element, selector === ".appbar" ? "::before" : null);
        return style.backdropFilter;
      }),
    );
  };
  expect(await filters("appearance=standard")).toEqual(["none", "none"]);
  for (const filter of await filters("appearance=glass")) expect(filter).toContain("blur(");
  expect(await filters("appearance=glass&transparency=reduced")).toEqual(["none", "none"]);
});
