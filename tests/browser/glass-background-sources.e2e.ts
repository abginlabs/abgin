import { expect, test, type Page } from "@playwright/test";
import type { GlassController } from "@abgin/glass";
import { glassPage } from "./glass-helpers.ts";
import { CSS } from "./helpers.ts";

const ART = "/apps/playground/dist/background-assets";
const BACKGROUND = "/packages/css/dist/background.css";

declare global {
  interface Window {
    backgroundSourceController: GlassController;
  }
}

async function openScene(page: Page, media: string): Promise<void> {
  await glassPage(
    page,
    `<section class="background" data-appearance="glass" style="margin: 24px; width: 320px; min-height: 200px">
      ${media}
      <div class="background-content" style="padding: 64px">
        <button id="glass" class="btn" type="button">Continue</button>
      </div>
    </section>`,
    [CSS.all, BACKGROUND],
  );
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    window.backgroundSourceController = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
  });
}

async function currentSource(page: Page) {
  return page.evaluate(async () => {
    const h = await import("glass-harness");
    const controller = window.backgroundSourceController;
    const image = document.querySelector("img")!;
    const surface = document.getElementById("glass")!;
    const source = controller.sources()[0];
    return {
      complete: image.complete,
      visibleImage: image.naturalWidth > 0,
      layer: h.visibleLayerPixel(surface) !== null,
      path: controller.inspect(surface)?.path,
      state: source?.state,
      reason: source?.reason,
      id: source?.id,
      version: source?.version,
      width: source?.width,
      url: source?.url,
      count: controller.sources().length,
    };
  });
}

test("native picture reselection suspends old optical pixels and preserves one source identity", async ({ page }) => {
  await page.setViewportSize({ width: 560, height: 500 });
  let requestStarted!: () => void;
  const requested = new Promise<void>((resolve) => {
    requestStarted = resolve;
  });
  let finishRequest!: () => void;
  const responseAllowed = new Promise<void>((resolve) => {
    finishRequest = resolve;
  });
  await page.route("**/replacement.png", async (route) => {
    requestStarted();
    await responseAllowed;
    await route.fulfill({ path: "apps/playground/public/background-assets/wide.png" });
  });

  try {
    await openScene(
      page,
      `<picture class="background-media" data-backdrop-source>
        <source media="(min-width: 720px)" srcset="${ART}/replacement.png">
        <img data-backdrop-source src="${ART}/portrait.png" alt="">
      </picture>`,
    );
    await expect.poll(() => currentSource(page)).toMatchObject({ layer: true, path: "layer", width: 180, count: 1 });
    const original = await currentSource(page);
    await page.setViewportSize({ width: 610, height: 500 });
    await page.evaluate(async () => (await import("glass-harness")).frames(3));
    await expect.poll(() => currentSource(page)).toMatchObject({ version: original.version, layer: true });

    await page.setViewportSize({ width: 850, height: 500 });
    await requested;
    await expect
      .poll(() => currentSource(page))
      .toMatchObject({
        complete: false,
        layer: false,
        path: "css",
        state: "pending",
        id: original.id,
      });

    finishRequest();
    await expect
      .poll(() => currentSource(page))
      .toMatchObject({
        layer: true,
        state: "ready",
        id: original.id,
        width: 480,
        count: 1,
      });
    expect((await currentSource(page)).url).toContain("/replacement.png");

    await page.locator("source").evaluate((source, url) => {
      (source as HTMLSourceElement).srcset = url;
    }, `${ART}/failed.png`);
    await expect.poll(() => currentSource(page)).toMatchObject({ layer: false, state: "error", path: "css" });
    await page.locator("source").evaluate((source) => {
      source.remove();
    });
    await expect
      .poll(() => currentSource(page))
      .toMatchObject({
        layer: true,
        state: "ready",
        id: original.id,
        width: 180,
        count: 1,
      });
  } finally {
    finishRequest();
  }
});

