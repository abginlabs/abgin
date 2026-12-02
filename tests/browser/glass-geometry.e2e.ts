// Phase 03 review fix R01: object-position geometry with browser-computed styles. Browsers serialize the computed
// value as two offsets; keyword and four-value forms become percentages or calc() expressions, for example
// `right 10px top 5px` -> `calc(100% - 10px) 5px`. Supported offsets map exactly; anything else keeps the CSS
// material, and no non-finite value ever reaches a backend or drawImage().

import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

const STAGE = `
  <div id="stage" style="position: relative; width: 600px; height: 300px; margin: 20px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px">
    <div id="region" data-appearance="glass" style="position: absolute">
      <button type="button" class="btn" id="s1">Glass</button>
    </div>
  </div>`;

// The source image is 400 x 100 (left half red, right half blue) in a 600 x 300 content box. `drawn` is where the
// browser places the image, relative to the content box, from the declared value (computed by hand, not by the
// engine). `start` is the surface's inset-inline-start, so RTL cases mirror the layout.
const CASES = [
  {
    name: "contain 50% 50%",
    fit: "contain",
    position: "50% 50%",
    dir: "ltr",
    start: 40,
    top: 100,
    drawn: [0, 75, 600, 150],
  },
  {
    name: "contain 0% 100%",
    fit: "contain",
    position: "0% 100%",
    dir: "ltr",
    start: 40,
    top: 170,
    drawn: [0, 150, 600, 150],
  },
  {
    name: "cover right top",
    fit: "cover",
    position: "right top",
    dir: "ltr",
    start: 40,
    top: 40,
    drawn: [-600, 0, 1200, 300],
  },
  {
    name: "cover left top",
    fit: "cover",
    position: "left top",
    dir: "ltr",
    start: 40,
    top: 40,
    drawn: [0, 0, 1200, 300],
  },
  {
    name: "none left bottom",
    fit: "none",
    position: "left bottom",
    dir: "ltr",
    start: 40,
    top: 220,
    drawn: [0, 200, 400, 100],
  },
  {
    name: "none right 10px top 5px",
    fit: "none",
    position: "right 10px top 5px",
    dir: "ltr",
    start: 400,
    top: 20,
    drawn: [190, 5, 400, 100],
  },
  {
    name: "scale-down left 10px bottom 5px",
    fit: "scale-down",
    position: "left 10px bottom 5px",
    dir: "ltr",
    start: 30,
    top: 210,
    drawn: [10, 195, 400, 100],
  },
  {
    name: "cover calc(50% + 10px) 20px",
    fit: "cover",
    position: "calc(50% + 10px) 20px",
    dir: "ltr",
    start: 40,
    top: 40,
    drawn: [-290, 20, 1200, 300],
  },
  {
    name: "fill right 10px top 5px",
    fit: "fill",
    position: "right 10px top 5px",
    dir: "ltr",
    start: 40,
    top: 40,
    drawn: [-10, 5, 600, 300],
  },
  {
    name: "LTR none right 10px top 5px",
    fit: "none",
    position: "right 10px top 5px",
    dir: "ltr",
    start: 200,
    top: 20,
    drawn: [190, 5, 400, 100],
  },
  {
    name: "RTL none right 10px top 5px",
    fit: "none",
    position: "right 10px top 5px",
    dir: "rtl",
    start: 200,
    top: 20,
    drawn: [190, 5, 400, 100],
  },
] as const;

