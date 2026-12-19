// Phase 04: the WebGL 2 optical backend in the production engine. Isolation (standard and lite load nothing),
// one context for many surfaces, texture lifecycle, source replacement and removal, dynamic geometry, context
// loss and recovery, disposal, unsupported environments, video and canvas sources, scrolling, resizing,
// visibility, and appearance switching. Optical correctness and legibility are in glass-optics.e2e.ts.

import { expect, test, type Page } from "@playwright/test";
import { glassPage, IMAGE_STAGE } from "./glass-helpers.ts";

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

const webglContexts = (contexts: string[]) => contexts.filter((c) => c === "webgl2" || c === "webgl").length;

test("isolation: standard and lite pages with the WebGL backend configured import no GPU module and create no context", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  for (const attrs of ['data-appearance="standard"', 'data-appearance="glass" data-quality="lite"']) {
    await glassPage(page, IMAGE_STAGE.replace('data-appearance="glass"', attrs));
    requests.length = 0;
    const r = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { createGlassLoader } = await import("@abgin/glass/loader");
      const { webglBackend } = await import("@abgin/glass/webgl");
      (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
      const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [webglBackend] });
      await new Promise((resolve) => setTimeout(resolve, 600));
      const out = {
        state: loader.state,
        contexts: h.counts().contexts,
        layers: document.querySelectorAll("[data-abgin-layer]").length,
      };
      loader.close();
      return out;
    });
    expect(r.state, attrs).toBe("idle");
    expect(webglContexts(r.contexts), attrs).toBe(0);
    expect(r.layers, attrs).toBe(0);
    expect(
      requests.filter((p) => /webgl-backend|engine|controller|webgl-shaders/.test(p)),
      attrs,
    ).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("one context for many surfaces: textures per source, one upload per change, no stale pixels, nothing rendered while idle", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const buttons = (prefix: string) =>
    Array.from(
      { length: 6 },
      (_, i) =>
        `<button type="button" class="btn btn-sm" id="${prefix}${i}" style="position: absolute; left: ${20 + (i % 3) * 120}px; top: ${30 + Math.floor(i / 3) * 70}px">${prefix}${i}</button>`,
    ).join("");
  await glassPage(
    page,
    `<div data-appearance="glass">
       <div style="position: relative; width: 400px; height: 200px"><img id="a" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 400px; height: 200px">${buttons("a")}</div>
       <div style="position: relative; width: 400px; height: 200px"><img id="b" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 400px; height: 200px">${buttons("b")}</div>
     </div>`,
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const a = document.getElementById("a") as HTMLImageElement;
    const b = document.getElementById("b") as HTMLImageElement;
    const aSurfaces = [...document.querySelectorAll("[id^=a]")].filter((e) => e.localName === "button");
    const bSurfaces = [...document.querySelectorAll("[id^=b]")].filter((e) => e.localName === "button");
    a.src = await h.image("red");
    b.src = await h.image("green");
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor, gracePeriod: 300 });
    await h.waitFor(() => controller.stats().layered === 12 && controller.stats().dirty === 0, 6000);
    await h.frames(2);
    const settled = {
      contexts: webgl(h.counts().contexts),
      instances: state.instances,
      stats: state.backend!.stats(),
      colors: [...aSurfaces, ...bSurfaces].map((s) => h.dominant(h.layerPixel(s))),
    };
    // Idle: nothing changes, nothing renders.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const idleStart = {
      renders: state.backend!.renders,
      uploads: state.backend!.stats().uploads,
      passes: controller.stats().passes,
      raf: h.counts().frames,
    };
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const idle = {
      renders: state.backend!.renders - idleStart.renders,
      uploads: state.backend!.stats().uploads - idleStart.uploads,
      passes: controller.stats().passes - idleStart.passes,
      raf: h.counts().frames - idleStart.raf,
    };
    // Replace source A: one upload, only A's layers redrawn, no stale frame.
    const blue = await h.image("blue");
    const uploads = state.backend!.stats().uploads;
    state.regions.length = 0;
    const watches = aSurfaces.map((s) => h.watchLayer(s, ["red"]));
    a.src = blue;
    await h.waitFor(
      () => aSurfaces.every((s) => h.dominant(h.layerPixel(s)) === "blue" && controller.inspect(s)?.path === "layer"),
      6000,
    );
    await h.frames(3);
    const replaced = {
      uploads: state.backend!.stats().uploads - uploads,
      redrawnB: state.regions.filter((g) => bSurfaces.includes(g.surface)).length,
      stale: watches.flatMap((w) => w.stop()),
      textures: state.backend!.stats().textures,
    };
    // Remove source B: its layers go at once, its texture is released.
    const watchB = bSurfaces.map((s) => h.watchLayer(s, ["green"]));
    b.remove();
    await Promise.resolve();
    const removedAtOnce = bSurfaces.filter((s) => s.querySelector("[data-abgin-layer]")).length;
    await h.frames(3);
    const removed = {
      stale: watchB.flatMap((w) => w.stop()),
      textures: state.backend!.stats().textures,
      layered: controller.stats().layered,
    };
    const contextsEnd = webgl(h.counts().contexts);
    controller.stop();
    const stopped = state.backend!.stats();
    return {
      settled,
      idle,
      replaced,
      removedAtOnce,
      removed,
      contextsEnd,
      stopped: { contexts: stopped.contexts, textures: stopped.textures, resources: state.backend!.resources },
    };
    function webgl(contexts: string[]) {
      return contexts.filter((c) => c === "webgl2" || c === "webgl").length;
    }
  });
  test.info().annotations.push({ type: "shared-context", description: JSON.stringify(r) });
  expect(r.settled.contexts).toBe(1);
  expect(r.settled.instances).toBe(1);
  expect(r.settled.stats).toMatchObject({ contexts: 1, textures: 2, errors: [] });
  expect(r.settled.colors).toEqual([...Array<string>(6).fill("red"), ...Array<string>(6).fill("green")]);
  expect(r.idle).toEqual({ renders: 0, uploads: 0, passes: 0, raf: 0 });
  expect(r.replaced).toEqual({ uploads: 1, redrawnB: 0, stale: [], textures: 2 });
  expect(r.removedAtOnce).toBe(0);
  expect(r.removed).toEqual({ stale: [], textures: 1, layered: 6 });
  expect(r.contextsEnd).toBe(1);
  expect(r.stopped).toEqual({ contexts: 0, textures: 0, resources: 0 });
  expect(errors).toEqual([]);
});

