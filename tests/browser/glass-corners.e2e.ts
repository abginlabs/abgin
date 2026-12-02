// Phase 06 R01: corner geometry against the browser's own CSS rendering (D-77). The reference is not the CPU model: a
// plain box in a separate page without Abgin gets only the surface's computed corner values, the browser rasterizes
// it, and the pixels of the GPU layer (over an opaque source, its alpha is the coverage of its shape) are compared
// with it: every legal circular radius, CSS overlap scaling, shapes that change or morph, groups, both directions,
// device pixel ratio 2, the three appearances, and the CSS fallback for corners outside the supported geometry.

import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import type { CssGeometry, MaskError } from "glass-harness";
import { glassPage } from "./glass-helpers.ts";

// These tests load the GPU, read every pixel of their layers, and take a screenshot per comparison: one worker per
// browser runs them in order, with more time than the default 30 s.
test.describe.configure({ mode: "default", timeout: 90000 });

const MARGIN = 4;
const CIRCULAR_SAMPLES = 4;
/**
 * Largest coverage difference on one pixel, a quarter of a pixel at most: the field is within 0.06 of the exact area
 * coverage of these shapes, and the browsers' own anti-aliasing within 0.13 (Chrome, Edge) and 0.21 (Firefox).
 * A pixel outside the right silhouette differs by up to 1.
 */
const AA = (project: string): number => (project === "firefox" ? 0.25 : 0.2);

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

/** A 900 x 560 stage with an image source and a glass region. */
const STAGE = (inner: string, attrs = "") => `
  <div id="stage" ${attrs} style="position: relative; width: 900px; height: 560px; margin: 10px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 900px; height: 560px; object-fit: none; object-position: 0 0">
    <div id="region" data-appearance="glass" data-theme="light">${inner}</div>
  </div>`;

const at = (id: string, x: number, y: number, w: number, h: number, css = "", attrs = "") =>
  `<button type="button" class="btn" id="${id}" ${attrs} style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; padding: 0; ${css}"></button>`;

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
}

/** Starts the engine over a flat or painted 900 x 560 image. */
async function start(page: Page, color = "rgb(40, 120, 200)"): Promise<void> {
  await page.evaluate(async (color) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.painted(900, 560, () => {}, color);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as { glass: unknown }).glass = { controller, state };
    await h.waitFor(() => (state.backend?.renders ?? 0) > 0, 8000);
    await h.quiet(state);
  }, color);
}

/** Waits until transitions ended and the engine has drawn the latest change. */
const settle = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const { state } = (window as unknown as { glass: Glass }).glass;
    await h.frames(2);
    await h.waitFor(() => document.getAnimations().length === 0, 3000);
    await h.quiet(state);
  });

const geometry = (page: Page, id: string): Promise<CssGeometry> =>
  page.evaluate(async (id) => (await import("glass-harness")).cssGeometry(document.getElementById(id)!), id);

/** One page without Abgin per browser context, for the reference renderings. */
const references = new WeakMap<BrowserContext, Promise<Page>>();
const sampledContexts = new WeakMap<Page, Map<number, Promise<BrowserContext>>>();

test.afterEach(async ({ page }) => {
  for (const context of sampledContexts.get(page)?.values() ?? []) await (await context).close();
});

function referenceContext(page: Page, samplesPerAxis: number): Promise<BrowserContext> {
  let contexts = sampledContexts.get(page);
  if (!contexts) {
    contexts = new Map();
    sampledContexts.set(page, contexts);
  }
  let context = contexts.get(samplesPerAxis);
  if (!context) {
    context = page
      .evaluate(() => devicePixelRatio)
      .then((scale) =>
        page
          .context()
          .browser()!
          .newContext({
            deviceScaleFactor: scale * samplesPerAxis,
            viewport: { width: 100, height: 100 },
          }),
      );
    contexts.set(samplesPerAxis, context);
  }
  return context;
}

function waitForPaint(page: Page): Promise<void> {
  return page.evaluate(async () => {
    for (let frame = 0; frame < 2; frame++) {
      await new Promise<void>((ready) => {
        requestAnimationFrame(() => {
          ready();
        });
      });
    }
  });
}

