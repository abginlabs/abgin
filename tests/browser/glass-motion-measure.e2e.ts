// Phase 07 measurements of motion (written to test output: motion-measurements-<browser>.json), evidence of the scale
// and zoom correction (transform-measurements-<browser>.json), and reference screenshots (Chromium only). Headless
// browsers on the test machine's GPU; timings are CPU times of the engine and backend calls unless stated, and indicative
// only (D-59). Device-class budgets belong to Phase 09.

import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

// Recorded with one worker (pnpm exec playwright test glass-motion-measure --workers=1); in the parallel suite these only
// check their invariants.
test.describe.configure({ timeout: 120000 });

const STAGE = (n: number) => `
  <div id="stage" style="position: relative; width: 1200px; height: 640px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 1200px; height: 640px">
    <div id="region" data-appearance="glass" data-theme="light">
      ${Array.from(
        { length: n },
        (_, i) =>
          `<button type="button" class="btn" id="b${i}" style="position: absolute; left: ${20 + (i % 8) * 145}px; top: ${20 + Math.floor(i / 8) * 72}px; width: 120px; height: 52px; border-radius: 26px; padding: 0" ${i === 0 ? 'data-glass-drag="both"' : ""}>${i}</button>`,
      ).join("")}
      <div id="group" data-glass-group style="position: absolute; left: 20px; top: 480px; display: flex; gap: 12px; --ab-glass-merge-distance: 0px">
        ${Array.from({ length: 6 }, (_, i) => `<button type="button" class="btn btn-circle" id="g${i}" style="width: 56px; height: 56px">${i}</button>`).join("")}
      </div>
      <button type="button" class="btn" id="m" data-glass-morph="circle" style="position: absolute; left: 640px; top: 480px; width: 280px; height: 64px; border-radius: 32px">Morph</button>
    </div>
  </div>`;