test("object-position: computed positions map exactly to the source region in LTR and RTL", async ({ page }) => {
  await glassPage(page, STAGE);
  const result = await page.evaluate(async (cases) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const stage = document.getElementById("stage")!;
    const region = document.getElementById("region")!;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    const nonFinite = h.nonFiniteDrawCalls();
    const regions: { x: number; y: number; width: number; height: number }[] = [];
    const descriptor = {
      name: "capture",
      supported: () => true,
      load: () =>
        Promise.resolve(() => {
          const backend = createDiagnosticBackend();
          const render = backend.render.bind(backend);
          backend.render = (surfaces) => {
            for (const s of surfaces) regions.push({ ...s.region });
            render(surfaces);
          };
          return backend;
        }),
    };
    const manifest = await h.manifest();
    const out = [];
    for (const c of cases) {
      img.style.objectFit = c.fit;
      img.style.objectPosition = c.position;
      stage.dir = c.dir;
      region.style.insetInlineStart = `${c.start}px`;
      region.style.top = `${c.top}px`;
      regions.length = 0;
      const controller = await startGlass({ surfaces: manifest, backend: descriptor });
      await h.waitFor(() => controller.inspect(surface)?.path === "layer" && regions.length > 0, 4000).catch(() => {});
      const box = img.getBoundingClientRect();
      const s = surface.getBoundingClientRect();
      const [dx, dy, dw, dh] = c.drawn;
      const sx = 400 / dw;
      const sy = 100 / dh;
      const expected = {
        x: (s.left - (box.left + dx)) * sx,
        y: (s.top - (box.top + dy)) * sy,
        width: s.width * sx,
        height: s.height * sy,
      };
      const actual = regions.at(-1) ?? null;
      const close =
        actual !== null &&
        (["x", "y", "width", "height"] as const).every((k) => Math.abs(actual[k] - expected[k]) <= 0.51);
      out.push({
        name: c.name,
        computed: getComputedStyle(img).objectPosition,
        path: controller.inspect(surface)?.path,
        reason: controller.inspect(surface)?.pathReason,
        close,
        actual,
        expected,
        color: h.dominant(h.layerPixel(surface)),
        expectedColor: expected.x + expected.width / 2 < 200 ? "red" : "blue",
        surfaceX: Math.round(s.left - box.left),
      });
      controller.stop();
    }
    return { cases: out, nonFinite };
  }, CASES);
  for (const c of result.cases) {
    expect(c, c.name).toMatchObject({ path: "layer", reason: "layer", close: true });
    expect(c.color, c.name).toBe(c.expectedColor);
  }
  const byName = Object.fromEntries(result.cases.map((c) => [c.name, c]));
  // Browsers resolve keywords and four-value syntax; the value is physical, the same in RTL.
  expect(byName["none right 10px top 5px"]?.computed).toBe("calc(100% - 10px) 5px");
  expect(byName["scale-down left 10px bottom 5px"]?.computed).toBe("10px calc(100% - 5px)");
  expect(byName["cover right top"]?.computed).toBe("100% 0%");
  expect(byName["RTL none right 10px top 5px"]?.computed).toBe("calc(100% - 10px) 5px");
  // The RTL layout is mirrored: the surface sits elsewhere and maps to a different part of the source.
  expect(byName["RTL none right 10px top 5px"]?.surfaceX).not.toBe(byName["LTR none right 10px top 5px"]?.surfaceX);
  expect(result.nonFinite).toEqual([]);
});

test("object-position: unsupported expressions keep the CSS material; no non-finite value reaches drawImage()", async ({
  page,
}) => {
  await glassPage(page, STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const region = document.getElementById("region")!;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    region.style.insetInlineStart = "40px";
    region.style.top = "40px";
    const nonFinite = h.nonFiniteDrawCalls();
    let rendered = 0;
    const descriptor = {
      name: "capture",
      supported: () => true,
      load: () =>
        Promise.resolve(() => {
          const backend = createDiagnosticBackend();
          const render = backend.render.bind(backend);
          backend.render = (surfaces) => {
            rendered += surfaces.length;
            render(surfaces);
          };
          return backend;
        }),
    };
    const manifest = await h.manifest();
    const out = [];
    // min() inside calc() survives computation in every engine; the engine does not evaluate it.
    for (const position of ["calc(2px + min(10px, 5%)) 0px", "calc(100% - max(10px, 2%)) 50%"]) {
      img.style.objectFit = "none";
      img.style.objectPosition = position;
      rendered = 0;
      const controller = await startGlass({ surfaces: manifest, backend: descriptor });
      await h.waitFor(() => controller.inspect(surface)?.classification, 4000);
      await h.frames(3);
      out.push({
        computed: getComputedStyle(img).objectPosition,
        path: controller.inspect(surface)?.path,
        reason: controller.inspect(surface)?.pathReason,
        layer: surface.querySelector("[data-abgin-layer]") !== null,
        rendered,
      });
      controller.stop();
    }
    return { out, nonFinite };
  });
  for (const c of result.out) {
    expect(c, c.computed).toEqual({
      computed: c.computed,
      path: "css",
      reason: "backdrop-b0:geometry-unsupported",
      layer: false,
      rendered: 0,
    });
    expect(c.computed).toMatch(/m(in|ax)\(/);
  }
  expect(result.nonFinite).toEqual([]);
});