/** The browser's rendering of CSS boxes, black on white, in a page without Abgin (base64 PNG). */
async function cssMask(
  page: Page,
  width: number,
  height: number,
  boxes: readonly { x: number; y: number; css: CssGeometry; clipPath?: string | undefined }[],
  samplesPerAxis = 1,
): Promise<string> {
  const clip = { x: 0, y: 0, width: width + 2 * MARGIN, height: height + 2 * MARGIN };
  try {
    const context = samplesPerAxis === 1 ? page.context() : await referenceContext(page, samplesPerAxis);
    const opened = references.get(context) ?? context.newPage();
    references.set(context, opened);
    const reference = await opened;
    await reference.bringToFront();
    // Keep the high-DPR viewport tightly sized to the CSS sample, including at a fixture device pixel ratio of 2.
    if (samplesPerAxis !== 1)
      await reference.setViewportSize({ width: Math.ceil(clip.width), height: Math.ceil(clip.height) });
    await reference.setContent(
      `<!doctype html><body style="margin: 0; background: #fff">${boxes
        .map(({ x, y, css, clipPath }) => {
          const corners = ["top-left", "top-right", "bottom-right", "bottom-left"]
            .map((c, i) => {
              const shape = css.shapes[i] ? `corner-${c}-shape: ${css.shapes[i]};` : "";
              return `border-${c}-radius: ${css.radii[i]}; ${shape}`;
            })
            .join(" ");
          const boundary = clipPath === undefined ? corners : `clip-path: ${clipPath};`;
          return `<div style="position: absolute; left: ${MARGIN + x}px; top: ${MARGIN + y}px; width: ${css.width}px; height: ${css.height}px; background: #000; ${boundary}"></div>`;
        })
        .join("")}</body>`,
    );
    await waitForPaint(reference);
    return (await reference.screenshot({ clip })).toString("base64");
  } finally {
    // Headed Firefox pauses animation frames in the background. Subsequent GPU checks need the fixture active.
    await page.bringToFront();
  }
}

/**
 * Compares a layer with browser-rendered CSS, averaging subpixel coverage before the comparison. Native CSS
 * rasterization quantizes edge coverage differently across Chromium renderers. The compositor test below still
 * compares the actual page at native resolution.
 */
async function compare(
  page: Page,
  id: string,
  samplesPerAxis = CIRCULAR_SAMPLES,
  clipPath?: string,
): Promise<{ css: CssGeometry; error: MaskError }> {
  const css = await geometry(page, id);
  const png = await cssMask(page, css.width, css.height, [{ x: 0, y: 0, css, clipPath }], samplesPerAxis);
  const error = await page.evaluate(
    async ({ id, png, margin, samplesPerAxis }) => {
      const h = await import("glass-harness");
      const layer = document.getElementById(id)!.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      return h.maskError(layer, png, margin, samplesPerAxis);
    },
    { id, png, margin: MARGIN, samplesPerAxis },
  );
  return { css, error };
}

const info = (page: Page, id: string) =>
  page.evaluate((id) => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById(id)!;
    const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
    return {
      path: controller.inspect(el)?.path,
      reason: controller.inspect(el)?.pathReason,
      kind: controller.inspect(el)?.shape.kind,
      canvas: layer !== null,
      shared: el.hasAttribute("data-abgin-shared"),
    };
  }, id);

/**
 * Composited page pixels with the surface shown and hidden: it may change only pixels that its CSS shape covers.
 * `outside` counts pixels outside the shape that changed by a quarter of what the surface changes inside it.
 */
async function composite(
  page: Page,
  id: string,
): Promise<{ outside: number; inside: number; insideUnchanged: number; typical: number }> {
  const css = await geometry(page, id);
  const box = (await page.locator(`#${id}`).boundingBox())!;
  const clip = {
    x: box.x - MARGIN,
    y: box.y - MARGIN,
    width: css.width + 2 * MARGIN,
    height: css.height + 2 * MARGIN,
  };
  const shown = (await page.screenshot({ clip })).toString("base64");
  await page.evaluate((id) => {
    document.getElementById(id)!.style.visibility = "hidden";
  }, id);
  await waitForPaint(page);
  const hidden = (await page.screenshot({ clip })).toString("base64");
  await page.evaluate((id) => {
    document.getElementById(id)!.style.visibility = "";
  }, id);
  const mask = await cssMask(page, css.width, css.height, [{ x: 0, y: 0, css }]);
  return page.evaluate(
    async ({ shown, hidden, mask }) => {
      const read = async (png: string) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
        const x = c.getContext("2d", { willReadFrequently: true })!;
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const [a, b, m] = await Promise.all([read(shown), read(hidden), read(mask)]);
      const at = (i: number) => Math.max(...[0, 1, 2].map((k) => Math.abs(a[i + k]! - b[i + k]!)));
      const covered = (i: number) => 1 - m[i]! / 255;
      const inner: number[] = [];
      for (let i = 0; i < m.length; i += 4) if (covered(i) >= 0.98) inner.push(at(i));
      inner.sort((x, y) => x - y);
      const typical = inner[Math.floor(inner.length / 2)] ?? 0;
      let outside = 0;
      // A pixel outside the shape changed by a quarter of what the surface changes inside it.
      for (let i = 0; i < m.length; i += 4) if (covered(i) <= 0.02 && at(i) > Math.max(2, typical / 4)) outside++;
      return { outside, inside: inner.length, insideUnchanged: inner.filter((d) => d <= 2).length, typical };
    },
    { shown, hidden, mask },
  );
}

