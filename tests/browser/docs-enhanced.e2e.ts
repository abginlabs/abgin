import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";

async function openReference(page: Page): Promise<void> {
  await page.goto("/apps/playground/dist/compositions.html");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "true");
}

test("the reference keeps preview styles and state in dark CSS Glass and exposes the source on copy failure", async ({
  page,
}, info) => {
  const errors = pageErrors(page);
  const requests = new Set<string>();
  page.on("request", (request) => requests.add(new URL(request.url()).pathname));
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText(text: string): Promise<void> {
          const root = document.documentElement;
          if ("denyCopy" in root.dataset)
            return Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
          root.dataset["writtenText"] = text;
          return Promise.resolve();
        },
      },
    });
  });
  await openReference(page);
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByLabel("Design").selectOption("glass");
  await page.getByLabel("Direction").selectOption("rtl");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("dir", "rtl");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveAttribute("data-style", "glass");

  const navigation = page.getByRole("navigation", { name: "Documentation examples" });
  await expect(navigation).toHaveCSS("backdrop-filter", /blur\(/);
  await expect(page.getByRole("link", { name: "Component reference" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator("kbd").first()).toHaveText("Tab");
  await expect(page.locator(".kbd-group")).toHaveCSS("direction", "ltr");

  // The colors move to the dark theme for a moment; the copy outside starts there. Compared once they arrived.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === "finished"));
  const differences = await page.locator("#preview > .prose-exclude").evaluate((preview) => {
    const comparison = preview.cloneNode(true) as HTMLElement;
    for (const element of comparison.querySelectorAll("[id]")) element.removeAttribute("id");
    preview.closest(".prose")!.after(comparison);
    const properties = ["font", "color", "padding-inline-start", "margin-block-start", "gap", "text-decoration-line"];
    const result = [".tabs", ".tab", ".card", "h3", "p", ".input", ".btn", ".menu-item"].flatMap((selector) => {
      const current = getComputedStyle(preview.querySelector(selector)!);
      const outside = getComputedStyle(comparison.querySelector(selector)!);
      return properties
        .filter((name) => current.getPropertyValue(name) !== outside.getPropertyValue(name))
        .map((name) => `${selector} ${name}`);
    });
    comparison.remove();
    return result;
  });
  expect(differences).toEqual([]);
  const reportName = page.getByRole("textbox", { name: "Report name" });
  const exampleValue = "Docs report 12 — تقرير";
  await reportName.fill(exampleValue);
  const copyName = page.getByRole("button", { name: "Copy report name" });
  await reportName.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "View fields" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(copyName).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tabpanel", { name: "Preview" }).getByRole("status")).toHaveText("Copied.");
  await expect(root).toHaveAttribute("data-written-text", exampleValue);

  const preview = page.getByRole("tab", { name: "Preview" });
  const code = page.getByRole("tab", { name: "Code" });
  await preview.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute("aria-selected", "true");
  const source = page.getByRole("region", { name: "Build report markup HTML" });
  await expect(source).toHaveCSS("direction", "ltr");
  const text = await source.locator("code").textContent();
  expect(text).toContain("\n    <h3");
  const copy = page.getByRole("button", { name: "Copy HTML example" });
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(root).toHaveAttribute("data-written-text", text!);

  await root.evaluate((html) => {
    html.dataset["denyCopy"] = "";
  });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tabpanel", { name: "Code" }).getByRole("status")).toHaveText(
    "Couldn't copy. Select the text and copy it manually.",
  );
  await expect(copy).toBeFocused();
  await expect(source).toBeVisible();
  await expect(source).toHaveCSS("user-select", "auto");
  expect(await source.locator("code").textContent()).toBe(text);
  await code.focus();
  await page.keyboard.press("ArrowRight");
  await expect(preview).toBeFocused();
  await expect(reportName).toHaveValue(exampleValue);

  await expect(page.locator("canvas, [data-abgin-layer]")).toHaveCount(0);
  expect(
    [...requests].filter((path) => /(?:\/packages\/glass\/|\/(?:engine|webgl-backend|motion-scene|glass)-)/.test(path)),
  ).toEqual([]);
  expect(errors).toEqual([]);
  await info.attach("css-glass-requests", { body: JSON.stringify([...requests]), contentType: "application/json" });
  if (info.project.name === "chromium") {
    const screenshot = info.outputPath("reference-dark-rtl.png");
    await page.screenshot({ path: screenshot, fullPage: true });
    await info.attach("reference-dark-rtl", { path: screenshot, contentType: "image/png" });
  }
});

test("the narrow reference uses a mirrored modal drawer and restores focus after dismissal", async ({ page }, info) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await openReference(page);
  const navigation = page.getByRole("navigation", { name: "Documentation examples" });
  const trigger = page.getByRole("button", { name: "Open navigation drawer" });
  await expect(navigation).toBeVisible();
  await expect(trigger).toBeHidden();

  await page.setViewportSize({ width: 375, height: 820 });
  await page.getByLabel("Direction").selectOption("rtl");
  await expect(navigation).toBeHidden();
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: "Documentation navigation" });
  const close = drawer.getByRole("button", { name: "Close navigation" });
  await expect(drawer).toBeVisible();
  await expect(close).toBeFocused();
  expect(await drawer.evaluate((element) => element.matches(":modal"))).toBe(true);
  await expect
    .poll(() => drawer.evaluate((element) => Math.abs(innerWidth - element.getBoundingClientRect().right)))
    .toBeLessThan(1);

  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  await info.attach("drawer-axe", {
    body: JSON.stringify({ violations: audit.violations, passed: audit.passes.map(({ id }) => id) }),
    contentType: "application/json",
  });
  expect(audit.violations).toEqual([]);
  if (info.project.name === "chromium") {
    const screenshot = info.outputPath("reference-drawer-375.png");
    await page.screenshot({ path: screenshot });
    await info.attach("reference-drawer-375", { path: screenshot, contentType: "image/png" });
  }
  await close.click();
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await page.locator("html").evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});
