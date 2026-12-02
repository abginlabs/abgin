// The tests that the React and Vue examples share: the same page, rendered on the server and hydrated.

import { expect, test } from "@playwright/test";
import { dropdownWorks, modalWorks, problems, requests, shot, STATIC, tabsWork } from "./helpers.ts";

export function frameworkTests(url: string, name: string): void {
  test("the server's HTML has the components before any script runs", async ({ request }) => {
    const html = await (await request.get(url)).text();
    expect(html).toContain('class="tabs"');
    expect(html).toContain('class="dropdown-menu"');
    expect(html).not.toContain("tabs-indicator");
  });

  test("hydrates without errors; behaviors are mounted once and follow what the framework renders", async ({
    page,
  }, info) => {
    const errors = problems(page);
    await page.goto(url);
    await expect(page.locator("#reports .tabs-indicator")).toHaveCount(1);
    await tabsWork(page, "#reports", "#tab-week", "#tab-month");
    await shot(page, info.project.name, name);
    // Components that come and go: mounted again each time, never twice.
    for (let i = 0; i < 4; i++) {
      await page.locator("#toggle").click();
      await expect(page.locator("#reports")).toHaveCount(0);
      await expect(page.locator(".tabs-indicator")).toHaveCount(0);
      await page.locator("#toggle").click();
      await expect(page.locator("#reports .tabs-indicator")).toHaveCount(1);
    }
    await tabsWork(page, "#reports", "#tab-week", "#tab-month");
    for (let i = 0; i < 3; i++) await page.locator("#add").click();
    await expect(page.locator("#tasks li")).toHaveCount(3);
    await dropdownWorks(page, "#account-button");
    await modalWorks(page, "#open", "#clear");
    expect(errors).toEqual([]);
  });

  test("the same hydrated application works with the packed CSS Glass stylesheet", async ({ page }) => {
    const errors = problems(page);
    const loaded = requests(page);
    await page.goto(url);
    await expect(page.locator(".navbar")).toHaveCSS("backdrop-filter", "none");
    await page.addStyleTag({ url: `${STATIC}/${name}/node_modules/@abgin/css/dist/glass.css` });
    await page.locator("html").evaluate((element) => {
      element.setAttribute("data-appearance", "glass");
    });
    await expect(page.locator(".navbar")).toHaveCSS("backdrop-filter", /blur\(/);
    await tabsWork(page, "#reports", "#tab-week", "#tab-month");
    await modalWorks(page, "#open", "#clear");
    expect(loaded.filter((path) => /\/(engine|webgl|motion)-/.test(path))).toEqual([]);
    expect(errors).toEqual([]);
  });
}
