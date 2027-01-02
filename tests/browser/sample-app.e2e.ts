// Fern (examples/documentation/sample-app.html), the sample app: a plant care app for phones built only from Abgin
// components. It is the final test of the iPhone feel, so these tests use it the way a person would: water a plant from
// a swipe, open one from its card, change its care in sheets, delete it after an alert, add one, and switch the look and
// the language. The global setup builds it against the packages in this repository.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

const PAGE = "/tests/browser/.generated/sample-app.html";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

/** Opens Fern on Monday 14 December 2026. Golden pothos is a day late, and Monstera and Basil need water today. */
async function open(page: Page, hash = ""): Promise<string[]> {
  const errors = pageErrors(page);
  await page.clock.setFixedTime(new Date(2026, 11, 14, 10));
  await page.goto(`${PAGE}${hash}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}
const screen = (page: Page, id: string) => page.locator(`#${id}.screen`);
/** Waits until no screen moves. */
const settled = (page: Page) => expect(page.locator('[data-abgin-screen~="moving"]')).toHaveCount(0, { timeout: 5000 });
const tab = (page: Page, name: string) => page.locator("#tabbar").getByRole("link", { name });
const dueRows = (page: Page) => page.locator("#due-list > li");

test("Today lists the plants that need water, and the tab shows how many", async ({ page }) => {
  const errors = await open(page);
  await expect(screen(page, "today")).toBeVisible();
  await expect(page.locator("#due-count")).toHaveText("3");
  await expect(page.locator("#today-badge")).toHaveText("3");
  await expect(dueRows(page).locator(".list-title")).toHaveText(["Golden pothos", "Monstera", "Basil"]);
  await expect(dueRows(page).first().locator(".list-subtitle")).toHaveText("Bedroom · A day late");
  // Only the late plant carries the red dot.
  await expect(page.locator("#due-list .indicator-item")).toHaveCount(1);
  await expect(page.locator("#soon-list .list-trailing")).toHaveText(["Tomorrow", "In 2 days", "In 10 days"]);
  await expect(tab(page, "Today")).toHaveAttribute("aria-current", "page");
  expect(errors).toEqual([]);
});

test("a swipe action waters a plant, focus moves to the next row, and Undo brings it back", async ({ page }) => {
  const errors = await open(page);
  const watered = dueRows(page).first().getByRole("button", { name: "Watered" });
  await watered.focus();
  await page.keyboard.press("Enter");
  await expect(dueRows(page)).toHaveCount(2);
  await expect(page.locator("#today-badge")).toHaveText("2");
  await expect(page.locator("#due-list .list-row").first()).toBeFocused();
  const toast = page.locator(".toast", { hasText: "Golden pothos is watered." });
  await expect(toast).toBeVisible();
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(dueRows(page)).toHaveCount(3);
  // Tomorrow moves it to the list of what comes next.
  await dueRows(page).first().getByRole("button", { name: "Tomorrow" }).click();
  await expect(dueRows(page)).toHaveCount(2);
  await expect(page.locator("#soon-list .list-title").first()).toHaveText(/Golden pothos|Peace lily/);
  expect(errors).toEqual([]);
});

test("when everything is watered, Today says so", async ({ page }) => {
  const errors = await open(page);
  for (let i = 0; i < 3; i++) await dueRows(page).first().getByRole("button", { name: "Watered" }).click();
  await expect(page.locator("#all-watered")).toBeVisible();
  await expect(page.locator("#due")).toBeHidden();
  await expect(page.locator("#today-badge")).toBeHidden();
  await expect(page.locator("#due-count")).toHaveText("0");
  await expect(page.locator("#all-watered .empty-state-title")).toBeFocused();
  expect(errors).toEqual([]);
});

test("a card grows into its plant, and back returns to the plants", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Plants").click();
  await settled(page);
  await expect(tab(page, "Plants")).toHaveAttribute("aria-current", "page");
  // Placeholders show for a moment, then the cards.
  await expect(page.locator("#plant-grid .fern-card")).toHaveCount(6);
  await expect(page.locator("#plant-grid")).not.toHaveAttribute("aria-busy");
  await page.locator("#plant-grid .fern-card", { hasText: "Monstera" }).click();
  await settled(page);
  await expect(screen(page, "plant")).toBeVisible();
  await expect(page.locator("#plant-title")).toHaveText("Monstera");
  await expect(page.locator("#plant-days")).toHaveText("Today");
  await expect(page.locator("#plant-back")).toHaveAttribute("aria-label", "Plants");
  await page.locator("#plant-back").click();
  await settled(page);
  await expect(screen(page, "plants")).toBeVisible();
  await expect(screen(page, "plant")).toBeHidden();
  expect(errors).toEqual([]);
});

test("a plant opened from Today goes back to Today, and shows how late it is", async ({ page }) => {
  const errors = await open(page);
  await dueRows(page).first().locator(".list-row").click();
  await settled(page);
  await expect(page.locator("#plant-title")).toHaveText("Golden pothos");
  await expect(page.locator("#plant-days")).toHaveText("1");
  await expect(page.locator("#plant-days-text")).toHaveText("day late");
  await expect(tab(page, "Today")).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Watered today" }).click();
  await expect(page.locator("#plant-days")).toHaveText("5");
  await expect(page.locator("#plant-days-text")).toHaveText("days until it needs water");
  await expect(page.locator("#plant-back")).toHaveAttribute("aria-label", "Today");
  // The message comes to rest above the tab bar, so it covers neither the back button nor a tab.
  await page
    .locator(".toast")
    .first()
    .evaluate((toast) => Promise.all(toast.getAnimations().map((rise) => rise.finished)));
  const [message, back, bar] = await Promise.all(
    [page.locator(".toast").first(), page.locator("#plant-back"), page.locator("#tabbar .tabbar")].map((l) =>
      l.boundingBox(),
    ),
  );
  expect(message!.y).toBeGreaterThan(back!.y + back!.height);
  expect(message!.y + message!.height).toBeLessThanOrEqual(bar!.y);
  await page.locator("#plant-back").click();
  await settled(page);
  await expect(screen(page, "today")).toBeVisible();
  await expect(dueRows(page)).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("the care of a plant changes with the stepper, the chips, the toggle, the picker and the calendar", async ({
  page,
}) => {
  const errors = await open(page, "");
  await dueRows(page).nth(1).locator(".list-row").click();
  await settled(page);
  await expect(page.locator("#plant-title")).toHaveText("Monstera");

  await page.getByRole("button", { name: "More days" }).click();
  await expect(page.locator("#every")).toHaveValue("8");
  // A day more between waterings: Monstera is not due today anymore.
  await expect(page.locator("#plant-days")).toHaveText("1");

  await page.locator("#light").getByText("Bright").click();
  await page.locator("#remind").uncheck();
  await expect(page.locator("#time-row")).toBeDisabled();
  await page.locator("#remind").check();

  await page.locator("#time-row").click();
  const time = page.getByRole("dialog", { name: "Reminder time" });
  await expect(time).toBeVisible();
  await time.getByRole("radiogroup", { name: "Hour" }).getByText("9", { exact: true }).click();
  await time.getByRole("radiogroup", { name: "Morning or afternoon" }).getByText("PM", { exact: true }).click();
  await expect(time.locator('input[name="half"][value="pm"]')).toBeChecked();
  await time.getByRole("button", { name: "Done" }).click();
  await expect(time).toBeHidden();
  await expect(page.locator("#time-text")).toHaveText("9:00 PM");

  await page.getByRole("button", { name: /Last watered/ }).click();
  const when = page.getByRole("dialog", { name: "Last watered" });
  await expect(when).toBeVisible();
  // Days after today cannot be chosen.
  await expect(when.locator('[data-date="2026-12-15"]')).toHaveAttribute("aria-disabled", "true");
  await when.locator('[data-date="2026-12-10"]').click();
  await when.getByRole("button", { name: "Done" }).click();
  await expect(when).toBeHidden();
  await expect(page.locator("#last-text")).toHaveText("December 10");
  await expect(page.locator("#plant-days")).toHaveText("4");

  // It stays after a reload.
  await page.reload();
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("fern-plants") ?? "[]") as unknown[]);
  expect(saved).toContainEqual(
    expect.objectContaining({
      name: "Monstera",
      every: 8,
      light: "bright",
      remind: true,
      time: "21:00",
      last: "2026-12-10",
    }),
  );
  expect(errors).toEqual([]);
});

test("delete asks first in an alert, goes back, and Undo restores the plant", async ({ page }) => {
  const errors = await open(page);
  await dueRows(page).first().locator(".list-row").click();
  await settled(page);
  await page.locator("#plant").getByRole("button", { name: "More", exact: true }).click();
  const actions = page.getByRole("dialog", { name: "Golden pothos" });
  await expect(actions).toBeVisible();
  await actions.getByRole("button", { name: "Delete plant" }).click();
  const alert = page.getByRole("alertdialog", { name: "Delete Golden pothos?" });
  await expect(alert).toBeVisible();
  // Cancel has the focus, so a stray Enter deletes nothing.
  await expect(alert.getByRole("button", { name: "Cancel" })).toBeFocused();
  await alert.getByRole("button", { name: "Delete" }).click();
  await settled(page);
  await expect(screen(page, "today")).toBeVisible();
  await expect(dueRows(page).locator(".list-title")).toHaveText(["Monstera", "Basil"]);
  await page.locator(".toast", { hasText: "Golden pothos is deleted." }).getByRole("button", { name: "Undo" }).click();
  await expect(dueRows(page).locator(".list-title")).toHaveText(["Golden pothos", "Monstera", "Basil"]);
  expect(errors).toEqual([]);
});

test("the context menu of a row acts on that row", async ({ page }) => {
  const errors = await open(page);
  await dueRows(page).nth(2).locator(".list-row").click({ button: "right" });
  const menu = page.getByRole("menu", { name: "Plant" });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Watered today" }).click();
  await expect(menu).toBeHidden();
  await expect(dueRows(page).locator(".list-title")).toHaveText(["Golden pothos", "Monstera"]);
  await expect(page.locator(".toast", { hasText: "Basil is watered." })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a new plant from the sheet, and the search and room filters", async ({ page }) => {
  const errors = await open(page);
  await tab(page, "Plants").click();
  await settled(page);
  await expect(page.locator("#plant-grid .fern-card")).toHaveCount(6);
  await page.getByRole("button", { name: "Add a plant" }).first().click();
  const sheet = page.getByRole("dialog", { name: "New plant" });
  await expect(sheet).toBeVisible();
  // A name is needed.
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Name").fill("Aloe");
  await sheet.getByRole("combobox", { name: "Room" }).fill("Balc");
  await page.getByRole("option", { name: "Balcony" }).click();
  await expect(sheet.getByRole("combobox", { name: "Room" })).toHaveValue("Balcony");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator("#plant-grid .fern-card")).toHaveCount(7);
  await expect(page.locator(".toast", { hasText: "Aloe is added." })).toBeVisible();

  await page.locator("#room-filter").getByText("Balcony").click();
  await expect(page.locator("#plant-grid .card-title")).toHaveText(["Aloe"]);
  await page.locator("#room-filter").getByText("Kitchen").click();
  await expect(page.locator("#plant-grid .card-title")).toHaveText(["Basil"]);
  await page.locator("#room-filter").getByText("All").click();
  await page.getByRole("searchbox", { name: "Search plants" }).fill("cactus");
  await expect(page.locator("#plant-grid .fern-card")).toHaveCount(0);
  await expect(page.locator("#no-plants-title")).toHaveText("No results for “cactus”");
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.locator("#plant-grid .fern-card")).toHaveCount(7);
  expect(errors).toEqual([]);
});

