// Cove (examples/documentation/landing.html), the landing page starter. It must pass the automated accessibility
// checks in every look, fit a phone, switch its prices, and answer the sign-up form. The global setup builds it against
// the packages in this repository.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

const PAGE = "/tests/browser/.generated/landing.html";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function open(page: Page): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(PAGE);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}

for (const [design, theme] of [
  ["standard", "light"],
  ["standard", "dark"],
  ["glass", "light"],
  ["glass", "dark"],
] as const) {
  test(`the page meets automated accessibility checks (${design}, ${theme})`, async ({ page }) => {
    const errors = await open(page);
    await page.evaluate(
      ([a, t]) => {
        document.documentElement.dataset["style"] = a;
        document.documentElement.dataset["theme"] = t;
        document.documentElement.dataset["motion"] = "reduced";
      },
      [design, theme],
    );
    const result = await new AxeBuilder({ page }).withTags(TAGS).exclude(".toast-region").analyze();
    expect(
      result.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the yearly switch shows the yearly prices", async ({ page }) => {
  const errors = await open(page);
  const prices = page.locator(".land-price");
  await expect(prices).toHaveText(["$0", "$6", "$12"]);
  await page.locator("#billing").getByText("Yearly, save 20%").click();
  await expect(prices).toHaveText(["$0", "$5", "$10"]);
  await expect(page.locator("[data-per]").first()).toHaveText("Per person, each month, billed yearly");
  await page.locator("#billing").getByText("Monthly").click();
  await expect(prices).toHaveText(["$0", "$6", "$12"]);
  expect(errors).toEqual([]);
});

test("the sign-up form checks the address and thanks you", async ({ page }) => {
  const errors = await open(page);
  const email = page.getByLabel("Work email");
  await page.locator("#signup").getByRole("button", { name: "Start free" }).click();
  // The browser asks for an address first.
  expect(await email.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
  await email.fill("sam@example.com");
  await page.locator("#signup").getByRole("button", { name: "Start free" }).click();
  await expect(page.locator(".toast", { hasText: "We sent a link to sam@example.com." })).toBeVisible();
  await expect(email).toHaveValue("");
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("nothing is wider than the screen, and the menu closes when you pick a link", async ({ page }) => {
    const errors = await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const nav = page.getByRole("navigation", { name: "Main" });
    // The bar keeps to one row.
    const height = await nav.evaluate((element) => element.getBoundingClientRect().height);
    // On a failure the message gives the bar's width and where each part of it stands.
    const parts = await nav.evaluate((element) =>
      JSON.stringify({
        width: element.clientWidth,
        parts: [...element.children].map((child) => {
          const box = child.getBoundingClientRect();
          return [child.className, Math.round(box.width), Math.round(box.top)];
        }),
      }),
    );
    expect(height, parts).toBeLessThan(80);
    const links = page.locator("#site-links");
    await expect(links).toBeHidden();
    await nav.getByRole("button", { name: "Menu" }).click();
    await expect(links).toBeVisible();
    await links.getByRole("link", { name: "Pricing" }).click();
    await expect(links).toBeHidden();
    await expect(page).toHaveURL(/#pricing$/);
    expect(errors).toEqual([]);
  });
});
