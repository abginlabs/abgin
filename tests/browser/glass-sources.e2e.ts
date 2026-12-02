// Backdrop sources in real browsers: classification, acquisition, same-element changes, races, passive removal,
// eligibility, video frame callbacks, and canvas invalidation. Layers are drawn by the non-optical diagnostic
// backend, so their pixels can be read back and compared with the source; the harness samples them every frame.

import { expect, test } from "@playwright/test";
import { glassPage, IMAGE_STAGE } from "./glass-helpers.ts";

test("image source: B1, layer drawn from the region behind the surface, refreshed on a same-element src change", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "green");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const first = { info: controller.inspect(surface), color: h.dominant(h.layerPixel(surface)) };
    const blue = await h.image("blue", "green");
    const watch = h.watchLayer(surface, ["red"]);
    img.src = blue;
    // The mutation observer runs in the next microtask, before any frame: the stale layer must be gone by then.
    await Promise.resolve();
    const invalidatedAt = {
      path: controller.inspect(surface)?.path,
      layer: surface.querySelector("[data-abgin-layer]") !== null,
    };
    await h.waitFor(
      () => controller.inspect(surface)?.path === "layer" && h.dominant(h.layerPixel(surface)) === "blue",
    );
    await h.frames(3);
    const stale = watch.stop();
    const after = { color: h.dominant(h.layerPixel(surface)), source: controller.sources()[0] };
    controller.stop();
    return {
      first,
      invalidatedAt,
      stale,
      after,
      layersAfterStop: document.querySelectorAll("[data-abgin-layer]").length,
      counts: h.counts(),
    };
  });
  expect(result.first.info).toMatchObject({
    path: "layer",
    scroll: "together",
    classification: { class: "B1", reason: "declared-source" },
  });
  expect(result.first.color).toBe("red");
  expect(result.invalidatedAt).toEqual({ path: "css", layer: false });
  expect(result.stale).toEqual([]);
  expect(result.after.color).toBe("blue");
  expect(result.after.source).toMatchObject({ kind: "image", state: "ready", width: 400, height: 200 });
  expect(result.layersAfterStop).toBe(0);
  expect(result.counts.contexts.filter((c) => c !== "2d")).toEqual([]);
});

test("classification: B0, B1, and B2 are deterministic and uncertain cases fall back to B0", async ({ page }) => {
  const cell = (id: string, backdrop: string, left = 30) => `
    <div style="position: relative; width: 260px; height: 120px; margin: 8px">
      ${backdrop}
      <div data-appearance="glass" style="position: absolute; left: ${left}px; top: 30px"><button type="button" class="btn" id="${id}">Glass</button></div>
    </div>`;
  await glassPage(
    page,
    // Four cells per row, so every surface is in the viewport (offscreen surfaces are not classified).
    '<div style="display: flex; flex-wrap: wrap">' +
      [
        cell(
          "b1",
          '<img id="img" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 260px; height: 120px">',
        ),
        cell(
          "text",
          '<p style="position: absolute; inset: 0; margin: 0; font-size: 40px; line-height: 1">Text behind the glass surface</p>',
        ),
        cell("uniform", '<div style="position: absolute; inset: 0; background: rgb(20, 120, 60)"></div>'),
        cell(
          "declared-uniform",
          '<div data-backdrop-source style="position: absolute; inset: 0; background: rgb(10, 80, 160)"></div>',
        ),
        cell(
          "gradient",
          '<div data-backdrop-source style="position: absolute; inset: 0; background: linear-gradient(red, blue)"></div>',
        ),
        cell(
          "mixed",
          '<div style="position: absolute; inset: 0 50% 0 0; background: rgb(200, 0, 0)"></div><div style="position: absolute; inset: 0 0 0 50%; background: rgb(0, 0, 200)"></div>',
          80,
        ),
        cell(
          "partial",
          '<img id="img2" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 60px; height: 120px">',
        ),
        cell(
          "no-source",
          '<img id="img3" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 260px; height: 120px">',
        ),
      ].join("") +
      "</div>",
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const url = await h.image("red", "green");
    (document.getElementById("img") as HTMLImageElement).src = url;
    (document.getElementById("img2") as HTMLImageElement).src = url;
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    const ids = ["b1", "text", "uniform", "declared-uniform", "gradient", "mixed", "partial", "no-source"];
    const read = () =>
      Object.fromEntries(ids.map((id) => [id, controller.inspect(document.getElementById(id)!)?.classification]));
    await h.waitFor(() => controller.inspect(document.getElementById("b1")!)?.path === "layer");
    const first = read();
    // Force a full re-measure and classify again: the result must be identical.
    window.dispatchEvent(new Event("resize"));
    await h.frames(3);
    const second = read();
    const paths = Object.fromEntries(
      ids.map((id) => [id, controller.inspect(document.getElementById(id)!)?.pathReason]),
    );
    const kinds = controller.sources().map((s) => [s.kind, s.state, s.reason]);
    controller.stop();
    return { first, second, paths, kinds };
  });
  expect(result.first).toEqual(result.second);
  expect(result.first["b1"]).toMatchObject({ class: "B1", reason: "declared-source" });
  expect(result.first["text"]).toMatchObject({ class: "B0", reason: "text" });
  expect(result.first["uniform"]).toMatchObject({
    class: "B2",
    reason: "uniform",
    color: "rgb(20, 120, 60)",
    declared: false,
  });
  expect(result.first["declared-uniform"]).toMatchObject({
    class: "B2",
    reason: "declared-uniform",
    color: "rgb(10, 80, 160)",
    declared: true,
  });
  expect(result.first["gradient"]).toMatchObject({ class: "B0", reason: "unsupported-source" });
  expect(result.first["mixed"]).toMatchObject({ class: "B0", reason: "mixed" });
  expect(result.first["partial"]?.class).toBe("B0");
  expect(result.first["no-source"]).toMatchObject({ class: "B0", reason: "source-error" });
  expect(result.paths["b1"]).toBe("layer");
  for (const id of ["text", "uniform", "declared-uniform", "gradient", "mixed", "partial", "no-source"]) {
    expect(result.paths[id], id).not.toBe("layer");
  }
  expect(result.kinds).toContainEqual(["unsupported", "ineligible", "not-uniform"]);
  expect(result.kinds).toContainEqual(["uniform", "ready", "ready"]);
});

