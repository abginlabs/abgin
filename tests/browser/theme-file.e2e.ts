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

test("a theme put on the page keeps its dark colors where a build lowered light-dark() for older browsers", async ({
  page,
}) => {
  // Vite, with its default build target, has Lightning CSS turn light-dark(a, b) into helper variables that are set
  // only where the CSS it saw sets color-scheme. A theme applied while the page runs was never seen by it.
  const { transform, browserslistToTargets } = await import("lightningcss");
  const { readFileSync } = await import("node:fs");
  const targets = browserslistToTargets(["chrome 111", "edge 111", "firefox 114", "safari 16.4", "ios_saf 16.4"]);
  const sheets = ["packages/css/dist/standard.css", "packages/styles/dist/neumorphism.css"];
  const lower = (path: string): string => {
    const code = transform({ filename: path, code: readFileSync(path), targets, minify: true }).code.toString();
    expect(code, `${path} is lowered`).toContain("--lightningcss-dark");
    return code;
  };
  const body = `<div data-theme="brand-dark" id="plain"><div class="card" id="plain-card">A</div></div>
    <div data-theme="brand-dark" data-style="neumorphism" id="soft"><div class="card" id="soft-card">B</div></div>
    <div data-theme="brand-light"><div class="card" id="light-card">C</div></div>`;
  const read = () =>
    page.evaluate(() =>
      ["plain-card", "soft-card", "light-card"].map((id) => {
        const style = getComputedStyle(document.getElementById(id) as HTMLElement);
        return `${style.colorScheme} ${style.backgroundColor} ${style.color} ${style.boxShadow}`;
      }),
    );
  const brand = { name: "brand", light: { primary: "oklch(53% 0.2 300)" }, dark: { primary: "oklch(75% 0.15 300)" } };
  const looks: string[][] = [];
  for (const css of [sheets.map((path) => readFileSync(path, "utf8")), sheets.map(lower)]) {
    await open(page, [], body);
    for (const content of css) await page.addStyleTag({ content });
    expect(await apply(page, brand)).toBe("applied");
    looks.push(await read());
  }
  const [asShipped, lowered] = looks;
  expect(asShipped?.[0]).toMatch(/^dark /);
  expect(lowered).toEqual(asShipped);
});
