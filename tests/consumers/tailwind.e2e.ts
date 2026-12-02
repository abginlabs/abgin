// examples/tailwind built by Vite and @tailwindcss/vite with @abgin/tailwind from its tarball: only the classes the
// sources use, utilities that override components, variants on component classes, and behaviors.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { problems, shot, STATIC, styled, tabsWork } from "./helpers.ts";

const PAGE = `${STATIC}/tailwind/dist/index.html`;
const assets = join(process.env["ABGIN_CONSUMERS"] ?? "", "tailwind", "dist", "assets");
const css = (): string =>
  readdirSync(assets)
    .filter((f) => f.endsWith(".css"))
    .map((f) => readFileSync(join(assets, f), "utf8"))
    .join("\n");

test("the build contains the classes the sources use and those named with @source inline()", () => {
  const out = css();
  for (const used of [
    ".btn-primary",
    ".tabs-indicator",
    ".toast-success",
    ".field-label",
    "md\\:btn-lg",
    "dark\\:btn-accent",
  ])
    expect(out, used).toContain(used);
  for (const unused of [".card{", ".badge{", ".modal-box", ".btn-warning"]) expect(out, unused).not.toContain(unused);
  expect(out).not.toMatch(/backdrop-filter|--ab-private-glass/);
});

test("components, utilities, variants, themes, and behaviors work together", async ({ page }, info) => {
  const errors = problems(page);
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto(PAGE);
  await styled(page, "#save");
  await shot(page, info.project.name, "tailwind-light");
  // Tailwind's preflight sets the root font family, before Abgin's base styles (packages/tailwind/README.md): the root
  // has Tailwind's font, not Abgin's `--ab-font-sans` (which starts with system-ui).
  const fonts = await page.locator("html").evaluate((el) => ({
    root: getComputedStyle(el).fontFamily,
    abgin: getComputedStyle(el).getPropertyValue("--ab-font-sans"),
  }));
  expect(fonts.abgin).toMatch(/^\s*system-ui/);
  expect(fonts.root).not.toMatch(/^system-ui/);
  // A Tailwind utility overrides the component's padding.
  await expect(page.locator("#wide")).toHaveCSS("padding-inline-start", "40px");
  const large = (await page.locator("#save").boundingBox())?.height ?? 0;
  await page.setViewportSize({ width: 600, height: 800 });
  const small = (await page.locator("#save").boundingBox())?.height ?? 0;
  expect(large, "md:btn-lg applies from 48rem").toBeGreaterThan(small);
  await page.setViewportSize({ width: 1024, height: 800 });
  const light = await page.locator("#variant").evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.locator("#theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#variant")).not.toHaveCSS("background-color", light);
  await shot(page, info.project.name, "tailwind-dark");
  await tabsWork(page, "#tabs", "#tab-a", "#tab-b");
  await page.locator("#save").click();
  await expect(page.locator(".toast")).toContainText("Saved.");
  await styled(page, ".toast");
  expect(errors).toEqual([]);
});
