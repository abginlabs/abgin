// The Phase 02 reference page (apps/playground, built by `pnpm run test:browser`): no GPU API is touched and
// no glass or experiment module is requested; the root controls change theme, direction, and appearance; the
// CSS-only page works with JavaScript disabled.

import { expect, test } from "@playwright/test";

const PAGE = "/apps/playground/dist/index.html";
const CSS_ONLY = "/apps/playground/dist/css-only.html";

test("reference page loads no GPU, glass, or experiment code", async ({ page }) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    (window as unknown as { gpuCalls: string[] }).gpuCalls = calls;
    const proto = HTMLCanvasElement.prototype;
    type GetContext = (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    const getContext = Object.getOwnPropertyDescriptor(proto, "getContext")?.value as GetContext;
    proto.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      calls.push(`canvas:${typeof args[0] === "string" ? args[0] : "?"}`);
      return getContext.apply(this, args);
    } as typeof proto.getContext;
    const gpu = (navigator as { gpu?: { requestAdapter: (...a: unknown[]) => unknown } }).gpu;
    if (gpu) {
      const request = gpu.requestAdapter.bind(gpu);
      gpu.requestAdapter = (...a: unknown[]) => {
        calls.push("webgpu:requestAdapter");
        return request(...a);
      };
    }
  });
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await page.goto(PAGE);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  await page.getByLabel("glass (CSS lite)").check();
  await page.getByLabel("dark").check();
  expect(await page.evaluate(() => (window as unknown as { gpuCalls: string[] }).gpuCalls)).toEqual([]);
  expect(requests.filter((p) => /glass|experiments|webgl|webgpu|\.wgsl|\.glsl/i.test(p))).toEqual([]);
  // Only the page's own chunks: its entry and the configuration chunk it shares with the other pages.
  expect(requests.filter((p) => p.endsWith(".js") && !/\/assets\/(index|config)-[\w-]+\.js$/.test(p))).toEqual([]);
});

test("root controls change theme, direction, and appearance through configure()", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(PAGE);
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const root = page.locator("html");
  const primary = page.locator('[data-sample="root"] .btn-primary');

  await page.getByLabel("dark").check();
  await expect(root).toHaveAttribute("data-theme", "dark");
  expect(await root.evaluate((el) => getComputedStyle(el).colorScheme)).toBe("dark");
  await expect(page.locator("#resolved")).toContainText(/root\s+appearance=standard theme=dark scheme=dark/);
  await expect(page.locator("#resolved")).toContainText(/light-in-dark\s+appearance=standard theme=light scheme=light/);

  await page.getByLabel("rtl").check();
  await expect(root).toHaveAttribute("dir", "rtl");
  expect(await primary.evaluate((el) => getComputedStyle(el).direction)).toBe("rtl");

  expect(await primary.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("none");
  await page.getByLabel("glass (CSS lite)").check();
  await expect(root).toHaveAttribute("data-appearance", "glass");
  expect(await primary.evaluate((el) => getComputedStyle(el).backdropFilter)).toMatch(/blur\(/);
  await expect(page.locator("#resolved")).toContainText(/standard-in-glass\s+appearance=standard/);
});

test.describe("CSS-only page", () => {
  test.use({ javaScriptEnabled: false });

  test("works without JavaScript: themes, nested auto, and RTL", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    const scripts: string[] = [];
    page.on("request", (r) => {
      if (r.resourceType() === "script") scripts.push(r.url());
    });
    await page.goto(CSS_ONLY);
    const read = (sample: string) =>
      page.locator(`[data-sample="${sample}"]`).evaluate((el) => {
        const style = getComputedStyle(el);
        const button = el.querySelector(".btn-primary");
        return {
          scheme: style.colorScheme,
          direction: style.direction,
          buttonBackdrop: button ? getComputedStyle(button).backdropFilter : null,
          buttonOpaque: button ? !/\/\s*0?\.\d+\)|rgba\(/.test(getComputedStyle(button).backgroundColor) : null,
        };
      });
    expect(await read("root")).toMatchObject({
      scheme: "light",
      direction: "ltr",
      buttonBackdrop: "none",
      buttonOpaque: true,
    });
    expect(await read("dark")).toMatchObject({ scheme: "dark" });
    expect(await read("auto-in-dark")).toMatchObject({ scheme: "light" });
    expect(await read("rtl")).toMatchObject({ direction: "rtl" });
    expect(scripts).toEqual([]);
  });
});
