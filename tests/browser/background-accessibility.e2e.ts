import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function openStandaloneScene(page: Page): Promise<void> {
  await page.route("**/background-css-only.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en" data-theme="light">
        <head><title>Background in standalone CSS</title>
          <link rel="stylesheet" href="/packages/abgin/dist/css/standard.css">
          <link rel="stylesheet" href="/packages/abgin/dist/css/background.css">
        </head>
        <body>
          <main class="background" style="--ab-background-color: rgb(235 243 239)">
            <img class="background-media" data-backdrop-source src="/apps/playground/dist/background-assets/wide.svg" alt="">
            <div class="background-content">
              <h1>Workshop</h1><button class="btn" type="button">Continue</button>
            </div>
          </main>
        </body>
      </html>`,
    }),
  );
  await page.goto("/background-css-only.html");
}

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("a standalone Background scene keeps native rendering and focus", async ({ page }) => {
    const image = page.waitForResponse((response) => response.url().endsWith("/wide.svg") && response.ok());
    await openStandaloneScene(page);
    await image;
    await expect(page.getByRole("main")).toHaveCSS("background-color", "rgb(235, 243, 239)");
    await expect(page.locator("img.background-media")).toHaveCSS("object-fit", "cover");
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Continue" })).toBeFocused();
  });
});

test("a Standard Background has no script, GPU context, DOM observer, or animation work", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname);
  });
  await page.addInitScript(() => {
    const calls: string[] = [];
    Reflect.set(window, "backgroundWork", calls);
    for (const observer of ["MutationObserver", "ResizeObserver", "IntersectionObserver"] as const) {
      Reflect.set(
        window,
        observer,
        new Proxy(window[observer], {
          construct(target, args) {
            calls.push(observer);
            return Reflect.construct(target, args) as object;
          },
        }),
      );
    }
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      calls.push("requestAnimationFrame");
      return frame(callback);
    };
    const getContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")
      ?.value as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, receiver, args: unknown[]) {
        if (typeof args[0] === "string" && /^webgl/.test(args[0])) {
          calls.push("WebGL");
          return null;
        }
        return Reflect.apply(target, receiver, args) as ReturnType<typeof getContext>;
      },
    });
  });
  await openStandaloneScene(page);
  expect(scripts).toEqual([]);
  // Read this before locator assertions install Playwright's DOM observers.
  expect(await page.evaluate(() => Reflect.get(window, "backgroundWork") as string[])).toEqual([]);
  await expect(page.locator("img.background-media")).toHaveJSProperty("naturalWidth", 480);
  await expect(page.locator("canvas, [data-abgin-layer]")).toHaveCount(0);
});

for (const appearance of ["standard", "glass"]) {
  test(`Background examples retain accessible controls in ${appearance}`, async ({ page }) => {
    await page.goto("/apps/playground/dist/background.html");
    // Set the appearance without a native select interaction, which can crash headless Firefox during axe.
    await page.locator("html").evaluate((root, value) => {
      root.setAttribute("data-appearance", value);
    }, appearance);
    await expect(page.locator("html")).toHaveAttribute("data-appearance", appearance);
    await expect(page.getByRole("img")).toHaveCount(0);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  });
}