test("Settings switch the look, the theme, the language and the motion, and keep them", async ({ page }) => {
  const errors = await open(page, "#settings");
  const html = page.locator("html");
  // The keyboard reaches each choice, also the ones that end up under the tab bar on a short screen.
  const choose = async (selector: string): Promise<void> => {
    await page.locator(selector).focus();
    await page.keyboard.press("Space");
  };
  await expect(tab(page, "Settings")).toHaveAttribute("aria-current", "page");
  await choose('input[name="design"][value="glass"]');
  await expect(html).toHaveAttribute("data-style", "glass");
  await choose('input[name="theme"][value="dark"]');
  await expect(html).toHaveAttribute("data-theme", "dark");
  await choose("#reduce-motion");
  await expect(html).toHaveAttribute("data-motion", "reduced");

  await choose('input[name="language"][value="fa"]');
  await expect(html).toHaveAttribute("lang", "fa");
  await expect(html).toHaveAttribute("dir", "rtl");
  await expect(page.locator("#settings-title")).toHaveText("تنظیمات");
  await expect(tab(page, "امروز")).toBeVisible();
  await expect(page.locator("#today-badge")).toHaveText("3");
  await expect(page.locator("#plant-search .search-input")).toHaveAttribute("aria-label", "جستجوی گیاهان");
  await expect(page.locator('#time-picker input[name="minute"][value="5"] + span')).toHaveText("05");

  await page.reload();
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  await expect(html).toHaveAttribute("data-style", "glass");
  await expect(html).toHaveAttribute("data-motion", "reduced");
  await expect(html).toHaveAttribute("dir", "rtl");
  await expect(page.locator("#due-list .list-title").first()).toHaveText("پوتوس طلایی");

  await choose('input[name="language"][value="en"]');
  await expect(html).toHaveAttribute("dir", "ltr");
  await expect(page.locator("#settings-title")).toHaveText("Settings");
  await expect(page.locator("#today-badge")).toHaveText("3");
  await expect(page.locator('#time-picker input[name="minute"][value="5"] + span')).toHaveText("05");
  expect(errors).toEqual([]);
});

