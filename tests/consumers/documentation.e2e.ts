import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { GLASS_RULES, problems, requests, shot, STATIC, styled } from "./helpers.ts";

const ROUTE = `${STATIC}/documentation`;
const STANDALONE = `${ROUTE}/standalone/index.html`;
const OPTICAL = /\/(?:chunks\/)?(?:engine|webgl-backend|glass|motion)[.-].*\.js$/;
const SNIPPET = 'import { configure } from "@abgin/core/config";\n\nconfigure({ theme: "dark" });';

for (const variant of ["selective", "standalone", "tailwind"] as const) {
  test(`the packed ${variant} documentation composition uses its public assets and behaviors`, async ({
    page,
  }, info) => {
    const errors = problems(page);
    const loaded = requests(page);
    const styles: string[] = [];
    const assets: string[] = [];
    page.on("request", (request) => {
      assets.push(new URL(request.url()).pathname);
    });
    page.on("response", (response) => {
      if (response.request().resourceType() === "stylesheet") styles.push(response.url());
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText(text: string): Promise<void> {
            document.documentElement.dataset["copied"] = text;
            return Promise.resolve();
          },
        },
      });
    });
    await page.goto(variant === "standalone" ? STANDALONE : `${ROUTE}/dist/${variant}/index.html`);
    await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
    const initialAssets = [...assets];
    const navigation = page.getByRole("navigation", { name: "Documentation" });
    const current = navigation.getByRole("link", { name: "Themes" });
    await expect(current).toHaveAttribute("aria-current", "page");
    await navigation.locator("summary").focus();
    await page.keyboard.press("Space");
    await expect(current).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(current).toBeVisible();
    await expect(page.getByRole("table", { name: "Configuration settings" })).toBeVisible();
    await expect(page.locator("kbd")).toHaveCSS("font-family", /monospace/);
    await expect(page.locator(".prose a").first()).toHaveCSS("text-decoration-line", "underline");
    await expect(page.locator(".background-media")).toBeVisible();
    expect(
      await page.locator(".background-media").evaluate((image) => (image as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);
    await styled(page, "#dark-theme");
    await expect(page.locator(".tabs-indicator")).toHaveCount(1);
    if (variant === "tailwind") {
      await expect(page.locator("#dark-theme")).toHaveCSS("padding-inline-start", "32px");
    }

    await page.locator("#dark-theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.evaluate((isStandalone) => {
      document.documentElement.dir = "rtl";
      if (isStandalone) document.documentElement.dataset["design"] = "glass";
    }, variant === "standalone");
    if (variant === "standalone")
      await expect(page.locator(".background .card")).toHaveCSS("backdrop-filter", /blur\(/);
    await page.setViewportSize({ width: 375, height: 800 });
    expect(await page.locator("html").evaluate((root) => root.scrollWidth)).toBeLessThanOrEqual(375);
    const preview = page.getByRole("tab", { name: "Preview" });
    await preview.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByRole("tab", { name: "Code" })).toBeFocused();
    await expect(page.getByRole("tabpanel", { name: "Code" })).toBeVisible();
    const source = page.getByRole("region", { name: "Set the theme TypeScript" });
    await expect(source).toHaveCSS("direction", "ltr");
    await expect(source).toHaveCSS("overflow-x", "auto");
    expect(await page.locator("#theme-source").textContent()).toBe(SNIPPET);
    if (variant === "standalone") {
      await expect(page.getByRole("button", { name: "Copy example" })).toHaveCount(0);
      expect(loaded).toContain("/documentation/node_modules/@abgin/abgin/dist/abgin.js");
      for (const file of ["abgin.css", "components/code.css", "components/kbd.css", "prose.css", "background.css"])
        expect(loaded).toContain(`/documentation/node_modules/@abgin/abgin/dist/css/${file}`);
    } else {
      await page.getByRole("button", { name: "Copy example" }).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("status")).toHaveText("Copied.");
      expect(await page.locator("html").getAttribute("data-copied")).toBe(SNIPPET);
      const css = (await Promise.all(styles.map(async (url) => (await page.request.get(url)).text()))).join("\n");
      for (const selector of [".code-inline", ".code-block", ".kbd", ".prose", ".background"])
        expect(css).toContain(selector);
      if (variant === "selective") {
        const order = [...css.matchAll(/(?:@layer |,\s*)abgin\.(reset|tokens|base|components)/g)].map(
          (match) => match[1],
        );
        expect([...new Set(order)].slice(0, 4)).toEqual(["reset", "tokens", "base", "components"]);
      }
      expect(css).not.toMatch(GLASS_RULES);
      expect(css).not.toMatch(/\.modal-box|\.toast-success/);
    }
    await expect(page.locator("canvas[data-abgin-layer]")).toHaveCount(0);
    expect(loaded.filter((path) => OPTICAL.test(path))).toEqual([]);
    expect(errors).toEqual([]);
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    await shot(page, info.project.name, `documentation-${variant}-dark-rtl`);
    await info.attach("documentation-assets", {
      body: JSON.stringify({
        variant,
        initialAssets,
        subsequentAssets: assets.slice(initialAssets.length),
        styles,
        auditViolations: audit.violations.length,
      }),
      contentType: "application/json",
    });
  });
}

test("the packed standalone documentation loads optical chunks on explicit demand", async ({ page }, info) => {
  const errors = problems(page);
  const loaded = requests(page);
  await page.goto(`${STANDALONE}?optical`);
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
  await expect(page.locator(".background .card canvas[data-abgin-layer]").first()).toBeVisible();
  const chunks = loaded.filter((path) => OPTICAL.test(path));
  for (const name of ["glass", "engine", "webgl-backend"])
    expect(
      chunks.some((path) => path.startsWith(`/documentation/node_modules/@abgin/abgin/dist/chunks/${name}-`)),
      name,
    ).toBe(true);
  expect(errors).toEqual([]);
  await shot(page, info.project.name, "documentation-standalone-optical");
  await info.attach("documentation-assets", {
    body: JSON.stringify({ loaded, optical: chunks }),
    contentType: "application/json",
  });
});
