import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const guide = "/apps/playground/dist/docs-glass.html?software";
const layer = "canvas[data-abgin-layer]";

function opticalRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (/(?:docs-glass-optics|engine|webgl-backend|motion-scene)-[^/]+\.js$/.test(path)) requests.push(path);
  });
  return requests;
}

const inspect = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((node) => window.docsGlassOptics?.inspect(node) ?? null);

const stats = (page: Page) =>
  page.evaluate(() => {
    const values = window.docsGlassOptics?.stats();
    return {
      frames: values?.controller?.framesRequested,
      passes: values?.controller?.passes,
      renders: values?.backend?.renders,
      uploads: values?.backend?.uploads,
      contexts: values?.backend?.contexts,
      textures: values?.backend?.textures,
    };
  });

async function optIn(page: Page): Promise<void> {
  const button = page.getByRole("button", { name: "Use optical Glass" });
  await button.press("Enter");
  for (const id of ["guide-example", "neighbor-example"]) {
    await expect
      .poll(() => inspect(page, id))
      .toMatchObject({
        path: "layer",
        classification: { reason: "background-source" },
      });
    await expect(page.locator(`#${id} ${layer}`)).toBeVisible();
  }
  await expect(button).toBeFocused();
}

test("documentation backgrounds fall back and recover without disturbing the adjacent image", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const requests = opticalRequests(page);
  await page.goto(guide);
  const readPaths = page.getByRole("button", { name: "Read render paths" });
  const status = page.getByRole("status");
  await readPaths.click();
  await expect(status).toHaveText("The guide uses CSS Glass. Its neighbor uses CSS Glass.");
  await expect(page.locator(layer)).toHaveCount(0);
  expect(requests).toEqual([]);

  await optIn(page);
  expect(requests.some((path) => /webgl-backend-/.test(path))).toBe(true);
  await readPaths.click();
  await expect(status).toHaveText("The guide uses Optical Glass. Its neighbor uses Optical Glass.");
  if (info.project.name === "chromium") {
    await info.attach("optical-light-desktop", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
  }
  const control = page.locator("#guide-example");
  const peer = page.locator("#neighbor-example");
  const peerLayer = await peer.locator(layer).elementHandle();
  const peerInfo = await inspect(page, "neighbor-example");
  const initial = await inspect(page, "guide-example");
  expect(initial?.classification?.sourceId).not.toBe(peerInfo?.classification?.sourceId);
  const initialBox = await control.boundingBox();
  const initialResources = await stats(page);
  expect(initialResources).toMatchObject({ contexts: 1, textures: 2, uploads: 2 });
  const textureTrace = await page.evaluateHandle(() => {
    const prototype = WebGL2RenderingContext.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "deleteTexture")!;
    const remove = descriptor.value as WebGL2RenderingContext["deleteTexture"];
    const trace = {
      deletions: 0,
      stop() {
        Object.defineProperty(prototype, "deleteTexture", descriptor);
      },
    };
    prototype.deleteTexture = function (texture) {
      if (texture) trace.deletions++;
      remove.call(this, texture);
    };
    return trace;
  });
  const scene = page.locator("#image-guide");
  const paint = () =>
    scene.evaluate((node) => ({
      tint: getComputedStyle(node, "::before").backgroundColor,
      scrim: getComputedStyle(node, "::after").backgroundImage,
    }));
  const clearPaint = await paint();
  const checks = [];

  for (const name of ["Add tint", "Add scrim"]) {
    const option = page.getByRole("checkbox", { name });
    await option.check();
    const decorated = await paint();
    // The tint is written in oklch() (docs-glass-demo.css), and the browser gives it back so.
    if (name === "Add tint") expect(decorated.tint).toBe("oklch(0.35164 0.07944 260.85 / 0.45)");
    else expect(decorated.scrim).toContain("linear-gradient(");
    expect(await control.boundingBox()).toEqual(initialBox);
    await expect
      .poll(() => inspect(page, "guide-example"))
      .toMatchObject({
        path: "css",
        classification: { reason: "background-composition" },
        materialActive: true,
      });
    await expect(control.locator(layer)).toHaveCount(0);
    expect(await inspect(page, "neighbor-example")).toEqual(peerInfo);
    expect(await peer.locator(layer).evaluate((node, original) => node === original, peerLayer)).toBe(true);
    const fallback = await inspect(page, "guide-example");
    if (name === "Add scrim") {
      // Exercise recovery after the unused guide texture has really been evicted.
      await expect.poll(() => stats(page)).toMatchObject({ contexts: 1, textures: 1 });
    }
    await option.uncheck();
    expect(await paint()).toEqual(clearPaint);
    await expect.poll(() => inspect(page, "guide-example")).toEqual(initial);
    await expect(control.locator(layer)).toBeVisible();
    expect(await peer.locator(layer).evaluate((node, original) => node === original, peerLayer)).toBe(true);
    checks.push({ name, decorated, fallback, recovered: await inspect(page, "guide-example") });
  }

  await page.mouse.move(0, 0);
  const sampleIdle = async () => {
    const before = await stats(page);
    await page.evaluate(async () => {
      for (let frame = 0; frame < 12; frame++) await new Promise(requestAnimationFrame);
    });
    const after = await stats(page);
    return { before, after };
  };
  let idle = await sampleIdle();
  await expect
    .poll(async () => {
      idle = await sampleIdle();
      return {
        contexts: idle.after.contexts,
        textures: idle.after.textures,
        // Recovery can upload once per eviction if a composed design outlasts texture retention.
        uploadsBeyondEvictions: idle.after.uploads! - (await textureTrace.evaluate((trace) => trace.deletions)),
      };
    })
    .toEqual({ contexts: 1, textures: 2, uploadsBeyondEvictions: 2 });
  await expect
    .poll(async () => {
      idle = await sampleIdle();
      return JSON.stringify(idle.after) === JSON.stringify(idle.before);
    })
    .toBe(true);
  await textureTrace.evaluate((trace) => {
    trace.stop();
  });
  await textureTrace.dispose();

  const failure = page.getByRole("checkbox", { name: "Test image failure" });
  await failure.check();
  await expect
    .poll(() =>
      page.locator("#guide-image").evaluate((image: HTMLImageElement) => ({
        complete: image.complete,
        width: image.naturalWidth,
      })),
    )
    .toEqual({ complete: true, width: 0 });
  await expect.poll(() => inspect(page, "guide-example")).toMatchObject({ path: "css" });
  await expect(control.locator(layer)).toHaveCount(0);
  const failedImage = await inspect(page, "guide-example");
  await expect(control).toHaveAttribute("href", "./compositions.html#preview");
  await failure.uncheck();
  await expect
    .poll(() => inspect(page, "guide-example"))
    .toMatchObject({
      path: "layer",
      classification: { reason: "background-source" },
    });
  await expect(control.locator(layer)).toBeVisible();
  await expect(peer.locator(layer)).toBeVisible();

  const preference = page.getByRole("checkbox", { name: "Reduce transparency" });
  await preference.check();
  await expect(page.locator(layer)).toHaveCount(0);
  await expect(control).toHaveCSS("backdrop-filter", "none");
  await readPaths.click();
  await expect(status).toContainText("CSS fallback with reduced transparency");
  await preference.uncheck();
  await expect(control.locator(layer)).toBeVisible();
  await test.info().attach("optical paths and resources", {
    body: JSON.stringify({ requests, initial, peer: peerInfo, initialResources, checks, idle, failedImage }),
    contentType: "application/json",
  });
});