test("cross-origin: without CORS a source is ineligible (B0); with CORS approval it is B1; a switch to cross-origin drops the layer at once", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const other = `${location.protocol}//localhost:${location.port}/tests/browser/fixtures/media/red.svg`;
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("blue");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const watch = h.watchLayer(surface, ["blue", "red"]);
    img.src = other; // cross-origin, no crossorigin attribute: loads, but taints a canvas
    await Promise.resolve();
    const immediately = surface.querySelector("[data-abgin-layer]") !== null;
    await h.waitFor(() => controller.sources()[0]?.state === "ineligible");
    await h.frames(3);
    const tainted = { source: controller.sources()[0], info: controller.inspect(surface), stale: watch.stop() };
    img.crossOrigin = "anonymous";
    img.src = `${other}?cors`;
    await h.waitFor(() => controller.inspect(surface)?.path === "layer", 5000);
    const approved = { source: controller.sources()[0], color: h.dominant(h.layerPixel(surface)) };
    img.src = other; // crossorigin set, but no CORS header: the request fails
    await h.waitFor(() => controller.sources()[0]?.state === "error");
    const refused = { source: controller.sources()[0], path: controller.inspect(surface)?.path };
    controller.stop();
    return { immediately, tainted, approved, refused, contexts: h.counts().contexts };
  });
  expect(result.immediately).toBe(false);
  expect(result.tainted.source).toMatchObject({ state: "ineligible", reason: "cross-origin" });
  expect(result.tainted.info).toMatchObject({
    path: "css",
    classification: { class: "B0", reason: "source-ineligible" },
  });
  expect(result.tainted.stale).toEqual([]);
  expect(result.approved.source).toMatchObject({ state: "ready" });
  expect(result.approved.color).toBe("red");
  expect(result.refused).toMatchObject({ source: { state: "error" }, path: "css" });
  expect(result.contexts.filter((c) => c !== "2d")).toEqual([]);
});