function expectMatch(error: MaskError, tolerance: number, label: string): void {
  expect(error.disagree, `${label}: pixels on the wrong side of the edge`).toBe(0);
  expect(error.outside, `${label}: pixels drawn outside the CSS shape`).toBe(0);
  expect(error.missing, `${label}: CSS pixels left out`).toBe(0);
  expect(error.max, `${label}: largest coverage difference`).toBeLessThanOrEqual(tolerance);
}

/** id, x, y, width, height, CSS. Radii above half a side, on one or two opposite corners, and overlap scaling. */
const CASES: readonly [string, number, number, number, number, string][] = [
  ["symmetric", 10, 10, 100, 40, "border-radius: 12px"],
  ["asymmetric", 130, 10, 100, 40, "border-radius: 10px 0 30px 0"],
  ["single", 250, 10, 100, 100, "border-radius: 80px 0 0 0"],
  ["overlap", 370, 10, 120, 60, "border-radius: 80px 60px 40px 20px"],
  ["four", 510, 10, 200, 120, "border-radius: 10px 40px 70px 25px"],
  ["opposite", 10, 150, 100, 100, "border-radius: 80px 0 80px 0"],
  ["lens", 130, 150, 100, 100, "border-radius: 0 98px 0 98px"],
  ["small", 250, 150, 24, 16, "border-radius: 9px 0 14px 2px"],
  ["vertical", 300, 150, 40, 120, "border-radius: 0 34px 6px 0"],
  ["capsule", 370, 150, 160, 44, "border-radius: 9999px"],
  ["circle", 550, 150, 64, 64, "border-radius: 50%"],
  ["square", 640, 150, 90, 60, "border-radius: 0"],
  ["large", 10, 300, 400, 200, "border-radius: 150px 20px 60px 0"],
  ["full", 430, 300, 300, 120, "border-radius: 120px 0 0 120px"],
  ["percent", 750, 150, 80, 80, "border-radius: 60% 0 25% 10%"],
];

