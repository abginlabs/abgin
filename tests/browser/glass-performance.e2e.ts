// Phase 09: what rendering costs, counted instead of timed wherever that is possible (hit tests, copies, uploads, requests),
// and adaptive quality with a backend that is made slow. Timings are in tests/bench.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { pageErrors } from "./helpers.ts";

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
}
// These tests load the GPU: one worker per browser.
test.describe.configure({ mode: "default", timeout: 120_000 });

// Use Playwright's page fixture to release the high-resolution context even on a failing assertion.
const highDpiTest = test.extend({
  context: async ({ browser, baseURL }, use) => {
    const context = await browser.newContext({
      deviceScaleFactor: 2,
      viewport: { width: 1280, height: 720 },
      ...(baseURL ? { baseURL } : {}),
    });
    try {
      await use(context);
    } finally {
      await context.close();
    }
  },
});

interface StageOptions {
  /** Number of buttons, or their styles. */
  buttons?: number | readonly string[];
  attrs?: string;
  source?: "image" | "canvas";
  /** Intrinsic size of the source; it is shown at 1000 x 500. */
  size?: readonly [number, number];
  extra?: string;
  css?: string;
}

const STAGE = ({ buttons = 8, attrs = "", source = "image", extra = "", css = "" }: StageOptions): string => {
  const list = typeof buttons === "number" ? Array.from({ length: buttons }, () => "") : buttons;
  return `
  <style>
    #stage { position: relative; width: 1000px; height: 500px; margin: 10px }
    #src { position: absolute; left: 0; top: 0; width: 1000px; height: 500px; object-fit: fill }
    #content { position: relative; padding: 10px }
    #above { height: 10px; transition: height 1s linear }
    #above.move { height: 110px }
    #region { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px }
    .btn { width: 120px; height: 48px }
    ${css}
  </style>
  <div id="stage">
    ${source === "image" ? `<img id="src" data-backdrop-source alt="">` : `<canvas id="src" data-backdrop-source width="500" height="250"></canvas>`}
    ${extra}
    <div id="content"><div id="above"></div>
      <div id="region" data-appearance="glass" data-theme="light" ${attrs}>
        ${list.map((style, i) => `<button type="button" class="btn" id="b${String(i)}" style="${style}">Button ${String(i)}</button>`).join("\n        ")}
      </div>
    </div>
  </div>`;
};

/** Opens the stage and starts the engine; resolves when every surface that can be drawn is drawn. */
async function start(page: Page, options: StageOptions = {}, expected?: number): Promise<void> {
  await page.mouse.move(1270, 710);
  await glassPage(page, STAGE(options));
  const count = typeof options.buttons === "object" ? options.buttons.length : (options.buttons ?? 8);
  await page.evaluate(
    async ([source, w, hgt, layers]) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const paint = (
        x: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
        width: number,
        height: number,
      ) => {
        const g = x.createLinearGradient(0, 0, width, height);
        g.addColorStop(0, "rgb(230, 200, 120)");
        g.addColorStop(1, "rgb(40, 90, 160)");
        x.fillStyle = g;
        x.fillRect(0, 0, width, height);
      };
      const src = document.getElementById("src")!;
      if (source === "image") {
        (src as HTMLImageElement).src = await h.painted(w, hgt, (x) => {
          paint(x, w, hgt);
        });
        await (src as HTMLImageElement).decode();
      } else paint((src as HTMLCanvasElement).getContext("2d")!, 500, 250);
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      (window as unknown as { glass: Glass }).glass = { controller, state };
      await h.waitFor(() => controller.stats().layered === layers, 8000);
      await h.quiet(state);
    },
    [options.source ?? "image", ...(options.size ?? [1000, 500]), expected ?? count] as const,
  );
}

