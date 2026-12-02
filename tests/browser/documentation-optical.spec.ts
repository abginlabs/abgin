import { expect, test, type Page } from "@playwright/test";
import type { GlassController } from "@abgin/glass";

type InspectOptical = () => {
  mode: string;
  loader: string;
  surface?: ReturnType<GlassController["inspect"]>;
  source?: ReturnType<GlassController["sources"]>[number];
  stats?: ReturnType<GlassController["stats"]>;
};
const advanced = /\/(?:loader|surface[s]?|engine|optics|webgl(?:-backend)?|motion-scene)[.-][^/]*\.js$/;

function scriptsRequested(page: Page) {
  const paths: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith(".js")) paths.push(path);
  });
  return paths;
}

function read(page: Page) {
  return page.locator("#background").evaluate((scene) => {
    const inspection = (scene as HTMLElement & { inspectOptical?: InspectOptical }).inspectOptical?.();
    const surface = inspection?.surface;
    const source = inspection?.source;
    return {
      mode: inspection?.mode,
      loader: inspection?.loader,
      surface: surface && {
        path: surface.path,
        pathReason: surface.pathReason,
        classification: surface.classification,
        scroll: surface.scroll,
      },
      source: source && { state: source.state, width: source.width, height: source.height },
      stats: inspection?.stats,
      canvas: !!scene.querySelector("#navbar canvas[data-abgin-layer]"),
      imageReady: (scene.querySelector("img")?.naturalWidth ?? 0) > 0,
    };
  });
}

test("Standard and CSS Glass keep the local Background and request no optical modules", async ({ page }) => {
  const scripts = scriptsRequested(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/optical.html");
  const status = page.getByRole("status");
  const navbar = page.getByRole("navigation", { name: "Example navigation" });
  await expect(status).toHaveText("Standard");
  await expect
    .poll(() => read(page))
    .toMatchObject({ mode: "standard", loader: "inactive", imageReady: true, canvas: false });
  await expect(navbar).toHaveCSS("backdrop-filter", "none");
  const before = [...scripts];

  await page.getByRole("button", { name: "CSS Glass", exact: true }).click();
  await expect(status).toHaveText("CSS Glass");
  await expect(navbar).toHaveCSS("backdrop-filter", /blur\(/);
  await expect.poll(() => read(page)).toMatchObject({ mode: "glass", loader: "inactive", canvas: false });
  expect(scripts).toEqual(before);
  expect(scripts.filter((path) => advanced.test(path))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("the optical Navbar reacts to unsupported paint, a failed image, and reduced transparency", async ({
  page,
  browserName,
}, info) => {
  test.skip(browserName === "firefox", "Genuine WebGL proof uses Chromium's explicit SwiftShader backend.");
  const scripts = scriptsRequested(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: info.project.name === "msedge" ? "dark" : "light", reducedMotion: "reduce" });
  await page.goto("/optical.html?software");
  const status = page.getByRole("status");
  const expectLayer = () =>
    expect
      .poll(() => read(page), { timeout: 10000 })
      .toMatchObject({
        mode: "optical",
        loader: "running",
        canvas: true,
        imageReady: true,
        surface: { path: "layer", classification: { reason: "background-source" }, scroll: "together" },
        source: { state: "ready", width: 480, height: 240 },
        stats: { layers: 1, backend: { name: "webgl2", state: "ready" } },
      });

  await page.getByRole("button", { name: "Enable optical Glass" }).click();
  await expectLayer();
  await expect(status).toHaveText("Optical Glass · WebGL 2");
  const initial = await read(page);
  expect(scripts.some((path) => advanced.test(path))).toBe(true);
  expect(initial.stats?.backend.resources).toBeGreaterThan(0);
  await info.attach("optical-navbar", { body: await page.screenshot(), contentType: "image/png" });

  const scrim = page.getByRole("checkbox", { name: "Add a scrim" });
  await scrim.check();
  await expect
    .poll(() => read(page))
    .toMatchObject({
      canvas: false,
      surface: { path: "css", classification: { reason: "background-composition" } },
    });
  await expect(status).toHaveText("CSS Glass · additional paint over the image");
  await info.attach("optical-scrim-fallback", { body: await page.screenshot(), contentType: "image/png" });
  await scrim.uncheck();
  await expectLayer();
  await expect(status).toHaveText("Optical Glass · WebGL 2");

  const failure = page.getByRole("checkbox", { name: "Use an unavailable image" });
  await failure.check();
  await expect(status).toHaveText("CSS Glass · image unavailable");
  await expect.poll(() => read(page)).toMatchObject({ imageReady: false, canvas: false });
  await failure.uncheck();
  await expectLayer();

  const reduce = page.getByRole("checkbox", { name: "Reduce transparency" });
  await reduce.check();
  await expect(status).toHaveText("CSS Glass · reduced transparency");
  await expect.poll(() => read(page)).toMatchObject({ canvas: false });
  await expect(page.getByRole("navigation", { name: "Example navigation" })).toHaveCSS("backdrop-filter", "none");
  await reduce.uncheck();
  await expectLayer();
  const recovered = await read(page);

  await page.waitForTimeout(300);
  const settled = await read(page);
  await page.waitForTimeout(350);
  const idle = await read(page);
  expect(idle.stats?.passes).toBe(settled.stats?.passes);
  expect(idle.stats?.framesRequested).toBe(settled.stats?.framesRequested);
  await info.attach("optical-recovery", { body: await page.screenshot(), contentType: "image/png" });

  await page.getByRole("button", { name: "Standard", exact: true }).click();
  await expect(status).toHaveText("Standard");
  const stopped = await read(page);
  expect(stopped).toMatchObject({ mode: "standard", loader: "inactive", canvas: false });
  expect(stopped.stats).toBeUndefined();
  await info.attach("optical-public-inspections", {
    body: JSON.stringify({ initial, recovered, settled, idle, stopped, scripts }, null, 2),
    contentType: "application/json",
  });
});

test("unavailable WebGL preserves the real CSS Glass fallback", async ({ page }) => {
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");
    if (typeof descriptor?.value !== "function") throw new Error("Missing browser canvas context.");
    const getContext = descriptor.value as (
      this: HTMLCanvasElement,
      type: string,
      ...options: unknown[]
    ) => RenderingContext | null;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.startsWith("webgl")) return null;
        return getContext.call(this, type, ...args);
      },
    });
  });
  await page.goto("/optical.html?software");
  await page.getByRole("button", { name: "Enable optical Glass" }).click();
  await expect(page.getByRole("status")).toHaveText("CSS Glass · WebGL 2 unavailable");
  await expect(page.getByRole("navigation", { name: "Example navigation" })).toHaveCSS("backdrop-filter", /blur\(/);
  await expect
    .poll(() => read(page))
    .toMatchObject({
      mode: "optical",
      loader: "running",
      imageReady: true,
      canvas: false,
      surface: { path: "css", pathReason: "backend-failed" },
      stats: { layers: 0, backend: { state: "failed", resources: 0 } },
    });
});