for (const dpr of [1, 2]) {
  test.describe(`device pixel ratio ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr, viewport: { width: 1280, height: 720 } });

    test("the GPU silhouette equals the browser's CSS rendering for every legal circular radius", async ({
      page,
    }, info_) => {
      const errors = pageErrors(page);
      await glassPage(page, STAGE(CASES.map((c) => at(...c)).join("")));
      const authored = await Promise.all(CASES.map(([id]) => geometry(page, id)));
      await start(page);
      const out: Record<string, unknown> = {};
      for (const [id] of CASES) {
        // Chromium can overpaint a high-DPR border-radius reference for this near-full opposite-corner pair.
        // At DPR 2, rasterize the same two 98px arcs via CSS clip-path. DPR 1 still checks the native border-radius.
        const clipPath =
          dpr === 2 && id === "lens" ? "path('M0 0 H2 A98 98 0 0 1 100 98 V100 H98 A98 98 0 0 1 0 2 Z')" : undefined;
        out[id] = { ...(await info(page, id)), ...(await compare(page, id, CIRCULAR_SAMPLES, clipPath)) };
      }
      test.info().annotations.push({ type: "corners", description: JSON.stringify(out) });
      const o = out as Record<string, { path: string; css: CssGeometry; error: MaskError }>;
      for (const [i, [id]] of CASES.entries()) {
        expect(o[id]!.path, id).toBe("layer");
        // The engine never changes the author's radii.
        expect(o[id]!.css, id).toEqual(authored[i]);
        expectMatch(o[id]!.error, AA(info_.project.name), id);
        for (const c of o[id]!.error.corners) expect(c, id).toBeLessThanOrEqual(AA(info_.project.name));
        expect(o[id]!.error.centerline, id).toBeLessThanOrEqual(AA(info_.project.name));
        expect(o[id]!.error.covered, id).toBeGreaterThan(100);
      }
      expect(errors).toEqual([]);
    });
  });
}

test("a radius as long as the side: the exact circle, where Chrome's own rasterizer is half a pixel off", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      at("f1", 10, 10, 100, 100, "border-radius: 0 100px 0 100px") +
        at("f2", 130, 10, 100, 100, "border-radius: 0 100px 0 0") +
        at("f3", 250, 10, 120, 100, "border-radius: 0 100px 0 100px"),
    ),
  );
  await start(page);
  const out: Record<string, unknown> = {};
  for (const id of ["f1", "f2", "f3"]) out[id] = { ...(await info(page, id)), ...(await compare(page, id, 1)) };
  test.info().annotations.push({ type: "corners-full", description: JSON.stringify(out) });
  const firefox = test.info().project.name === "firefox";
  for (const [id, v] of Object.entries(out as Record<string, { path: string; error: MaskError }>)) {
    expect(v.path, id).toBe("layer");
    // Firefox draws the circle CSS defines. Chrome and Edge fill up to 0.6 px more along such an arc (0.55 px from the
    // exact area coverage, at 99.9 px and above; 98 px is exact), so the GPU layer never covers more than CSS does.
    if (firefox) expectMatch(v.error, AA("firefox"), id);
    expect(v.error.outside, id).toBe(0);
    expect(v.error.max, id).toBeLessThanOrEqual(0.65);
  }
  expect(errors).toEqual([]);
});

test("squircle corners follow the browser's corner-shape rendering, with asymmetric and large radii", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      at(
        "s1",
        10,
        10,
        160,
        100,
        "--ab-glass-radius: 40px; box-shadow: none !important",
        'data-glass-shape="squircle"',
      ) +
        at(
          "s2",
          200,
          10,
          160,
          100,
          "--ab-glass-radius: 10px 0 70px 0; box-shadow: none !important",
          'data-glass-shape="squircle"',
        ) +
        at(
          "s3",
          400,
          10,
          100,
          100,
          "--ab-glass-radius: 80px 0 0 0; box-shadow: none !important",
          'data-glass-shape="squircle"',
        ),
    ),
  );
  await start(page);
  const supported = await page.evaluate(() => CSS.supports("corner-shape", "squircle"));
  // At native resolution Chromium quantizes squircle edge coverage to quarter steps. Render the same CSS at a
  // higher device scale for the geometric comparison, and check the actual composed page separately at native scale.
  const samplesPerAxis = supported ? 8 : 1;
  const out: Record<string, unknown> = {};
  // Without corner-shape the CSS corner is circular and a squircle is declared by the token only (a documented limit):
  // the layer is clipped by the CSS corner, and a corner that cuts off a backdrop sample keeps the CSS material.
  const ids = supported ? ["s1", "s2", "s3"] : ["s1"];
  for (const id of ids) {
    const cpu = await page.evaluate(async (id) => {
      const h = await import("glass-harness");
      const surface = document.getElementById(id)!;
      const layer = surface.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      return h.fieldAlphaError(layer, await h.domShapes(layer, [surface]));
    }, id);
    out[id] = {
      ...(await info(page, id)),
      ...(await compare(page, id, samplesPerAxis)),
      diff: await composite(page, id),
      cpu,
    };
  }
  test
    .info()
    .annotations.push({ type: "corners-squircle", description: JSON.stringify({ supported, samplesPerAxis, out }) });
  const o = out as Record<
    string,
    { path: string; kind: string; error: MaskError; diff: { outside: number }; cpu: { max: number } }
  >;
  for (const id of ids) {
    expect(o[id]!.diff.outside, id).toBe(0);
    expect(o[id]!.path, id).toBe("layer");
    expect(o[id]!.kind, id).toBe("squircle");
    expect(o[id]!.cpu.max, `${id}: CPU field coverage in 8-bit alpha levels`).toBeLessThanOrEqual(2);
    // Browsers flatten superellipses into curves; the field is the exact superellipse.
    if (supported) expectMatch(o[id]!.error, 0.3, id);
  }
  expect(errors).toEqual([]);
});

test("unsupported corners use the CSS material: no layer, no stale pixels, and back when they become supported", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      at("ellipse", 10, 10, 100, 40, "border-radius: 50%") +
        at("axes", 130, 10, 100, 60, "border-radius: 40px / 20px") +
        at("calc", 250, 10, 100, 60, "border-radius: calc(50% - 10px)") +
        at("oneaxis", 370, 10, 120, 60, "border-radius: 12px 12px 30px 12px / 12px 12px 20px 12px") +
        at("bevel", 510, 10, 120, 60, "border-radius: 20px; corner-shape: bevel") +
        at("mixed", 650, 10, 120, 60, "border-radius: 20px; corner-shape: round squircle") +
        at("ok", 10, 100, 100, 40, "border-radius: 10px 0 30px 0"),
    ),
  );
  const authored: Record<string, CssGeometry> = {};
  for (const id of ["ellipse", "axes", "calc", "oneaxis", "bevel", "mixed"]) authored[id] = await geometry(page, id);
  await start(page);
  const shapes = await page.evaluate(() => CSS.supports("corner-shape", "bevel"));
  const ids = ["ellipse", "axes", "calc", "oneaxis", ...(shapes ? ["bevel", "mixed"] : [])];
  const fallback: Record<string, unknown> = {};
  for (const id of ids) fallback[id] = { ...(await info(page, id)), css: await geometry(page, id) };
  // Supported, unsupported, and supported again on one element; no canvas may stay behind while it is unsupported.
  const steps: Record<string, unknown> = {};
  steps["ok"] = { ...(await info(page, "ok")), ...(await compare(page, "ok")) };
  await page.evaluate(() => {
    const el = document.getElementById("ok")!;
    const record = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    const loop = () => {
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      const elliptical = getComputedStyle(el).borderTopLeftRadius.includes(" ");
      // A visible layer while the computed corner is elliptical would be a stale GPU silhouette.
      if (elliptical && layer && layer.style.visibility !== "hidden") record.push("stale");
      if (record.length < 1000 && el.isConnected) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    el.style.borderRadius = "40px / 20px";
  });
  await settle(page);
  steps["unsupported"] = await info(page, "ok");
  await page.evaluate(() => {
    document.getElementById("ok")!.style.borderRadius = "0 34px 6px 0";
  });
  await settle(page);
  steps["again"] = { ...(await info(page, "ok")), ...(await compare(page, "ok")) };
  const stale = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  test.info().annotations.push({
    type: "corners-fallback",
    description: JSON.stringify({ fallback, steps, stale, shapes }),
  });
  for (const id of ids) {
    expect(fallback[id], id).toMatchObject({ path: "css", reason: "corner-geometry-unsupported", canvas: false });
    expect((fallback[id] as { css: CssGeometry }).css, id).toEqual(authored[id]);
  }
  const s = steps as Record<string, { path: string; reason: string; canvas: boolean; error: MaskError }>;
  expect(s["ok"]!.path).toBe("layer");
  expect(s["unsupported"]).toMatchObject({ path: "css", reason: "corner-geometry-unsupported", canvas: false });
  expect(s["again"]!.path).toBe("layer");
  expectMatch(s["ok"]!.error, AA(test.info().project.name), "ok");
  expectMatch(s["again"]!.error, AA(test.info().project.name), "again");
  expect(stale).toEqual([]);
  expect(errors).toEqual([]);
});

test("dynamic radii: style, class, size, and transition changes end at the CSS shape, with no layer during a transition", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    `<style>.lopsided { border-radius: 10px 0 30px 0 !important; }</style>` +
      STAGE(at("d", 20, 20, 100, 40, "border-radius: 12px")),
  );
  await start(page);
  const out: Record<string, unknown> = {};
  const step = async (name: string, change: () => void) => {
    await page.evaluate(change);
    await settle(page);
    out[name] = { ...(await info(page, "d")), ...(await compare(page, "d")) };
  };
  await step("initial", () => {});
  await step("style", () => {
    document.getElementById("d")!.style.borderRadius = "10px 0 30px 0";
  });
  await step("resize", () => {
    const { style } = document.getElementById("d")!;
    style.width = "100px";
    style.height = "100px";
    style.borderRadius = "80px 0 0 0";
  });
  await step("overlap", () => {
    const { style } = document.getElementById("d")!;
    style.width = "120px";
    style.height = "60px";
    style.borderRadius = "80px 60px 40px 20px";
  });
  await step("class", () => {
    const el = document.getElementById("d")!;
    el.style.width = "100px";
    el.style.height = "40px";
    el.classList.add("lopsided");
  });
  await step("classRemoved", () => {
    document.getElementById("d")!.classList.remove("lopsided");
  });
  // A transition of the radii: the CSS material animates; the layer returns with the final corners.
  const during = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("d")!;
    el.style.transition = "border-radius 300ms linear";
    const before = getComputedStyle(el).borderRadius;
    el.style.borderRadius = "0 0 36px 4px";
    // Sample the real transitions at a running midpoint, even when a software renderer misses their early frames.
    const transitions = el.getAnimations();
    if (!transitions.length) throw new Error("The corner transitions did not start.");
    for (const transition of transitions) transition.updatePlaybackRate(0);
    await Promise.all(transitions.map((transition) => transition.ready));
    for (const transition of transitions) transition.currentTime = 150;
    await h.frames(2);
    const visible: string[] = [];
    for (let i = 0; i < 6; i++) {
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      if (layer && layer.style.visibility !== "hidden") visible.push(getComputedStyle(el).borderRadius);
      await h.frames(1);
    }
    const path = controller.inspect(el)?.path;
    for (const transition of transitions) transition.updatePlaybackRate(1);
    await Promise.all(transitions.map((transition) => transition.finished));
    return { before, visible, path };
  });
  await step("transition", () => {});
  test.info().annotations.push({ type: "corners-dynamic", description: JSON.stringify({ out, during }) });
  const o = out as Record<string, { path: string; error: MaskError }>;
  for (const [name, v] of Object.entries(o)) {
    expect(v.path, name).toBe("layer");
    expectMatch(v.error, AA(test.info().project.name), name);
  }
  expect(during.visible).toEqual([]);
  expect(errors).toEqual([]);
});

/** The group's shared layer against the browser's rendering of its members. */
async function compareGroup(page: Page, ids: readonly string[]): Promise<MaskError> {
  const placed = await page.evaluate(async (ids) => {
    const h = await import("glass-harness");
    const layer = document.querySelector<HTMLCanvasElement>("#group > canvas[data-abgin-layer]")!;
    const c = layer.getBoundingClientRect();
    return {
      width: c.width,
      height: c.height,
      boxes: ids.map((id) => {
        const el = document.getElementById(id)!;
        const r = el.getBoundingClientRect();
        return { x: r.left - c.left, y: r.top - c.top, css: h.cssGeometry(el) };
      }),
    };
  }, ids);
  const png = await cssMask(page, placed.width, placed.height, placed.boxes, CIRCULAR_SAMPLES);
  return page.evaluate(
    async ({ png, margin, samplesPerAxis }) => {
      const h = await import("glass-harness");
      return h.maskError(
        document.querySelector<HTMLCanvasElement>("#group > canvas[data-abgin-layer]")!,
        png,
        margin,
        samplesPerAxis,
      );
    },
    { png, margin: MARGIN, samplesPerAxis: CIRCULAR_SAMPLES },
  );
}

test("groups: asymmetric members keep their CSS silhouettes, merge at the CPU reference, and separate exactly", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      `<div id="group" data-glass-group style="position: absolute; left: 20px; top: 20px; width: 520px; height: 120px">` +
        at("a", 0, 0, 100, 100, "border-radius: 0 80px 0 0") +
        at("b", 150, 0, 100, 40, "border-radius: 10px 0 30px 0") +
        at("c", 300, 0, 120, 60, "border-radius: 0 20px 60px 0") +
        at("e", 440, 0, 60, 60, "border-radius: 30px / 14px") +
        `</div>`,
    ),
  );
  await page.evaluate(() => {
    document.getElementById("group")!.style.setProperty("--ab-glass-merge-distance", "0px");
  });
  await start(page);
  const members = ["a", "b", "c"];
  const paths = async () => Promise.all([...members, "e"].map((id) => info(page, id)));
  const separate = { paths: await paths(), error: await compareGroup(page, members) };
  // Merging: the union contains every CSS shape and equals the CPU reference; far corners keep the CSS silhouette.
  const merged = async () =>
    page.evaluate(async (members) => {
      const h = await import("glass-harness");
      const group = document.getElementById("group")!;
      const layer = group.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const style = getComputedStyle(group);
      const sx = layer.width / layer.getBoundingClientRect().width;
      const shapes = await h.domShapes(
        layer,
        members.map((id) => document.getElementById(id)!),
      );
      return h.fieldAlphaError(layer, shapes, {
        distance: Number.parseFloat(style.getPropertyValue("--ab-glass-merge-distance")) * sx,
        smoothness: Number.parseFloat(style.getPropertyValue("--ab-glass-merge-smoothness")),
      });
    }, members);
  await page.evaluate(() => {
    document.getElementById("group")!.style.setProperty("--ab-glass-merge-distance", "24px");
    document.getElementById("b")!.style.left = "112px";
    document.getElementById("c")!.style.left = "224px";
  });
  await settle(page);
  const joined = { paths: await paths(), error: await merged(), mask: await compareGroup(page, members) };
  await page.evaluate(() => {
    document.getElementById("group")!.style.setProperty("--ab-glass-merge-distance", "0px");
    document.getElementById("b")!.style.left = "150px";
    document.getElementById("c")!.style.left = "300px";
  });
  await settle(page);
  const again = { paths: await paths(), error: await compareGroup(page, members) };
  // The unsupported member becomes supported and joins; then one member becomes unsupported and leaves.
  await page.evaluate(() => {
    document.getElementById("e")!.style.borderRadius = "0 0 0 50px";
  });
  await settle(page);
  const joins = { paths: await paths(), error: await compareGroup(page, [...members, "e"]) };
  await page.evaluate(() => {
    document.getElementById("b")!.style.borderRadius = "50%";
  });
  await settle(page);
  const leaves = { paths: await paths(), error: await compareGroup(page, ["a", "c", "e"]) };
  test.info().annotations.push({
    type: "corners-group",
    description: JSON.stringify({ separate, joined, again, joins, leaves }),
  });
  const path = (p: Awaited<ReturnType<typeof paths>>) => p.map((v) => v.path);
  const aa = AA(test.info().project.name);
  expect(path(separate.paths)).toEqual(["group", "group", "group", "css"]);
  expect(separate.paths[3]).toMatchObject({ reason: "corner-geometry-unsupported", canvas: false, shared: false });
  expectMatch(separate.error, aa, "separate");
  expect(path(joined.paths)).toEqual(["group", "group", "group", "css"]);
  expect(joined.error.max).toBeLessThanOrEqual(1);
  expect(joined.mask.missing).toBe(0);
  expect(joined.mask.outside).toBeGreaterThan(20); // the bridges
  expectMatch(again.error, aa, "again");
  expect(path(joins.paths)).toEqual(["group", "group", "group", "group"]);
  expectMatch(joins.error, aa, "joins");
  expect(path(leaves.paths)).toEqual(["group", "css", "group", "group"]);
  expect(leaves.paths[1]).toMatchObject({ reason: "corner-geometry-unsupported", canvas: false, shared: false });
  expectMatch(leaves.error, aa, "leaves");
  expect(errors).toEqual([]);
});

test("morphing to asymmetric corners: every step equals the CSS rendering of the interpolated shape, reversibly", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      at(
        "m",
        20,
        20,
        200,
        100,
        "border-radius: 10px 0 80px 0; --ab-glass-morph-width: 120px; --ab-glass-morph-height: 60px; --ab-glass-morph-radius: 16px; --ab-glass-morph-align: start start",
        'data-glass-morph="rect"',
      ),
    ),
  );
  await start(page);
  // The interpolated shape in CSS: origin 120 x 60 at the start corner with 16px corners, target the surface's own.
  const at01 = (t: number): { x: number; y: number; css: CssGeometry } => {
    const mix = (a: number, b: number) => a + (b - a) * t;
    return {
      x: 0,
      y: 0,
      css: {
        width: mix(120, 200),
        height: mix(60, 100),
        radii: [`${mix(16, 10)}px`, `${mix(16, 0)}px`, `${mix(16, 80)}px`, `${mix(16, 0)}px`],
        shapes: ["", "", "", ""],
      },
    };
  };
  const steps: { t: number; error: MaskError; shared: boolean }[] = [];
  const pixels: number[][] = [];
  for (const t of [0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25, 0]) {
    const alpha = await page.evaluate(async (t) => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("m")!;
      controller.morph(el, t);
      await h.frames(2);
      await h.quiet(state);
      const data = h.layerPixels(el)!.data;
      return Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3]!);
    }, t);
    pixels.push(alpha);
    const png = await cssMask(page, 200, 100, [at01(t)], CIRCULAR_SAMPLES);
    const error = await page.evaluate(
      async ({ png, margin, samplesPerAxis }) => {
        const h = await import("glass-harness");
        return h.maskError(document.querySelector<HTMLCanvasElement>("#m > canvas")!, png, margin, samplesPerAxis);
      },
      { png, margin: MARGIN, samplesPerAxis: CIRCULAR_SAMPLES },
    );
    steps.push({ t, error, shared: (await info(page, "m")).shared });
  }
  // Rapid retargeting ends at the last target.
  const retarget = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("m")!;
    const before = state.backend!.renders;
    for (const t of [0.9, 0.2, 1, 0.1, 0.5]) controller.morph(el, t);
    await h.waitFor(() => state.backend!.renders > before, 3000);
    await h.quiet(state);
    const data = h.layerPixels(el)!.data;
    return {
      renders: state.backend!.renders - before,
      alpha: Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3]!),
    };
  });
  const differs = (a: number[], b: number[]) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0);
  const reversal = [0, 1, 2, 3].map((i) => differs(pixels[i]!, pixels[8 - i]!));
  const retargeted = differs(retarget.alpha, pixels[2]!);
  test.info().annotations.push({
    type: "corners-morph",
    description: JSON.stringify({ steps, reversal, retarget: { renders: retarget.renders, retargeted } }),
  });
  // A fractional intermediate box is snapped to pixels by the browser's layout, not by the engine; its progress values
  // here give whole pixels (140 x 70, 160 x 80, 180 x 90).
  for (const s of steps) expectMatch(s.error, AA(test.info().project.name), `progress ${s.t}`);
  expect(steps.map((s) => s.shared)).toEqual([true, true, true, true, false, true, true, true, true]);
  for (const d of reversal) expect(d).toBeLessThanOrEqual(1);
  expect(retarget.renders).toBe(1);
  expect(retargeted).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("direction: logical corner radii mirror in RTL, in the CSS and in the GPU layer alike", async ({ page }) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const dir of ["ltr", "rtl"]) {
    await glassPage(
      page,
      STAGE(
        at("l", 20, 20, 100, 40, "border-radius: 0; border-start-start-radius: 10px; border-end-end-radius: 30px") +
          at("p", 160, 20, 100, 100, "border-radius: 0; border-start-start-radius: 80px"),
        `dir="${dir}"`,
      ),
    );
    await start(page);
    out[dir] = { l: await compare(page, "l"), p: await compare(page, "p") };
  }
  test.info().annotations.push({ type: "corners-direction", description: JSON.stringify(out) });
  const o = out as Record<string, Record<string, { css: CssGeometry; error: MaskError }>>;
  expect(o["ltr"]!["l"]!.css.radii).toEqual(["10px", "0px", "30px", "0px"]);
  expect(o["rtl"]!["l"]!.css.radii).toEqual(["0px", "10px", "0px", "30px"]);
  expect(o["rtl"]!["p"]!.css.radii).toEqual(["0px", "80px", "0px", "0px"]);
  for (const dir of ["ltr", "rtl"])
    for (const id of ["l", "p"]) expectMatch(o[dir]![id]!.error, AA(test.info().project.name), `${dir} ${id}`);
  expect(errors).toEqual([]);
});

test("modes: standard, lite, and WebGL render the same CSS corners; nothing is drawn outside them", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const mode of ["standard", "lite", "webgl"] as const) {
    await glassPage(
      page,
      STAGE(
        at("q", 20, 20, 100, 40, "border-radius: 10px 0 30px 0; box-shadow: none !important; border: 0") +
          at("big", 160, 20, 100, 100, "border-radius: 80px 0 0 0; box-shadow: none !important; border: 0") +
          at("ell", 300, 20, 120, 60, "border-radius: 50%; box-shadow: none !important; border: 0"),
      ),
    );
    await page.evaluate((mode) => {
      const region = document.getElementById("region")!;
      if (mode === "standard") region.dataset["appearance"] = "standard";
      if (mode === "lite") region.dataset["quality"] = "lite";
    }, mode);
    if (mode === "webgl") await start(page);
    else {
      await page.evaluate(async () => {
        const h = await import("glass-harness");
        const { startGlass } = await import("@abgin/glass");
        const img = document.getElementById("src") as HTMLImageElement;
        img.src = await h.painted(900, 560, () => {}, "rgb(40, 120, 200)");
        await img.decode();
        const { descriptor, state } = await h.webgl();
        const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
        (window as unknown as { glass: unknown }).glass = { controller, state };
        await h.frames(10);
      });
    }
    const results: Record<string, unknown> = {};
    for (const id of ["q", "big", "ell"]) {
      const css = await geometry(page, id);
      const state = await info(page, id);
      const diff = await composite(page, id);
      results[id] = { ...state, css, diff };
    }
    out[mode] = results;
  }
  test.info().annotations.push({ type: "corners-modes", description: JSON.stringify(out) });
  const o = out as Record<
    string,
    Record<
      string,
      {
        path?: string;
        reason?: string;
        canvas: boolean;
        css: CssGeometry;
        diff: { outside: number; inside: number; insideUnchanged: number };
      }
    >
  >;
  for (const mode of ["standard", "lite", "webgl"]) {
    for (const id of ["q", "big", "ell"]) {
      const v = o[mode]![id]!;
      expect(v.diff.outside, `${mode} ${id}: pixels changed outside the CSS shape`).toBe(0);
      expect(v.diff.inside, `${mode} ${id}`).toBeGreaterThan(500);
      expect(v.diff.insideUnchanged, `${mode} ${id}`).toBe(0);
      // Same computed corners in every mode.
      expect(v.css, `${mode} ${id}`).toEqual(o["standard"]![id]!.css);
      expect(v.canvas, `${mode} ${id}`).toBe(mode === "webgl" && id !== "ell");
    }
  }
  expect(o["webgl"]!["q"]!.path).toBe("layer");
  expect(o["webgl"]!["big"]!.path).toBe("layer");
  expect(o["webgl"]!["ell"]).toMatchObject({ path: "css", reason: "corner-geometry-unsupported" });
  expect(o["lite"]!["q"]!.path).toBe("css");
  expect(errors).toEqual([]);
});

test("optics follow the corrected corners: displacement equals the CPU reference inside large and asymmetric arcs", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const [id, w, hh, radius] of [
    ["asymmetric", 100, 40, "10px 0 30px 0"],
    ["single", 100, 100, "80px 0 0 0"],
    ["opposite", 100, 100, "80px 0 80px 0"],
    ["four", 200, 120, "10px 40px 70px 25px"],
  ] as const) {
    await glassPage(page, STAGE(at("o", 40, 40, w, hh, `border-radius: ${radius}`)));
    out[id] = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const { readOptics, readRadii } = await import("glass-internal/optics");
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.image("rgb(90, 90, 90)", "rgb(200, 200, 200)", 900, 560);
      await img.decode();
      const el = document.getElementById("o")!;
      const { descriptor, state } = await h.webgl({ output: "displacement" });
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      await h.waitFor(() => controller.inspect(el)?.path === "layer" && state.regions.length > 0, 5000);
      await h.frames(2);
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const result = await h.opticalError(el, img, {
        mode: "displacement",
        dpr: devicePixelRatio,
        radii: readRadii(style, rect.width, rect.height),
        optics: readOptics(style),
        region: h.lastRegion(state, el)!,
        visible: { x: 0, y: 0, width: 900, height: 560 },
        skipDiscontinuities: true,
      });
      controller.stop();
      return result;
    });
  }
  test.info().annotations.push({ type: "corners-optics", description: JSON.stringify(out) });
  for (const [id, v] of Object.entries(
    out as Record<
      string,
      {
        pixels: number;
        maxDisplacement: number;
        maxDisplacementError: number;
        encodingStep: number;
        outsideNotTransparent: number;
        insideNotOpaque: number;
        discontinuous: number;
      }
    >,
  )) {
    expect(v.pixels, id).toBeGreaterThan(1000);
    expect(v.maxDisplacement, id).toBeGreaterThan(3);
    // Phase 04 thresholds (glass-optics.e2e.ts).
    expect(v.maxDisplacementError, id).toBeLessThan(1);
    expect(v.maxDisplacementError, id).toBeLessThanOrEqual(v.encodingStep);
    expect(v.outsideNotTransparent, id).toBe(0);
    expect(v.insideNotOpaque, id).toBe(0);
    // Ties between edges (the diagonals of sharp corners) are thin lines.
    expect(v.discontinuous, id).toBeLessThan(v.pixels * 0.02);
  }
  expect(errors).toEqual([]);
});