test("hit tests: nine per surface for a change, three while surfaces move, none at rest", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page, { buttons: 8 });
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    let hits = 0;
    let movingHits: Map<number, number> | undefined;
    const prototype = Document.prototype as unknown as Record<string, (...args: number[]) => Element[]>;
    const original = prototype["elementsFromPoint"]!;
    prototype["elementsFromPoint"] = function (this: Document, ...args: number[]) {
      hits++;
      if (movingHits) {
        const pass = controller.stats().passes;
        movingHits.set(pass, (movingHits.get(pass) ?? 0) + 1);
      }
      return original.apply(this, args);
    };
    const settle = async () => {
      await h.quiet(state);
      const n = hits;
      hits = 0;
      return n;
    };
    await settle();
    controller.refresh();
    const change = await settle();
    // Step the actual height transition one small interval per browser frame. Keep the samples
    // inside the reuse time and distance limits even when CI stalls between rendered frames.
    const above = document.getElementById("above")!;
    above.classList.add("move");
    const animation = above.getAnimations()[0];
    const duration = animation?.effect?.getComputedTiming().activeDuration;
    if (!animation || typeof duration !== "number" || duration <= 0) {
      throw new Error("The height transition did not start.");
    }
    animation.pause();
    await animation.ready;
    animation.currentTime = 0;

    const firstPass = controller.stats().passes;
    const requestFrame = window.requestAnimationFrame.bind(window);
    const realNow = performance.now.bind(performance);
    const started = realNow();
    let elapsed = 0;
    let lastFrame: number | undefined;
    const sampledPasses = new Map<number, number>();
    movingHits = sampledPasses;
    window.requestAnimationFrame = (callback) =>
      requestFrame((time) => {
        if (!movingHits) {
          callback(time);
          return;
        }
        if (time !== lastFrame) {
          lastFrame = time;
          elapsed += 16;
          animation.currentTime = Math.min(elapsed, duration);
        }
        performance.now = () => started + elapsed;
        try {
          callback(time);
        } finally {
          performance.now = realNow;
        }
      });
    try {
      while (elapsed < duration) await h.frame();
      await h.frame();
    } finally {
      movingHits = undefined;
      window.requestAnimationFrame = requestFrame;
      performance.now = realNow;
      animation.finish();
    }
    const lastPass = controller.stats().passes;
    const moving = Array.from(
      { length: lastPass - firstPass },
      (_, index) => sampledPasses.get(firstPass + index + 1) ?? 0,
    );
    hits = 0;
    await new Promise((resolve) => setTimeout(resolve, 600));
    const rest = await settle();
    const frames = controller.stats().framesRequested;
    await h.frames(30);
    const idle = { hits, frames: controller.stats().framesRequested - frames };
    prototype["elementsFromPoint"] = original;
    moving.sort((a, b) => a - b);
    return { change, moving, rest, idle, layered: controller.stats().layered };
  });
  expect(r.change).toBe(72);
  expect(r.moving.length).toBeGreaterThan(10);
  // Most passes take three samples per surface; the first takes all of them.
  expect(r.moving[Math.floor(r.moving.length / 2)]).toBe(24);
  expect(r.moving.at(-1)).toBeLessThanOrEqual(72);
  // The last step of the movement and the surfaces at rest: complete samples, and then nothing runs.
  expect(r.rest).toBeLessThanOrEqual(2 * 72 + 24);
  expect(r.idle).toEqual({ hits: 0, frames: 0 });
  expect(r.layered).toBe(8);
  expect(errors).toEqual([]);
});

test("moving surfaces: an element that grows under them without a mutation is found within three frames", async ({
  page,
}) => {
  await start(page, {
    buttons: 6,
    extra: `<div id="cover"></div>`,
    css: `#cover { position: absolute; left: 0; top: 0; width: 160px; height: 0; background: rgb(20, 20, 20); transition: height 1s linear }
          .grow #cover { height: 400px }`,
  });
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const buttons = [...document.querySelectorAll<HTMLElement>("#region .btn")];
    const cover = document.getElementById("cover")!;
    const at = [1 / 6, 1 / 2, 5 / 6];
    /** What complete sampling says now: some sample of the surface hits the cover. */
    const covered = (el: HTMLElement): boolean => {
      const b = el.getBoundingClientRect();
      return at.some((fy) =>
        at.some((fx) => document.elementsFromPoint(b.x + b.width * fx, b.y + b.height * fy).includes(cover)),
      );
    };
    document.getElementById("stage")!.classList.add("grow");
    document.getElementById("above")!.classList.add("move");
    const late = buttons.map(() => 0);
    let longest = 0;
    const end = performance.now() + 1400;
    while (performance.now() < end) {
      await h.frame();
      await new Promise((resolve) => setTimeout(resolve));
      buttons.forEach((el, i) => {
        const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas");
        const shown = layer !== null && layer.style.visibility !== "hidden";
        late[i] = shown && covered(el) ? late[i]! + 1 : 0;
        longest = Math.max(longest, late[i]);
      });
    }
    await h.waitFor(() => controller.stats().dirty === 0, 3000);
    await h.frames(3);
    return {
      longest,
      wrong: buttons.filter((el) => (controller.inspect(el)!.path === "layer") === covered(el)).length,
      covered: buttons.filter(covered).length,
    };
  });
  test.info().annotations.push({ type: "cover-frames", description: String(r.longest) });
  // A sample is at most two passes old; one more frame may pass before the surface itself is compared.
  expect(r.longest).toBeLessThanOrEqual(3);
  expect(r.covered).toBeGreaterThan(0);
  expect(r.covered).toBeLessThan(6);
  expect(r.wrong).toBe(0);
});

