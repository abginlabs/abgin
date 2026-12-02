// The production loader in real browsers: what loads (and what does not) for standard, lite, and glass pages,
// appearance switching with the grace period, close during initialization, source changes while the backend
// loads, and repeated toggling without accumulation. Network requests are recorded to prove that standard and
// lite pages never fetch the engine.

import { expect, test, type Page } from "@playwright/test";
import { glassPage, IMAGE_STAGE } from "./glass-helpers.ts";

const ENGINE = /\/packages\/glass\/dist\/(engine|controller|sources|classify|geometry|layers|dom)\.js$/;

function recordRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  return requests;
}

for (const [name, markup] of [
  ["standard", '<button type="button" class="btn btn-primary" id="s1">Save changes</button>'],
  [
    "glass lite",
    '<div data-appearance="glass" data-quality="lite"><button type="button" class="btn btn-primary" id="s1">Save changes</button></div>',
  ],
] as const) {
  test(`initial ${name} appearance: the loader stays idle, imports no engine, and creates no context`, async ({
    page,
  }) => {
    const requests = recordRequests(page);
    await glassPage(page, markup);
    const result = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { createGlassLoader } = await import("@abgin/glass/loader");
      const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
      const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [diagnosticBackend] });
      await new Promise((r) => setTimeout(r, 500));
      await loader.update();
      const out = {
        state: loader.state,
        controller: loader.controller,
        contexts: h.counts().contexts,
        observers: h.counts().observers,
      };
      loader.close();
      return { ...out, afterClose: h.counts().observers };
    });
    expect(result).toMatchObject({ state: "idle", controller: null, contexts: [] });
    expect(result.observers).toMatchObject({ MutationObserver: 1, ResizeObserver: 0 });
    expect(result.afterClose).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
    expect(requests.filter((p) => ENGINE.test(p))).toEqual([]);
  });
}

test("glass with a declared source: the loader imports the engine once and the surface is layered", async ({
  page,
}) => {
  const requests = recordRequests(page);
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [diagnosticBackend] });
    await h.waitFor(() => loader.state === "running");
    const surface = document.getElementById("s1")!;
    await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer");
    const out = {
      state: loader.state,
      color: h.dominant(h.layerPixel(surface)),
      // The loader's own observers are disconnected while the engine observes the document.
      observers: h.counts().observers,
    };
    loader.close();
    return {
      ...out,
      closed: loader.state,
      afterClose: h.counts().observers,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
  });
  expect(result).toMatchObject({ state: "running", color: "red", closed: "closed", layers: 0 });
  expect(result.observers).toEqual({ MutationObserver: 1, IntersectionObserver: 1, ResizeObserver: 1 });
  expect(result.afterClose).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
  expect(requests.filter((p) => p.endsWith("/engine.js"))).toHaveLength(1);
});

test("appearance switching: standard drops layers at once, the engine stops after the grace period, glass returns cleanly", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [diagnosticBackend], gracePeriod: 400 });
    const region = document.getElementById("region")!;
    const surface = document.getElementById("s1")!;
    await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer");
    const first = loader.controller;
    region.dataset["appearance"] = "standard";
    await Promise.resolve();
    const atOnce = surface.querySelector("[data-abgin-layer]") !== null;
    // Back to glass within the grace period: the same engine is reused.
    await new Promise((r) => setTimeout(r, 100));
    region.dataset["appearance"] = "glass";
    await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer");
    const reused = loader.controller === first;
    region.dataset["appearance"] = "standard";
    await h.waitFor(() => loader.state === "idle", 3000);
    const stopped = {
      controller: loader.controller,
      observers: h.counts().observers,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      marker: Symbol.for("abgin.glass") in document,
    };
    region.dataset["appearance"] = "glass";
    await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer", 3000);
    const restarted = { fresh: loader.controller !== first, color: h.dominant(h.layerPixel(surface)) };
    loader.close();
    return { atOnce, reused, stopped, restarted, afterClose: h.counts().observers };
  });
  expect(result.atOnce).toBe(false);
  expect(result.reused).toBe(true);
  // The loader observes again (no glass region is left for its intersection observer to watch).
  expect(result.stopped).toEqual({
    controller: null,
    observers: { MutationObserver: 1, IntersectionObserver: 0, ResizeObserver: 0 },
    layers: 0,
    marker: false,
  });
  expect(result.restarted).toEqual({ fresh: true, color: "red" });
  expect(result.afterClose).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
});

