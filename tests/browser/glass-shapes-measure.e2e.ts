// Phase 06 measurements of geometry (written to test output: geometry-measurements-<browser>.json) and reference
// screenshots (Chromium only, test output). Headless browsers on the test machine's GPU; timings
// are CPU times of the engine and backend calls (no GPU timer queries) and indicative only (D-59). Device-class
// budgets belong to Phase 09.

import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

// Timing runs: recorded with one worker (pnpm exec playwright test glass-shapes-measure --workers=1); in the parallel
// suite they only check their invariants, so they get more time than the default 30 s.
test.describe.configure({ timeout: 90000 });

/** A 1200 x 600 stage with an image source, a glass group of `n` circles, a morphing surface, and a plain one. */
const STAGE = (n: number) => `
  <div id="stage" style="position: relative; width: 1200px; height: 600px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 1200px; height: 600px; object-fit: none; object-position: 0 0">
    <div id="region" data-appearance="glass" data-theme="light">
      <div id="group" data-glass-group style="position: absolute; left: 20px; top: 40px; display: flex; flex-wrap: wrap; gap: 8px; width: 520px">
        ${Array.from({ length: n }, (_, i) => `<button type="button" class="btn btn-circle" style="width: 56px; height: 56px">${i}</button>`).join("")}
      </div>
      <button type="button" class="btn" id="m" data-glass-morph="circle" style="position: absolute; left: 640px; top: 40px; width: 280px; height: 64px">Morph</button>
      <button type="button" class="btn" id="s" style="position: absolute; left: 640px; top: 160px; width: 280px; height: 64px">Surface</button>
    </div>
  </div>`;