test("several surfaces: one copy of the drawing buffer per render, and the same pixels as when drawn alone", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const sizes = Array.from(
    { length: 20 },
    (_, i) => `width: ${String(60 + ((i * 37) % 170))}px; height: ${String(30 + ((i * 23) % 70))}px`,
  );
  await start(page, { buttons: sizes });
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const buttons = [...document.querySelectorAll<HTMLElement>("#region .btn")];
    const copies = { stage: 0, layers: 0 };
    const prototype = CanvasRenderingContext2D.prototype as unknown as Record<string, (...args: unknown[]) => void>;
    const original = prototype["drawImage"]!;
    prototype["drawImage"] = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (this.canvas.hasAttribute("data-abgin-layer")) copies.layers++;
      else if (args[0] instanceof HTMLCanvasElement && !this.canvas.isConnected) copies.stage++;
      original.apply(this, args);
    };
    const reset = () => {
      const c = { ...copies };
      copies.stage = copies.layers = 0;
      return c;
    };
    controller.refresh();
    await h.quiet(state);
    reset();
    const region = document.getElementById("region")!;
    // A change of the material draws every surface in one render.
    const renders = state.backend!.renders;
    region.style.setProperty("--ab-optics-blur", "7px");
    controller.refresh();
    await h.waitFor(() => state.backend!.renders > renders, 4000);
    await h.quiet(state);
    const together = { ...reset(), renders: state.backend!.renders - renders };
    const pixels = buttons.map((el) => h.layerPixels(el)!);
    let worst = 0;
    let worstComposited = 0;
    let worstSample: { surface: number; pixel: number; before: number[]; after: number[] } | null = null;
    let sum = 0;
    let values = 0;
    let alone = { stage: 0, layers: 0 };
    for (const [i, el] of buttons.entries()) {
      const before = state.backend!.renders;
      // Drawn alone: its own glow changes nothing else.
      el.style.setProperty("--ab-optics-blur", "9px");
      controller.refresh(el);
      await h.waitFor(() => state.backend!.renders > before, 4000);
      el.style.removeProperty("--ab-optics-blur");
      controller.refresh(el);
      await h.quiet(state);
      alone = { stage: alone.stage + copies.stage, layers: alone.layers + copies.layers };
      reset();
      const now = h.layerPixels(el)!;
      const was = pixels[i]!;
      if (now.width !== was.width || now.height !== was.height) return null;
      for (let k = 0; k < now.data.length; k++) {
        const d = Math.abs(now.data[k]! - was.data[k]!);
        const start = k - (k % 4);
        if (d > worst) {
          worst = d;
          worstSample = {
            surface: i,
            pixel: start / 4,
            before: [...was.data.slice(start, start + 4)],
            after: [...now.data.slice(start, start + 4)],
          };
        }
        if (k % 4 !== 3) {
          const a = was.data[start + 3]! / 255;
          const b = now.data[start + 3]! / 255;
          // Compositing over black and white bounds the displayed difference over any solid backdrop.
          const onBlack = was.data[k]! * a - now.data[k]! * b;
          const onWhite = onBlack + 255 * (b - a);
          worstComposited = Math.max(worstComposited, Math.abs(onBlack), Math.abs(onWhite));
        }
        sum += d;
        values++;
      }
    }
    prototype["drawImage"] = original;
    return {
      together,
      alone,
      worst,
      worstComposited,
      worstSample,
      mean: sum / values,
      canvas: state.backend!.stats().canvas,
    };
  });
  if (!r) throw new Error("The size of a layer changed.");
  test.info().annotations.push({ type: "batch-copy", description: JSON.stringify(r) });
  expect(r.together).toEqual({ stage: 1, layers: 20, renders: 1 });
  expect(r.alone).toEqual({ stage: 0, layers: 40 });
  expect(r.worst).toBeLessThanOrEqual(2);
  expect(r.mean).toBeLessThan(0.05);
  expect(errors).toEqual([]);
});