test("object-position parser: browser-computed values, every object-fit, and non-finite rejection", async ({
  page,
}) => {
  await glassPage(page, `<img id="probe" alt="" style="width: 600px; height: 300px">`);
  const result = await page.evaluate(async () => {
    const { objectFitRect, parseObjectPosition, regionInSource } = await import("glass-internal/geometry");
    const img = document.getElementById("probe") as HTMLImageElement;
    const computed = (value: string) => {
      img.style.objectPosition = value;
      return getComputedStyle(img).objectPosition;
    };
    const box = { x: 0, y: 0, width: 600, height: 300 };
    const rect = (fit: string, value: string) => {
      const r = objectFitRect(box, 400, 100, fit, computed(value));
      return r && [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 100) / 100);
    };
    return {
      parsed: {
        "50% 50%": parseObjectPosition(computed("50% 50%")),
        "right 10px top 5px": parseObjectPosition(computed("right 10px top 5px")),
        "bottom 10px right 20px": parseObjectPosition(computed("bottom 10px right 20px")),
        "calc(10px + 20%) calc(30% - 5px)": parseObjectPosition(computed("calc(10px + 20%) calc(30% - 5px)")),
        "calc(100% - 2em) 1em": parseObjectPosition(computed("calc(100% - 2em) 1em")),
        "left -10px top -5px": parseObjectPosition(computed("left -10px top -5px")),
        "calc(2px + min(10px, 5%)) 0px": parseObjectPosition(computed("calc(2px + min(10px, 5%)) 0px")),
      },
      rects: {
        "fill 50% 50%": rect("fill", "50% 50%"),
        "contain 0% 100%": rect("contain", "0% 100%"),
        "cover right top": rect("cover", "right top"),
        "none left bottom": rect("none", "left bottom"),
        "none right 10px top 5px": rect("none", "right 10px top 5px"),
        "scale-down left 10px bottom 5px": rect("scale-down", "left 10px bottom 5px"),
        "cover calc(50% + 10px) 20px": rect("cover", "calc(50% + 10px) 20px"),
        "none calc(2px + min(10px, 5%)) 0px": rect("none", "calc(2px + min(10px, 5%)) 0px"),
      },
      nonFinite: {
        nanBox: objectFitRect({ x: Number.NaN, y: 0, width: 600, height: 300 }, 400, 100, "none", "50% 50%"),
        infiniteSize: objectFitRect(box, Number.POSITIVE_INFINITY, 100, "none", "50% 50%"),
        zeroDrawn: regionInSource(box, { x: 0, y: 0, width: 0, height: 300 }, 400, 100),
        nanSurface: regionInSource({ x: Number.NaN, y: 0, width: 10, height: 10 }, box, 400, 100),
      },
    };
  });
  expect(result.parsed).toEqual({
    "50% 50%": { x: { percent: 50, px: 0 }, y: { percent: 50, px: 0 } },
    "right 10px top 5px": { x: { percent: 100, px: -10 }, y: { percent: 0, px: 5 } },
    "bottom 10px right 20px": { x: { percent: 100, px: -20 }, y: { percent: 100, px: -10 } },
    "calc(10px + 20%) calc(30% - 5px)": { x: { percent: 20, px: 10 }, y: { percent: 30, px: -5 } },
    "calc(100% - 2em) 1em": { x: { percent: 100, px: -32 }, y: { percent: 0, px: 16 } },
    "left -10px top -5px": { x: { percent: 0, px: -10 }, y: { percent: 0, px: -5 } },
    "calc(2px + min(10px, 5%)) 0px": null,
  });
  expect(result.rects).toEqual({
    "fill 50% 50%": [0, 0, 600, 300],
    "contain 0% 100%": [0, 150, 600, 150],
    "cover right top": [-600, 0, 1200, 300],
    "none left bottom": [0, 200, 400, 100],
    "none right 10px top 5px": [190, 5, 400, 100],
    "scale-down left 10px bottom 5px": [10, 195, 400, 100],
    "cover calc(50% + 10px) 20px": [-290, 20, 1200, 300],
    "none calc(2px + min(10px, 5%)) 0px": null,
  });
  expect(result.nonFinite).toEqual({ nanBox: null, infiniteSize: null, zeroDrawn: null, nanSurface: null });
});

// Phase 03 review fix R02: dynamic source geometry. The review's reproduction: a 400 x 100 image (red left half,
// blue right half) in a 600 x 300 box with `object-fit: none`, starting at `left top`, under a 60 px glass control
// that lies over the blue half. Changing the position to `right top` must move the region and turn the layer red
// without a window resize; an unsupported position must fall back to the CSS material at once. Every test collects
// uncaught page errors, compares the rendered region with hand-computed geometry, and samples the visible layer.

const DYNAMIC_STAGE = `
  <style>
    #src { object-fit: none; object-position: left top; }
    #src.right { object-position: right top; }
    .flip #src { object-position: right top; }
    #src.cover { object-fit: cover; }
    @keyframes nudge { from { transform: translateX(0); } to { transform: translateX(30px); } }
  </style>
  <div id="wrap">
    <div id="stage" style="position: relative; width: 600px; height: 300px; margin: 20px">
      <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px">
      <div id="region" data-appearance="glass" style="position: absolute; inset-inline-start: 320px; top: 20px">
        <button type="button" class="btn" id="s1" style="width: 60px">Glass</button>
      </div>
    </div>
  </div>
  <div id="other" style="width: 10px; height: 10px"></div>`;

/** Where the image is drawn, relative to the image box, for each geometry the tests use. */
const DRAWN = {
  left: [0, 0, 400, 100],
  right: [200, 0, 400, 100],
  coverLeft: [0, 0, 1200, 300],
} as const;

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

