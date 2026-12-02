import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const FIXTURE = "/tests/browser/fixtures/strict-csp.html";
const ASSETS = new Map([
  ["/tests/browser/fixtures/strict-csp.css", ["stylesheet"]],
  ["/tests/browser/fixtures/strict-csp.js", ["script"]],
  // Chromium reports the fixture favicon as "other"; the same file is also the optical backdrop.
  ["/tests/browser/fixtures/media/red.svg", ["image", "other"]],
  ["/packages/abgin/dist/css/abgin.css", ["stylesheet"]],
  ["/packages/abgin/dist/abgin.js", ["script"]],
]);

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
];

for (const mode of ["standard", "lite", "balanced"]) {
  test(`strict CSP, no unexpected requests and text-only notifications (${mode})`, async ({
    page,
    baseURL,
    browserName,
  }) => {
    const origin = new URL(baseURL!).origin;
    const trustedTypes = browserName === "chromium";
    const unexpected: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const type = request.resourceType();
      if (url.origin === origin && url.pathname === FIXTURE && type === "document") {
        const policy = trustedTypes ? [...CSP, "require-trusted-types-for 'script'", "trusted-types 'none'"] : CSP;
        await route.fulfill({
          path: fileURLToPath(new URL("./fixtures/strict-csp.html", import.meta.url)),
          contentType: "text/html; charset=utf-8",
          headers: { "content-security-policy": policy.join("; ") },
        });
      } else if (
        url.origin === origin &&
        (ASSETS.get(url.pathname)?.includes(type) ||
          (type === "script" && /^\/packages\/abgin\/dist\/chunks\/[\w-]+\.js$/.test(url.pathname)))
      ) {
        await route.continue();
      } else {
        unexpected.push(`${type} ${url.href}`);
        await route.abort();
      }
    });

    await page.goto(`${FIXTURE}?mode=${mode}`);
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-ready", "true");
    if (trustedTypes) expect(await page.evaluate(() => "trustedTypes" in window)).toBe(true);

    const layer = page.locator("#surface > canvas[data-abgin-layer]");
    if (mode === "balanced") await expect(layer).toBeVisible();
    else await expect(layer).toHaveCount(0);

    await page.getByRole("button", { name: "Actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Open project" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem", { name: "Open project" })).toBeHidden();

    await page.getByRole("button", { name: "Show message" }).click();
    const toast = page.locator(".toast");
    await expect(toast).toContainText("<strong>Message as text</strong>");
    await expect(toast.locator("strong")).toHaveCount(0);
    await page.getByRole("button", { name: "Stop Abgin" }).click();
    await expect(root).toHaveAttribute("data-stopped", "true");
    await expect(layer).toHaveCount(0);
    await expect(toast).toHaveCount(0);
    await expect(root).toHaveAttribute("data-errors", "[]");
    expect(errors).toEqual([]);
    expect(unexpected).toEqual([]);
  });
}
