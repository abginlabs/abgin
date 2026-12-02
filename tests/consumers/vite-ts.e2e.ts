// examples/vite-ts built with Vite from the installed tarballs: an application with per-component CSS and behaviors
// imported by name; glass loads on demand.

import { expect, test } from "@playwright/test";
import { dropdownWorks, mirrored, modalWorks, problems, requests, shot, STATIC, styled, tabsWork } from "./helpers.ts";

const PAGE = `${STATIC}/vite-ts/dist/index.html`;

test("the application works without glass code", async ({ page }, info) => {
  const errors = problems(page);
  const loaded = requests(page);
  await page.goto(PAGE);
  await styled(page, "#open-remove");
  await expect(page.locator("#views .tabs-indicator")).toHaveCount(1);
  await tabsWork(page, "#views", "#tab-list", "#tab-new");
  await page.locator("#tab-new").click();
  await page.locator("#name").fill("Documentation");
  await page.locator("#create button[type=submit]").click();
  await expect(page.locator("#projects")).toContainText("Documentation");
  await expect(page.locator(".toast")).toContainText("Documentation was created.");
  await shot(page, info.project.name, "vite-ts");
  await dropdownWorks(page, "#account-button");
  await modalWorks(page, "#open-remove", "#remove");
  await page.locator("#account-button").click();
  await page.locator('[data-theme-choice="dark"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator("#account-button").click();
  await page.locator("#direction").click();
  await mirrored(page, "#account-button");
  // Nothing of glass was loaded: no glass style sheet, loader, engine, or backend.
  const scripts = await page.evaluate(() => [...document.scripts].map((s) => s.src));
  expect(scripts).toHaveLength(1);
  expect(loaded.filter((p) => /glass|loader|engine|webgl/.test(p))).toEqual([]);
  expect(errors).toEqual([]);
});

test("glass loads on demand: its style sheet and the loader, and the same markup takes the glass appearance", async ({
  page,
}, info) => {
  const loaded = requests(page);
  await page.goto(PAGE);
  await expect(page.locator(".navbar")).toHaveCSS("backdrop-filter", "none");
  const initial = loaded.length;
  await page.locator("#account-button").click();
  await page.locator("#glass").click();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "glass");
  // The glass style sheet and the loader came after the page; the software renderer of a test browser is not used, so
  // the CSS material draws the glass.
  expect(loaded.slice(initial).some((p) => p.endsWith(".css"))).toBe(true);
  expect(loaded.slice(initial).some((p) => p.endsWith(".js"))).toBe(true);
  await expect(page.locator(".navbar")).not.toHaveCSS("backdrop-filter", "none");
  await shot(page, info.project.name, "vite-ts-glass");
});
