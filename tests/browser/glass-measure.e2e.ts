// Scene scheduling measurements (Phase 03 evidence, retaken each phase; written to
// test output: scene-measurements-<browser>.json).
// 48 surfaces: 24 over a declared image (B1), 12 over text (B0), 12 over a uniform background (B2). Measured with
// the engine's own counters and the harness's animation-frame counter. Headless timings are indicative only (D-59):
// device-class budgets are set in Phase 09.

import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

const grid = (prefix: string, n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<button type="button" class="btn btn-sm" id="${prefix}${i}" style="position: absolute; left: ${20 + (i % 6) * 95}px; top: ${20 + Math.floor(i / 6) * 50}px">${prefix}${i}</button>`,
  ).join("");

test("scene measurements: idle frames, passes, invalidations, renders, and pass duration", async ({ page }, info) => {
  await glassPage(
    page,
    `<div data-appearance="glass">
       <div style="position: relative; width: 600px; height: 220px">
         <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 220px">${grid("b1-", 24)}
       </div>
       <div style="position: relative; width: 600px; height: 130px; font-size: 32px">
         <p style="margin: 0">Text under glass surfaces makes the backdrop unknown content to the engine.</p>${grid("b0-", 12)}
       </div>
       <div style="position: relative; width: 600px; height: 130px; background: rgb(30, 110, 150)">${grid("b2-", 12)}</div>
     </div>
     <div style="height: 2000px"></div>`,
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
    let backend: ReturnType<typeof createDiagnosticBackend> | null = null;
    const descriptor = {
      name: "diagnostic",
      supported: () => true,
      load: () =>
        Promise.resolve(() => {
          backend = createDiagnosticBackend();
          return backend;
        }),
    };
    const img = document.getElementById("src") as HTMLImageElement;
    const urls = await Promise.all(["red", "blue", "green"].map((c) => h.image(c, c, 600, 220)));
    img.src = urls[0]!;
    const started = performance.now();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.stats().layered === 24 && controller.stats().dirty === 0, 8000);
    const settleMs = performance.now() - started;
    const settled = controller.stats();
    const classes = { B0: 0, B1: 0, B2: 0 } as Record<string, number>;
    for (const el of document.querySelectorAll("button")) {
      const c = controller.inspect(el)?.classification?.class;
      if (c) classes[c] = (classes[c] ?? 0) + 1;
    }
    // Idle: two seconds without any change.
    await new Promise((r) => setTimeout(r, 300));
    const idleStart = {
      engine: controller.stats().framesRequested,
      raf: h.counts().frames,
      passes: controller.stats().passes,
    };
    await new Promise((r) => setTimeout(r, 2000));
    const idle = {
      ms: 2000,
      engineFrames: controller.stats().framesRequested - idleStart.engine,
      rafCalls: h.counts().frames - idleStart.raf,
      passes: controller.stats().passes - idleStart.passes,
    };
    // Ten same-element source changes.
    const before = {
      passes: controller.stats().passes,
      invalidations: controller.stats().invalidations,
      renders: backend!.renders,
    };
    const swapStart = performance.now();
    for (let i = 0; i < 10; i++) {
      img.src = urls[(i + 1) % 3]!;
      await h.waitFor(() => controller.stats().layered === 24 && controller.sources()[0]?.state === "ready", 4000);
    }
    const swaps = {
      changes: 10,
      ms: performance.now() - swapStart,
      passes: controller.stats().passes - before.passes,
      invalidations: controller.stats().invalidations - before.invalidations,
      renders: backend!.renders - before.renders,
    };
    // Twenty document scroll steps: layered surfaces scroll with their source and are not redrawn.
    const scrollBefore = { passes: controller.stats().passes, renders: backend!.renders, raf: h.counts().frames };
    for (let i = 0; i < 20; i++) {
      window.scrollBy(0, 5);
      await new Promise((r) => setTimeout(r, 20));
    }
    await new Promise((r) => setTimeout(r, 400));
    const scroll = {
      steps: 20,
      passes: controller.stats().passes - scrollBefore.passes,
      renders: backend!.renders - scrollBefore.renders,
    };
    const final = controller.stats();
    controller.stop();
    return {
      surfaces: settled.surfaces,
      classes,
      settled: {
        layered: settled.layered,
        dirty: settled.dirty,
        passes: settled.passes,
        framesRequested: settled.framesRequested,
        settleMs: Math.round(settleMs),
      },
      idle,
      swaps,
      scroll,
      pass: { lastMs: final.lastPassMs, maxMs: final.maxPassMs },
      resources: { backend: final.backend.resources, layers: final.layers },
      afterStop: { layers: document.querySelectorAll("[data-abgin-layer]").length, observers: h.counts().observers },
    };
  });
  const browser = info.project.name;
  writeFileSync(
    info.outputPath(`scene-measurements-${browser}.json`),
    `${JSON.stringify({ schema: "abgin-scene-measurements/1", browser, version: page.context().browser()?.version(), ...result }, null, 2)}\n`,
  );
  expect(result.surfaces).toBe(48);
  expect(result.classes).toEqual({ B0: 12, B1: 24, B2: 12 });
  expect(result.idle).toMatchObject({ engineFrames: 0, rafCalls: 0, passes: 0 });
  expect(result.swaps.invalidations).toBeGreaterThanOrEqual(10);
  expect(result.scroll.renders).toBe(0);
  expect(result.afterStop).toEqual({
    layers: 0,
    observers: { MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 },
  });
});