test("dynamic object-position: inline changes move the layer's region without a resize; unsupported values fall back at once", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, DYNAMIC_STAGE);
  const r = await page.evaluate(async (drawn) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    let resizes = 0;
    window.addEventListener("resize", () => {
      resizes++;
    });
    const { descriptor, log } = await h.captureBackend();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const state = (d: readonly [number, number, number, number]) => ({
      computed: `${getComputedStyle(img).objectFit} ${getComputedStyle(img).objectPosition}`,
      path: controller.inspect(surface)?.path,
      reason: controller.inspect(surface)?.pathReason,
      color: h.dominant(h.visibleLayerPixel(surface)),
      regionOk: h.sameRegion(h.lastRegion(log, surface), h.expectedRegion(img, surface, d, 400, 100)),
      sourceId: controller.sources()[0]?.id,
      version: controller.sources()[0]?.version,
    });
    const settle = (d: readonly [number, number, number, number], color: string) =>
      h.framesUntil(() => {
        const s = state(d);
        return s.path === "layer" && s.color === color && s.regionOk;
      }, 90);

    // 1. Static position.
    const toStatic = await settle(drawn.left, "blue");
    const initial = state(drawn.left);
    const counts0 = h.counts();

    // 2. Inline, left to right (review defect A): blue to red.
    let watch = h.watchLayer(surface, ["blue"]);
    img.style.objectPosition = "right top";
    const computedRight = getComputedStyle(img).objectPosition;
    await Promise.resolve();
    const hiddenAtOnce = h.visibleLayerPixel(surface) === null;
    const toRight = await settle(drawn.right, "red");
    await new Promise((resolve) => setTimeout(resolve, 300));
    const right = { ...state(drawn.right), stale: watch.stop() };
    // Reproduction evidence: the unfixed engine needed a window resize here. It changes nothing now.
    const resizesBefore = resizes;
    window.dispatchEvent(new Event("resize"));
    await h.frames(5);
    const afterResize = state(drawn.right).color;

    // 3. Inline, right to left: red to blue.
    watch = h.watchLayer(surface, ["red"]);
    img.style.objectPosition = "left top";
    const toLeft = await settle(drawn.left, "blue");
    const left = { ...state(drawn.left), stale: watch.stop() };

    // 7. Supported to unsupported (review defect C): the CSS material at once, no layer kept.
    watch = h.watchLayer(surface, ["red", "blue"]);
    img.style.objectPosition = "calc(2px + min(10px, 5%)) 0px";
    await Promise.resolve();
    const unsupportedAtOnce = h.visibleLayerPixel(surface) === null;
    const toCss = await h.framesUntil(() => controller.inspect(surface)?.path === "css", 90);
    await h.frames(3);
    const unsupported = {
      ...state(drawn.left),
      layer: surface.querySelector("[data-abgin-layer]") !== null,
      stale: watch.stop(),
    };

    // 8. Unsupported to supported again.
    img.style.objectPosition = "right top";
    const toSupported = await settle(drawn.right, "red");
    const supported = state(drawn.right);
    const counts1 = h.counts();
    controller.stop();
    return {
      toStatic,
      initial,
      computedRight,
      hiddenAtOnce,
      toRight,
      right,
      toLeft,
      left,
      unsupportedAtOnce,
      toCss,
      unsupported,
      toSupported,
      supported,
      resizesBefore,
      resizesTotal: resizes,
      observers: [counts0.observers, counts1.observers],
      targets: [counts0.targets, counts1.targets],
      afterResize,
    };
  }, DRAWN);
  test.info().annotations.push({
    type: "dynamic-geometry-frames",
    description: JSON.stringify({
      toRight: r.toRight,
      toLeft: r.toLeft,
      toCss: r.toCss,
      toSupported: r.toSupported,
      // The review's observations: the color 300 ms after the change, and after a window resize.
      rightAfter300ms: r.right.color,
      rightRegionOkAfter300ms: r.right.regionOk,
      rightAfterResize: r.afterResize,
      unsupported: { path: r.unsupported.path, layer: r.unsupported.layer, color: r.unsupported.color },
    }),
  });
  expect(r.toStatic).toBeGreaterThanOrEqual(0);
  expect(r.initial).toMatchObject({ computed: "none 0% 0%", path: "layer", color: "blue", regionOk: true });
  expect(r.computedRight).toBe("100% 0%");
  expect(r.hiddenAtOnce).toBe(true);
  expect(r.toRight).toBeGreaterThanOrEqual(0);
  expect(r.toRight).toBeLessThanOrEqual(5);
  expect(r.right).toEqual({
    computed: "none 100% 0%",
    path: "layer",
    reason: "layer",
    color: "red",
    regionOk: true,
    sourceId: r.initial.sourceId,
    version: r.initial.version,
    stale: [],
  });
  expect(r.toLeft).toBeGreaterThanOrEqual(0);
  expect(r.toLeft).toBeLessThanOrEqual(5);
  expect(r.left).toMatchObject({ color: "blue", regionOk: true, version: r.initial.version, stale: [] });
  expect(r.unsupportedAtOnce).toBe(true);
  expect(r.toCss).toBeGreaterThanOrEqual(0);
  expect(r.toCss).toBeLessThanOrEqual(5);
  expect(r.unsupported).toMatchObject({
    computed: "none calc(2px + min(10px, 5%)) 0px",
    path: "css",
    reason: "backdrop-b0:geometry-unsupported",
    color: "none",
    layer: false,
    version: r.initial.version,
    stale: [],
  });
  expect(r.toSupported).toBeGreaterThanOrEqual(0);
  expect(r.supported).toMatchObject({ path: "layer", color: "red", regionOk: true, version: r.initial.version });
  // No resize before the layer was correct; the one resize dispatched for the evidence changed nothing.
  expect(r.resizesBefore).toBe(0);
  expect(r.resizesTotal).toBe(1);
  expect(r.afterResize).toBe("red");
  expect(r.observers[1]).toEqual(r.observers[0]);
  expect(r.targets[1]).toEqual(r.targets[0]);
  expect(errors).toEqual([]);
});