test("scenario A, passive removal: removing a source without an API call releases it, drops layers at once, and frees the backend after the grace period", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend, gracePeriod: 300 });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const before = controller.stats();
    // Moving the element within one task keeps it (morphing); removing it releases it.
    img.parentElement!.append(img);
    await Promise.resolve();
    const kept = controller.sources()[0]?.state;
    const watch = h.watchLayer(surface, ["red"]);
    img.remove();
    await Promise.resolve();
    const atOnce = {
      layer: surface.querySelector("[data-abgin-layer]") !== null,
      sources: controller.sources().length,
    };
    await h.frames(2);
    const afterFrames = { info: controller.inspect(surface), stats: controller.stats() };
    await new Promise((r) => setTimeout(r, 600));
    const afterGrace = controller.stats();
    // A late load of the removed element must not bring anything back.
    img.src = await h.image("green");
    await new Promise((r) => setTimeout(r, 200));
    const late = {
      sources: controller.sources().length,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      stats: controller.stats(),
    };
    const stale = watch.stop();
    controller.stop();
    return { before, kept, atOnce, afterFrames, afterGrace, late, stale };
  });
  expect(result.before.layers).toBe(1);
  expect(result.kept).toBe("ready");
  expect(result.atOnce).toEqual({ layer: false, sources: 0 });
  expect(result.afterFrames.info).toMatchObject({ path: "css" });
  expect(result.afterFrames.info?.classification?.class).not.toBe("B1");
  expect(result.afterFrames.stats.surfaces).toBe(1);
  expect(result.afterGrace.backend).toMatchObject({ state: "none", resources: 0 });
  expect(result.late).toMatchObject({ sources: 0, layers: 0, stats: { layered: 0, backend: { state: "none" } } });
  expect(result.stale).toEqual([]);
});

test("decode failure, recovery, and rapid replacement: only the last source is ever shown", async ({ page }) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = "data:image/png;base64,AAAA";
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(
      () =>
        controller.sources()[0]?.state === "error" &&
        controller.inspect(surface)?.pathReason === "backdrop-b0:source-error",
    );
    const broken = { source: controller.sources()[0], path: controller.inspect(surface)?.pathReason };
    const [red, green, blue] = await Promise.all([h.image("red"), h.image("green"), h.image("blue")]);
    img.src = red;
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const recovered = h.dominant(h.layerPixel(surface));
    // Rapid replacement: three changes in one task, then two more across tasks while decoding.
    const watch = h.watchLayer(surface, ["red", "green"]);
    img.src = green;
    img.src = red;
    img.src = green;
    await new Promise((r) => setTimeout(r, 0));
    img.src = red;
    await Promise.resolve();
    img.src = blue;
    await h.waitFor(() => h.dominant(h.layerPixel(surface)) === "blue");
    await h.frames(5);
    const stale = watch.stop();
    const final = {
      color: h.dominant(h.layerPixel(surface)),
      source: controller.sources()[0],
      invalidations: controller.stats().invalidations,
    };
    controller.stop();
    return { broken, recovered, stale, final };
  });
  expect(result.broken.source).toMatchObject({ state: "error" });
  expect(result.broken.path).toBe("backdrop-b0:source-error");
  expect(result.recovered).toBe("red");
  expect(result.stale).toEqual([]);
  expect(result.final.color).toBe("blue");
  expect(result.final.source).toMatchObject({ state: "ready" });
  expect(result.final.invalidations).toBeGreaterThanOrEqual(5);
});

test("scenario B, video: a same-element src change refreshes the input; frame callbacks exist only while needed", async ({
  page,
}) => {
  await glassPage(
    page,
    IMAGE_STAGE.replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover">',
      '<video id="src" data-backdrop-source muted loop playsinline style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover"></video>',
    ),
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const video = document.getElementById("src") as HTMLVideoElement;
    const surface = document.getElementById("s1")!;
    const [red, blue] = [await h.video("red"), await h.video("blue")];
    video.src = red;
    await video.play();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(
      () => controller.inspect(surface)?.path === "layer" && h.dominant(h.layerPixel(surface)) === "red",
      8000,
    );
    // Each delivered video frame advances the source's content version (frame callbacks, not polling).
    const v0 = controller.sources()[0]?.version ?? 0;
    await h.waitFor(() => (controller.sources()[0]?.version ?? 0) > v0 + 2, 3000);
    const playing = { callbacks: h.counts().frameCallbacks, version: (controller.sources()[0]?.version ?? 0) - v0 };
    const watch = h.watchLayer(surface, ["red"]);
    video.src = blue;
    await Promise.resolve();
    const atOnce = surface.querySelector("[data-abgin-layer]") !== null;
    await video.play();
    await h.waitFor(() => h.dominant(h.layerPixel(surface)) === "blue", 8000);
    await h.frames(5);
    const stale = watch.stop();
    video.pause();
    await h.frames(3);
    const paused = h.counts().frameCallbacks;
    await video.play();
    await h.frames(5);
    const resumed = h.counts().frameCallbacks;
    video.remove();
    await h.frames(2);
    const removed = {
      callbacks: h.counts().frameCallbacks,
      sources: controller.sources().length,
      layer: surface.querySelector("[data-abgin-layer]") !== null,
    };
    controller.stop();
    return {
      playing,
      atOnce,
      stale,
      paused,
      resumed,
      removed,
      versionAdvanced: playing.version > 2,
      supported: "requestVideoFrameCallback" in HTMLVideoElement.prototype,
    };
  });
  expect(result.supported).toBe(true);
  expect(result.playing.callbacks).toBe(1);
  expect(result.versionAdvanced).toBe(true);
  expect(result.atOnce).toBe(false);
  expect(result.stale).toEqual([]);
  expect(result.paused).toBe(0);
  expect(result.resumed).toBe(1);
  expect(result.removed).toEqual({ callbacks: 0, sources: 0, layer: false });
});

