// Select (docs/components/select.md): the browser's own select, whose open list is a panel in the look of the style where the
// browser lets a page draw it (base-select: Chrome, Safari 27; not Firefox) and people use a mouse. The closed box is as
// it was: one line, a long choice ends before the chevron, as tall as an input. `select-list` gives the list alone.

import { expect, test, type Page } from "@playwright/test";
import { chooseNext, CSS as SHEETS, open, settled } from "./helpers.ts";

const LONG = "Window, facing forward, away from the doors and the luggage rack";
const BODY = `<div style="padding: 40px; display: grid; gap: 16px; inline-size: 260px">
  <select class="select" id="city" aria-label="City"><option>Isfahan</option><option>Shiraz</option><option disabled>Tabriz</option></select>
  <input class="input" id="input" aria-label="Name">
  <select class="select" id="seat" aria-label="Seat"><option>${LONG}</option><option>Aisle</option></select>
  <select class="select-list" id="own" aria-label="Plan" style="border: 0; padding: 0; font-size: 30px"><option>a bank</option><option>a game</option></select>
</div>`;

const height = (page: Page, id: string): Promise<number> =>
  page.locator(id).evaluate((el) => el.getBoundingClientRect().height);
/** Whether this browser lets the page draw the list. */
const drawn = (page: Page): Promise<boolean> => page.evaluate(() => CSS.supports("appearance", "base-select"));

test("the closed box is one line, as tall as an input, also with a long choice and while its list is open", async ({
  page,
}) => {
  await open(page, [SHEETS.all], BODY);
  const input = await height(page, "#input");
  expect(await height(page, "#city")).toBe(input);
  expect(await height(page, "#seat")).toBe(input);
  test.skip(!(await drawn(page)), "the browser draws the list itself");
  await page.locator("#seat").click();
  await expect(page.locator("#seat option").first()).toBeVisible();
  expect(await height(page, "#seat")).toBe(input);
  // The long option wraps inside its row instead.
  const [row, short] = await page
    .locator("#seat option")
    .evaluateAll((all) => all.map((el) => [el.scrollWidth - el.clientWidth, el.getBoundingClientRect().height]));
  expect(row![0]).toBeLessThanOrEqual(0);
  expect(row![1]).toBeGreaterThan(short![1]!);
});

test("the list takes the look of the style, keeps the keys of a select, and sends one change", async ({ page }) => {
  await open(page, [SHEETS.all, "/packages/styles/dist/clay.css"], BODY);
  const city = page.locator("#city");
  await city.evaluate((el) => {
    document.documentElement.dataset["style"] = "clay";
    el.addEventListener("change", () => (el.dataset["changes"] = String(Number(el.dataset["changes"] ?? 0) + 1)));
  });
  await city.focus();
  await chooseNext(page);
  await expect(city).toHaveValue("Shiraz");
  await expect(city).toHaveAttribute("data-changes", "1");
  test.skip(!(await drawn(page)), "the browser draws the list itself");

  await page.keyboard.press("Enter");
  const chosen = page.locator("#city option:checked");
  await expect(chosen).toBeVisible();
  await settled(page);
  const look = await city.evaluate((el) => {
    // A dropdown and the chosen row of its menu, to compare with.
    const menu = document.createElement("div");
    menu.className = "dropdown-menu";
    menu.innerHTML = `<div class="menu"><a class="menu-item" aria-current="page">Shiraz</a></div>`;
    el.after(menu);
    const list = getComputedStyle(el, "::picker(select)");
    const row = getComputedStyle((el as HTMLSelectElement).selectedOptions[0]!);
    const want = getComputedStyle(menu);
    const box = el.getBoundingClientRect();
    const first = el.querySelector("option")!.getBoundingClientRect();
    return {
      fill: list.backgroundColor === want.backgroundColor,
      ink: row.color === getComputedStyle(menu.querySelector("a")!).color,
      shown: list.opacity,
      below: first.top > box.bottom,
      wide: first.width <= box.width,
    };
  });
  expect(look).toEqual({ fill: true, ink: true, shown: "1", below: true, wide: true });
  await page.keyboard.press("Escape");
  await expect(chosen).toBeHidden();
  await expect(city).toHaveAttribute("data-changes", "1");
});

test("select-list gives the list alone: the box keeps the look of the page", async ({ page }) => {
  await open(page, [SHEETS.all], BODY);
  const own = page.locator("#own");
  await expect(own).toHaveCSS("font-size", "30px");
  test.skip(!(await drawn(page)), "the browser draws the list itself");
  await own.click();
  const second = page.locator("#own option").nth(1);
  await expect(second).toBeVisible();
  await expect(second).toHaveCSS("font-size", "14px");
  await second.click();
  await expect(own).toHaveValue("a game");
});
