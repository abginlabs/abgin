// Phase 05 measurements of material and adaptation (written to test output: material-measurements-<browser>.json)
// and reference screenshots of the presets (Chromium only, test output). Headless browsers on the
// test machine's GPU; timings are CPU times of the backend calls (no GPU timer queries) and indicative only (D-59).
// Device-class budgets belong to Phase 09.

import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

// Timing runs: recorded with one worker (pnpm exec playwright test glass-material-measure --workers=1); in the
// parallel suite they only check their invariants, so they get more time than the default 30 s.
test.describe.configure({ timeout: 60000 });

const PRESETS = ["regular", "clear", "frosted", "brand"] as const;
const BRAND = `[data-material="brand"] { --ab-material-opacity: 0.35; --ab-material-blur: 8px; --ab-material-saturation: 1.5; --ab-material-dim: 0.15; --ab-optics-blur: 4px; --ab-optics-specular: 0.9; }`;

const grid = (n: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<button type="button" class="btn btn-sm" style="position: absolute; left: ${20 + (i % 6) * 190}px; top: ${20 + Math.floor(i / 6) * 140}px">Surface ${i}</button>`,
  ).join("");

test("material measurements: backdrop readback, adaptation cost, material switching, continuous sources, idle", async ({
  page,
}, info) => {
  await glassPage(
    page,
    `<style>${BRAND}</style><div id="region" data-appearance="glass">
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
    const round = (v: number, digits = 2) => Number(v.toFixed(digits));
    const photo = async (seed: number) =>
      h.painted(1920, 1080, (x) => {
        const g = x.createLinearGradient(0, 0, 1920, 1080);
        g.addColorStop(0, `hsl(${seed} 70% 50%)`);
        g.addColorStop(1, `hsl(${seed + 140} 70% 60%)`);
        x.fillStyle = g;
        x.fillRect(0, 0, 1920, 1080);
        x.fillStyle = "rgba(255, 255, 255, 0.6)";
        for (let i = 0; i < 1920; i += 48) x.fillRect(i, 0, 6, 1080);
        x.font = "bold 40px sans-serif";
        x.fillStyle = "#111";
        for (let j = 60; j < 1080; j += 80) x.fillText("Abgin material measurement", 40, j);
      });
    const [first, second] = await Promise.all([photo(200), photo(20)]);
    img.src = first;
    await img.decode();
    video.src = await h.video("red");
    await Promise.race([video.play(), new Promise((resolve) => setTimeout(resolve, 3000))]);
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.stats().layered === 25, 10000);
    const backend = state.backend!;
    // Continuous source: the playing video reads its backdrop at most every 200 ms.
    const c0 = backend.stats();
    // The CPU time of each read as issued (the asynchronous ones only start the copy), sampled every frame.
    const issueMs: number[] = [];
    const renders0 = backend.renders;
    let seen = c0.backdropReads;
    const until = performance.now() + 2000;
    while (performance.now() < until) {
      await h.frame();
      const now = backend.stats();
      if (now.backdropReads > seen) issueMs.push(now.lastBackdropReadMs);
      seen = now.backdropReads;
    }
    const c1 = backend.stats();
    issueMs.sort((a, b) => a - b);
    const continuous = {
      ms: 2000,
      uploads: c1.uploads - c0.uploads,
      backdropReads: c1.backdropReads - c0.backdropReads,
      asyncReads: c1.asyncBackdropReads - c0.asyncBackdropReads,
      meanReadMs: round((c1.backdropReadMs - c0.backdropReadMs) / Math.max(1, c1.backdropReads - c0.backdropReads), 3),
      issueMedianMs: round(issueMs[Math.floor(issueMs.length / 2)] ?? Number.NaN, 3),
      issueMaxMs: round(issueMs[issueMs.length - 1] ?? Number.NaN, 3),
      renders: backend.renders - renders0,
    };
    video.pause();
    // The paused video's material settles with a few redraws (at most 3 s); measure after that.
    await new Promise((resolve) => setTimeout(resolve, 3500));
    await h.quiet(state);
    // A static source swap: one upload and one backdrop read (1920 x 1080 texture, read at its 120 x 68 level).
    const s0 = backend.stats();
    img.src = second;
    await h.waitFor(() => backend.stats().uploads > s0.uploads && controller.stats().dirty === 0, 6000);
    await h.quiet(state);
    const s1 = backend.stats();
    const staticSwap = {
      uploads: s1.uploads - s0.uploads,
      backdropReads: s1.backdropReads - s0.backdropReads,
      readMs: round(s1.lastBackdropReadMs, 3),
      uploadMs: round(s1.lastUploadMs, 1),
    };
    // Re-render all 25 surfaces with adaptation on and off (an optical token on the region forces the pass).
    // The render that a change causes, sampled every frame until the backend is quiet: the one that drew the most
    // surfaces (a paused video's material may settle afterwards with a few one-surface redraws).
    const measure = async (change: () => void) => {
      const before = backend.renders;
      change();
      let best = { surfaces: 0, ms: 0 };
      let seen = before;
      let still = 0;
      for (let i = 0; i < 600 && (seen === before || still < 3 || document.getAnimations().length); i++) {
        await h.frame();
        if (backend.renders > seen) {
          seen = backend.renders;
          still = 0;
          if (backend.lastRendered.length >= best.surfaces)
            best = { surfaces: backend.lastRendered.length, ms: backend.stats().lastRenderMs };
        } else still++;
      }
      return best;
    };
    const pass = async (value: string) => {
      const samples: { surfaces: number; ms: number }[] = [];
      for (let i = 0; i < 5; i++) {
        samples.push(
          await measure(() => {
            region.style.setProperty("--ab-optics-ior", i % 2 ? "1.6" : "1.5");
            region.style.setProperty("--ab-material-adaptivity", value);
          }),
        );
      }
      const ms = samples.map((x) => x.ms).sort((a, b) => a - b);
      return { medianMs: round(ms[2]!), maxMs: round(ms[4]!), surfaces: Math.min(...samples.map((x) => x.surfaces)) };
    };
    const adaptationOff = await pass("0");
    const adaptationOn = await pass("1");
    // Material switching: every preset on the region; no upload and no backdrop read.
    const m0 = backend.stats();
    const switching: Record<string, number> = {};
    for (const preset of ["clear", "frosted", "brand", "regular"]) {
      const r = await measure(() => {
        region.dataset["material"] = preset;
      });
      switching[preset] = round(r.ms);
      switching[`${preset}Surfaces`] = r.surfaces;
    }
    await h.quiet(state);
    const m1 = backend.stats();
    // Idle: two seconds without changes.
    await new Promise((resolve) => setTimeout(resolve, 300));
    const i0 = { renders: backend.renders, reads: backend.stats().backdropReads, raf: h.counts().frames };
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const idle = {
      ms: 2000,
      renders: backend.renders - i0.renders,
      backdropReads: backend.stats().backdropReads - i0.reads,
      rafCalls: h.counts().frames - i0.raf,
    };
    const resources = {
      webglContexts: h.counts().contexts.filter((c) => c === "webgl2" || c === "webgl").length,
      textures: backend.stats().textures,
      backendResources: backend.resources,
      errors: backend.stats().errors,
    };
    controller.stop();
    return {
      renderer: backend.stats().renderer,
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      continuous,
      staticSwap,
      rerenderAll: { adaptationOff, adaptationOn },
      materialSwitch: {
        renderMs: switching,
        uploads: m1.uploads - m0.uploads,
        backdropReads: m1.backdropReads - m0.backdropReads,
      },
      idle,
      resources,
      afterStop: {
        contexts: backend.stats().contexts,
        textures: backend.stats().textures,
        resources: backend.resources,
      },
    };
  });
  const browser = info.project.name;
  writeFileSync(
    info.outputPath(`material-measurements-${browser}.json`),
    `${JSON.stringify(
      {
        schema: "abgin-material-measurements/1",
        browser,
        version: page.context().browser()?.version(),
        conditions: `headless, up to ${String(info.config.workers)} workers; 24 surfaces over a 1920 x 1080 image (object-fit cover, 1200 x 600 box) plus one over a playing video`,
        ...result,
      },
      null,
      2,
    )}\n`,
  );
  expect(result.continuous.backdropReads).toBeLessThanOrEqual(Math.ceil(result.continuous.ms / 200) + 1);
  // After the first read, a continuously changing source is read asynchronously.
  expect(result.continuous.asyncReads).toBeGreaterThanOrEqual(result.continuous.backdropReads - 1);
  expect(result.staticSwap).toMatchObject({ uploads: 1, backdropReads: 1 });
  expect(result.rerenderAll.adaptationOn.surfaces).toBe(25);
  expect(result.materialSwitch).toMatchObject({ uploads: 0, backdropReads: 0 });
  expect(result.idle).toEqual({ ms: 2000, renders: 0, backdropReads: 0, rafCalls: 0 });
  expect(result.resources.webglContexts).toBe(1);
  expect(result.resources.errors).toEqual([]);
  expect(result.afterStop).toEqual({ contexts: 0, textures: 0, resources: 0 });
});