test("repeated toggling: no accumulation of engines, layers, observers, or listeners", async ({ page }) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const baseline = h.counts();
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [diagnosticBackend], gracePeriod: 150 });
    const region = document.getElementById("region")!;
    const surface = document.getElementById("s1")!;
    await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer");
    for (let i = 0; i < 10; i++) {
      region.dataset["appearance"] = "standard";
      await h.frame();
      region.dataset["appearance"] = "glass";
      await h.frame();
    }
    await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer");
    const running = {
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      observers: h.counts().observers,
      surfaces: loader.controller?.stats().surfaces,
    };
    for (let i = 0; i < 5; i++) {
      region.dataset["appearance"] = "standard";
      await h.waitFor(() => loader.state === "idle", 3000);
      region.dataset["appearance"] = "glass";
      await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer", 3000);
    }
    const cycled = { layers: document.querySelectorAll("[data-abgin-layer]").length, observers: h.counts().observers };
    loader.close();
    const closed = h.counts();
    return {
      running,
      cycled,
      closed: { observers: closed.observers, listeners: closed.documentListeners, callbacks: closed.frameCallbacks },
      baseline: { observers: baseline.observers, listeners: baseline.documentListeners },
      gpu: closed.contexts.filter((c) => c !== "2d"),
    };
  });
  expect(result.running).toEqual({
    layers: 1,
    observers: { MutationObserver: 1, IntersectionObserver: 1, ResizeObserver: 1 },
    surfaces: 1,
  });
  expect(result.cycled).toEqual({
    layers: 1,
    observers: { MutationObserver: 1, IntersectionObserver: 1, ResizeObserver: 1 },
  });
  expect(result.closed).toEqual({
    observers: result.baseline.observers,
    listeners: result.baseline.listeners,
    callbacks: 0,
  });
  expect(result.gpu).toEqual([]);
});

test("close during asynchronous initialization: no engine, observer, or layer is created afterwards", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const specifier = "@abgin/glass";
    const loader = createGlassLoader({
      surfaces: await h.manifest(),
      backends: [diagnosticBackend],
      importEngine: () => gate.then(() => import(specifier) as Promise<typeof import("@abgin/glass")>),
    });
    await h.waitFor(() => loader.state === "loading");
    loader.close();
    open();
    await new Promise((r) => setTimeout(r, 400));
    return {
      state: loader.state,
      controller: loader.controller,
      marker: Symbol.for("abgin.glass") in document,
      observers: h.counts().observers,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
  });
  expect(result).toEqual({
    state: "closed",
    controller: null,
    marker: false,
    observers: { MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 },
    layers: 0,
  });
});

test("a source removed while the backend loads: the stale source is rejected and no backend is created", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.image("red");
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    let created = 0;
    const backend = {
      name: "gated",
      supported: () => true,
      load: () =>
        gate.then(() => () => {
          created++;
          return createDiagnosticBackend();
        }),
    };
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [backend] });
    const surface = document.getElementById("s1")!;
    await h.waitFor(() => loader.controller?.inspect(surface)?.pathReason === "backend-loading");
    img.remove();
    await h.frames(3);
    open();
    await new Promise((r) => setTimeout(r, 300));
    const out = {
      created,
      backend: loader.controller?.stats().backend,
      path: loader.controller?.inspect(surface)?.pathReason,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
    loader.close();
    return out;
  });
  expect(result.created).toBe(0);
  expect(result.backend).toMatchObject({ state: "none", resources: 0 });
  expect(result.path).not.toBe("layer");
  expect(result.layers).toBe(0);
});

