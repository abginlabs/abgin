// Automated accessibility audit (axe-core) of the reference pages in every configuration the controls offer.
// axe covers a subset of WCAG; it does not replace the manual checks in QUALITY_STRATEGY.md, and passing it is
// not a conformance claim. Contrast over translucent glass is reported by axe as "incomplete" (it cannot see the
// backdrop); appearance.e2e.ts measures that contrast instead.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function audit(page: Page, label: string): Promise<void> {
  // A theme switch starts the buttons' background-color transitions; audit the settled colors.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const violations = result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  test.info().annotations.push({
    type: "axe",
    description: `${label}: ${result.passes.length} rules passed, ${result.incomplete.length} incomplete (${result.incomplete.map((r) => r.id).join(", ") || "none"})`,
  });
  expect(violations, label).toEqual([]);
}

const CONFIGURATIONS = [
  { label: "light", theme: "light", direction: "ltr", appearance: "standard" },
  { label: "dark", theme: "dark", direction: "ltr", appearance: "standard" },
  { label: "dark rtl", theme: "dark", direction: "rtl", appearance: "standard" },
  { label: "light glass", theme: "light", direction: "ltr", appearance: "glass" },
] as const;

/**
 * Selects a radio option with the keyboard (focus, then Space). Playwright's Firefox 159 build crashes the page
 * when axe runs after a mouse click on these radios, also with every stylesheet and the page script removed, so
 * the crash is not caused by Abgin; keyboard selection avoids it and exercises keyboard operation as well.
 */
async function select(page: Page, name: string, value: string): Promise<void> {
  const radio = page.locator(`input[name="${name}"][value="${value}"]`);
  await radio.focus();
  await page.keyboard.press("Space");
  await expect(radio).toBeChecked();
}

for (const config of CONFIGURATIONS) {
  test(`reference page has no axe violations (${config.label})`, async ({ page }) => {
    await page.goto("/apps/playground/dist/index.html");
    await page.locator("html[data-ready]").waitFor({ state: "attached" });
    await select(page, "theme", config.theme);
    await select(page, "direction", config.direction);
    await select(page, "appearance", config.appearance);
    await expect(page.locator("html")).toHaveAttribute("data-theme", config.theme);
    await expect(page.locator("html")).toHaveAttribute("dir", config.direction);
    await expect(page.locator("html")).toHaveAttribute("data-appearance", config.appearance);
    await audit(page, config.label);
  });
}

for (const scheme of ["light", "dark"] as const) {
  test(`CSS-only page has no axe violations (system ${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/apps/playground/dist/css-only.html");
    await audit(page, `css-only ${scheme}`);
  });
}
