// examples/django served by `manage.py runserver`: templates, the abgin package as static files, a form with server-side
// errors, a modal, a dropdown, inserted HTML, and a right-to-left page.

import { expect, test } from "@playwright/test";
import { dropdownWorks, mirrored, modalWorks, problems, shot, styled, tabsWork } from "./helpers.ts";

const APP = "http://127.0.0.1:4322";

test("a form with server-side errors, a modal, and a dropdown", async ({ page }, info) => {
  const errors = problems(page);
  await page.goto(`${APP}/`);
  await styled(page, "#send");
  await page.locator("#send").click();
  await expect(page.locator("#id_name-error")).toBeVisible();
  await expect(page.locator("#id_name")).toHaveAttribute("aria-invalid", "true");
  await shot(page, info.project.name, "django-errors");
  await page.locator("#id_name").fill("Ada Lovelace");
  await page.locator("#id_email").fill("ada@example.com");
  await page.locator("#send").click();
  await expect(page.locator("#sent")).toBeVisible();
  await modalWorks(page, "#open-discard", "#discard");
  await dropdownWorks(page, "#language-button");
  expect(errors).toEqual([]);
});

test("HTML inserted later is mounted without a call", async ({ page }) => {
  const errors = problems(page);
  await page.goto(`${APP}/`);
  await page.locator("#load-report").click();
  await tabsWork(page, "#report-tabs", "#tab-open", "#tab-closed");
  expect(errors).toEqual([]);
});

test("right to left", async ({ page }) => {
  await page.goto(`${APP}/?dir=rtl`);
  await mirrored(page, "#language-button");
});

test("theme and appearance: the same templates, dark and glass", async ({ page }, info) => {
  await page.goto(`${APP}/`);
  await expect(page.locator(".navbar")).toHaveCSS("backdrop-filter", "none");
  await page.goto(`${APP}/?appearance=glass&theme=dark`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".navbar")).not.toHaveCSS("backdrop-filter", "none");
  await page.locator("#send").click();
  await expect(page.locator("#id_name-error")).toBeVisible();
  await page.goto(`${APP}/?appearance=glass&theme=dark&dir=rtl`);
  await page.locator("#load-report").click();
  await expect(page.locator("#report-tabs .tabs-indicator")).toHaveCount(1);
  await shot(page, info.project.name, "django-glass-dark-rtl");
});