test("picture: a <source> selection change on the same element refreshes the input", async ({ page }) => {
  await glassPage(
    page,
    IMAGE_STAGE.replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover">',
      '<picture id="pic" data-backdrop-source><source id="alt" media="(min-width: 1px)"><img id="src" alt="" style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover"></picture>',
    ),
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const source = document.getElementById("alt") as HTMLSourceElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("green");
    source.srcset = await h.image("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const first = h.dominant(h.layerPixel(surface));
    const blue = await h.image("blue");
    const watch = h.watchLayer(surface, ["red"]);
    source.srcset = blue;
    await h.waitFor(() => h.dominant(h.layerPixel(surface)) === "blue");
    await h.frames(3);
    const stale = watch.stop();
    controller.stop();
    return { first, stale };
  });
  expect(result.first).toBe("red");
  expect(result.stale).toEqual([]);
});

test("canvas: drawing needs invalidateSource(), which redraws in the same task; resizing and tainting are handled", async ({
  page,
}) => {
  await glassPage(
    page,
    IMAGE_STAGE.replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover">',
      '<canvas id="src" data-backdrop-source width="300" height="150" style="position: absolute; inset: 0; width: 600px; height: 300px"></canvas>',
    ),
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const canvas = document.getElementById("src") as HTMLCanvasElement;
    const surface = document.getElementById("s1")!;
    const paint = (color: string) => {
      const context = canvas.getContext("2d")!;
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
    };
    paint("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const first = h.dominant(h.layerPixel(surface));
    paint("blue");
    await h.frames(2);
    const withoutInvalidation = h.dominant(h.layerPixel(surface));
    controller.invalidateSource(canvas);
    const sameTask = h.dominant(h.layerPixel(surface));
    canvas.width = 200; // resizing clears a canvas: the layer must not keep the old pixels
    await Promise.resolve();
    const afterResize = { layer: surface.querySelector("[data-abgin-layer]") !== null };
    paint("green");
    controller.invalidateSource(canvas);
    await h.waitFor(() => h.dominant(h.layerPixel(surface)) === "green");
    // A cross-origin image drawn without CORS taints the canvas: it becomes ineligible.
    const tainting = new Image();
    tainting.src = `${location.protocol}//localhost:${location.port}/tests/browser/fixtures/media/red.svg`;
    await tainting.decode();
    canvas.getContext("2d")!.drawImage(tainting, 0, 0);
    controller.invalidateSource(canvas);
    await h.waitFor(() => controller.sources()[0]?.state === "ineligible");
    await h.frames(2);
    const tainted = {
      source: controller.sources()[0],
      path: controller.inspect(surface)?.path,
      layer: surface.querySelector("[data-abgin-layer]") !== null,
    };
    controller.stop();
    return { first, withoutInvalidation, sameTask, afterResize, tainted };
  });
  expect(result.first).toBe("red");
  // Documented contract: canvas drawing cannot be observed, so the layer keeps the last drawn pixels until invalidated.
  expect(result.withoutInvalidation).toBe("red");
  expect(result.sameTask).toBe("blue");
  expect(result.afterResize).toEqual({ layer: false });
  expect(result.tainted).toMatchObject({
    source: { state: "ineligible", reason: "tainted-canvas" },
    path: "css",
    layer: false,
  });
});