test("dynamic geometry: class changes on the source and on an ancestor, and an object-fit change, update the layer", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, DYNAMIC_STAGE);
  const r = await page.evaluate(async (drawn) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const wrap = document.getElementById("wrap")!;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    const { descriptor, log } = await h.captureBackend();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const state = (d: readonly [number, number, number, number]) => ({
      computed: `${getComputedStyle(img).objectFit} ${getComputedStyle(img).objectPosition}`,
      path: controller.inspect(surface)?.path,
      color: h.dominant(h.visibleLayerPixel(surface)),
      regionOk: h.sameRegion(h.lastRegion(log, surface), h.expectedRegion(img, surface, d, 400, 100)),
      version: controller.sources()[0]?.version,
    });
    const step = async (change: () => void, d: readonly [number, number, number, number], color: string) => {
      const watch = h.watchLayer(surface, [color === "red" ? "blue" : "red"]);
      change();
      const frames = await h.framesUntil(() => {
        const s = state(d);
        return s.path === "layer" && s.color === color && s.regionOk;
      }, 90);
      return { frames, ...state(d), stale: watch.stop() };
    };
    await h.framesUntil(() => state(drawn.left).color === "blue" && state(drawn.left).regionOk, 120);
    const v0 = state(drawn.left).version;
    const box = JSON.stringify(img.getBoundingClientRect());
    // 4. A class on the source (review defect B).
    const classRight = await step(
      () => {
        img.classList.add("right");
      },
      drawn.right,
      "red",
    );
    const classLeft = await step(
      () => {
        img.classList.remove("right");
      },
      drawn.left,
      "blue",
    );
    // 5. A class on an ancestor changes the source's geometry through a descendant selector.
    const ancestorRight = await step(
      () => {
        wrap.classList.add("flip");
      },
      drawn.right,
      "red",
    );
    const ancestorLeft = await step(
      () => {
        wrap.classList.remove("flip");
      },
      drawn.left,
      "blue",
    );
    // 6. object-fit changes; the element's box does not (no ResizeObserver notification).
    const cover = await step(
      () => {
        img.classList.add("cover");
      },
      drawn.coverLeft,
      "red",
    );
    const boxUnchanged = JSON.stringify(img.getBoundingClientRect()) === box;
    const none = await step(
      () => {
        img.classList.remove("cover");
      },
      drawn.left,
      "blue",
    );
    controller.stop();
    return { v0, classRight, classLeft, ancestorRight, ancestorLeft, cover, boxUnchanged, none };
  }, DRAWN);
  const expected = (computed: string, color: string) => ({
    computed,
    path: "layer",
    color,
    regionOk: true,
    version: r.v0,
    stale: [],
  });
  for (const [name, result, computed, color] of [
    ["classRight", r.classRight, "none 100% 0%", "red"],
    ["classLeft", r.classLeft, "none 0% 0%", "blue"],
    ["ancestorRight", r.ancestorRight, "none 100% 0%", "red"],
    ["ancestorLeft", r.ancestorLeft, "none 0% 0%", "blue"],
    ["cover", r.cover, "cover 0% 0%", "red"],
    ["none", r.none, "none 0% 0%", "blue"],
  ] as const) {
    expect(result, name).toMatchObject(expected(computed, color));
    expect(result.frames, name).toBeGreaterThanOrEqual(0);
    expect(result.frames, name).toBeLessThanOrEqual(5);
  }
  expect(r.boxUnchanged).toBe(true);
  expect(errors).toEqual([]);
});