test("a Background source honors the selected image's CORS response, including a redirect", async ({ page }) => {
  await openScene(page, `<img class="background-media" data-backdrop-source src="${ART}/wide.png" alt="">`);
  await expect.poll(() => currentSource(page)).toMatchObject({ layer: true, state: "ready" });
  const otherOrigin = new URL(page.url());
  otherOrigin.hostname = "localhost";
  const remoteImage = new URL(`${ART}/wide.png`, otherOrigin).href;
  const redirect = new URL(`${ART}/redirect.png`, page.url()).href;
  await page.route(redirect, (route) => route.fulfill({ status: 302, headers: { location: remoteImage } }));
  const image = page.locator("img");
  await image.evaluate((element, url) => {
    element.setAttribute("src", url);
  }, redirect);
  await expect
    .poll(() => currentSource(page))
    .toMatchObject({
      visibleImage: true,
      layer: false,
      state: "ineligible",
      reason: "cross-origin",
    });
  await image.evaluate((element, url) => {
    element.setAttribute("crossorigin", "anonymous");
    element.setAttribute("src", url);
  }, `${remoteImage}?cors`);
  await expect.poll(() => currentSource(page)).toMatchObject({ layer: true, state: "ready" });
  await image.evaluate((element, url) => {
    element.setAttribute("src", url);
  }, remoteImage);
  await expect.poll(() => currentSource(page)).toMatchObject({ layer: false, state: "error" });
});

test("opacity checks inspect all texels and close work that finishes after release", async ({ page }) => {
  await glassPage(
    page,
    `<section class="ab-background">
      <picture id="picture" class="ab-background-media" data-ab-backdrop-source>
        <img data-ab-backdrop-source src="${ART}/wide.png" alt="">
      </picture>
    </section>`,
  );
  const result = await page.evaluate(async (vector) => {
    const h = await import("glass-harness");
    const { createSourceRegistry } = await import("glass-internal/sources");
    const picture = document.getElementById("picture")!;
    const image = document.querySelector("img")!;
    const events: string[] = [];
    const registry = createSourceRegistry(
      document,
      {
        changed(_record, cause) {
          events.push(cause);
        },
        frame() {},
      },
      undefined,
      "ab-",
    );
    // Registering the inner declaration first must still produce the picture's source.
    const original = registry.register(image);
    const solePictureIdentity = original === registry.register(picture) && registry.all().length === 1;
    await h.waitFor(() => original.state === "ready");
    const originalBitmap = window.createImageBitmap.bind(window);
    const late = await createImageBitmap(image);
    let complete!: (bitmap: ImageBitmap) => void;
    const deferred = new Promise<ImageBitmap>((resolve) => {
      complete = resolve;
    });
    Reflect.set(window, "createImageBitmap", () => deferred);
    try {
      const pending = registry.imageOpacity(original);
      registry.unregister(picture, "undeclared");
      complete(late);
      await h.waitFor(() => late.width === 0);
      const staleNotPublished = !events.includes("image-opacity");
      Reflect.set(window, "createImageBitmap", originalBitmap);
      const replacement = registry.register(picture);
      await h.waitFor(() => replacement.state === "ready");
      await h.waitFor(() => registry.imageOpacity(replacement) === "opaque");

      const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
      const context = canvas.getContext("2d")!;
      context.fillRect(0, 0, 256, 256);
      context.clearRect(251, 247, 1, 1);
      context.fillStyle = "rgba(0, 0, 0, 0.996)";
      context.fillRect(251, 247, 1, 1);
      image.removeAttribute("src");
      image.srcset = `${canvas.toDataURL("image/png")} 2x`;
      registry.attributeChanged(image, "srcset");
      await h.waitFor(() => replacement.state === "ready");
      const current = registry.imageIsCurrent(replacement);
      const beforeProbe = registry.imageOpacity(replacement);
      await h.waitFor(() => registry.resources === 1);
      const afterProbe = registry.imageOpacity(replacement);
      const naturalWidth = image.naturalWidth;
      image.srcset = `${vector} 1x`;
      registry.attributeChanged(image, "srcset");
      await h.waitFor(() => replacement.state === "ready");
      return {
        solePictureIdentity,
        pending,
        staleNotPublished,
        naturalWidth,
        current,
        beforeProbe,
        afterProbe,
        vector: registry.imageOpacity(replacement),
      };
    } finally {
      Reflect.set(window, "createImageBitmap", originalBitmap);
      registry.dispose();
    }
  }, `${ART}/wide.svg`);
  expect(result).toEqual({
    solePictureIdentity: true,
    pending: "pending",
    staleNotPublished: true,
    naturalWidth: 128,
    current: true,
    beforeProbe: "pending",
    afterProbe: "transparent",
    vector: "unverified",
  });
});