test("Our home opens from Settings and goes back", async ({ page }) => {
  const errors = await open(page, "#settings");
  await page
    .locator("#settings")
    .getByRole("link", { name: /Our home/ })
    .click();
  await settled(page);
  await expect(screen(page, "household")).toBeVisible();
  await expect(tab(page, "Settings")).toHaveAttribute("aria-current", "page");
  await page.locator("#household").getByRole("link", { name: "Settings" }).click();
  await settled(page);
  await expect(screen(page, "settings")).toBeVisible();
  expect(errors).toEqual([]);
});

for (const look of [
  { design: "standard", theme: "light", language: "en" },
  { design: "glass", theme: "dark", language: "fa" },
]) {
  test(`every screen meets automated accessibility checks (${look.design}, ${look.theme}, ${look.language})`, async ({
    page,
  }) => {
    await page.addInitScript((settings) => {
      localStorage.setItem("fern-settings", JSON.stringify({ ...settings, reduceMotion: true }));
    }, look);
    const errors = await open(page);
    const check = async (): Promise<void> => {
      await settled(page);
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .exclude(".toast-region")
        .analyze();
      expect(
        result.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    };
    await check();
    await page.locator("#tabbar .tabbar-item").nth(1).click();
    await expect(page.locator("#plant-grid .fern-card")).toHaveCount(6);
    await check();
    await page.locator("#plant-grid .fern-card").first().click();
    await check();
    await page.locator("#tabbar .tabbar-item").nth(2).click();
    await check();
    expect(errors).toEqual([]);
  });
}