test("dynamic geometry: an object-position change re-samples the source correctly through the WebGL backend", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    `<div id="stage" style="position: relative; width: 600px; height: 300px; margin: 20px; --ab-optics-blur: 0px">
       <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: none; object-position: left top">
       <div id="region" data-appearance="glass" style="position: absolute; left: 260px; top: 10px">
         <button type="button" class="btn" id="s1" style="width: 120px; height: 70px; border-radius: 20px; padding: 0"></button>
       </div>
     </div>`,
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { readOptics, readRadii } = await import("glass-internal/optics");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    const { descriptor, state } = await h.webgl({ output: "backdrop" });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const check = async (drawn: readonly [number, number, number, number]) => {
      const ready = await h.framesUntil(
        () =>
          controller.inspect(surface)?.path === "layer" &&
          h.sameRegion(h.lastRegion(state, surface), h.expectedRegion(img, surface, drawn, 400, 100)) &&
          h.visibleLayerPixel(surface) !== null,
        120,
      );
      // Report the engine's state instead of failing later on a missing layer.
      if (ready < 0) {
        throw new Error(
          `not ready after 120 frames: ${JSON.stringify({
            path: controller.inspect(surface)?.path,
            reason: controller.inspect(surface)?.pathReason,
            region: h.lastRegion(state, surface),
            expected: h.expectedRegion(img, surface, drawn, 400, 100),
            pixel: h.visibleLayerPixel(surface),
            backend: state.backend?.stats(),
            stats: controller.stats(),
          })}`,
        );
      }
      const style = getComputedStyle(surface);
      const rect = surface.getBoundingClientRect();
      const region = h.lastRegion(state, surface)!;
      const error = await h.opticalError(surface, img, {
        mode: "backdrop",
        dpr: devicePixelRatio,
        radii: readRadii(style, rect.width, rect.height),
        optics: readOptics(style),
        region,
        visible: { x: 0, y: 0, width: 400, height: 100 },
      });
      return {
        regionOk: h.sameRegion(region, h.expectedRegion(img, surface, drawn, 400, 100)),
        color: h.dominant(h.layerPixel(surface)),
        meanError: error.meanError,
        pixels: error.pixels,
      };
    };
    const left = await check([0, 0, 400, 100]);
    const watch = h.watchLayer(surface, ["blue"]);
    img.style.objectPosition = "right top";
    const right = await check([200, 0, 400, 100]);
    const stale = watch.stop();
    img.style.objectPosition = "calc(2px + min(10px, 5%)) 0px";
    await h.framesUntil(() => controller.inspect(surface)?.path === "css", 60);
    const unsupported = {
      path: controller.inspect(surface)?.path,
      layer: surface.querySelector("[data-abgin-layer]") !== null,
    };
    controller.stop();
    return { left, right, stale, unsupported };
  });
  test.info().annotations.push({ type: "webgl-geometry", description: JSON.stringify(r) });
  expect(r.left).toMatchObject({ regionOk: true, color: "blue" });
  expect(r.right).toMatchObject({ regionOk: true, color: "red" });
  expect(r.left.meanError).toBeLessThanOrEqual(2);
  expect(r.right.meanError).toBeLessThanOrEqual(2);
  expect(r.right.pixels).toBeGreaterThan(5000);
  expect(r.stale).toEqual([]);
  expect(r.unsupported).toEqual({ path: "css", layer: false });
  expect(errors).toEqual([]);
});

