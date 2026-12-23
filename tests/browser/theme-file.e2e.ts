// A theme file in a browser (@abgin/css/theme-file, applyTheme): it goes on the page after the Abgin stylesheets, a
// second one of the same name takes its place, its dials reach the components, and a wrong file says what is wrong.

import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const apply = (page: import("@playwright/test").Page, file: object): Promise<string> =>
  page.evaluate(async (theme) => {
    const engine = "/packages/css/dist/theme-file.js";
    const { applyTheme } = (await import(engine)) as { applyTheme: (f: unknown, d: unknown) => HTMLStyleElement };
    const data = (await (await fetch("/packages/css/dist/tokens.json")).json()) as unknown;
    try {
      applyTheme(theme, data);
      return "applied";
    } catch (error) {
      return (error as Error).message;
    }
  }, file);

test("applyTheme puts a theme file on the page, and its dials and colors reach the components", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await open(
    page,
    [CSS.all],
    `<div data-theme="brand" id="region"><button class="btn btn-primary" id="button">Save</button></div>`,
  );
  const look = () =>
    page.locator("#button").evaluate((button) => {
      const style = getComputedStyle(button);
      return { radius: style.borderTopLeftRadius, background: style.backgroundColor, border: style.borderTopWidth };
    });
  const before = await look();
  expect(
    await apply(page, { name: "brand", light: { primary: "oklch(53.13% 0.20153 5.62)" }, radius: { control: "0" } }),
  ).toBe("applied");
  const after = await look();
  expect(after.radius).toBe("0px");
  expect(after.background).not.toBe(before.background);
  // The same name again takes the place of the first.
  expect(
    await apply(page, {
      name: "brand",
      light: { primary: "oklch(48.046% 0.18931 261.92)" },
      radius: { control: "1rem" },
    }),
  ).toBe("applied");
  expect(await page.locator("style[data-abgin-theme]").count()).toBe(1);
  expect((await look()).radius).toBe("16px");
  // A wrong file changes nothing and says why.
  expect(await apply(page, { name: "brand", extends: "light", depth: 9 })).toMatch(/depth: 9 is out of range/);
  expect((await look()).radius).toBe("16px");
  // On a dark device the name follows it.
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await page.locator("#region").evaluate((region) => getComputedStyle(region).colorScheme)).toBe("dark");
});