test("reference screenshots: every preset with the CSS material and the WebGL 2 material, light and dark, and adaptation", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium", "Screenshots are recorded once, in Chromium.");
  await glassPage(
    page,
    `<style>${BRAND}</style><div id="wrap" style="padding: 10px; width: 760px">
       <div id="stage" style="position: relative; width: 760px; height: 220px">
         <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 760px; height: 220px">
         <div id="region" data-appearance="glass" style="position: absolute; inset: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; padding: 16px">
           ${PRESETS.map((p) => `<div data-material="${p}" style="display: flex; flex-direction: column; gap: 12px"><button type="button" class="btn">${p}</button><button type="button" class="btn btn-primary">Primary</button><button type="button" class="btn btn-warning">Warning</button></div>`).join("")}
         </div>
       </div>
     </div>`,
  );
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.painted(760, 220, (x) => {
      const sky = x.createLinearGradient(0, 0, 760, 0);
      sky.addColorStop(0, "#0b1d3a");
      sky.addColorStop(0.5, "#f2c14e");
      sky.addColorStop(1, "#f7f7f2");
      x.fillStyle = sky;
      x.fillRect(0, 0, 760, 220);
      x.fillStyle = "#111";
      for (let i = 0; i < 760; i += 14) x.fillRect(i, 150, 4, 70);
      x.fillStyle = "#e63946";
      x.font = "bold 30px sans-serif";
      x.fillText("Material presets over a declared image", 20, 120);
    });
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
  await shoot("presets-css-light");
  await page.evaluate(() => (document.getElementById("wrap")!.dataset["theme"] = "dark"));
  await shoot("presets-css-dark");
  await page.evaluate(async () => {
    document.getElementById("wrap")!.dataset["theme"] = "light";
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.stats().layered === 12, 5000);
  });
  await shoot("presets-webgl-light");
  await page.evaluate(() => (document.getElementById("wrap")!.dataset["theme"] = "dark"));
  await shoot("presets-webgl-dark");
  await page.evaluate(() => {
    document.getElementById("region")!.style.setProperty("--ab-material-adaptivity", "0");
  });
  await shoot("presets-webgl-dark-adaptivity-0");
  const layered = await page.evaluate(
    () =>
      (document as unknown as Record<symbol, import("@abgin/glass").GlassController>)[
        Symbol.for("abgin.glass")
      ]?.stats().layered,
  );
  expect(layered).toBe(12);
});