test("context loss: the CSS material at once, one restore with a new context, then the CSS material for good", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, IMAGE_STAGE);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const surface = document.getElementById("s1")!;
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer", 5000);
    // The loss is reported by the browser's queued webglcontextlost event; the engine removes the layer when it
    // arrives. The state is read in that moment, before the restore pass of the next frame.
    const lossObserved = () =>
      new Promise<{ path: string | undefined; reason: string | undefined }>((resolve) => {
        const observer = new MutationObserver(() => {
          if (surface.querySelector("[data-abgin-layer]")) return;
          observer.disconnect();
          resolve({ path: controller.inspect(surface)?.path, reason: controller.inspect(surface)?.pathReason });
        });
        observer.observe(surface, { childList: true });
      });
    const first = state.backend!;
    let observed = lossObserved();
    first.simulateContextLoss();
    const afterLoss = { ...(await observed), firstLost: first.stats().lost };
    // One restore: a new backend with a new context.
    await h.waitFor(() => controller.inspect(surface)?.path === "layer" && state.instances === 2, 5000);
    const restored = { color: h.dominant(h.layerPixel(surface)), contexts: state.backend!.stats().contexts };
    observed = lossObserved();
    state.backend!.simulateContextLoss();
    const secondLoss = await observed;
    await new Promise((resolve) => setTimeout(resolve, 600));
    const final = {
      path: controller.inspect(surface)?.path,
      reason: controller.inspect(surface)?.pathReason,
      state: controller.stats().backend.state,
      instances: state.instances,
      contexts: first.stats().contexts + state.backend!.stats().contexts,
    };
    controller.stop();
    return { afterLoss, restored, secondLoss, final };
  });
  expect(r.afterLoss).toEqual({ path: "css", reason: "context-lost", firstLost: true });
  expect(r.restored).toEqual({ color: "red", contexts: 1 });
  expect(r.secondLoss).toEqual({ path: "css", reason: "context-lost" });
  expect(r.final).toEqual({ path: "css", reason: "context-lost", state: "lost", instances: 2, contexts: 0 });
  expect(errors).toEqual([]);
});