test("large still images are uploaded at the resolution they are shown at, and again when it is not enough", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // Four source pixels per CSS pixel.
  await start(page, { buttons: 2, size: [4000, 2000] });
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const bytes = (w: number, hgt: number) => Math.round((w * hgt * 4 * 4) / 3);
    const el = document.getElementById("b0")!;
    const small = state.backend!.stats();
    const colors = (): number[] => [0.2, 0.5, 0.8].flatMap((f) => h.layerMean(el, f - 0.1, 0.3, f + 0.1, 0.7));
    const reduced = colors();
    // The same part of the image with every source pixel on its own device pixel.
    const img = document.getElementById("src")!;
    img.style.width = "4000px";
    img.style.height = "2000px";
    await h.waitFor(() => state.backend!.stats().uploads > small.uploads, 5000);
    await h.quiet(state);
    const full = state.backend!.stats();
    img.style.width = img.style.height = "";
    await h.waitFor(() => controller.inspect(el)!.path === "layer" && controller.stats().dirty === 0, 5000);
    await h.quiet(state);
    const back = state.backend!.stats();
    return {
      small: small.textureBytes / bytes(2000, 1000),
      full: full.textureBytes / bytes(4000, 2000),
      uploads: [small.uploads, full.uploads, back.uploads],
      difference: Math.max(...colors().map((c, i) => Math.abs(c - reduced[i]!))),
    };
  });
  expect(r.small).toBeCloseTo(1, 2);
  expect(r.full).toBeCloseTo(1, 2);
  // Returning to the smaller size keeps the better texture: no upload.
  expect(r.uploads).toEqual([1, 2, 2]);
  expect(r.difference).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

highDpiTest(
  "idle: large rendering buffers are released after two seconds, without a frame, and come back unchanged",
  async ({ page }) => {
    // Two layers of 1920 x 440 device pixels: more than the megapixel that is kept.
    await start(page, { buttons: ["width: 960px; height: 220px", "width: 960px; height: 220px"] });
    const r = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const backend = state.backend!;
      const region = document.getElementById("region")!;
      const el = document.getElementById("b0")!;
      const redraw = async (blur: string) => {
        const renders = backend.renders;
        region.style.setProperty("--ab-optics-blur", blur);
        controller.refresh();
        await h.waitFor(() => backend.renders > renders, 4000);
        const sizes = { canvas: backend.stats().canvas, stage: backend.stats().stage };
        await h.quiet(state);
        return sizes;
      };
      const busy = await redraw("7px");
      const before = h.layerPixels(el)!;
      const renders = backend.renders;
      const frames = controller.stats().framesRequested;
      await new Promise((resolve) => setTimeout(resolve, 4500));
      const idle = backend.stats();
      const waited = { frames: controller.stats().framesRequested - frames, renders: backend.renders - renders };
      const kept = h.layerPixels(el)!;
      await redraw("6.5px");
      const back = await redraw("7px");
      const after = h.layerPixels(el)!;
      const difference = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        let worst = 0;
        for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i]! - b[i]!));
        return worst;
      };
      return {
        busy,
        idle: { canvas: idle.canvas, stage: idle.stage, contexts: idle.contexts, textures: idle.textures },
        waited,
        kept: difference(before.data, kept.data),
        after: difference(before.data, after.data),
        back,
      };
    });
    expect(r.busy.canvas[0] * r.busy.canvas[1]).toBeGreaterThan(1024 * 1024);
    expect(r.busy.stage[0] * r.busy.stage[1]).toBeGreaterThan(1024 * 1024);
    // The context and the texture stay; the buffers go.
    expect(r.idle).toEqual({ canvas: [256, 256], stage: [0, 0], contexts: 1, textures: 1 });
    expect(r.waited).toEqual({ frames: 0, renders: 0 });
    // Nothing was drawn; reading a canvas twice may round differently in Chromium.
    expect(r.kept).toBeLessThanOrEqual(1);
    expect(r.after).toBeLessThanOrEqual(1);
    expect(r.back).toEqual(r.busy);
  },
);