test("dynamic geometry: picture image replacement then a geometry change, RTL and LTR, and light and dark themes", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    DYNAMIC_STAGE.replace(
      '<img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px">',
      '<picture id="pic" data-backdrop-source><img id="src" alt="" style="position: absolute; inset: 0; width: 600px; height: 300px"></picture>',
    ),
  );
  const r = await page.evaluate(async (drawn) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const first = document.getElementById("src") as HTMLImageElement;
    const stage = document.getElementById("stage")!;
    const wrap = document.getElementById("wrap")!;
    const surface = document.getElementById("s1")!;
    first.src = await h.image("red", "blue", 400, 100);
    await first.decode();
    let media = first;
    const { descriptor, log } = await h.captureBackend();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const state = (d: readonly [number, number, number, number]) => ({
      path: controller.inspect(surface)?.path,
      reason: controller.inspect(surface)?.pathReason,
      color: h.dominant(h.visibleLayerPixel(surface)),
      regionOk: h.sameRegion(h.lastRegion(log, surface), h.expectedRegion(media, surface, d, 400, 100)),
      sourceId: controller.sources()[0]?.id,
      fill: h.lastRegion(log, surface)?.fill,
      surfaceX: Math.round(surface.getBoundingClientRect().left - stage.getBoundingClientRect().left),
    });
    const settle = (d: readonly [number, number, number, number], color: string) =>
      h.framesUntil(() => {
        const s = state(d);
        return s.path === "layer" && s.color === color && s.regionOk;
      }, 120);
    await settle(drawn.left, "blue");
    const initial = state(drawn.left);

    // 10. Replace the picture's image, then change the new image's geometry.
    const next = first.cloneNode() as HTMLImageElement;
    next.src = await h.image("red", "blue", 400, 100);
    await next.decode();
    first.replaceWith(next);
    media = next;
    const replaced = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };
    next.style.objectPosition = "right top";
    const replacedRight = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    const old = { listeners: h.listenersOn(first), observed: h.observed().includes(first) };

    // 11. RTL: the surface moves to the mirrored position; object-position stays physical.
    stage.dir = "rtl";
    const rtlRight = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    next.style.objectPosition = "left top";
    const rtlLeft = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };
    stage.dir = "ltr";
    const ltrLeft = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };

    // 12. Dark and light themes: the fill is redrawn; geometry changes keep working.
    wrap.dataset["theme"] = "dark";
    const dark = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };
    next.style.objectPosition = "right top";
    const darkRight = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    wrap.dataset["theme"] = "light";
    const light = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    controller.stop();
    return { initial, replaced, replacedRight, old, rtlRight, rtlLeft, ltrLeft, dark, darkRight, light };
  }, DRAWN);
  const id = r.initial.sourceId;
  for (const [name, s, color] of [
    ["replaced", r.replaced, "blue"],
    ["replacedRight", r.replacedRight, "red"],
    ["rtlRight", r.rtlRight, "red"],
    ["rtlLeft", r.rtlLeft, "blue"],
    ["ltrLeft", r.ltrLeft, "blue"],
    ["dark", r.dark, "blue"],
    ["darkRight", r.darkRight, "red"],
    ["light", r.light, "red"],
  ] as const) {
    expect(s, name).toMatchObject({ path: "layer", color, regionOk: true, sourceId: id });
    expect(s.frames, name).toBeGreaterThanOrEqual(0);
  }
  expect(r.old).toEqual({ listeners: 0, observed: false });
  expect(r.initial.surfaceX).toBe(320);
  expect(r.rtlRight.surfaceX).toBe(220);
  expect(r.ltrLeft.surfaceX).toBe(320);
  expect(r.dark.fill).not.toBe(r.initial.fill);
  expect(r.light.fill).toBe(r.initial.fill);
  expect(errors).toEqual([]);
});

