// The theme builder (examples/documentation/theme-builder.html). A theme made there reaches both previews, passes the
// automated contrast checks in Standard and Glass with the hardest colors people pick, and the code it shows is what
// @abgin/css/theme writes for the same choices. The global setup builds it against the packages in this repository.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import tokens from "../../packages/css/dist/tokens.json" with { type: "json" };
import { createTheme, themeCss, toOklch, type ThemeChoices, type TokenData } from "../../packages/css/src/theme.ts";
import { pageErrors } from "./helpers.ts";

const PAGE = "/tests/browser/.generated/theme-builder.html";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const data = tokens as unknown as TokenData;
/** A hex color as the oklch() the builder keeps: a theme takes no other form. */
const oklch = (hex: string): string => toOklch(hex) ?? hex;

async function open(page: Page, query = ""): Promise<string[]> {
  const errors = pageErrors(page);
  await page.goto(`${PAGE}${query}`);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  return errors;
}
const pane = (page: Page, theme: "light" | "dark") => page.locator(`.pane[data-theme="${theme}"]`);
/** A value without leading zeros, as the minified stylesheets write it (".19", not "0.19"). */
const short = (value: string | undefined): string => (value ?? "").replace(/(^|[^\d])0\./g, "$1.");
const token = async (page: Page, selector: string, name: string): Promise<string> =>
  short(
    await page.locator(selector).evaluate((element, n) => getComputedStyle(element).getPropertyValue(n).trim(), name),
  );
/** Picks the segment that holds the input with this name and value, as the playground test does. */
const press = (page: Page, name: string, value: string) =>
  page.locator(`input[name="${name}"][value="${value}"]`).evaluate((input: HTMLInputElement) => {
    input.click();
  });

async function violations(page: Page, include: string): Promise<string[]> {
  const result = await new AxeBuilder({ page }).include(include).withTags(TAGS).analyze();
  return result.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test("a color you type reaches both previews, and every contrast check passes", async ({ page }) => {
  const errors = await open(page);
  // A hex people paste counts, as the same color in oklch().
  await page.locator("#primary").fill("#ff9500");
  const theme = createTheme({ primary: oklch("#ff9500") }, data);
  await expect
    .poll(() => token(page, '.pane[data-theme="light"]', "--ab-color-primary"))
    .toBe(short(theme.light.tokens["--ab-color-primary"]));
  expect(await token(page, '.pane[data-theme="dark"]', "--ab-color-primary")).toBe(
    short(theme.dark.tokens["--ab-color-primary"]),
  );
  await expect(page.locator("#summary")).toHaveText(/^All \d+ contrast checks pass, in light and in dark\.$/);
  expect(new URL(page.url()).searchParams.get("primary")).toBe(oklch("#ff9500"));
  // The well next to the field shows the color too, and Built-in brings the built-in one back.
  await expect(page.locator("#primary-picker")).toHaveValue("#ff9500");
  await page.locator('[data-role="primary"] [data-reset]').click();
  await expect(page.locator("#primary")).toHaveValue("");
  await expect(page.locator("#primary")).toBeFocused();
  expect(await token(page, '.pane[data-theme="light"]', "--ab-color-primary")).toBe(
    short(data.themes.light.tokens["--ab-color-primary"]),
  );
  expect(errors).toEqual([]);
});

// The roadmap's bar for the builder: a theme made there passes the contrast checks everywhere.
for (const look of ["standard", "glass"] as const) {
  for (const primary of ["#ffd60a", "#ffffff", "#001f5b", "#ff0000"]) {
    test(`${look}: the kit passes the accessibility checks with ${primary}`, async ({ page }) => {
      const grays = primary === "#001f5b" ? "brand" : "warm";
      const errors = await open(
        page,
        `?primary=${encodeURIComponent(primary)}&secondary=%2334c759&grays=${grays}${look === "glass" ? "&look=glass" : ""}`,
      );
      await expect(pane(page, "light")).toHaveAttribute("data-style", look);
      for (const theme of ["light", "dark"] as const)
        expect(await violations(page, `.pane[data-theme="${theme}"]`), `${look} ${theme}`).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}

test("the page itself passes the accessibility checks, in light and in dark", async ({ page }) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, "?primary=%23af52de");
    await page.locator("#checks summary").click();
    expect(await violations(page, "main"), scheme).toEqual([]);
  }
});

test("a color it can't read marks the field and keeps the last theme", async ({ page }) => {
  await open(page, "?primary=%2334c759");
  const before = await token(page, '.pane[data-theme="light"]', "--ab-color-primary");
  await page.locator("#accent").fill("tomato");
  await expect(page.locator("#accent")).toHaveAttribute("aria-invalid", "true");
  expect(await token(page, '.pane[data-theme="light"]', "--ab-color-primary")).toBe(before);
  await page.locator("#accent").fill("oklch(70% 0.2 30)");
  await expect(page.locator("#accent")).toHaveAttribute("aria-invalid", "false");
});

test("corners, density, glass, and motion change the tokens of the whole page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page);
  await page.locator("#roundness").fill("2");
  await expect(page.locator("#roundness-value")).toHaveText("200%");
  await press(page, "density", "compact");
  await press(page, "glass", "frosted");
  await press(page, "motion", "quick");
  const root = (name: string) => token(page, "html", name);
  // The two dials (D-113) scale the radii and move control sizes everywhere at once.
  await expect.poll(() => root("--ab-roundness")).toBe("2");
  expect(await root("--ab-density")).toBe("-1");
  expect(await root("--ab-material-opacity")).toBe(short(data.material["presets.frosted.opacity"]));
  expect(await root("--ab-motion-scale")).toBe(".8");
  await expect(page).toHaveURL(/\?roundness=2&density=compact&glass=frosted&motion=quick$/);
  // Reduced motion still turns motion off.
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await root("--ab-motion-scale")).toBe("0");
  // Start over goes back to the built-in theme and a clean address.
  await page.locator("#start-over").click();
  await expect.poll(() => root("--ab-roundness")).toBe("");
  expect(await root("--ab-density")).toBe("");
  await expect(page).toHaveURL(/theme-builder\.html$/);
});

test("the code is what @abgin/css/theme writes for the same choices, as CSS or as JavaScript", async ({ page }) => {
  const choices: ThemeChoices = { primary: oklch("#0a84ff"), grays: "neutral", density: "roomy" };
  await open(page, "?primary=%230a84ff&grays=neutral&density=roomy");
  const code = page.locator("#theme-code");
  await expect(code).toHaveText(themeCss(createTheme(choices, data)), { useInnerText: true });
  await press(page, "use", "named");
  await page.locator("#theme-name").fill("ocean");
  await expect(page.locator("#name-hint")).toContainText('data-theme="ocean-dark"');
  await expect(code).toHaveText(themeCss(createTheme(choices, data), { name: "ocean" }), { useInnerText: true });
  await press(page, "format", "js");
  await expect(code).toContainText(`primary: "${oklch("#0a84ff")}"`);
  await expect(code).toContainText('const css = themeCss(theme, { name: "ocean" });');
});

test("Copy puts the theme on the clipboard", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard.");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "?primary=%23ff2d55");
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.locator("#copied")).toHaveText("Copied.");
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(
    themeCss(createTheme({ primary: oklch("#ff2d55") }, data)),
  );
});