test("geometry measurements: shape, morph, and group updates, render cost by group size, shared resources, idle", async ({
  page,
}, info) => {
  const sizes = [1, 2, 4, 8, 16];
  const results: Record<string, unknown> = {};
  for (const n of sizes) {
    await glassPage(page, STAGE(n));
    const r = await page.evaluate(async (n) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const round = (v: number, d = 2) => Number(v.toFixed(d));
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.painted(1200, 600, (x) => {
        const g = x.createLinearGradient(0, 0, 1200, 600);
        g.addColorStop(0, "hsl(210 70% 50%)");
        g.addColorStop(1, "hsl(30 80% 60%)");
        x.fillStyle = g;
        x.fillRect(0, 0, 1200, 600);
        x.fillStyle = "rgba(255, 255, 255, 0.6)";
        for (let i = 0; i < 1200; i += 40) x.fillRect(i, 0, 6, 600);
      });
      await img.decode();
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.waitFor(() => (state.backend?.renders ?? 0) > 0 && (n < 2 || controller.stats().groups === 1), 10000);
      await h.quiet(state);
      const b = state.backend!;
      const group = document.getElementById("group")!;
      const region = document.getElementById("region")!;
      const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? Number.NaN;
      const renderAfter = async (label: string, change: () => void, ready = () => true) => {
        const before = b.renders;
        change();
        try {
          await h.waitFor(() => b.renders > before && ready(), 3000);
        } catch (error) {
          throw new Error(
            `${n} members, ${label}: no draw from the original backend (${controller.stats().backend.state}).`,
            { cause: error },
          );
        }
      };
      // Render cost of everything (group, morph surface, plain surface): an optical token on the region.
      const render: number[] = [];
      for (let i = 0; i < 7; i++) {
        await renderAfter(`optical token sample ${i}`, () => {
          region.style.setProperty("--ab-optics-ior", i % 2 ? "1.6" : "1.5");
        });
        render.push(b.stats().lastRenderMs);
        await h.quiet(state);
      }
      // A group update: the members move (their gap changes); pass time includes the re-measurement.
      const groupPass: number[] = [];
      const groupRender: number[] = [];
      // (A single member does not move when the gap changes, so there is nothing to update.)
      for (let i = 0; n >= 2 && i < 7; i++) {
        const member = group.querySelectorAll("button")[1]!;
        const start = member.getBoundingClientRect();
        let target = start;
        await renderAfter(
          `group gap sample ${i}`,
          () => {
            group.style.gap = `${i % 2 ? 8 : 10}px`;
            target = member.getBoundingClientRect();
            if (start.x === target.x && start.y === target.y) throw new Error("The new gap did not move the member.");
          },
          () => {
            const drawn = controller.inspect(member);
            return drawn?.path === "group" && drawn.rect.x === target.x && drawn.rect.y === target.y;
          },
        );
        groupPass.push(controller.stats().lastPassMs);
        groupRender.push(b.stats().lastRenderMs);
        await h.quiet(state);
      }
      // A morph step: no DOM change and no re-measurement, one layer redrawn.
      const m = document.getElementById("m")!;
      // Start at the opposite endpoint, so the first sample always changes the measured shape.
      const from = controller.inspect(m)!.shape.morph === 0 ? 1 : 0;
      const morphPass: number[] = [];
      const morphRender: number[] = [];
      for (let i = 0; i < 9; i++) {
        const progress = from === 0 ? i / 8 : 1 - i / 8;
        await renderAfter(`morph progress ${progress}`, () => {
          controller.morph(m, progress);
        });
        if (controller.inspect(m)!.shape.morph !== progress) throw new Error(`Morph did not reach ${progress}.`);
        morphPass.push(controller.stats().lastPassMs);
        morphRender.push(b.stats().lastRenderMs);
        await h.frame();
      }
      // A shape update: the plain surface's radius token changes (re-measured).
      const s = document.getElementById("s")!;
      const shapePass: number[] = [];
      for (let i = 0; i < 7; i++) {
        await renderAfter(`radius token sample ${i}`, () => {
          s.style.setProperty("--ab-glass-radius", `${i % 2 ? 12 : 20}px`);
        });
        shapePass.push(controller.stats().lastPassMs);
        await h.quiet(state);
      }
      // CPU cost of the geometry math alone: morph interpolation and the field of a group per pixel.
      const { boxShape, interpolateShape, sceneField } = await import("glass-internal/shape");
      const a = boxShape("circle", 0, 0, 64, 64);
      const z = boxShape("rect", 0, 0, 280, 64, [12, 12, 12, 12]);
      let t0 = performance.now();
      for (let i = 0; i < 100000; i++) interpolateShape(a, z, (i % 100) / 100);
      const interpolateUs = ((performance.now() - t0) / 100000) * 1000;
      const shapes = Array.from({ length: n }, (_, i) =>
        boxShape("circle", (i % 8) * 64, Math.floor(i / 8) * 64, 56, 56),
      );
      t0 = performance.now();
      for (let i = 0; i < 20000; i++)
        sceneField((i * 7) % 520, (i * 13) % 130, shapes, { distance: 16, smoothness: 1 });
      const fieldUs = ((performance.now() - t0) / 20000) * 1000;
      // Idle.
      await h.quiet(state);
      const i0 = { renders: b.renders, frames: h.counts().frames, passes: controller.stats().passes };
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const idle = {
        ms: 1500,
        renders: b.renders - i0.renders,
        frames: h.counts().frames - i0.frames,
        passes: controller.stats().passes - i0.passes,
      };
      const stats = controller.stats();
      const resources = {
        webglContexts: h.counts().contexts.filter((c) => c === "webgl2" || c === "webgl").length,
        textures: b.stats().textures,
        layers: document.querySelectorAll("canvas[data-abgin-layer]").length,
        grouped: stats.grouped,
        groups: stats.groups,
        errors: b.stats().errors,
      };
      controller.stop();
      return {
        renderAllMs: round(median(render)),
        groupUpdate: n >= 2 ? { passMs: round(median(groupPass)), renderMs: round(median(groupRender)) } : null,
        morphStep: { passMs: round(median(morphPass)), renderMs: round(median(morphRender)) },
        shapeUpdatePassMs: round(median(shapePass)),
        cpu: { interpolateUs: round(interpolateUs, 3), sceneFieldUs: round(fieldUs, 3) },
        idle,
        resources,
        afterStop: { contexts: b.stats().contexts, textures: b.stats().textures, resources: b.resources },
      };
    }, n);
    results[`members-${n}`] = r;
    // Rendering including the GPU: a canvas source is redrawn in the same task as its invalidation, and reading one
    // pixel of the group's layer waits for the GPU. The upload (constant) and the readback are part of the time.
    await glassPage(
      page,
      STAGE(n).replace(
        /<img id="src"[^>]*>/,
        '<canvas id="src" data-backdrop-source width="1200" height="600" style="position: absolute; inset: 0; width: 1200px; height: 600px"></canvas>',
      ),
    );
    const sync = await page.evaluate(async (n) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const canvas = document.getElementById("src") as HTMLCanvasElement;
      const x = canvas.getContext("2d")!;
      const paint = (i: number) => {
        x.fillStyle = `hsl(${i * 20} 70% 50%)`;
        x.fillRect(0, 0, 1200, 600);
        x.fillStyle = "rgba(255, 255, 255, 0.6)";
        for (let k = 0; k < 1200; k += 40) x.fillRect(k, 0, 6, 600);
      };
      paint(0);
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.waitFor(() => (state.backend?.renders ?? 0) > 0 && (n < 2 || controller.stats().groups === 1), 10000);
      await h.quiet(state);
      const layer = (document.querySelector("#group > canvas[data-abgin-layer]") ??
        document.querySelector("#group button canvas[data-abgin-layer]")) as HTMLCanvasElement;
      const times: number[] = [];
      for (let i = 0; i < 9; i++) {
        paint(i);
        const t0 = performance.now();
        controller.invalidateSource(canvas);
        layer.getContext("2d")!.getImageData(0, 0, 1, 1);
        times.push(performance.now() - t0);
        await h.frame();
      }
      controller.stop();
      times.sort((a, b) => a - b);
      return {
        medianMs: Number((times[4] ?? Number.NaN).toFixed(2)),
        maxMs: Number((times[8] ?? Number.NaN).toFixed(2)),
      };
    }, n);
    (results[`members-${n}`] as Record<string, unknown>)["syncRenderWithGpu"] = sync;
  }
  const browser = info.project.name;
  writeFileSync(
    info.outputPath(`geometry-measurements-${browser}.json`),
    `${JSON.stringify(
      {
        schema: "abgin-geometry-measurements/1",
        browser,
        version: page.context().browser()?.version(),
        conditions: `headless, up to ${String(info.config.workers)} workers; 1200 x 600 image source; a glass group of 1 to 16 circles (56 px), a morphing surface, and a plain surface`,
        results,
      },
      null,
      2,
    )}\n`,
  );
  for (const [key, value] of Object.entries(results)) {
    const v = value as {
      idle: { renders: number; frames: number; passes: number };
      resources: { webglContexts: number; textures: number; groups: number; grouped: number; errors: string[] };
      afterStop: { contexts: number; textures: number; resources: number };
    };
    const n = Number(key.split("-")[1]);
    expect(v.idle, key).toMatchObject({ renders: 0, frames: 0, passes: 0 });
    expect(v.resources.webglContexts, key).toBe(1);
    expect(v.resources.textures, key).toBe(1);
    expect(v.resources.groups, key).toBe(n >= 2 ? 1 : 0);
    expect(v.resources.grouped, key).toBe(n >= 2 ? n : 0);
    expect(v.resources.errors, key).toEqual([]);
    expect(v.afterStop, key).toEqual({ contexts: 0, textures: 0, resources: 0 });
  }
});