test("motion is loaded only for surfaces that move, once, and glass is complete without it", async ({ page }) => {
  const errors = pageErrors(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  // Glass's own chunks. The spring math in @abgin/core/motion is small and loads with glass, as spring.js did.
  const count = (name: string) => requests.filter((r) => r.endsWith(`/glass/dist/${name}`)).length;

  await start(page, { buttons: 2, attrs: 'data-glass-motion="none"' });
  const still = await page.evaluate(async () => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b0")!;
    controller.motion.press(el, true);
    const moved = await controller.motion.animate(el, { x: 10 });
    return {
      moved,
      info: controller.motion.inspect(el),
      stats: controller.motion.stats(),
      layered: controller.stats().layered,
    };
  });
  expect(still.moved).toBe(false);
  expect(still.layered).toBe(2);
  expect(still.info).toMatchObject({ enabled: false, managed: false, x: 0, scale: 1 });
  expect(still.stats).toMatchObject({ managed: 0, listening: false, channels: 0 });
  expect(["motion-scene.js", "motion.js", "gestures.js"].map(count)).toEqual([0, 0, 0]);

  requests.length = 0;
  await start(page, { buttons: 2 });
  const moving = await page.evaluate(async () => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b0")!;
    const moved = await controller.motion.animate(el, { x: 10 });
    return { moved, info: controller.motion.inspect(el) };
  });
  expect(moving.moved).toBe(true);
  expect(moving.info).toMatchObject({ enabled: true, managed: true, x: 10 });
  expect(["motion-scene.js", "motion.js", "gestures.js"].map(count)).toEqual([1, 1, 1]);

  // Motion appears on a page that had none: it is loaded then.
  requests.length = 0;
  await start(page, { buttons: 2, attrs: 'data-glass-motion="none"' });
  const later = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b0")!;
    document.getElementById("region")!.removeAttribute("data-glass-motion");
    await h.waitFor(() => controller.motion.inspect(el)!.managed, 5000);
    return controller.motion.animate(el, { x: 6 });
  });
  expect(later).toBe(true);
  expect(count("motion-scene.js")).toBe(1);

  // The chunk is slow: glass does not wait for it, and moves once it is there.
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/motion-scene.js", async (route) => {
    await held;
    await route.continue();
  });
  await start(page, { buttons: 2 });
  const early = await page.evaluate(() => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    return controller.motion.inspect(document.getElementById("b0")!)!.managed;
  });
  expect(early).toBe(false);
  release();
  const arrived = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b0")!;
    await h.waitFor(() => controller.motion.inspect(el)!.managed, 5000);
    return controller.motion.animate(el, { x: 4 });
  });
  expect(arrived).toBe(true);
  await page.unroute("**/motion-scene.js");

  // The chunk cannot be loaded: complete glass, nothing moves, no error reaches the page.
  await page.route("**/motion-scene.js", (route) => route.abort());
  await start(page, { buttons: 2 });
  const without = await page.evaluate(async () => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b0")!;
    return {
      moved: await controller.motion.animate(el, { x: 10 }),
      path: controller.inspect(el)!.path,
      layered: controller.stats().layered,
      state: controller.stats().backend.state,
    };
  });
  expect(without).toEqual({ moved: false, path: "layer", layered: 2, state: "ready" });
  expect(errors).toEqual([]);
});

test("modules: CSS-only pages request no script; repeated switching requests every engine module once and keeps one context", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(new URL(request.url()).pathname);
  });
  await page.goto("/tests/browser/fixtures/css-only.html");
  expect(await page.locator(".btn").evaluate((el) => getComputedStyle(el).backdropFilter)).not.toBe("none");
  expect(scripts).toEqual([]);

  await glassPage(
    page,
    STAGE({ buttons: 4, attrs: "" }).replace('data-appearance="glass"', 'data-appearance="standard"'),
  );
  scripts.length = 0;
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red", "blue", 1000, 500);
    await (document.getElementById("src") as HTMLImageElement).decode();
    const { descriptor } = await h.webgl();
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [descriptor], gracePeriod: 100 });
    const region = document.getElementById("region")!;
    const runs: unknown[] = [];
    for (let i = 0; i < 6; i++) {
      region.dataset["appearance"] = "glass";
      await h.waitFor(() => loader.controller?.stats().layered === 4, 8000);
      const glass = {
        listeners: h.documentListeners(),
        layers: document.querySelectorAll("[data-abgin-layer]").length,
      };
      region.dataset["appearance"] = "standard";
      await h.waitFor(() => loader.state === "idle", 8000);
      await h.frames(2);
      runs.push({
        ...glass,
        after: h.documentListeners(),
        left: document.querySelectorAll("[data-abgin-layer]").length,
        frames: h.counts().frames,
      });
    }
    const frames = h.counts().frames;
    await new Promise((resolve) => setTimeout(resolve, 500));
    const out = { runs, idle: h.counts().frames - frames };
    loader.close();
    return out;
  });
  const runs = r.runs as { listeners: number; layers: number; after: number; left: number }[];
  expect(new Set(runs.map((run) => run.listeners)).size).toBe(1);
  expect(new Set(runs.map((run) => run.after)).size).toBe(1);
  expect(runs.every((run) => run.layers === 4 && run.left === 0)).toBe(true);
  expect(r.idle).toBe(0);
  for (const name of ["engine.js", "controller.js", "webgl-backend.js", "motion-scene.js"])
    expect(
      scripts.filter((s) => s.endsWith(`/${name}`)),
      name,
    ).toHaveLength(1);
  expect(errors).toEqual([]);
});