test("dynamic geometry: rapid changes coalesce, removal during an update releases everything, and unchanged geometry renders nothing", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, DYNAMIC_STAGE);
  const r = await page.evaluate(async (drawn) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const stage = document.getElementById("stage")!;
    const other = document.getElementById("other")!;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    const { descriptor, log } = await h.captureBackend();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const state = (d: readonly [number, number, number, number]) => ({
      path: controller.inspect(surface)?.path,
      color: h.dominant(h.visibleLayerPixel(surface)),
      regionOk: h.sameRegion(h.lastRegion(log, surface), h.expectedRegion(img, surface, d, 400, 100)),
    });
    const settle = (d: readonly [number, number, number, number], color: string) =>
      h.framesUntil(() => {
        const s = state(d);
        return s.path === "layer" && s.color === color && s.regionOk;
      }, 120);
    img.className = "";
    img.style.objectPosition = "left top";
    await settle(drawn.left, "blue");
    await new Promise((resolve) => setTimeout(resolve, 200));
    const mark = () => ({ ...controller.stats(), renders: log.renders, raf: h.counts().frames });
    const delta = (a: ReturnType<typeof mark>) => {
      const b = mark();
      return {
        passes: b.passes - a.passes,
        requested: b.framesRequested - a.framesRequested,
        renders: b.renders - a.renders,
      };
    };

    // 15. Nothing changes: no pass, no frame, no render.
    let m = mark();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const idle = delta(m);
    // Equivalent writes: the same inline value, the same class list, the same style attribute.
    m = mark();
    for (let i = 0; i < 20; i++) {
      img.style.objectPosition = "left top";
      img.setAttribute("class", img.getAttribute("class") ?? "");
      img.setAttribute("style", img.getAttribute("style") ?? "");
      await h.frame();
    }
    await h.frames(3);
    const equivalent = delta(m);
    // Inline style changes of an unrelated element.
    m = mark();
    for (let i = 0; i < 30; i++) {
      other.style.width = `${10 + i}px`;
      await h.frame();
    }
    await h.frames(3);
    const unrelated = delta(m);

    // 9. Rapid changes: five in one task, then one per frame for twelve frames.
    m = mark();
    for (const position of ["right top", "left top", "right top", "left top", "right top"])
      img.style.objectPosition = position;
    const sameTask = { frames: await settle(drawn.right, "red"), ...delta(m) };
    m = mark();
    let elapsed = 0;
    for (let i = 0; i < 12; i++) {
      img.style.objectPosition = i % 2 ? "right top" : "left top";
      await h.frame();
      elapsed++;
    }
    const settleFrames = await settle(drawn.right, "red");
    const perFrame = { frames: settleFrames, elapsed: elapsed + settleFrames, ...delta(m) };

    // 14. Repeated updates: observers, observed targets, and listeners stay at their running values.
    const before = { counts: h.counts(), listeners: h.documentListeners() };
    for (let i = 0; i < 40; i++) {
      img.style.objectPosition = i % 2 ? "right top" : "left top";
      if (i % 3 === 0) img.classList.toggle("cover");
      await h.frame();
    }
    img.classList.remove("cover");
    img.style.objectPosition = "right top";
    const repeatedFrames = await settle(drawn.right, "red");
    const repeated = {
      frames: repeatedFrames,
      observers: h.counts().observers,
      targets: h.counts().targets,
      listeners: h.documentListeners(),
      sources: controller.sources().length,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };

    // 13. The source is removed during a geometry update.
    img.style.objectPosition = "left top";
    img.remove();
    await Promise.resolve();
    const removedAtOnce = {
      layer: surface.querySelector("[data-abgin-layer]") !== null,
      sources: controller.sources().length,
    };
    await h.frames(3);
    const removed = {
      path: controller.inspect(surface)?.path,
      observed: h.observed().includes(img),
      targets: h.counts().targets["ResizeObserver"],
    };
    stage.prepend(img);
    const reinserted = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };
    controller.stop();
    return {
      idle,
      equivalent,
      unrelated,
      sameTask,
      perFrame,
      before: { observers: before.counts.observers, targets: before.counts.targets, listeners: before.listeners },
      repeated,
      removedAtOnce,
      removed,
      reinserted,
      afterStop: { targets: h.observed().length, observers: h.counts().observers },
    };
  }, DRAWN);
  test.info().annotations.push({
    type: "dynamic-geometry-scheduling",
    description: JSON.stringify({
      idle: r.idle,
      equivalent: r.equivalent,
      unrelated: r.unrelated,
      sameTask: r.sameTask,
      perFrame: r.perFrame,
    }),
  });
  expect(r.idle).toEqual({ passes: 0, requested: 0, renders: 0 });
  expect(r.equivalent).toEqual({ passes: 0, requested: 0, renders: 0 });
  expect(r.unrelated).toEqual({ passes: 0, requested: 0, renders: 0 });
  expect(r.sameTask.frames).toBeGreaterThanOrEqual(0);
  expect(r.sameTask.renders).toBeLessThanOrEqual(2);
  expect(r.perFrame.frames).toBeGreaterThanOrEqual(0);
  // One pass and at most one render per frame: changes are coalesced, never queued.
  expect(r.perFrame.passes).toBeLessThanOrEqual(r.perFrame.elapsed + 1);
  expect(r.perFrame.renders).toBeLessThanOrEqual(r.perFrame.elapsed + 1);
  expect(r.repeated).toEqual({
    frames: r.repeated.frames,
    observers: r.before.observers,
    targets: r.before.targets,
    listeners: r.before.listeners,
    sources: 1,
    layers: 1,
  });
  expect(r.repeated.frames).toBeGreaterThanOrEqual(0);
  expect(r.removedAtOnce).toEqual({ layer: false, sources: 0 });
  expect(r.removed).toEqual({ path: "css", observed: false, targets: (r.before.targets["ResizeObserver"] ?? 0) - 1 });
  expect(r.reinserted).toMatchObject({ path: "layer", color: "blue", regionOk: true });
  expect(r.reinserted.frames).toBeGreaterThanOrEqual(0);
  expect(r.afterStop).toEqual({
    targets: 0,
    observers: { MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 },
  });
  expect(errors).toEqual([]);
});