test("motion measurements: springs, press, drag, scale, morph, and merge; frames, uploads, contexts, and idle", async ({
  page,
}, info) => {
  const results: Record<string, unknown> = {};
  for (const n of [1, 8, 32]) {
    await page.mouse.move(1275, 715);
    await glassPage(page, STAGE(n));
    results[`surfaces-${n}`] = await page.evaluate(async (n) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const round = (v: number, d = 3) => Number(v.toFixed(d));
      const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? Number.NaN;
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.painted(1200, 640, (x) => {
        const g = x.createLinearGradient(0, 0, 1200, 640);
        g.addColorStop(0, "hsl(210 70% 55%)");
        g.addColorStop(1, "hsl(30 80% 60%)");
        x.fillStyle = g;
        x.fillRect(0, 0, 1200, 640);
      });
      await img.decode();
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.waitFor(() => controller.motion.stats().managed >= n + 7 && controller.stats().groups === 1, 12000);
      await h.quiet(state);
      const b = state.backend!;
      const surfaces = Array.from({ length: n }, (_, i) => document.getElementById(`b${i}`)!);
      /** Runs a motion on its own and collects one sample per engine pass. */
      const measure = async (run: () => unknown) => {
        const start = {
          passes: controller.stats().passes,
          frames: controller.stats().framesRequested,
          uploads: b.stats().uploads,
          renders: b.renders,
          updates: controller.motion.stats().updates,
        };
        const pass: number[] = [];
        const update: number[] = [];
        const render: number[] = [];
        const active: number[] = [];
        const t0 = performance.now();
        const done = run();
        for (let i = 0; i < 240; i++) {
          await h.frames(1);
          const s = controller.motion.stats();
          pass.push(controller.stats().lastPassMs);
          update.push(s.lastUpdateMs);
          render.push(b.stats().lastRenderMs);
          active.push(s.channels);
          if (i > 3 && s.channels === 0) break;
        }
        await done;
        await h.quiet(state);
        return {
          ms: Math.round(performance.now() - t0),
          passes: controller.stats().passes - start.passes,
          framesRequested: controller.stats().framesRequested - start.frames,
          motionUpdates: controller.motion.stats().updates - start.updates,
          renders: b.renders - start.renders,
          uploads: b.stats().uploads - start.uploads,
          maxActiveChannels: Math.max(...active),
          passMs: { median: round(median(pass)), max: round(Math.max(...pass)) },
          motionUpdateMs: { median: round(median(update)), max: round(Math.max(...update)) },
          renderMs: { median: round(median(render)), max: round(Math.max(...render)) },
        };
      };
      const press = await measure(() => {
        for (const s of surfaces) controller.motion.press(s, true);
      });
      const release = await measure(() => {
        for (const s of surfaces) controller.motion.press(s, false);
      });
      const move = await measure(() => Promise.all(surfaces.map((s) => controller.motion.animate(s, { x: 12, y: 8 }))));
      await Promise.all(surfaces.map((s) => controller.motion.animate(s, { x: 0, y: 0 }, { instant: true })));
      await h.quiet(state);
      const scale = await measure(() => Promise.all(surfaces.map((s) => controller.motion.animate(s, { scale: 1.1 }))));
      await Promise.all(surfaces.map((s) => controller.motion.animate(s, { scale: 1 }, { instant: true })));
      await h.quiet(state);
      const morph = await measure(() => controller.motion.animate(document.getElementById("m")!, { morph: 0 }));
      const group = document.getElementById("group")!;
      const merge = await measure(() => controller.motion.merge(group, 24));
      const member = await measure(() => controller.motion.animate(document.getElementById("g5")!, { x: 60 }));
      const r0 = { frames: h.counts().frames, renders: b.renders, passes: controller.stats().passes };
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const idle = {
        ms: 1500,
        frames: h.counts().frames - r0.frames,
        renders: b.renders - r0.renders,
        passes: controller.stats().passes - r0.passes,
      };
      const resources = {
        webglContexts: h.counts().contexts.filter((c) => c === "webgl2").length,
        textures: b.stats().textures,
        programCapacity: b.stats().capacity,
        documentListeners: h.counts().documentListeners,
        layers: document.querySelectorAll("canvas[data-abgin-layer]").length,
      };
      controller.stop();
      return { press, release, move, scale, morph, merge, member, idle, resources, stopped: h.listenersOn(document) };
    }, n);
  }
  // The solver and the geometry alone.
  const cpu = await page.evaluate(async () => {
    const { advance, springFromResponse } = await import("glass-internal/spring");
    const { boxShape, deformShape } = await import("glass-internal/shape");
    const p = springFromResponse(0.3, 0.86);
    const n = 200000;
    let s: readonly [number, number] = [1, 0];
    const a = performance.now();
    for (let i = 0; i < n; i++) s = advance(s[0] + 1e-3, s[1], p, 1 / 60);
    const b = performance.now();
    const shape = boxShape("rect", 0, 0, 160, 56, [28, 28, 28, 28]);
    let w = 0;
    for (let i = 0; i < n; i++)
      w += deformShape(shape, { press: (i % 50) * 1e-3, stretchX: 0.01, stretchY: 0, maxInset: 4 }).hw;
    const c = performance.now();
    return { springStepUs: ((b - a) / n) * 1000, deformUs: ((c - b) / n) * 1000, sink: s[0] + w };
  });
  writeFileSync(
    info.outputPath(`motion-measurements-${info.project.name}.json`),
    `${JSON.stringify(
      {
        schema: "abgin-motion-measurements/1",
        browser: info.project.name,
        version: page.context().browser()?.version(),
        conditions: `headless, up to ${String(info.config.workers)} workers; 1200 x 640 image source; 1, 8, and 32 buttons (120 x 52), a group of 6 circles, a morphing surface; springs at their defaults`,
        cpu: { springStepUs: Number(cpu.springStepUs.toFixed(4)), deformUs: Number(cpu.deformUs.toFixed(4)) },
        results,
      },
      null,
      2,
    )}\n`,
  );
  for (const [name, v] of Object.entries(
    results as Record<
      string,
      {
        press: { uploads: number; framesRequested: number; passes: number };
        move: { uploads: number };
        scale: { uploads: number };
        morph: { uploads: number };
        merge: { uploads: number };
        idle: { frames: number; renders: number; passes: number };
        resources: { webglContexts: number; textures: number };
        stopped: number;
      }
    >,
  )) {
    for (const key of ["press", "move", "scale", "morph", "merge"] as const)
      expect(v[key].uploads, `${name} ${key}`).toBe(0);
    expect(v.idle, name).toEqual({ ms: 1500, frames: 0, renders: 0, passes: 0 });
    expect(v.resources, name).toMatchObject({ webglContexts: 1, textures: 1 });
    expect(v.stopped, name).toBe(0);
  }
});