// Adaptive quality (D-84). The harness takes the backend out of it; here it takes part, with a render that is made slow.

/** Makes every render take `ms` of CPU time, and reports `backlog` unfinished frames. */
/** Renders real pixels while feeding the governor controlled CPU, GPU and frame-duration measurements. */
const load = (page: Page, duration: number, { cpu = 0, backlog = 0, level = "" } = {}) =>
  page.evaluate(
    async ({ duration, cpu, backlog, level }) => {
      const h = await import("glass-harness");
      const fixture = window as unknown as { glass: Glass; lastLoadFrame?: number };
      const { controller, state } = fixture.glass;
      const backend = state.backend!;
      const originalBacklog = backend.backlog?.bind(backend);
      const originalRender = backend.render.bind(backend);
      const originalNow = performance.now.bind(performance);
      const frameDuration = 17;
      const started = Math.max(performance.now(), (fixture.lastLoadFrame ?? -Infinity) + frameDuration);
      const src = document.getElementById("src") as HTMLCanvasElement;
      const x = src.getContext("2d")!;
      for (let i = 0; i * frameDuration < duration; i++) {
        x.fillStyle = `hsl(${String((i * 4) % 360)} 60% 50%)`;
        x.fillRect(0, 0, src.width, src.height);
        const time = started + i * frameDuration;
        fixture.lastLoadFrame = time;
        let measured = time;
        // Canvas invalidation draws synchronously. Model elapsed CPU work only on that path, so a busy CI
        // host cannot turn a fast-render or GPU-backlog scenario into the CPU-overload scenario.
        performance.now = () => measured;
        backend.backlog = () => backlog;
        backend.render = (surfaces) => {
          originalRender(surfaces);
          measured = time + cpu;
        };
        try {
          controller.invalidateSource(src);
        } finally {
          performance.now = originalNow;
          if (originalBacklog) backend.backlog = originalBacklog;
          else delete backend.backlog;
          backend.render = originalRender;
        }
        if (level && controller.stats().adaptive.level === level) return time - started;
        await h.frame();
      }
      return duration;
    },
    { duration, cpu, backlog, level },
  );