test("disposal: the grace period and stop() release every GPU resource; restarting creates a fresh backend", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, IMAGE_STAGE);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const surface = document.getElementById("s1")!;
    const region = document.getElementById("region")!;
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const baseline = { listeners: h.documentListeners(), observers: h.counts().observers };
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor, gracePeriod: 300 });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer", 5000);
    const first = state.backend!;
    // Standard: layers go at once; the backend is released after the grace period.
    region.dataset["appearance"] = "standard";
    await Promise.resolve();
    const atOnce = surface.querySelector("[data-abgin-layer]") !== null;
    await new Promise((resolve) => setTimeout(resolve, 700));
    const released = { state: controller.stats().backend.state, stats: first.stats(), resources: first.resources };
    region.dataset["appearance"] = "glass";
    await h.waitFor(() => controller.inspect(surface)?.path === "layer", 5000);
    const second = state.backend!;
    controller.stop();
    return {
      atOnce,
      released: {
        state: released.state,
        contexts: released.stats.contexts,
        textures: released.stats.textures,
        resources: released.resources,
      },
      fresh: second !== first,
      stopped: { contexts: second.stats().contexts, textures: second.stats().textures, resources: second.resources },
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      after: { listeners: h.documentListeners(), observers: h.counts().observers },
      baseline,
    };
  });
  expect(r.atOnce).toBe(false);
  expect(r.released).toEqual({ state: "none", contexts: 0, textures: 0, resources: 0 });
  expect(r.fresh).toBe(true);
  expect(r.stopped).toEqual({ contexts: 0, textures: 0, resources: 0 });
  expect(r.layers).toBe(0);
  expect(r.after).toEqual(r.baseline);
  expect(errors).toEqual([]);
});

test("unsupported environments keep the CSS material without errors: no WebGL 2, or a context that cannot be created", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, IMAGE_STAGE);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { webglBackend } = await import("@abgin/glass/webgl");
    const surface = document.getElementById("s1")!;
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    // 1. The context cannot be created (blocklisted GPU, disabled WebGL): init fails, the backend is not retried.
    const proto = HTMLCanvasElement.prototype;
    const getContext = Reflect.get(proto, "getContext") as (this: HTMLCanvasElement, ...a: unknown[]) => unknown;
    Reflect.set(proto, "getContext", function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === "webgl2") return null;
      return getContext.call(this, type, ...rest);
    });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: webglBackend });
    await h.waitFor(() => controller.stats().backend.state === "failed", 5000);
    await h.frames(3);
    const failed = {
      path: controller.inspect(surface)?.path,
      reason: controller.inspect(surface)?.pathReason,
      error: controller.stats().backend.error,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
    controller.stop();
    Reflect.set(proto, "getContext", getContext);
    // 2. No WebGL 2 at all: the descriptor is unsupported, so the loader never imports the engine.
    const saved = (window as unknown as Record<string, unknown>)["WebGL2RenderingContext"];
    delete (window as unknown as Record<string, unknown>)["WebGL2RenderingContext"];
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [webglBackend] });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const noWebgl = {
      supported: webglBackend.supported(),
      state: loader.state,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
    loader.close();
    (window as unknown as Record<string, unknown>)["WebGL2RenderingContext"] = saved;
    return { failed, noWebgl, material: getComputedStyle(surface).backdropFilter };
  });
  expect(r.failed).toMatchObject({ path: "css", reason: "backend-failed", layers: 0 });
  expect(r.failed.error).toMatch(/WebGL 2 is unavailable/);
  expect(r.noWebgl).toEqual({ supported: false, state: "idle", layers: 0 });
  expect(r.material).not.toBe("none");
  expect(errors).toEqual([]);
});

