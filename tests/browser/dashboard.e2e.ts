// Harbor Roasters (examples/documentation/dashboard.html), the dashboard starter. These tests use it the way a person
// would: switch the period, search, page through the orders, change an order from its menu, add one from the dialog,
// and open the sidebar on a phone. It must pass the automated accessibility checks in every look. The global setup
// builds it against the packages in this repository.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

const PAGE = "/tests/browser/.generated/dashboard.html";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function open(page: Page): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(PAGE);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}
const rows = (page: Page) => page.locator("#rows > tr");

for (const [appearance, theme] of [
  ["standard", "light"],
  ["standard", "dark"],
  ["glass", "light"],
  ["glass", "dark"],
] as const) {
  test(`the page meets automated accessibility checks (${appearance}, ${theme})`, async ({ page }) => {
    const errors = await open(page);
    await page.evaluate(
      ([a, t]) => {
        document.documentElement.dataset["appearance"] = a;
        document.documentElement.dataset["theme"] = t;
        document.documentElement.dataset["motion"] = "reduced";
      },
      [appearance, theme],
    );
    const result = await new AxeBuilder({ page }).withTags(TAGS).exclude(".toast-region").analyze();
    expect(
      result.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("the period changes the figures and the chart", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('[data-stat="revenue"]')).toHaveText("$10,980");
  await expect(page.locator("#chart > li")).toHaveCount(7);
  await expect(page.locator("#chart > li").first()).toHaveText("Mon: $1,240");
  await page.locator("#period").getByText("Year").click();
  await expect(page.locator("#chart > li")).toHaveCount(12);
  await expect(page.locator('[data-stat="orders"]')).toHaveText("21,480");
  await expect(page.locator('[data-change="revenue"]')).toHaveText("Up 11% from last year");
  await expect(page.locator("#sales-note")).toHaveText("Each month of this year");
  expect(errors).toEqual([]);
});

test("search and pages narrow the orders", async ({ page }) => {
  const errors = await open(page);
  await expect(rows(page)).toHaveCount(5);
  await expect(page.locator("#pages a[aria-current]")).toHaveText("1");
  await page.locator("#pages").getByRole("link", { name: "Page 3" }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first().locator("th")).toHaveText("#1038");
  await expect(page.locator("#pages a[aria-current]")).toBeFocused();

  await page.getByRole("searchbox", { name: "Search orders" }).fill("espresso");
  await expect(rows(page)).toHaveCount(3);
  await expect(page.locator("#pages")).toBeHidden();
  await page.getByRole("searchbox", { name: "Search orders" }).fill("nobody");
  await expect(rows(page)).toHaveCount(0);
  await expect(page.locator("#empty")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a row's menu marks an order as shipped, and Undo puts it back", async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator("#waiting")).toHaveText("3 waiting");
  const first = rows(page).first();
  await first.getByRole("button", { name: "Actions for order 1048" }).click();
  const menu = page.locator("#order-menu-1048");
  await expect(menu).toBeVisible();
  // The menu grows out of its button on a spring, whose last pixels take a while. Click once it has settled, or the
  // click can land where the item was a frame ago.
  await menu.evaluate((element) => Promise.all(element.getAnimations({ subtree: true }).map((a) => a.finished)));
  await menu.getByRole("menuitem", { name: "Mark as shipped" }).click();
  await expect(menu).toBeHidden();
  await expect(first.locator(".badge")).toHaveText("Shipped");
  await expect(page.locator("#waiting")).toHaveText("2 waiting");
  // Shipped orders can't be shipped again.
  await first.getByRole("button", { name: "Actions for order 1048" }).click();
  await expect(menu.getByRole("menuitem", { name: "Mark as shipped" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  const toast = page.locator(".toast", { hasText: "Order 1048 is on its way." });
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(first.locator(".badge")).toHaveText("Waiting");
  await expect(page.locator("#waiting")).toHaveText("3 waiting");
  expect(errors).toEqual([]);
});

test("New order adds an order at the top", async ({ page }) => {
  const errors = await open(page);
  await page.locator(".dash-card-head").getByRole("button", { name: "New order" }).click();
  const dialog = page.locator("#new-order");
  await expect(dialog).toBeVisible();
  // Cancel closes it without asking for a name.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await page.locator(".dash-card-head").getByRole("button", { name: "New order" }).click();
  await dialog.getByLabel("Customer").fill("Ana Costa");
  await dialog.getByLabel("Coffee").selectOption("Ethiopia Guji");
  await dialog.getByLabel("Bags").fill("3");
  await dialog.getByRole("button", { name: "Add order" }).click();
  await expect(dialog).toBeHidden();
  await expect(rows(page).first()).toContainText("#1049");
  await expect(rows(page).first()).toContainText("Ana Costa");
  await expect(rows(page).first()).toContainText("$63.00");
  await expect(page.locator("#waiting")).toHaveText("4 waiting");
  await expect(page.locator(".toast", { hasText: "Order 1049 for Ana Costa was added." })).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("nothing is wider than the screen, and the sidebar opens from the menu button", async ({ page }) => {
    const errors = await open(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const sidebar = page.locator("#app-sidebar");
    await expect(sidebar).toBeHidden();
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(sidebar).toBeVisible();
    // The panel closes; it has no rail to fold into.
    await expect(sidebar.locator(".sidebar-toggle")).toBeHidden();
    await sidebar.getByRole("link", { name: "Orders" }).click();
    await expect(sidebar).toBeHidden();
    await expect(sidebar.locator('a[href="#orders"]')).toHaveAttribute("aria-current", "page");
    expect(errors).toEqual([]);
  });
});
