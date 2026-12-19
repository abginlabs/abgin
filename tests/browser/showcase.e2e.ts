// The showcase (apps/showcase, D-113): one page for each design language around the same scene. The pages draw the
// same markup, the Standard page loads nothing of Glass, the dials turn the whole page and live in the address, and
// every look passes the automated accessibility checks.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

const BASE = "/apps/showcase/dist";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LANGUAGES = ["standard", "glass"] as const;

async function open(page: Page, language: string, query = ""): Promise<void> {
  await page.goto(`${BASE}/${language}.html${query}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
}

test("the index links to every language page", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto(`${BASE}/index.html`);
  for (const language of LANGUAGES) await expect(page.locator(`a[href="./${language}.html"]`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("every language page shows the same scene, and only the design attribute differs", async ({ page }) => {
  const errors = pageErrors(page);
  const scenes: string[] = [];
  for (const language of LANGUAGES) {
    await open(page, language);
    await expect(page.locator("html")).toHaveAttribute("data-design", language);
    await expect(page.locator("#scene .appbar-title")).toHaveText("September");
    scenes.push(await page.locator("#scene").evaluate((el) => el.innerHTML));
  }
  expect(scenes[1]).toBe(scenes[0]);
  expect(errors).toEqual([]);
});

test("the Standard page loads no Glass rule and no Glass code", async ({ page }) => {
  await open(page, "standard");
  const found = await page.evaluate(() => {
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));
    const scripts = performance.getEntriesByType("resource").map((entry) => entry.name);
    return {
      glassRules: rules.filter((text) => text.includes('data-design="glass"')).length,
      backdrop: rules.some((text) => /backdrop-filter:\s*blur/.test(text)),
      engine: scripts.filter((name) => /engine|webgl|loader/.test(name)),
    };
  });
  expect(found).toEqual({ glassRules: 0, backdrop: false, engine: [] });
});

test("the Glass page puts its bars on the material", async ({ page }) => {
  await open(page, "glass", "?software");
  const backdrop = await page
    .locator("#scene .appbar-group")
    .evaluate(
      (el) => getComputedStyle(el).backdropFilter || getComputedStyle(el).getPropertyValue("-webkit-backdrop-filter"),
    );
  expect(backdrop).toMatch(/blur\(/);
});

test("the dials turn the whole page and live in the address", async ({ page }) => {
  await open(page, "standard");
  const root = page.locator("html");
  await page.locator('#dials input[name="theme"][value="dark"]').check({ force: true });
  await page.locator('#dials input[name="shape"][value="square"]').check({ force: true });
  await page.locator('#dials input[name="density"][value="compact"]').check({ force: true });
  await page.locator('#dials input[name="dir"][value="rtl"]').check({ force: true });
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveAttribute("data-shape", "square");
  await expect(root).toHaveAttribute("data-density", "compact");
  await expect(root).toHaveAttribute("dir", "rtl");
  await expect(page).toHaveURL(/standard\.html\?theme=dark&shape=square&density=compact&dir=rtl$/);
  const card = await page
    .locator("#scene .card")
    .first()
    .evaluate((el) => getComputedStyle(el).borderStartStartRadius);
  expect(card).toBe("0px");

  // A linked look comes back, here on the other language.
  await open(page, "glass", "?theme=light&shape=round&software");
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(root).toHaveAttribute("data-shape", "round");
  await expect(page.locator('#dials input[name="shape"][value="round"]')).toBeChecked();
  await expect(page).toHaveURL(/glass\.html\?theme=light&shape=round&software$/);
});

for (const language of LANGUAGES) {
  for (const theme of ["light", "dark"]) {
    test(`${language} in ${theme} passes the automated accessibility checks`, async ({ page }) => {
      const errors = pageErrors(page);
      await open(page, language, `?theme=${theme}&software`);
      const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(
        result.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