test("adaptive quality: sustained overload lowers `auto` surfaces only, pixels stay current, and the level recovers once", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page, {
    buttons: ["", "", ""],
    source: "canvas",
    extra: "",
  });
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { state } = (window as unknown as { glass: Glass }).glass;
    document.getElementById("b1")!.dataset["quality"] = "balanced";
    document.getElementById("b2")!.dataset["quality"] = "ultra";
    await h.quiet(state);
  });
  const paths = () =>
    page.evaluate(() => {
      const { controller } = (window as unknown as { glass: Glass }).glass;
      return {
        ...controller.stats().adaptive,
        paths: ["b0", "b1", "b2"].map((id) => {
          const s = controller.inspect(document.getElementById(id)!)!;
          return `${s.path}:${s.pathReason}`;
        }),
      };
    });
  const all = ["layer:layer", "layer:layer", "layer:layer"];
  // A fast backend never lowers the level.
  await load(page, 2500);
  expect(await paths()).toEqual({ level: "balanced", changes: 0, reason: "initial", paths: all });
  // A short overload does not either.
  await load(page, 450, { cpu: 16 });
  // The material settles with a few slow draws in the next seconds: not an animation, and no reason to lower the level.
  await page.waitForTimeout(3500);
  expect((await paths()).changes).toBe(0);
  // Sustained overload does, within about a second of it. At a device pixel ratio of 1 the next level is `lite`.
  const took = await load(page, 8000, { cpu: 16, level: "lite" });
  expect(took).toBeGreaterThan(900);
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    await h.quiet((window as unknown as { glass: Glass }).glass.state);
  });
  expect(await paths()).toEqual({
    level: "lite",
    changes: 1,
    reason: "cpu",
    paths: ["css:adaptive-lite", "layer:layer", "layer:layer"],
  });
  const lowered = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b0") as HTMLButtonElement;
    const style = getComputedStyle(el);
    let clicked = 0;
    el.addEventListener("click", () => clicked++);
    el.focus();
    el.click();
    // What explicit quality shows is the source as it is now.
    const src = document.getElementById("src") as HTMLCanvasElement;
    src.getContext("2d")!.fillStyle = "rgb(250, 20, 20)";
    src.getContext("2d")!.fillRect(0, 0, src.width, src.height);
    controller.invalidateSource(src);
    const pixel = h.layerPixel(document.getElementById("b2")!)!;
    const frames = controller.stats().framesRequested;
    await h.frames(60);
    return {
      material: style.backdropFilter,
      layers: el.querySelectorAll("canvas").length,
      focused: document.activeElement === el,
      outline: style.outlineStyle !== "none" || style.boxShadow !== "none",
      clicked,
      dominant: h.dominant(pixel),
      frames: controller.stats().framesRequested - frames,
    };
  });
  expect(lowered.material).not.toBe("none");
  expect(lowered).toMatchObject({ layers: 0, focused: true, outline: true, clicked: 1, dominant: "red" });
  // Nothing polls while it waits: at most the passes of the focus change.
  expect(lowered.frames).toBeLessThanOrEqual(3);
  // The overload is gone: one attempt after the cooldown, which holds.
  await expect.poll(async () => (await paths()).level, { timeout: 20_000, intervals: [250] }).toBe("balanced");
  await load(page, 2500);
  expect(await paths()).toEqual({ level: "balanced", changes: 2, reason: "recovery", paths: all });
  expect(errors).toEqual([]);
});

highDpiTest(
  "adaptive quality: a GPU that falls behind lowers the resolution first, at the right place and size",
  async ({ page }) => {
    const errors = pageErrors(page);
    await start(page, { buttons: 3, source: "canvas" });
    const sizes = () =>
      page.evaluate(() => {
        const { controller } = (window as unknown as { glass: Glass }).glass;
        return {
          level: controller.stats().adaptive.level,
          reason: controller.stats().adaptive.reason,
          layers: [...document.querySelectorAll<HTMLElement>("#region .btn")].map((el) => {
            const c = el.querySelector("canvas");
            const r = el.getBoundingClientRect();
            return c ? [c.width / r.width, c.height / r.height] : null;
          }),
        };
      });
    expect(await sizes()).toEqual({
      level: "balanced",
      reason: "initial",
      layers: [
        [2, 2],
        [2, 2],
        [2, 2],
      ],
    });
    await load(page, 8000, { backlog: 3, level: "economy" });
    await page.evaluate(async () => {
      const h = await import("glass-harness");
      await h.quiet((window as unknown as { glass: Glass }).glass.state);
    });
    expect(await sizes()).toEqual({
      level: "economy",
      reason: "gpu",
      layers: [
        [1, 1],
        [1, 1],
        [1, 1],
      ],
    });
    const region = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const src = document.getElementById("src") as HTMLCanvasElement;
      const el = document.getElementById("b1")!;
      src.getContext("2d")!.fillStyle = "rgb(20, 30, 250)";
      src.getContext("2d")!.fillRect(0, 0, src.width, src.height);
      controller.invalidateSource(src);
      const box = src.getBoundingClientRect();
      return {
        same: h.sameRegion(h.lastRegion(state, el), h.expectedRegion(src, el, [0, 0, box.width, box.height], 500, 250)),
        dominant: h.dominant(h.layerPixel(el)),
      };
    });
    expect(region).toEqual({ same: true, dominant: "blue" });
    // Still behind: the CSS material.
    await load(page, 8000, { backlog: 3, level: "lite" });
    await page.waitForTimeout(100);
    expect(await sizes()).toEqual({ level: "lite", reason: "gpu", layers: [null, null, null] });
    expect(errors).toEqual([]);
  },
);

