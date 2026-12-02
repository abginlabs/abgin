// Phase 08 measurements of the layout comparison (D-81), written to test output: layout-measurements-<browser>.json.
// Headless browsers on the test machine; CPU time of the engine, indicative only (D-59).

import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

test("layout measurements: cost of a comparison, of unrelated changes, and of following a layout animation", async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const results: Record<string, unknown> = {};
  for (const n of [1, 8, 32]) {
    await page.mouse.move(1275, 715);
    await glassPage(
      page,
      `<style>#tr { height: 10px; transition: height 0.5s linear } #tr.open { height: 70px }</style>
       <div style="position: relative; width: 1200px; height: 640px"><img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 1200px; height: 640px; object-fit: fill">
       <div style="position: relative"><div id="tr"></div><div data-appearance="glass" data-theme="light" style="display: flex; flex-wrap: wrap; gap: 12px; padding: 12px">
       ${Array.from({ length: n }, (_, i) => `<button type="button" class="btn" style="width: 120px; height: 48px">${i}</button>`).join("")}
       </div></div></div><p id="clock">0</p>`,
    );
    results[`surfaces-${n}`] = await page.evaluate(async (n) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.image("red", "blue", 1200, 640);
      await img.decode();
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.waitFor(() => controller.stats().layered === n, 10000);
      await h.quiet(state);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const clock = document.getElementById("clock")!;
      // Cost of one comparison: the time from a mutation to the end of its microtask, minus the same without the engine's
      // reads (a mutation of the engine's own layer, which is ignored).
      const time = async (mutate: (i: number) => void) => {
        const samples: number[] = [];
        for (let i = 0; i < 60; i++) {
          await h.frame();
          await new Promise((resolve) => setTimeout(resolve));
          document.body.getBoundingClientRect();
          const a = performance.now();
          mutate(i);
          // After the mutation observer's microtask.
          await Promise.resolve();
          await Promise.resolve();
          samples.push(performance.now() - a);
        }
        samples.sort((x, y) => x - y);
        return { median: samples[30]!, p95: samples[57]! };
      };
      const before = controller.stats();
      const unrelated = await time((i) => {
        (clock.firstChild as Text).data = String(i);
      });
      const layer = document.querySelector("canvas")!;
      const ignored = await time((i) => {
        layer.setAttribute("data-x", String(i));
      });
      const after = controller.stats();
      // Following a transition that moves every surface.
      const a = { ...controller.stats(), renders: state.backend!.renders };
      const uploads = state.backend!.stats().uploads;
      const passes: number[] = [];
      const el = document.getElementById("tr")!;
      el.className = "open";
      const movement = el.getAnimations().find((animation) => "transitionProperty" in animation);
      if (!movement) throw new Error("The measured height transition did not start.");
      await movement.ready;
      while (movement.playState === "running") {
        await h.frame();
        passes.push(controller.stats().lastPassMs);
      }
      await movement.finished;
      // The watcher expires after 30 stationary frames, which can take longer than a timer on software WebGL.
      await h.frames(40);
      const b = { ...controller.stats(), renders: state.backend!.renders };
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const c = controller.stats();
      passes.sort((x, y) => x - y);
      const reasons = [...new Set([...document.querySelectorAll(".btn")].map((el) => controller.inspect(el)!.path))];
      controller.stop();
      const round = (v: number) => Math.round(v * 1000) / 1000;
      return {
        unrelatedChangeMs: { median: round(unrelated.median), p95: round(unrelated.p95) },
        ignoredChangeMs: { median: round(ignored.median), p95: round(ignored.p95) },
        unrelatedFrames: after.framesRequested - before.framesRequested,
        unrelatedPasses: after.passes - before.passes,
        follow: {
          passMsMedian: round(passes[Math.floor(passes.length / 2)]!),
          passMsMax: round(passes.at(-1)!),
          passes: b.passes - a.passes,
          renders: b.renders - a.renders,
          uploads: state.backend ? state.backend.stats().uploads - uploads : 0,
        },
        idleAfter: [c.passes - b.passes, c.framesRequested - b.framesRequested],
        paths: reasons,
      };
    }, n);
  }
  writeFileSync(
    info.outputPath(`layout-measurements-${info.project.name}.json`),
    `${JSON.stringify(
      {
        schema: "abgin-layout-measurements/1",
        browser: info.project.name,
        version: page.context().browser()?.version(),
        conditions: `headless, up to ${String(info.config.workers)} workers; 1200 x 640 image source; 1, 8, and 32 buttons (120 x 48) with a WebGL 2 layer each`,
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
        unrelatedFrames: number;
        unrelatedPasses: number;
        idleAfter: number[];
        follow: { renders: number; uploads: number };
        paths: string[];
      }
    >,
  )) {
    expect([v.unrelatedFrames, v.unrelatedPasses], name).toEqual([0, 0]);
    expect(v.idleAfter, name).toEqual([0, 0]);
    expect(v.follow.renders, name).toBeGreaterThan(0);
    expect(v.follow.uploads, name).toBe(0);
    expect(v.paths, name).toEqual(["layer"]);
  }
});