test("dynamic geometry policy: stylesheet insertion and loading, CSSOM edits with refresh(), and source transitions and animations", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, DYNAMIC_STAGE);
  const r = await page.evaluate(async (drawn) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    const surface = document.getElementById("s1")!;
    img.src = await h.image("red", "blue", 400, 100);
    await img.decode();
    const { descriptor, log } = await h.captureBackend();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const state = (d: readonly [number, number, number, number]) => ({
      path: controller.inspect(surface)?.path,
      reason: controller.inspect(surface)?.pathReason,
      color: h.dominant(h.visibleLayerPixel(surface)),
      regionOk: h.sameRegion(h.lastRegion(log, surface), h.expectedRegion(img, surface, d, 400, 100)),
    });
    const settle = (d: readonly [number, number, number, number], color: string) =>
      h.framesUntil(() => {
        const s = state(d);
        return s.path === "layer" && s.color === color && s.regionOk;
      }, 120);
    await settle(drawn.left, "blue");

    // A <style> element inserted and removed: observed (childList). Test stylesheets go after the stage's own
    // <style> in document order, so their rules win at equal specificity.
    const style = Object.assign(document.createElement("style"), {
      textContent: "#src { object-position: right top; }",
    });
    document.body.append(style);
    const styleInserted = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    style.remove();
    const styleRemoved = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };

    // A <link> stylesheet: observed when it loads.
    const css = URL.createObjectURL(new Blob(["#src { object-position: right top; }"], { type: "text/css" }));
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: css });
    const loaded = new Promise((resolve) => {
      link.addEventListener("load", resolve, { once: true });
    });
    document.body.append(link);
    await loaded;
    const linkLoaded = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    link.remove();
    await settle(drawn.left, "blue");

    // CSSOM rule edits are not observable: the layer keeps the last measured geometry until refresh().
    const sheetHost = document.createElement("style");
    document.body.append(sheetHost);
    await settle(drawn.left, "blue");
    sheetHost.sheet!.insertRule("#src { object-position: right top; }");
    await h.frames(10);
    const cssomUnobserved = { computed: getComputedStyle(img).objectPosition, ...state(drawn.left) };
    controller.refresh(img);
    const refreshedTargeted = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    sheetHost.sheet!.deleteRule(0);
    controller.refresh();
    const refreshedAll = { frames: await settle(drawn.left, "blue"), ...state(drawn.left) };
    sheetHost.remove();
    await settle(drawn.left, "blue");

    // A CSS transition of the source's object-position: the CSS material while it runs, then the final region.
    img.style.transition = "object-position 300ms linear";
    await h.frames(2);
    const ended = new Promise((resolve) => {
      img.addEventListener("transitionend", resolve, { once: true });
    });
    const watch = h.watchLayer(surface, ["red", "blue"]);
    img.style.objectPosition = "right top";
    // Hold the real transition halfway through its active interval while the renderer is sampled.
    const transition = img.getAnimations()[0]!;
    transition.updatePlaybackRate(0);
    await transition.ready;
    transition.currentTime = 150;
    await h.frames(2);
    const during: string[] = [];
    for (let i = 0; i < 6; i++) {
      await h.frame();
      during.push(`${controller.inspect(surface)?.path}:${controller.inspect(surface)?.pathReason}`);
    }
    const visibleDuring = watch.stop();
    transition.updatePlaybackRate(1);
    await ended;
    const transitioned = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    img.style.transition = "";

    // A CSS animation that moves the source: the CSS material while it runs.
    const animationEnded = new Promise((resolve) => {
      img.addEventListener("animationend", resolve, { once: true });
    });
    img.style.animation = "nudge 300ms linear";
    const animation = img.getAnimations()[0]!;
    animation.updatePlaybackRate(0);
    await animation.ready;
    animation.currentTime = 150;
    await h.frames(4);
    const animating = state(drawn.right);
    animation.updatePlaybackRate(1);
    await animationEnded;
    img.style.animation = "";
    const animated = { frames: await settle(drawn.right, "red"), ...state(drawn.right) };
    controller.stop();
    return {
      styleInserted,
      styleRemoved,
      linkLoaded,
      cssomUnobserved,
      refreshedTargeted,
      refreshedAll,
      during,
      visibleDuring,
      transitioned,
      animating,
      animated,
    };
  }, DRAWN);
  for (const [name, s, color] of [
    ["styleInserted", r.styleInserted, "red"],
    ["styleRemoved", r.styleRemoved, "blue"],
    ["linkLoaded", r.linkLoaded, "red"],
    ["refreshedTargeted", r.refreshedTargeted, "red"],
    ["refreshedAll", r.refreshedAll, "blue"],
    ["transitioned", r.transitioned, "red"],
    ["animated", r.animated, "red"],
  ] as const) {
    expect(s, name).toMatchObject({ path: "layer", color, regionOk: true });
    expect(s.frames, name).toBeGreaterThanOrEqual(0);
  }
  // Documented limitation: the computed value changed, the engine was not told.
  expect(r.cssomUnobserved).toMatchObject({ computed: "100% 0%", path: "layer", color: "blue" });
  expect(r.during.every((d) => d === "css:geometry-animating")).toBe(true);
  expect(r.visibleDuring).toEqual([]);
  expect(r.animating).toMatchObject({ path: "css", reason: "geometry-animating" });
  expect(errors).toEqual([]);
});