test("a native navigation group moves the optical scene with its source still aligned", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(guide);
  await optIn(page);
  const result = await page.evaluate(async (selector) => {
    const path = "/tests/browser/fixtures/glass-harness.js";
    const { expectedRegion, sameRegion } = (await import(path)) as typeof import("glass-harness");
    const image = document.querySelector<HTMLImageElement>("#guide-image")!;
    const control = document.querySelector<HTMLElement>("#guide-example")!;
    const details = document.querySelector<HTMLDetailsElement>("#image-guides")!;
    const sample = () => {
      const canvas = control.querySelector<HTMLCanvasElement>(selector);
      const visible = Boolean(canvas && canvas.style.visibility !== "hidden");
      const box = image.getBoundingClientRect();
      const scale = Math.max(box.width / image.naturalWidth, box.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      const drawBox = [(box.width - width) / 2, (box.height - height) / 2, width, height] as const;
      const expected = expectedRegion(image, control, drawBox, image.naturalWidth, image.naturalHeight);
      const actual = window.docsGlassOptics?.inspect(control)?.lastDrawnRegion ?? null;
      return { visible, aligned: sameRegion(actual, expected, 0.6), expected, actual };
    };
    let toggled = false;
    details.addEventListener("toggle", () => (toggled = true), { once: true });
    await new Promise(requestAnimationFrame);
    const before = sample();
    const top = control.getBoundingClientRect().top;
    details.open = true;
    // The open-attribute mutation runs before the native toggle task.
    await Promise.resolve();
    const checkpoint = { ...sample(), toggled, moved: control.getBoundingClientRect().top - top };
    const frames = [];
    for (let frame = 0; frame < 12; frame++) {
      await new Promise(requestAnimationFrame);
      await new Promise((resolve) => setTimeout(resolve));
      frames.push(sample());
    }
    return { before, checkpoint, frames };
  }, layer);
  await test.info().attach("native disclosure source coordinates", {
    body: JSON.stringify(result),
    contentType: "application/json",
  });
  expect(result.before).toMatchObject({ visible: true, aligned: true });
  expect(result.checkpoint.moved).toBeGreaterThan(30);
  expect(result.checkpoint.toggled).toBe(false);
  for (const sample of [result.checkpoint, ...result.frames]) {
    if (sample.visible) expect(sample.aligned).toBe(true);
  }
  expect(result.frames.at(-1)).toMatchObject({ visible: true, aligned: true });
  const details = page.locator("#image-guides");
  await expect(details.getByRole("link", { name: "Separate sources" })).toBeVisible();
  await details.locator("summary").press("Enter");
  await expect(details).not.toHaveAttribute("open");
  await expect(page.locator(`#guide-example ${layer}`)).toBeVisible();

  await page.setViewportSize({ width: 768, height: 680 });
  await page.evaluate(() => {
    document.documentElement.dataset["theme"] = "dark";
    document.documentElement.dir = "rtl";
  });
  await page.locator("#guide-example").scrollIntoViewIfNeeded();
  await expect
    .poll(() => inspect(page, "guide-example"))
    .toMatchObject({
      path: "layer",
      classification: { reason: "background-source" },
    });
  await expect(page.locator(`#guide-example ${layer}`)).toBeVisible();
});