test("shader compile cost: the one-shape program of pages without groups, and the program for groups", async ({
  page,
}, info) => {
  await glassPage(page, "");
  const r = await page.evaluate(async () => {
    const { VERTEX_SHADER, fragmentShader } = await import("glass-internal/webgl-shaders");
    const out: Record<string, { ok: boolean; seeded: boolean; compileMs: number[]; firstDrawMs: number[] }> = {};
    for (let round = 0; round < 3; round++) {
      for (const max of [1, 16]) {
        const entry = (out[`shapes${max}`] ??= { ok: true, seeded: true, compileMs: [], firstDrawMs: [] });
        const gl = Object.assign(document.createElement("canvas"), { width: 64, height: 64 }).getContext("webgl2")!;
        // A unique constant in the code defeats the program caches of the browser, ANGLE, and the driver: cold cost.
        const source = fragmentShader(max);
        const fragment = source.replace(
          "float a = clamp(baseAlpha",
          `float a = ${(Math.random() + 1e-3).toFixed(6)} * 1e-12 + clamp(baseAlpha`,
        );
        entry.seeded &&= fragment !== source;
        const started = performance.now();
        const program = gl.createProgram();
        for (const [type, code] of [
          [gl.VERTEX_SHADER, VERTEX_SHADER],
          [gl.FRAGMENT_SHADER, fragment],
        ] as const) {
          const shader = gl.createShader(type)!;
          gl.shaderSource(shader, code);
          gl.compileShader(shader);
          gl.attachShader(program, shader);
        }
        gl.bindAttribLocation(program, 0, "aCorner");
        gl.linkProgram(program);
        entry.ok &&= Boolean(gl.getProgramParameter(program, gl.LINK_STATUS));
        const linked = performance.now();
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(gl.getUniformLocation(program, "uSize"), 64, 64);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        entry.compileMs.push(Math.round(linked - started));
        entry.firstDrawMs.push(Math.round(performance.now() - linked));
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    }
    return out;
  });
  writeFileSync(
    info.outputPath(`shader-compile-${info.project.name}.json`),
    `${JSON.stringify({ browser: info.project.name, cold: r }, null, 2)}\n`,
  );
  for (const [name, entry] of Object.entries(r)) {
    expect(entry.ok, name).toBe(true);
    expect(entry.seeded, name).toBe(true);
  }
});

test("reference screenshots: shapes, morph states, merged and split groups, and the CSS fallback", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "chromium", "Screenshots are recorded once, in Chromium.");
  const button = (id: string, x: number, y: number, w: number, h: number, attrs: string, label: string, css = "") =>
    `<button type="button" class="btn btn-primary" id="${id}" ${attrs} style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; padding: 0; ${css}">${label}</button>`;
  await glassPage(
    page,
    `<div id="wrap" style="padding: 10px; width: 760px">
       <div id="stage" style="position: relative; width: 760px; height: 300px">
         <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 760px; height: 300px">
         <div id="region" data-appearance="glass" data-theme="light">
           <div id="shapes">
             ${button("rect", 20, 20, 160, 64, 'data-glass-shape="rect"', "Rect", "--ab-glass-radius: 14px")}
             ${button("capsule", 200, 24, 180, 56, 'data-glass-shape="capsule"', "Capsule")}
             ${button("circle", 400, 20, 64, 64, 'data-glass-shape="circle"', "C")}
             ${button("squircle", 484, 20, 120, 96, 'data-glass-shape="squircle"', "Squircle", "--ab-glass-radius: 30px")}
           </div>
           <button type="button" class="btn" id="m" data-glass-morph="circle" style="position: absolute; left: 20px; top: 130px; width: 300px; height: 60px; --ab-glass-morph-align: start">Morph</button>
           <div id="group" data-glass-group style="position: absolute; left: 360px; top: 140px; display: flex; gap: 8px">
             ${Array.from({ length: 4 }, (_, i) => `<button type="button" class="btn btn-circle" style="width: 56px; height: 56px">${"ABCD"[i]}</button>`).join("")}
           </div>
         </div>
       </div>
     </div>`,
  );
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.painted(760, 300, (x) => {
      const g = x.createLinearGradient(0, 0, 760, 0);
      g.addColorStop(0, "#0b1d3a");
      g.addColorStop(0.5, "#f2c14e");
      g.addColorStop(1, "#f7f7f2");
      x.fillStyle = g;
      x.fillRect(0, 0, 760, 300);
      x.fillStyle = "#111";
      for (let i = 0; i < 760; i += 14) x.fillRect(i, 230, 4, 70);
      x.fillStyle = "#e63946";
      x.font = "bold 28px sans-serif";
      x.fillText("Glass geometry over a declared image", 20, 250);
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
  await shoot("css-fallback");
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as Record<string, unknown>)["glass"] = controller;
    await h.waitFor(() => controller.stats().groups === 1, 6000);
    await h.quiet(state);
  });
  await shoot("shapes-merged");
  for (const t of [0, 0.25, 0.5, 0.75]) {
    await page.evaluate((t) => {
      (window as unknown as { glass: import("@abgin/glass").GlassController }).glass.morph(
        document.getElementById("m")!,
        t,
      );
    }, t);
    await shoot(`morph-${String(t * 100).padStart(3, "0")}`);
  }
  await page.evaluate(() => {
    (window as unknown as { glass: import("@abgin/glass").GlassController }).glass.morph(
      document.getElementById("m")!,
      null,
    );
    document.getElementById("group")!.style.gap = "40px";
  });
  await shoot("split");
  const groups = await page.evaluate(
    () => (window as unknown as { glass: import("@abgin/glass").GlassController }).glass.stats().groups,
  );
  expect(groups).toBe(1);
});