test("a source replaced while the backend loads: the first layer draws only the replacement", async ({ page }) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const image = document.getElementById("src") as HTMLImageElement;
    const replacement = image.cloneNode() as HTMLImageElement;
    const [red, blue] = await Promise.all([h.image("red"), h.image("blue")]);
    image.src = red;
    replacement.src = blue;
    await replacement.decode();

    const { descriptor, log } = await h.captureBackend();
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    let created = 0;
    const loader = createGlassLoader({
      surfaces: await h.manifest(),
      backends: [
        {
          ...descriptor,
          async load() {
            await gate;
            const factory = await descriptor.load();
            return () => {
              created++;
              return factory();
            };
          },
        },
      ],
    });
    const surface = document.getElementById("s1")!;
    try {
      await h.waitFor(() => loader.controller?.inspect(surface)?.pathReason === "backend-loading");
      image.replaceWith(replacement);
      await h.waitFor(() => {
        const source = loader.controller?.sources()[0];
        return source?.element === replacement && source.state === "ready";
      });
      open();
      await h.waitFor(() => loader.controller?.inspect(surface)?.path === "layer" && log.regions.length > 0);
      return {
        created,
        color: h.dominant(h.layerPixel(surface)),
        sources: loader.controller
          ?.sources()
          .map((source) => ({ id: source.id, current: source.element === replacement })),
        drawn: [...new Set(log.regions.map((region) => region.sourceId))],
      };
    } finally {
      open();
      loader.close();
    }
  });
  expect(result.created).toBe(1);
  expect(result.color).toBe("blue");
  expect(result.drawn).toHaveLength(1);
  expect(result.sources).toEqual([{ id: result.drawn[0], current: true }]);
});

test("an unsupported backend or a failing import keeps the page on the CSS material without errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const requests = recordRequests(page);
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const unsupported = createGlassLoader({
      surfaces: await h.manifest(),
      backends: [{ ...diagnosticBackend, supported: () => false }],
    });
    await new Promise((r) => setTimeout(r, 400));
    const idle = unsupported.state;
    unsupported.close();
    const reported: string[] = [];
    const failing = createGlassLoader({
      surfaces: await h.manifest(),
      backends: [diagnosticBackend],
      importEngine: () => Promise.reject(new Error("offline")),
      onError: (error) => reported.push((error as Error).message),
    });
    await h.waitFor(() => reported.length > 0);
    const after = failing.state;
    failing.close();
    return { idle, after, reported };
  });
  expect(result).toEqual({ idle: "idle", after: "idle", reported: ["offline"] });
  expect(errors).toEqual([]);
  expect(requests.filter((p) => ENGINE.test(p))).toEqual([]);
});

test("debug page (apps/playground/glass.html): classifications and paths of every demonstrated scene, no errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const contexts: string[] = [];
    (window as unknown as { contexts: string[] }).contexts = contexts;
    const proto = HTMLCanvasElement.prototype;
    type GetContext = (this: HTMLCanvasElement, ...args: unknown[]) => unknown;
    const getContext = Object.getOwnPropertyDescriptor(proto, "getContext")?.value as GetContext;
    proto.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      contexts.push(typeof args[0] === "string" ? args[0] : "?");
      return getContext.apply(this, args);
    } as typeof proto.getContext;
  });
  await page.goto("/apps/playground/dist/glass.html");
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const output = page.locator("#debug");
  await expect(output).toContainText(/image\s+control\s+B1 declared-source.*path=layer/, { timeout: 8000 });
  await expect(output).toContainText(/html\s+control\s+B0 text.*path=css/);
  await expect(output).toContainText(/uniform\s+control\s+B2 uniform.*path=css/);
  await expect(output).toContainText(/nested\s+control\s+B1 declared-source\s+scroll=together.*path=layer/);
  await expect(output).toContainText(/canvas\s+control\s+B1 declared-source.*path=layer/);
  await page.getByRole("button", { name: "Remove image" }).click();
  // With the image gone the surface is over the solid page background (B2): CSS material, no layer.
  await expect(output).toContainText(/image\s+control\s+B2 uniform.*path=css/);
  await page.getByLabel("standard").check();
  await expect(output).toContainText(/image\s+not registered/);
  const contexts = await page.evaluate(() => (window as unknown as { contexts: string[] }).contexts);
  expect(contexts.filter((c) => c !== "2d")).toEqual([]);
  expect(errors).toEqual([]);
});