test("a narrow RTL guide remains readable when WebGL is unavailable", async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => Object.defineProperty(window, "WebGL2RenderingContext", { value: undefined }));
  const requests = opticalRequests(page);
  await page.goto(guide);
  await page.evaluate(() => {
    document.documentElement.dataset["theme"] = "dark";
    document.documentElement.dir = "rtl";
  });
  await page.getByRole("button", { name: "Use optical Glass" }).click();
  await expect(page.getByRole("button", { name: "Use optical Glass" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Read render paths" }).click();
  await expect(page.getByRole("status")).toContainText("CSS Glass (WebGL unavailable)");
  await expect(page.locator(layer)).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toContain("docs-glass-optics-");
  await expect(page.getByRole("main")).toHaveCSS("direction", "rtl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await expect(
    page.getByRole("navigation", { name: "Documentation examples" }).getByRole("link", { name: "Glass backgrounds" }),
  ).toHaveAttribute("aria-current", "page");
  const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  await info.attach("optical fallback accessibility audit", {
    body: JSON.stringify({ violations: audit.violations, incomplete: audit.incomplete }, null, 2),
    contentType: "application/json",
  });
  expect(audit.violations).toEqual([]);
  if (info.project.name === "chromium") {
    await info.attach("css-fallback-dark-rtl-mobile", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
  }
});
