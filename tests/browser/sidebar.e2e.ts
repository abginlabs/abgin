// Sidebar and shell (docs/components/sidebar.md, shell.md): closing is a motion. On a phone the panel slides out of the
// page people look at, and folding to a rail leaves every icon where it is.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, ...["icon", "shell", "sidebar"].map((name) => `/packages/css/dist/components/${name}.css`)];
const item = (name: string) =>
  `<li><a class="sidebar-item" href="#"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"></svg><span class="sidebar-label">${name}</span></a></li>`;
const BAR = (attributes: string) => `<nav id="bar" aria-label="Main" ${attributes}>
  <div class="sidebar-header"><a class="sidebar-brand" href="#"><svg viewBox="0 0 24 24" aria-hidden="true"></svg><span class="sidebar-label">Boats</span></a>
    <button class="btn btn-square btn-sm sidebar-toggle" aria-label="Fold">x</button></div>
  <ul class="sidebar-menu">${item("Rent")}</ul><p class="sidebar-title">Later</p>
  <ul class="sidebar-menu">${item("Sell")}<li><details class="sidebar-group" open><summary class="sidebar-item">
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"></svg><span class="sidebar-label">More</span></summary>
    <ul class="sidebar-menu">${item("Crew")}</ul></details></li>${item("Help")}</ul></nav>`;

/** Holds every running motion at a moment. */
const hold = (page: Page, time: number) =>
  page.evaluate((at) => {
    for (const motion of document.getAnimations()) {
      motion.pause();
      motion.currentTime = at;
    }
  }, time);
const settle = (page: Page) =>
  page.evaluate(() => {
    document.getAnimations().forEach((motion) => {
      motion.finish();
    });
  });

test("on a phone the sidebar slides out of a scrolled page", async ({ page }) => {
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 390, height: 700 });
  await open(
    page,
    SHEETS,
    `<div class="shell">${BAR('class="sidebar shell-sidebar" popover')}<main class="shell-main">
      <header class="shell-header"><button class="btn shell-toggle" popovertarget="bar">Menu</button></header>
      <div style="block-size: 3000px"></div></main></div>`,
  );
  const bar = page.locator("#bar");
  await expect(bar).toBeHidden();
  await page.evaluate(() => {
    scrollTo(0, 600);
  });
  await page.getByRole("button", { name: "Menu" }).click();
  await settle(page);
  const shown = (await bar.boundingBox())!;
  await page.keyboard.press("Escape");
  await hold(page, 100);
  const leaving = (await bar.boundingBox())!;
  expect(leaving.x).toBeLessThan(shown.x - 20);
  expect(leaving.x + leaving.width).toBeGreaterThan(40);
  expect([leaving.y, leaving.height].map(Math.round)).toEqual([shown.y, shown.height].map(Math.round));
  await settle(page);
  await expect(bar).toBeHidden();
  expect(errors).toEqual([]);
});

test("folding fades the words and keeps the icons in their places", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, `<div style="display: flex; block-size: 700px">${BAR('class="sidebar"')}</div>`);
  await page.evaluate(async () => {
    const { sidebar } = await import("@abgin/ui/sidebar");
    sidebar.mount(document.querySelector<HTMLElement>("#bar")!);
  });
  // Where the icon of each row stands. Firefox hides the list of a group at once, so a row can be missing.
  const places = () =>
    page.locator(".sidebar-item:visible").evaluateAll((rows) =>
      Object.fromEntries(
        rows.map((row) => {
          const { x, y } = row.querySelector("svg")!.getBoundingClientRect();
          return [row.textContent.trim(), { x, y }];
        }),
      ),
    );
  const names = ["Rent", "Sell", "More", "Help"];
  const before = await places();
  await page.locator(".sidebar-toggle").click();
  await hold(page, 0);
  const start = await places();
  for (const name of names) {
    expect(Math.abs(start[name]!.x - before[name]!.x), `${name}, sideways`).toBeLessThan(1);
    expect(Math.abs(start[name]!.y - before[name]!.y), `${name}, up or down`).toBeLessThan(1);
  }
  await settle(page);
  const rail = await places();
  expect(Object.keys(rail)).toEqual(names);
  for (const name of names) expect(Math.abs(rail[name]!.x - before[name]!.x)).toBeLessThan(1);
  await expect(page.locator(".sidebar-item .sidebar-label").first()).toHaveCSS("opacity", "0");
  await expect(page.getByRole("link", { name: "Rent" })).toBeVisible();
  expect(await page.locator("#bar").evaluate((bar) => bar.scrollHeight - bar.clientHeight)).toBe(0);
  expect(errors).toEqual([]);
});