test("video and canvas sources: video frames upload only while playing; canvas drawing uploads on invalidateSource()", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    `<div data-appearance="glass">
       <div style="position: relative; width: 400px; height: 200px"><video id="v" data-backdrop-source muted loop playsinline style="position: absolute; inset: 0; width: 400px; height: 200px; object-fit: cover"></video>
         <button type="button" class="btn" id="sv" style="position: absolute; left: 40px; top: 40px">Video</button></div>
       <div style="position: relative; width: 400px; height: 200px"><canvas id="c" data-backdrop-source width="200" height="100" style="position: absolute; inset: 0; width: 400px; height: 200px"></canvas>
         <button type="button" class="btn" id="sc" style="position: absolute; left: 40px; top: 40px">Canvas</button></div>
     </div>`,
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const video = document.getElementById("v") as HTMLVideoElement;
    const canvas = document.getElementById("c") as HTMLCanvasElement;
    const sv = document.getElementById("sv")!;
    const sc = document.getElementById("sc")!;
    const paint = (color: string) => {
      const x = canvas.getContext("2d")!;
      x.fillStyle = color;
      x.fillRect(0, 0, 200, 100);
    };
    paint("green");
    video.src = await h.video("red");
    await Promise.race([video.play(), new Promise((resolve) => setTimeout(resolve, 3000))]);
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(
      () =>
        controller.inspect(sv)?.path === "layer" &&
        controller.inspect(sc)?.path === "layer" &&
        h.dominant(h.layerPixel(sv)) === "red",
      8000,
    );
    const u0 = state.backend!.stats().uploads;
    await new Promise((resolve) => setTimeout(resolve, 600));
    const playing = state.backend!.stats().uploads - u0;
    video.pause();
    await h.frames(3);
    const u1 = state.backend!.stats().uploads;
    await new Promise((resolve) => setTimeout(resolve, 600));
    const paused = state.backend!.stats().uploads - u1;
    const u2 = state.backend!.stats().uploads;
    paint("blue");
    controller.invalidateSource(canvas);
    const sameTask = { color: h.dominant(h.layerPixel(sc)), uploads: state.backend!.stats().uploads - u2 };
    const textures = state.backend!.stats().textures;
    controller.stop();
    return { playing, paused, sameTask, textures, contexts: h.counts().contexts.filter((c) => c === "webgl2").length };
  });
  test.info().annotations.push({ type: "video-canvas", description: JSON.stringify(r) });
  expect(r.playing).toBeGreaterThan(3);
  expect(r.paused).toBe(0);
  expect(r.sameTask).toEqual({ color: "blue", uploads: 1 });
  expect(r.textures).toBe(2);
  expect(r.contexts).toBe(1);
  expect(errors).toEqual([]);
});

test("scrolling, resizing, visibility, and appearance switching with the WebGL backend", async ({ page }) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    `<div id="fluid" style="position: relative; width: 60%; height: 220px; margin: 20px">
       <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 100%; height: 100%">
       <div id="region" data-appearance="glass" style="position: absolute; left: 10%; top: 40px; width: 50%">
         <button type="button" class="btn" id="s1" style="width: 100%">Glass</button>
       </div>
     </div>
     <div style="height: 3000px"></div>`,
  );
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red", "blue");
    const { descriptor, state } = await h.webgl();
    (window as unknown as { glassState: unknown }).glassState = state;
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.inspect(document.getElementById("s1")!)?.path === "layer", 5000);
  });
  const read = () =>
    page.evaluate(async () => {
      const h = await import("glass-harness");
      const surface = document.getElementById("s1")!;
      const img = document.getElementById("src") as HTMLImageElement;
      const state = (window as unknown as { glassState: import("glass-harness").WebGLState }).glassState;
      const controller = (document as unknown as Record<symbol, import("@abgin/glass").GlassController>)[
        Symbol.for("abgin.glass")
      ]!;
      const rect = surface.getBoundingClientRect();
      const box = img.getBoundingClientRect();
      const expected = {
        x: ((rect.left - box.left) * 400) / box.width,
        y: ((rect.top - box.top) * 200) / box.height,
        width: (rect.width * 400) / box.width,
        height: (rect.height * 200) / box.height,
      };
      return {
        path: controller.inspect(surface)?.path,
        reason: controller.inspect(surface)?.pathReason,
        renders: state.backend?.renders ?? 0,
        regionOk: h.sameRegion(h.lastRegion(state, surface), expected, 0.6),
        layerWidth: surface.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")?.width ?? 0,
      };
    });
  const settle = async (check: (s: Awaited<ReturnType<typeof read>>) => boolean) => {
    for (let i = 0; i < 60; i++) {
      const s = await read();
      if (check(s)) return s;
      await page.waitForTimeout(50);
    }
    return read();
  };
  const start = await settle((s) => s.path === "layer" && s.regionOk);
  // Scrolling the page: surface and source move together, nothing is re-rendered.
  for (let i = 0; i < 10; i++) {
    await page.mouse.wheel(0, 20);
    await page.waitForTimeout(20);
  }
  await page.waitForTimeout(400);
  const scrolled = await read();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  // Resizing: the fluid surface changes size; it is re-measured and redrawn with the new region.
  await page.setViewportSize({ width: 900, height: 700 });
  const resized = await settle((s) => s.path === "layer" && s.regionOk && s.layerWidth !== start.layerWidth);
  // Visibility: far offscreen the layer is released; back on screen it returns.
  await page.evaluate(() => {
    window.scrollTo(0, 2500);
  });
  const offscreen = await settle((s) => s.path === "css");
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  const visibleAgain = await settle((s) => s.path === "layer" && s.regionOk);
  // Standard and glass.
  await page.evaluate(() => {
    document.getElementById("region")!.dataset["appearance"] = "standard";
  });
  const standard = await settle((s) => s.path === undefined);
  const noLayer = await page.evaluate(() => document.querySelectorAll("[data-abgin-layer]").length);
  await page.evaluate(() => {
    document.getElementById("region")!.dataset["appearance"] = "glass";
  });
  const glass = await settle((s) => s.path === "layer" && s.regionOk);
  test.info().annotations.push({
    type: "scene",
    description: JSON.stringify({ start, scrolled, resized, offscreen, visibleAgain, standard, glass }),
  });
  expect(start).toMatchObject({ path: "layer", regionOk: true });
  expect(scrolled.renders).toBe(start.renders);
  expect(scrolled.path).toBe("layer");
  expect(resized).toMatchObject({ path: "layer", regionOk: true });
  expect(resized.layerWidth).not.toBe(start.layerWidth);
  // Far offscreen the CSS material is used (reason "offscreen", or a B0 classification over the viewport edge
  // while the surface leaves it); the layer is released.
  expect(offscreen.path).toBe("css");
  expect(offscreen.layerWidth).toBe(0);
  expect(visibleAgain).toMatchObject({ path: "layer", regionOk: true });
  // A standard region is not glass: the surface is unregistered and has no layer.
  expect(standard.path).toBeUndefined();
  expect(noLayer).toBe(0);
  expect(glass).toMatchObject({ path: "layer", regionOk: true });
  expect(errors).toEqual([]);
});

