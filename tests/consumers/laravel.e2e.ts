// examples/laravel in a new Laravel 13 application with Livewire 4, served by `php artisan serve`: Blade pages, a Livewire
// component that morphs, wire:navigate, validation, and a right-to-left page.

import { expect, test, type Page } from "@playwright/test";
import { dropdownWorks, mirrored, modalWorks, problems, shot, styled, tabsWork } from "./helpers.ts";

const APP = "http://127.0.0.1:4321";
const starts = (page: Page): Promise<unknown> => page.evaluate(() => (window as { abginStarts?: number }).abginStarts);

/**
 * Opens a page and waits until Abgin has mounted what it contains. PHP's development server answers one request at a time,
 * so the modules can take longer to arrive than an assertion waits.
 */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(`${APP}${path}`);
  await page.waitForFunction(() => "abgin" in window, undefined, { timeout: 30_000 });
  await page.evaluate(async () => {
    await (window as unknown as { abgin: { auto: { ready: Promise<void> } } }).abgin.auto.ready;
  });
}

test("Blade pages: components, a dropdown, and a modal", async ({ page }) => {
  const errors = problems(page);
  await open(page, "/");
  await styled(page, "#add-task");
  await dropdownWorks(page, "#account-button");
  await modalWorks(page, "#open-archive", "#archive");
  expect(errors).toEqual([]);
});

test("Livewire morphs keep the behaviors working, once", async ({ page }, info) => {
  const errors = problems(page);
  await open(page, "/");
  await tabsWork(page, "#task-tabs", "#tab-open", "#tab-done");
  for (const task of ["Plan the release", "Write the changelog"]) {
    await page.locator("#task").fill(task);
    await page.locator("#add-task").click();
    await expect(page.locator("#open-tasks")).toContainText(task);
  }
  await expect(page.locator("#tab-open")).toContainText("Open (4)");
  await expect(page.locator(".toast").first()).toContainText("Task added.");
  await expect(page.locator("#task-tabs .tabs-indicator")).toHaveCount(1);
  await page.locator("#open-tasks .menu-item").first().click();
  await expect(page.locator("#tab-done")).toContainText("Done (1)");
  await tabsWork(page, "#task-tabs", "#tab-open", "#tab-done");
  // Validation: the morph adds the error and changes the input's class.
  await page.locator("#task").fill("");
  await page.locator("#add-task").click();
  await expect(page.locator(".field-error")).toBeVisible();
  await expect(page.locator("#task")).toHaveClass(/input-error/);
  await shot(page, info.project.name, "laravel-livewire");
  expect(await starts(page)).toBe(1);
  expect(errors).toEqual([]);
});

test("wire:navigate swaps pages without starting Abgin again", async ({ page }) => {
  const errors = problems(page);
  await open(page, "/");
  for (let i = 0; i < 3; i++) {
    await page.locator("#settings-link").click();
    await expect(page.locator("h1")).toHaveText("Settings");
    await styled(page, ".card");
    await page.locator(".navbar-brand").click();
    await expect(page.locator("h1")).toHaveText("Tasks");
    await expect(page.locator("#task-tabs .tabs-indicator")).toHaveCount(1);
  }
  await tabsWork(page, "#task-tabs", "#tab-open", "#tab-done");
  await dropdownWorks(page, "#account-button");
  expect(await starts(page)).toBe(1);
  expect(errors).toEqual([]);
});

test("server-side validation and a right-to-left page", async ({ page }) => {
  await open(page, "/settings");
  await page.locator("#name").fill("A");
  await page.locator(".card button[type=submit]").click();
  await expect(page.locator("#name-error")).toBeVisible();
  await expect(page.locator("#name")).toHaveAttribute("aria-invalid", "true");
  await open(page, "/?dir=rtl");
  await mirrored(page, "#account-button");
});

test("theme and appearance are attributes the server sets; glass needs no script of its own", async ({
  page,
}, info) => {
  await open(page, "/");
  await expect(page.locator(".navbar")).toHaveCSS("backdrop-filter", "none");
  const light = await page.locator("body").evaluate((el) => getComputedStyle(el).color);
  await open(page, "/?appearance=glass&theme=dark");
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "glass");
  await expect(page.locator(".navbar")).not.toHaveCSS("backdrop-filter", "none");
  await expect(page.locator("body")).not.toHaveCSS("color", light);
  await tabsWork(page, "#task-tabs", "#tab-open", "#tab-done");
  await shot(page, info.project.name, "laravel-glass-dark");
});