test("scale and zoom evidence: DOM bounds, bitmap, and painted bounds of the original reproduction and its variants", async ({
  page,
}, info) => {
  const out: Record<string, unknown> = {};
  for (const [name, css] of [
    ["none", ""],
    ["transform: scale(1.5)", "transform: scale(1.5)"],
    ["transform: scale(0.75)", "transform: scale(0.75)"],
    ["scale: 1.5", "scale: 1.5"],
    ["zoom: 1.5", "zoom: 1.5"],
  ] as const) {
    await page.mouse.move(1275, 715);
    await glassPage(
      page,
      `<div style="position: relative; width: 500px; height: 240px; margin: 20px"><img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 500px; height: 240px"><div data-appearance="glass" data-theme="light"><button type="button" class="btn" id="s" style="position: absolute; left: 60px; top: 60px; width: 100px; height: 40px; padding: 0; border: 0; border-radius: 12px; box-shadow: none !important; transform-origin: 0 0; ${css}"></button></div></div>`,
    );
    await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.painted(500, 240, () => {}, "rgb(40, 110, 190)");
      await img.decode();
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      const el = document.getElementById("s")!;
      await h.waitFor(() => controller.inspect(el)?.path === "layer", 8000);
      await h.quiet(state);
    });
    const shown = (await page.screenshot()).toString("base64");
    const dom = await page.evaluate(() => {
      const el = document.getElementById("s")!;
      const layer = el.querySelector<HTMLCanvasElement>("canvas")!;
      const r = el.getBoundingClientRect();
      const c = layer.getBoundingClientRect();
      const box = (q: DOMRect) => [q.left, q.top, q.width, q.height].map((v) => Math.round(v * 100) / 100);
      return {
        layout: [el.offsetWidth, el.offsetHeight],
        surface: box(r),
        layer: box(c),
        bitmap: [layer.width, layer.height],
      };
    });
    await page.evaluate(() => {
      document.getElementById("s")!.style.visibility = "hidden";
    });
    await page.waitForTimeout(150);
    const hidden = (await page.screenshot()).toString("base64");
    const painted = await page.evaluate(
      async ({ shown, hidden }) => {
        const read = async (png: string) => {
          const img = new Image();
          img.src = `data:image/png;base64,${png}`;
          await img.decode();
          const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
          const x = c.getContext("2d", { willReadFrequently: true })!;
          x.drawImage(img, 0, 0);
          return { w: img.width, h: img.height, d: x.getImageData(0, 0, c.width, c.height).data };
        };
        const [a, b] = await Promise.all([read(shown), read(hidden)]);
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -1;
        let y1 = -1;
        for (let j = 0; j < a.h; j++)
          for (let i = 0; i < a.w; i++) {
            const k = (j * a.w + i) * 4;
            if (Math.max(...[0, 1, 2].map((c) => Math.abs(a.d[k + c]! - b.d[k + c]!))) <= 6) continue;
            x0 = Math.min(x0, i);
            y0 = Math.min(y0, j);
            x1 = Math.max(x1, i);
            y1 = Math.max(y1, j);
          }
        return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
      },
      { shown, hidden },
    );
    out[name] = { ...dom, painted };
    if (info.project.name === "chromium" && name === "transform: scale(1.5)") {
      writeFileSync(info.outputPath("scale-1.5-after.png"), Buffer.from(shown, "base64"));
    }
  }
  writeFileSync(
    info.outputPath(`transform-measurements-${info.project.name}.json`),
    `${JSON.stringify(
      {
        schema: "abgin-transform-measurements/1",
        browser: info.project.name,
        version: page.context().browser()?.version(),
        conditions: "a 100 x 40 px button (layout) over an image source; boxes are left, top, width, height in CSS px",
        results: out,
      },
      null,
      2,
    )}\n`,
  );
  for (const [name, v] of Object.entries(
    out as Record<string, { surface: number[]; layer: number[]; painted: number[]; bitmap: number[] }>,
  )) {
    for (let i = 0; i < 4; i++) {
      expect(Math.abs(v.layer[i]! - v.surface[i]!), `${name} layer`).toBeLessThanOrEqual(0.1);
      expect(Math.abs(v.painted[i]! - v.surface[i]!), `${name} painted`).toBeLessThanOrEqual(2);
    }
  }
});

