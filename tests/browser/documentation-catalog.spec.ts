import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { documentationInventory } from "../../tools/documentation-inventory.ts";

test("the reading example uses native disclosures without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL: baseURL!, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("/reading.html");
    await expect(page.locator("script")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Browse updates" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toBeDisabled();
    const menu = page.getByRole("navigation", { name: "On this page" });
    const summaryLink = menu.getByText("Release summary", { exact: true });
    await expect(summaryLink).not.toBeVisible();
    await menu.getByText("Release resources", { exact: true }).press("Enter");
    await expect(summaryLink).toBeVisible();
    await page.getByText("When does the draft go live?").press("Space");
    await expect(page.getByText("The team publishes it after review.")).toBeVisible();
    await expect(page.getByText("Only people who can access your preview server.")).not.toBeVisible();
  } finally {
    await context.close();
  }
});

test("Standard reading never requests JavaScript when it is enabled in the browser", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script" || /\/[^/]*\.js(?:\?|$)/.test(request.url())) scripts.push(request.url());
  });
  await page.goto("/reading.html");
  await page.getByText("Release resources", { exact: true }).press("Enter");
  await expect(page.getByRole("link", { name: "Common questions" })).toBeVisible();
  expect(scripts).toEqual([]);
});

test("Prose styles the article while its excluded Abgin component keeps its styles", async ({ page }) => {
  await page.goto("/reading.html");
  const sizing = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("#prose")!;
    const text = document.querySelector<HTMLElement>("#release-card .card-body > p:last-of-type")!;
    const exclusion = text.closest<HTMLElement>(".prose-exclude")!;
    const actual = getComputedStyle(text).lineHeight;
    exclusion.classList.remove("prose-exclude");
    const withoutExclusion = getComputedStyle(text).lineHeight;
    exclusion.classList.add("prose-exclude");
    return { actual, withoutExclusion, prose: getComputedStyle(root).maxInlineSize };
  });
  expect(sizing.prose).not.toBe("none");
  expect(sizing.actual).not.toBe(sizing.withoutExclusion);
  await expect(page.getByRole("table", { name: "Release checks" })).toBeVisible();
  await expect(page.locator(".kbd-group[dir=ltr] kbd").first()).toHaveText("Ctrl");
});

test("navigation moves between tabs, commands, dialog, popover and result pages", async ({ page }) => {
  await page.goto("/navigation.html");
  const added = page.getByRole("tab", { name: "Added" });
  const fixed = page.getByRole("tab", { name: "Fixed" });
  await added.press("ArrowRight");
  await expect(fixed).toBeFocused();
  await expect(fixed).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Fixed" })).toBeVisible();

  const review = page.getByRole("button", { name: "Review status", exact: true });
  const criteria = page.getByRole("button", { name: "Review criteria" });
  await review.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "In review" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Reviewed" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Status: Reviewed");
  await expect(review).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(criteria).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Review criteria" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(criteria).toBeFocused();

  const reset = page.getByRole("button", { name: "Reset review status" });
  await page.keyboard.press("ArrowRight");
  await expect(reset).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.getByRole("button", { name: "Reset status" }).click();
  await expect(page.getByRole("status")).toHaveText("Status: Draft");
  await expect(reset).toBeFocused();

  await page.getByRole("link", { name: "Page 2" }).click();
  await expect(page.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Next" })).toHaveAttribute("aria-disabled", "true");
});

test("every inventory anchor resolves in the built browser catalog", async ({ page }) => {
  const { examples } = documentationInventory();
  for (const { page: path, components, features } of examples) {
    const response = await page.goto(`/${path}`);
    expect(response?.ok(), path).toBe(true);
    for (const { anchor } of Object.values(components)) await expect(page.locator(`#${anchor}`)).toHaveCount(1);
    for (const anchor of Object.values(features ?? {})) await expect(page.locator(`#${anchor}`)).toHaveCount(1);
  }
});

for (const { page: path } of documentationInventory().examples) {
  test(`accessibility audit of ${path}`, async ({ page }) => {
    await page.goto(`/${path}`);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  });
}

test("narrow RTL reading and navigation meet automated accessibility checks", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ["/reading.html", "/navigation.html"]) {
    await page.goto(path);
    await page.evaluate(() => {
      const root = document.documentElement;
      root.dir = "rtl";
      root.dataset["theme"] = "dark";
      root.dataset["appearance"] = "glass";
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
});