test("adaptive quality: preferences and explicit levels win, and a level change never shows another surface's pixels", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page, { buttons: 4, source: "canvas", attrs: 'data-quality="balanced"' });
  await load(page, 2500, { cpu: 18, backlog: 5 });
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const explicit = { ...controller.stats().adaptive, layered: controller.stats().layered };
    // Reduced transparency: the opaque CSS material, whatever the level.
    document.getElementById("region")!.dataset["transparency"] = "reduced";
    await h.waitFor(() => controller.stats().layered === 0, 4000);
    const el = document.getElementById("b0")!;
    const reduced = { path: controller.inspect(el)!.path, filter: getComputedStyle(el).backdropFilter };
    document.getElementById("region")!.removeAttribute("data-transparency");
    await h.waitFor(() => controller.stats().layered === 4, 6000);
    await h.quiet(state);
    return { explicit, reduced };
  });
  expect(r.explicit).toEqual({ level: "balanced", changes: 0, reason: "initial", layered: 4 });
  expect(r.reduced).toEqual({ path: "css", filter: "none" });
});

test("performance lab (apps/playground/performance.html): the controls build the scene, and a measurement reports it", async ({
  page,
}, info) => {
  const errors = pageErrors(page);
  await page.goto("/apps/playground/dist/performance.html?software");
  const status = page.locator("#status");
  await expect(status).toHaveText("Ready", { timeout: 20_000 });
  const term = (name: string) => page.locator(`#state dt:text-is("${name}") + dd`);
  const files = () => page.locator("#files tbody th").allTextContents();
  await expect(term("Surfaces")).toHaveText("8 layer (layer)");
  await expect(term("GPU contexts")).toHaveText("1");
  await expect(term("Level of auto surfaces")).toHaveText(/^balanced \(initial, 0 changes\)$/);
  expect((await files()).filter((f) => /^(engine|webgl-backend|motion-scene)/.test(f))).toHaveLength(3);

  // Without motion the motion chunk is not loaded; in the standard appearance, nothing is.
  await page.getByLabel("without motion").check();
  await expect(status).toHaveText("Ready", { timeout: 20_000 });
  expect((await files()).filter((f) => /^(engine|webgl-backend|motion-scene)/.test(f))).toHaveLength(2);
  await page.getByLabel("standard").check();
  await expect(status).toHaveText("Ready", { timeout: 20_000 });
  await expect(term("Loader")).toHaveText("idle");
  await expect(term("GPU contexts")).toHaveText("0");
  expect((await files()).filter((f) => /^(engine|webgl-backend|motion-scene|optics)/.test(f))).toEqual([]);

  // A static scene with a still image: nothing is rendered while it is measured.
  await page.getByLabel("glass").check();
  await expect(status).toHaveText("Ready", { timeout: 20_000 });
  await page.getByRole("button", { name: "Measure for 3 seconds" }).click();
  await expect(status).toHaveText("Measured: 8 surfaces, image, static", { timeout: 20_000 });
  const row = (name: string) => page.locator(`#measurement tbody tr:has(th:text-is("${name}")) td`).first();
  await expect(row("renders, in total")).toHaveText("0");
  await expect(row("frames requested, in total")).toHaveText("0");
  await expect(row("uploads, in total")).toHaveText("0");

  // Surfaces that follow a layout transition.
  await page.getByLabel("layout transition").check();
  await page.getByRole("button", { name: "Measure for 3 seconds" }).click();
  await expect(status).toHaveText("Measured: 8 surfaces, image, layout", { timeout: 20_000 });
  expect(Number((await row("renders, in total").textContent())?.replace(/,/g, ""))).toBeGreaterThan(20);
  await expect(row("uploads, in total")).toHaveText("0");
  if (info.project.name === "chromium") {
    await page.screenshot({ path: info.outputPath("performance-lab.png"), fullPage: true });
  }
  expect(errors).toEqual([]);
});

// In a page of its own: this Firefox build crashes when axe and clicks on radio buttons meet (accessibility.e2e.ts).
test("performance lab: no axe violations", async ({ page }) => {
  await page.goto("/apps/playground/dist/performance.html?software");
  await expect(page.locator("#status")).toHaveText("Ready", { timeout: 20_000 });
  const audit = await new AxeBuilder({ page }).exclude("#scene").analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
});