test("reference screenshots: rest, pressed, hovered, dragged, morphing, merging, scaled and zoomed, and the lite fallback", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium", "screenshots are recorded in Chromium only");
  const html = (attrs: string) => `
    <div id="wrap" style="width: 760px; height: 330px; position: relative; padding: 0">
      <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 760px; height: 330px">
      <div id="region" data-appearance="glass" data-theme="light" ${attrs}>
        <button type="button" class="btn btn-lg" id="p" style="position: absolute; left: 30px; top: 30px; width: 180px; height: 64px; border-radius: 32px">Press</button>
        <button type="button" class="btn btn-primary btn-lg" id="h" style="position: absolute; left: 250px; top: 30px; width: 200px; height: 64px; border-radius: 18px; --ab-motion-glow: 1">Hover</button>
        <button type="button" class="btn btn-lg" id="d" data-glass-drag="both" style="position: absolute; left: 500px; top: 30px; width: 180px; height: 64px; border-radius: 32px; --ab-motion-stretch: 0.2">Drag</button>
        <button type="button" class="btn" id="m" data-glass-morph="circle" style="position: absolute; left: 30px; top: 130px; width: 220px; height: 64px; border-radius: 32px; --ab-glass-morph-align: start center">Morph</button>
        <div id="group" data-glass-group style="position: absolute; left: 290px; top: 130px; display: flex; gap: 16px; --ab-glass-merge-distance: 0px">
          ${["A", "B", "C"].map((t) => `<button type="button" class="btn btn-circle" id="g${t}" style="width: 64px; height: 64px">${t}</button>`).join("")}
        </div>
        <button type="button" class="btn" style="position: absolute; left: 30px; top: 235px; width: 100px; height: 40px; transform: scale(1.5); transform-origin: 0 0">1.5</button>
        <button type="button" class="btn" style="position: absolute; left: 220px; top: 245px; width: 100px; height: 40px; zoom: 1">1.0</button>
        <div style="position: absolute; left: 275px; top: 180px; zoom: 1.3"><button type="button" class="btn" style="width: 100px; height: 40px">zoom</button></div>
        <button type="button" class="btn" style="position: absolute; left: 540px; top: 245px; width: 100px; height: 40px; rotate: 6deg">rotated</button>
      </div>
    </div>`;
  const open = async (attrs = "") => {
    await page.mouse.move(1275, 715);
    await glassPage(page, html(attrs));
    await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.painted(760, 330, (x) => {
        const g = x.createLinearGradient(0, 0, 760, 330);
        g.addColorStop(0, "hsl(215 60% 45%)");
        g.addColorStop(1, "hsl(25 80% 62%)");
        x.fillStyle = g;
        x.fillRect(0, 0, 760, 330);
        x.fillStyle = "rgba(255, 255, 255, 0.5)";
        for (let i = 0; i < 760; i += 30) x.fillRect(i, 0, 3, 330);
      });
      await img.decode();
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      (window as unknown as { glass: unknown }).glass = { controller, state };
      await h.waitFor(() => controller.stats().backend.state !== "loading", 8000);
      await h.frames(20);
      await h.quiet(state).catch(() => {});
    });
  };
  const shoot = (name: string) => page.locator("#wrap").screenshot({ path: info.outputPath(`${name}.png`) });
  const still = () =>
    page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (
        window as unknown as {
          glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
        }
      ).glass;
      await h.frames(2);
      await h.waitFor(() => controller.motion.stats().channels === 0, 6000);
      await h.quiet(state);
    });
  const point = async (id: string): Promise<[number, number]> => {
    const b = (await page.locator(`#${id}`).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  await open();
  await shoot("motion-rest");
  let [x, y] = await point("p");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await still();
  await shoot("motion-pressed");
  await page.mouse.up();
  [x, y] = await point("h");
  await page.mouse.move(x - 50, y);
  await still();
  await shoot("motion-hover");
  [x, y] = await point("d");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 90, y + 20, { steps: 10 });
  await still();
  await shoot("motion-drag");
  await page.mouse.up();
  await page.mouse.move(1275, 715);
  await still();
  // Intermediate states, placed deterministically on the same channels the springs use.
  await page.evaluate(async () => {
    const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
      .glass;
    await controller.motion.animate(document.getElementById("m")!, { morph: 0.35 }, { instant: true });
    await controller.motion.merge(document.getElementById("group")!, 18, { instant: true });
    await controller.motion.animate(document.getElementById("gC")!, { x: 22 }, { instant: true });
  });
  await still();
  await shoot("motion-morph-merge");
  await open('data-quality="lite"');
  await shoot("motion-lite");
  await open('data-motion="reduced"');
  [x, y] = await point("p");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await still();
  await shoot("motion-reduced-pressed");
  await page.mouse.up();
});
