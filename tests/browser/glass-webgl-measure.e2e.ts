// Phase 04 measurements of the WebGL 2 backend (written to test output: webgl-measurements-<browser>.json),
// and reference screenshots (Chromium only, test output). Headless browsers on the test
// machine's GPU; timings are CPU times of the backend calls (no GPU timer queries) and indicative only (D-59).
// Device-class budgets belong to Phase 09.

import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

const grid = (n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<button type="button" class="btn btn-sm" style="position: absolute; left: ${20 + (i % 6) * 190}px; top: ${20 + Math.floor(i / 6) * 140}px">Surface ${i}</button>`,
  ).join("");

test("WebGL 2 measurements: initialization, uploads, render cost, shared resources, idle activity, video frames", async ({
  page,
}, info) => {
  await glassPage(
    page,
    `<div id="region" data-appearance="glass">
       <div style="position: relative; width: 1200px; height: 600px">
         <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 1200px; height: 600px; object-fit: cover">${grid(24)}
       </div>
       <div style="position: relative; width: 400px; height: 200px">
         <video id="v" data-backdrop-source muted loop playsinline style="position: absolute; inset: 0; width: 400px; height: 200px; object-fit: cover"></video>
         <button type="button" class="btn" id="sv" style="position: absolute; left: 40px; top: 60px">Video</button>
       </div>
     </div>`,
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const video = document.getElementById("v") as HTMLVideoElement;
    const region = document.getElementById("region")!;
    const photo = async (seed: number) => {
      const c = new OffscreenCanvas(1920, 1080);
      const x = c.getContext("2d")!;
      const g = x.createLinearGradient(0, 0, 1920, 1080);
      g.addColorStop(0, `hsl(${seed} 70% 50%)`);
      g.addColorStop(1, `hsl(${seed + 140} 70% 60%)`);
      x.fillStyle = g;
      x.fillRect(0, 0, 1920, 1080);
      x.fillStyle = "rgba(255, 255, 255, 0.6)";
      for (let i = 0; i < 1920; i += 48) x.fillRect(i, 0, 6, 1080);
      x.font = "bold 40px sans-serif";
      x.fillStyle = "#111";
      for (let j = 60; j < 1080; j += 80) x.fillText("Abgin optical backend measurement", 40, j);
      return URL.createObjectURL(await c.convertToBlob({ type: "image/png" }));
    };
    const [first, second] = await Promise.all([photo(200), photo(20)]);
    img.src = first;
    await img.decode();
    video.src = await h.video("red");
    await Promise.race([video.play(), new Promise((resolve) => setTimeout(resolve, 3000))]);
    const { descriptor, state } = await h.webgl();
    const started = performance.now();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.stats().layered === 25, 10000);
    const settleMs = performance.now() - started;
    const backend = state.backend!;
    const s0 = backend.stats();
    const initial = {
      settleMs: Math.round(settleMs),
      initMs: Math.round(s0.initMs),
      firstUploadMs: Number(s0.uploadMs.toFixed(1)),
      maxRenderMs: Number(s0.maxRenderMs.toFixed(1)),
      renders: s0.renders,
      surfacesRendered: s0.surfacesRendered,
    };
    // Video frames: one upload per presented frame while a layer shows the playing video.
    const v0 = backend.stats();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const v1 = backend.stats();
    const videoFrames = {
      uploadsPerSecond: v1.uploads - v0.uploads,
      meanUploadMs: Number(((v1.uploadMs - v0.uploadMs) / Math.max(1, v1.uploads - v0.uploads)).toFixed(2)),
      size: [video.videoWidth, video.videoHeight],
    };
    video.pause();
    await h.frames(3);
    // Re-render every surface (24 over the image, 1 over the video): an optical token change on the region.
    const r0 = backend.renders;
    region.style.setProperty("--ab-optics-ior", "1.6");
    await h.waitFor(() => backend.renders > r0 && controller.stats().dirty === 0, 5000);
    const all = backend.stats();
    const rerenderAll = { surfaces: backend.lastRendered.length, lastRenderMs: Number(all.lastRenderMs.toFixed(1)) };
    // A source swap: one upload of a 1920 x 1080 image with mipmaps, then the dependent layers.
    const u0 = backend.stats().uploads;
    img.src = second;
    await h.waitFor(
      () => backend.stats().uploads > u0 && controller.stats().dirty === 0 && controller.stats().layered === 25,
      6000,
    );
    const swap = backend.stats();
    const sourceSwap = {
      uploads: swap.uploads - u0,
      uploadMs: Number(swap.lastUploadMs.toFixed(1)),
      renderMs: Number(swap.lastRenderMs.toFixed(1)),
    };
    // Idle: two seconds without changes.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const i0 = {
      renders: backend.renders,
      uploads: backend.stats().uploads,
      passes: controller.stats().passes,
      raf: h.counts().frames,
    };
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const idle = {
      ms: 2000,
      renders: backend.renders - i0.renders,
      uploads: backend.stats().uploads - i0.uploads,
      passes: controller.stats().passes - i0.passes,
      rafCalls: h.counts().frames - i0.raf,
    };
    const resources = {
      webglContexts: h.counts().contexts.filter((c) => c === "webgl2" || c === "webgl").length,
      backendContexts: backend.stats().contexts,
      textures: backend.stats().textures,
      textureMiB: Number((backend.stats().textureBytes / 1048576).toFixed(1)),
      drawingBuffer: backend.stats().canvas,
      backendResources: backend.resources,
      errors: backend.stats().errors,
    };
    controller.stop();
    const afterStop = {
      contexts: backend.stats().contexts,
      textures: backend.stats().textures,
      resources: backend.resources,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      observers: h.counts().observers,
    };
    return {
      renderer: backend.stats().renderer,
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      initial,
      videoFrames,
      rerenderAll,
      sourceSwap,
      idle,
      resources,
      afterStop,
    };
  });
  const browser = info.project.name;
  writeFileSync(
    info.outputPath(`webgl-measurements-${browser}.json`),
    `${JSON.stringify(
      {
        schema: "abgin-webgl-measurements/1",
        browser,
        version: page.context().browser()?.version(),
        conditions: `headless, up to ${String(info.config.workers)} workers; 24 surfaces over a 1920 x 1080 image (object-fit cover, 1200 x 600 box) plus one over a playing video`,
        ...result,
      },
      null,
      2,
    )}\n`,
  );
  expect(result.resources.webglContexts).toBe(1);
  expect(result.resources.textures).toBe(2);
  expect(result.resources.errors).toEqual([]);
  expect(result.rerenderAll.surfaces).toBe(25); // the token is set on the region: all 25 surfaces
  expect(result.sourceSwap.uploads).toBe(1);
  expect(result.videoFrames.uploadsPerSecond).toBeGreaterThan(5);
  expect(result.idle).toMatchObject({ renders: 0, uploads: 0, passes: 0, rafCalls: 0 });
  expect(result.afterStop).toEqual({
    contexts: 0,
    textures: 0,
    resources: 0,
    layers: 0,
    observers: { MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 },
  });
});

test("reference screenshots: CSS material and WebGL 2 material, light and dark, balanced and ultra", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium", "Screenshots are recorded once, in Chromium.");
  await glassPage(
    page,
    `<div id="wrap" style="padding: 10px; width: 640px">
       <div id="stage" style="position: relative; width: 640px; height: 200px">
         <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 640px; height: 200px">
         <div id="region" data-appearance="glass" style="position: absolute; inset: 0">
           <button type="button" class="btn" style="position: absolute; left: 30px; top: 30px; width: 170px; height: 64px">Save changes</button>
           <button type="button" class="btn btn-primary" style="position: absolute; left: 230px; top: 30px; width: 170px; height: 64px">Primary</button>
           <button type="button" class="btn" style="position: absolute; left: 430px; top: 20px; width: 180px; height: 160px; border-radius: 32px">Lens</button>
         </div>
       </div>
     </div>`,
  );
  await page.evaluate(async () => {
    const img = document.getElementById("src") as HTMLImageElement;
    const c = new OffscreenCanvas(640, 200);
    const x = c.getContext("2d")!;
    x.fillStyle = "#f4f4f0";
    x.fillRect(0, 0, 640, 200);
    x.fillStyle = "#1d3557";
    for (let i = 0; i < 640; i += 16) x.fillRect(i, 0, 2, 200);
    for (let j = 0; j < 200; j += 16) x.fillRect(0, j, 640, 2);
    x.fillStyle = "#e63946";
    x.fillRect(0, 120, 640, 40);
    x.fillStyle = "#111";
    x.font = "bold 26px sans-serif";
    x.fillText("Refraction over declared sources", 20, 112);
    img.src = URL.createObjectURL(await c.convertToBlob({ type: "image/png" }));
    await img.decode();
  });
  const shoot = async (name: string) => {
    await page.evaluate(async () => {
      const h = await import("glass-harness");
      await h.frames(3);
      await h.waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
      await h.frames(3);
    });
    await page.locator("#wrap").screenshot({ path: info.outputPath(`${name}.png`) });
  };
  await shoot("css-light");
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.stats().layered === 3, 5000);
  });
  await shoot("webgl-light");
  await page.evaluate(() => {
    document.getElementById("region")!.dataset["quality"] = "ultra";
  });
  await page.waitForTimeout(300);
  await shoot("webgl-ultra-light");
  await page.evaluate(() => {
    document.getElementById("wrap")!.dataset["theme"] = "dark";
    document.getElementById("region")!.dataset["quality"] = "balanced";
  });
  await page.waitForTimeout(300);
  await shoot("webgl-dark");
  const layered = await page.evaluate(
    () =>
      (document as unknown as Record<symbol, import("@abgin/glass").GlassController>)[
        Symbol.for("abgin.glass")
      ]?.stats().layered,
  );
  expect(layered).toBe(3);
});