test("optical demo page (apps/playground/optics.html): the WebGL 2 backend renders every scene and the controls change it", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // `?software` lets machines without a GPU (CI) run the page; locally the hardware renderer is used.
  await page.goto("/apps/playground/dist/optics.html?software");
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const status = page.locator("#status");
  const diagnostics = page.locator("#diagnostics");
  await expect(status).toContainText("webgl2 ready", { timeout: 10000 });
  for (const label of ["image", "lens", "video", "canvas"])
    await expect(diagnostics).toContainText(new RegExp(label + String.raw`\s+layer\s+layer`), { timeout: 8000 });
  // Glass letters (D-112), in Latin and Persian, once their scene is on screen. Firefox can't cut a backdrop to
  // letters, so its letters keep the CSS material there.
  await page.locator('[data-label="letters-fa"]').scrollIntoViewIfNeeded();
  const letters =
    test.info().project.name === "firefox" ? String.raw`css\s+css-material-inactive` : String.raw`layer\s+layer`;
  for (const label of ["letters", "letters-fa"])
    await expect(diagnostics).toContainText(new RegExp(String.raw`${label}\s+${letters}`), { timeout: 8000 });
  const layered = () =>
    page.evaluate(
      () =>
        (document as unknown as Record<symbol, import("@abgin/glass").GlassController | undefined>)[
          Symbol.for("abgin.glass")
        ]?.stats() ?? null,
    );
  const before = await layered();
  // A parameter slider sets the token on the scenes; the engine re-renders every layer.
  await page.locator('input[name="ior"]').fill("1.9");
  await expect.poll(async () => (await layered())?.passes ?? 0).toBeGreaterThan(before?.passes ?? 0);
  await page.getByLabel("ultra").check();
  await expect(diagnostics).toContainText(/image\s+layer\s+layer/);
  await page.getByLabel("CSS material only").check();
  await expect(status).toContainText("CSS material only");
  await expect.poll(() => page.evaluate(() => document.querySelectorAll("[data-abgin-layer]").length)).toBe(0);
  await page.getByLabel("WebGL 2").check();
  await expect(diagnostics).toContainText(/image\s+layer\s+layer/, { timeout: 8000 });
  await page.getByLabel("standard").check();
  await expect(diagnostics).toContainText(/image\s+not registered/);
  expect(errors).toEqual([]);
});
