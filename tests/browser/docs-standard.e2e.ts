import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const route = "/apps/playground/dist/docs-standard.html";
const sourceText = [
  '@import "@abgin/css/layers.css";',
  '@import "@abgin/css/tokens.css";',
  '@import "@abgin/css/base.css";',
  '@import "@abgin/css/components/menu.css"; /* Includes native disclosure styles. */',
].join("\n");

async function expectNoPageOverflow(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.locator("html").evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

async function expectKeyboardScroll(page: Page, region: Locator, key: "ArrowLeft" | "ArrowRight"): Promise<void> {
  await expect(region).toBeFocused();
  await expect(region).toHaveCSS("outline-style", "solid");
  const start = await region.evaluate((element) => element.scrollLeft);
  await page.keyboard.press(key);
  await expect
    .poll(() => region.evaluate((element, initial) => Math.abs(element.scrollLeft - initial), start))
    .toBeGreaterThan(0);
}

test.describe("documentation with JavaScript disabled", () => {
  test.use({ javaScriptEnabled: false });

  test("selective CSS supports native navigation, nested disclosures, and reading", async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    const requested: { path: string; type: string; origin: string }[] = [];
    page.on("request", (request) => {
      const { pathname, origin } = new URL(request.url());
      requested.push({ path: pathname, type: request.resourceType(), origin });
    });
    const sheetResponse = page.waitForResponse((response) => response.request().resourceType() === "stylesheet");
    const documentResponse = await page.goto(route);
    expect(documentResponse?.ok()).toBe(true);
    const html = await documentResponse!.text();
    const sheet = await sheetResponse;
    const css = await sheet.text();
    expect(html).not.toMatch(/<script\b|rel=["']modulepreload["']/i);
    const layers = [...css.matchAll(/@layer\s+([^;{}]+)[;{]/g)].flatMap(
      ([, names]) => names?.split(",").map((name) => name.trim()) ?? [],
    );
    expect([...new Set(layers)]).toEqual([
      "abgin.reset",
      "abgin.tokens",
      "abgin.base",
      "abgin.components",
      "abgin.design",
      "abgin.utilities",
    ]);
    for (const selector of [".code-block", ".kbd-group", ".menu-item", ".table-scroll", ".prose", ".background"]) {
      expect(css).toContain(selector);
    }
    expect(css).not.toMatch(/--ab-optics-|\.(?:drawer|tabs-list|tooltip)\b/);
    // The only blur in the stylesheet is a read of a surface's blur slot, with nothing to fall back to.
    for (const [declaration] of css.matchAll(/backdrop-filter:[^;}]*/g))
      expect(declaration).toMatch(/^backdrop-filter:\s*var\(--ab-surface-[a-z]+-backdrop,\s*\)$/);
    // No glass: nothing on the page blurs what is behind it. A card reads the blur slot of the Look Contract, which is
    // empty in Standard, so the property is in the stylesheet; what it draws is checked, on every element.
    const blurred = await page.evaluate(() =>
      [...document.querySelectorAll("*")]
        .filter((el) => getComputedStyle(el).backdropFilter !== "none")
        .map((el) => `${el.localName}.${el.className}: ${getComputedStyle(el).backdropFilter}`),
    );
    expect(blurred).toEqual([]);
    expect(requested.map(({ type }) => type)).toEqual(["document", "stylesheet"]);
    expect(requested.every(({ origin }) => origin === new URL(page.url()).origin)).toBe(true);
    await expect(page.locator("canvas, [data-abgin-layer], button")).toHaveCount(0);
    info.annotations.push({
      type: "standard-documentation-assets",
      description: JSON.stringify({
        requests: requested,
        htmlBytes: Buffer.byteLength(html),
        cssBytes: Buffer.byteLength(css),
        javaScriptEnabled: false,
      }),
    });

    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveText("Use Abgin with selective CSS");
    await expect(page.getByRole("navigation", { name: "On this page" })).toBeVisible();
    const navigation = page.getByRole("navigation", { name: "Documentation", exact: true });
    const current = navigation.getByRole("link", { name: "Selective CSS" });
    const guides = navigation.locator("summary").filter({ hasText: "Guides" });
    await expect(current).toHaveAttribute("aria-current", "page");
    await expect(navigation.getByRole("link", { name: "Static card" })).toHaveCount(0);

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Abgin playground" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Enhanced documentation example" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(current).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(guides).toBeFocused();
    await expect(guides).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(guides.locator("..")).toHaveAttribute("open", "");
    await page.keyboard.press("Tab");
    await expect(navigation.getByRole("link", { name: "Import order" })).toBeFocused();
    await page.keyboard.press("Tab");
    const examples = navigation.locator("summary").filter({ hasText: "Examples" });
    await expect(examples).toBeFocused();
    await page.keyboard.press("Space");
    await expect(examples.locator("..")).toHaveAttribute("open", "");
    await page.keyboard.press("Tab");
    await expect(navigation.getByRole("link", { name: "Static card" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#component-example$/);
    await expect(page.getByRole("heading", { name: "Build report" })).toBeInViewport();
    await expect(current).toHaveAttribute("aria-current", "page");
    await guides.focus();
    await page.keyboard.press("Space");
    await expect(guides.locator("..")).not.toHaveAttribute("open", "");
    await expect(navigation.getByRole("link", { name: "Static card" })).toHaveCount(0);

    const source = page.getByRole("region", { name: "Menu imports CSS" });
    expect(await source.locator("code").textContent()).toBe(sourceText);
    await expect(source).toHaveCSS("white-space", "pre");
    await expect(source).toHaveCSS("user-select", "auto");
    await expect(page.locator(".kbd-group").first()).toHaveCSS("direction", "ltr");
    await expect(page.locator(".kbd-group").first().locator("kbd")).toHaveText(["Ctrl", "C"]);
    await expectNoPageOverflow(page);
    await page.getByRole("link", { name: "Next: preview and copy examples" }).click();
    await expect(page).toHaveURL(/\/compositions\.html$/);
  });

  for (const [direction, width, theme] of [
    ["ltr", 320, "light"],
    ["rtl", 375, "dark"],
  ] as const) {
    test(`narrow ${direction.toUpperCase()} documentation keeps Code and the API table keyboard-scrollable`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(route);
      await page.locator("html").evaluate((element, dir) => {
        element.setAttribute("dir", dir);
      }, direction);
      await expect(page.locator("html")).toHaveCSS("color-scheme", theme);

      const source = page.getByRole("region", { name: "Menu imports CSS" });
      await expect(source).toHaveCSS("direction", "ltr");
      expect(await source.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
      await source.scrollIntoViewIfNeeded();
      await source.focus();
      await expectKeyboardScroll(page, source, "ArrowRight");

      const region = page.getByRole("region", { name: "Scrollable stylesheet options" });
      const table = region.getByRole("table", { name: "Stylesheet options" });
      await expect(table).toHaveCSS("direction", direction);
      await expect(table.getByRole("columnheader")).toHaveText(["Name", "Default or options", "Description"]);
      await expect(table.getByRole("rowheader").nth(1).locator("code")).toHaveCSS("direction", "ltr");
      expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
      await region.scrollIntoViewIfNeeded();
      await region.focus();
      await expectKeyboardScroll(page, region, direction === "rtl" ? "ArrowLeft" : "ArrowRight");
      await expectNoPageOverflow(page);
    });
  }
});

test("selective documentation passes axe in light LTR and dark RTL", async ({ page }) => {
  for (const [theme, direction, width] of [
    ["light", "ltr", 1280],
    ["dark", "rtl", 375],
  ] as const) {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(route);
    await page.locator("html").evaluate((element, dir) => {
      element.setAttribute("dir", dir);
    }, direction);
    await expect(page.locator("html")).toHaveCSS("color-scheme", theme);
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(result.violations).toEqual([]);
    await expectNoPageOverflow(page);
  }
});
