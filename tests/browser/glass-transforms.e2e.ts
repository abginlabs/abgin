// Phase 07: scaled and zoomed surfaces (D-78). A layer is a child of its surface, so every transform of the surface and
// its ancestors applies to it as well; sizing it from the surface's transformed rectangle applied them twice (a 100 px
// surface scaled to 150 px had a 225 px layer). These tests measure the layer's DOM box, the composited page pixels, the
// silhouette against the browser's own rendering of the transformed box, the source region, and hit testing, for static
// and changing transforms, and check that transforms the engine cannot represent keep the CSS material.

import { expect, test, type Page } from "@playwright/test";
import type { MaskError } from "glass-harness";
import { glassPage } from "./glass-helpers.ts";

// These tests load the GPU, read every pixel of their layers, and take screenshots: one worker per browser.
test.describe.configure({ mode: "default", timeout: 240000 });

const MARGIN = 4;
const MASK_SAMPLES_PER_AXIS = 4;
const AA = (project: string): number => (project === "firefox" ? 0.3 : 0.25);

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

interface Case {
  readonly id: string;
  /** Extra styles of the stage, the region, and the surface. */
  readonly stage?: string;
  readonly region?: string;
  readonly surface?: string;
  readonly image?: string;
  readonly attrs?: string;
  /** Expected size of the surface on screen. */
  readonly size: readonly [number, number];
}

const PAGE = (c: Omit<Case, "id" | "size">) => `
  <div id="stage" ${c.attrs ?? ""} style="position: relative; width: 600px; height: 300px; margin: 20px; transform-origin: 0 0; ${c.stage ?? ""}">
    <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 600px; height: 300px; object-fit: none; object-position: 0 0; ${c.image ?? ""}">
    <div id="region" data-appearance="glass" data-theme="light" style="position: absolute; left: 0; top: 0; width: 600px; height: 300px; transform-origin: 0 0; ${c.region ?? ""}">
      <button type="button" class="btn" id="s" style="position: absolute; left: 160px; top: 100px; width: 100px; height: 40px; padding: 0; border: 0; border-radius: 12px; box-shadow: none !important; transform-origin: 0 0; ${c.surface ?? ""}"></button>
    </div>
  </div>`;

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
}

/** Opens a case and starts the engine over a painted 600 x 300 image. */
async function open(page: Page, html: string, output: "material" | "backdrop" = "material"): Promise<void> {
  // A reference tab may be in front: a page in the background gets no frames.
  await page.bringToFront();
  await glassPage(page, html);
  await page.evaluate(async (output) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.painted(
      600,
      300,
      (x) => {
        // Smooth horizontal and vertical ramps: every source position has its own color.
        for (let i = 0; i < 600; i++) {
          x.fillStyle = `rgb(${Math.round((i / 599) * 255)}, 0, 0)`;
          x.fillRect(i, 0, 1, 300);
        }
        x.globalCompositeOperation = "lighter";
        for (let j = 0; j < 300; j++) {
          x.fillStyle = `rgb(0, ${Math.round((j / 299) * 255)}, 60)`;
          x.fillRect(0, j, 600, 1);
        }
      },
      "#000",
    );
    await img.decode();
    const { descriptor, state } = await h.webgl({ output });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as { glass: unknown }).glass = { controller, state };
    // Wait for a decision that is final: a layer, or a CSS reason other than waiting for the backend.
    const surfaces = [...document.querySelectorAll(".btn")];
    await h
      .waitFor(
        () =>
          surfaces.every((el) => {
            const i = controller.inspect(el);
            return i !== null && !/pending|loading|offscreen|transition|animating|missing/.test(i.pathReason);
          }),
        8000,
      )
      .catch(() => {});
    await h.frames(6);
    await h.quiet(state);
  }, output);
}

const settle = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const { state } = (window as unknown as { glass: Glass }).glass;
    await h.frames(3);
    await h.waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
    await h.quiet(state);
  });

/** DOM boxes of the surface and its layer, the engine's decision, and hit testing at the surface's edges. */
const boxes = (page: Page, id = "s") =>
  page.evaluate((id) => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById(id)!;
    const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
    const box = (e: Element | null): [number, number, number, number] | null => {
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 100) / 100) as [
        number,
        number,
        number,
        number,
      ];
    };
    const r = el.getBoundingClientRect();
    const hit = (x: number, y: number) => document.elementFromPoint(x, y) === el;
    return {
      path: controller.inspect(el)?.path,
      reason: controller.inspect(el)?.pathReason,
      surface: box(el)!,
      layer: box(layer),
      pixels: layer ? [layer.width, layer.height] : null,
      hidden: layer ? layer.style.visibility === "hidden" : null,
      hits: {
        center: hit(r.left + r.width / 2, r.top + r.height / 2),
        left: hit(r.left + 1, r.top + r.height / 2),
        right: hit(r.right - 1, r.top + r.height / 2),
        beyond: hit(r.right + 2, r.top + r.height / 2),
      },
    };
  }, id);

/** One page without Abgin per test, for the reference renderings. */
const references = new WeakMap<Page, Promise<Page>>();

test.afterEach(async ({ page }) => {
  const reference = await references.get(page);
  if (reference) await reference.context().close();
});

/** The browser's rendering of the surface's computed box under a pure scale (base64 PNG, black on white). */
async function cssMask(page: Page, id = "s"): Promise<string> {
  const g = await page.evaluate((id) => {
    const el = document.getElementById(id)!;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      width: r.width,
      height: r.height,
      dpr: devicePixelRatio,
      w: el.offsetWidth,
      h: el.offsetHeight,
      radius: `${s.borderTopLeftRadius} ${s.borderTopRightRadius} ${s.borderBottomRightRadius} ${s.borderBottomLeftRadius}`,
    };
  }, id);
  // Measure CSS coverage over each target pixel. The rasterizer's low-resolution AA pattern can shift
  // when it paints a fractionally scaled box, independently of the shape we want to compare.
  const opened =
    references.get(page) ??
    page
      .context()
      .browser()!
      .newContext({ deviceScaleFactor: g.dpr * MASK_SAMPLES_PER_AXIS })
      .then((context) => context.newPage());
  references.set(page, opened);
  const reference = await opened;
  try {
    await reference.setContent(
      `<!doctype html><body style="margin: 0; background: #fff"><div style="position: absolute; left: ${MARGIN}px; top: ${MARGIN}px; width: ${g.w}px; height: ${g.h}px; transform-origin: 0 0; transform: scale(${g.width / g.w}, ${g.height / g.h}); background: #000; border-radius: ${g.radius}"></div></body>`,
    );
    const png = await reference.screenshot({
      clip: { x: 0, y: 0, width: Math.round(g.width) + 2 * MARGIN, height: Math.round(g.height) + 2 * MARGIN },
    });
    return png.toString("base64");
  } finally {
    // Taking a screenshot can foreground the other browsing context. The next step waits on real animation frames.
    await page.bringToFront();
  }
}

async function silhouette(page: Page, id = "s"): Promise<MaskError | null> {
  const png = await cssMask(page, id);
  return page.evaluate(
    async ({ id, png, margin, samplesPerAxis }) => {
      const h = await import("glass-harness");
      const layer = document.getElementById(id)!.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      return layer ? h.maskError(layer, png, margin, samplesPerAxis) : null;
    },
    { id, png, margin: MARGIN, samplesPerAxis: MASK_SAMPLES_PER_AXIS },
  );
}

/** Bounding box of the page pixels the surface changes (screenshots with the surface shown and hidden). */
async function paintedBox(page: Page, id = "s"): Promise<[number, number, number, number] | null> {
  await page.mouse.move(1270, 715);
  const shown = (await page.screenshot()).toString("base64");
  await page.evaluate((id) => {
    document.getElementById(id)!.style.visibility = "hidden";
  }, id);
  await page.waitForTimeout(150);
  const hidden = (await page.screenshot()).toString("base64");
  await page.evaluate((id) => {
    document.getElementById(id)!.style.visibility = "";
  }, id);
  await settle(page);
  return page.evaluate(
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
      return x1 < 0 ? null : ([x0, y0, x1 - x0 + 1, y1 - y0 + 1] as [number, number, number, number]);
    },
    { shown, hidden },
  );
}

/** The last rendered source region against the region the DOM rectangles say. */
const region = (page: Page, id = "s") =>
  page.evaluate(async (id) => {
    const h = await import("glass-harness");
    const { state } = (window as unknown as { glass: Glass }).glass;
    const img = document.getElementById("src") as HTMLImageElement;
    const el = document.getElementById(id)!;
    const r = img.getBoundingClientRect();
    const expected = h.expectedRegion(img, el, [0, 0, r.width, r.height], 600, 300);
    const actual = h.lastRegion(state, el);
    return { expected, actual, same: h.sameRegion(actual, expected) };
  }, id);

const STATIC: readonly Case[] = [
  { id: "scale 1.0", surface: "transform: scale(1)", size: [100, 40] },
  { id: "scale 1.5", surface: "transform: scale(1.5)", size: [150, 60] },
  { id: "scale 0.75", surface: "transform: scale(0.75)", size: [75, 30] },
  { id: "individual scale", surface: "scale: 1.5", size: [150, 60] },
  { id: "individual scale and transform", surface: "scale: 1.5; transform: scale(2)", size: [300, 120] },
  { id: "zoom on the surface", surface: "zoom: 1.5", size: [150, 60] },
  { id: "zoom on the stage", stage: "zoom: 1.5", size: [150, 60] },
  { id: "zoom and scale", stage: "zoom: 1.25", surface: "transform: scale(1.6)", size: [200, 80] },
  { id: "scaled parent", region: "transform: scale(1.5)", size: [150, 60] },
  { id: "scaled stage (source and surface)", stage: "transform: scale(1.5)", size: [150, 60] },
  {
    id: "nested ancestors",
    stage: "transform: scale(1.25)",
    region: "scale: 1.6; translate: 4px 2px",
    surface: "transform: translate(10px, 5px) scale(0.75)",
    size: [150, 60],
  },
  { id: "origin center", surface: "transform: scale(1.5); transform-origin: 50% 50%", size: [150, 60] },
  { id: "origin end", surface: "transform: scale(1.5); transform-origin: 100% 100%", size: [150, 60] },
  { id: "origin 25% 75%", surface: "transform: scale(1.5); transform-origin: 25% 75%", size: [150, 60] },
  { id: "border", surface: "transform: scale(1.5); border: 4px solid transparent", size: [150, 60] },
  { id: "asymmetric radii", surface: "transform: scale(1.5); border-radius: 10px 0 30px 0", size: [150, 60] },
  {
    id: "percentage radii",
    surface: "transform: scale(1.5); width: 60px; height: 60px; border-radius: 50%",
    size: [90, 90],
  },
  { id: "non-uniform, square corners", surface: "transform: scale(1.5, 0.75); border-radius: 0", size: [150, 30] },
  { id: "rtl", attrs: 'dir="rtl"', surface: "transform: scale(1.5)", size: [150, 60] },
];

test("static transforms and zoom: the layer has exactly the surface's box, silhouette, and source region", async ({
  page,
}, info) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const c of STATIC) {
    await open(page, PAGE(c));
    out[c.id] = {
      ...(await boxes(page)),
      region: await region(page),
      silhouette: await silhouette(page),
      painted: await paintedBox(page),
    };
  }
  test.info().annotations.push({ type: "transform-static", description: JSON.stringify(out) });
  const o = out as Record<
    string,
    Awaited<ReturnType<typeof boxes>> & {
      region: Awaited<ReturnType<typeof region>>;
      silhouette: MaskError | null;
      painted: [number, number, number, number] | null;
    }
  >;
  for (const c of STATIC) {
    const v = o[c.id]!;
    expect(v.path, c.id).toBe("layer");
    expect(Math.abs(v.surface[2] - c.size[0]), `${c.id}: width on screen`).toBeLessThanOrEqual(0.02);
    expect(Math.abs(v.surface[3] - c.size[1]), `${c.id}: height on screen`).toBeLessThanOrEqual(0.02);
    for (let i = 0; i < 4; i++)
      expect(
        Math.abs(v.layer![i]! - v.surface[i]!),
        `${c.id}: layer box ${String(v.layer)} of ${String(v.surface)}`,
      ).toBeLessThanOrEqual(0.1);
    expect(v.pixels, c.id).toEqual([Math.round(v.surface[2]), Math.round(v.surface[3])]);
    // A corner that passes the center line cuts off the middle of the end edge.
    const right = c.id !== "asymmetric radii";
    expect(v.hits, c.id).toEqual({ center: true, left: true, right, beyond: false });
    expect(v.region.same, `${c.id}: ${JSON.stringify(v.region)}`).toBe(true);
    expect(v.silhouette!.outside, `${c.id}: outside`).toBe(0);
    expect(v.silhouette!.missing, `${c.id}: missing`).toBe(0);
    expect(v.silhouette!.max, `${c.id}: silhouette`).toBeLessThanOrEqual(AA(info.project.name));
    // Composited pixels: nothing is painted beyond the surface's own box (one pixel of anti-aliasing).
    for (const [i, edge] of [
      v.painted![0] - v.surface[0],
      v.painted![1] - v.surface[1],
      v.surface[0] + v.surface[2] - (v.painted![0] + v.painted![2]),
      v.surface[1] + v.surface[3] - (v.painted![1] + v.painted![3]),
    ].entries()) {
      expect(edge, `${c.id}: painted ${String(v.painted)} of ${String(v.surface)}, edge ${i}`).toBeGreaterThanOrEqual(
        -1,
      );
      expect(edge, `${c.id}: painted ${String(v.painted)} of ${String(v.surface)}, edge ${i}`).toBeLessThanOrEqual(2);
    }
  }
  expect(errors).toEqual([]);
});

test("optics under a scale: the refracted backdrop equals the CPU reference at the surface's screen size", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const [id, c] of [
    ["surface 1.5", { surface: "transform: scale(1.5)" }],
    ["stage 1.5", { stage: "transform: scale(1.5)" }],
    ["zoom 1.5", { stage: "zoom: 1.5" }],
  ] as const) {
    await open(page, PAGE({ ...c, surface: `${"surface" in c ? c.surface : ""}; --ab-optics-blur: 0px` }), "backdrop");
    out[id] = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { readOptics, readRadii } = await import("glass-internal/optics");
      const { state } = (window as unknown as { glass: Glass }).glass;
      const img = document.getElementById("src") as HTMLImageElement;
      const el = document.getElementById("s")!;
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const k = r.width / el.offsetWidth;
      return h.opticalError(el, img, {
        mode: "backdrop",
        // Optical lengths and radii are CSS lengths of the surface: they scale with it.
        dpr: devicePixelRatio * k,
        radii: readRadii(style, el.offsetWidth, el.offsetHeight),
        optics: readOptics(style),
        region: h.lastRegion(state, el)!,
        visible: { x: 0, y: 0, width: 600, height: 300 },
      });
    });
  }
  test.info().annotations.push({ type: "transform-optics", description: JSON.stringify(out) });
  for (const [id, v] of Object.entries(
    out as Record<string, { pixels: number; meanError: number; maxError: number; outsideNotTransparent: number }>,
  )) {
    expect(v.pixels, id).toBeGreaterThan(5000);
    expect(v.meanError, id).toBeLessThanOrEqual(2);
    expect(v.outsideNotTransparent, id).toBe(0);
  }
  expect(errors).toEqual([]);
});

test("changing transforms: style, class, zoom, and transition changes end aligned, with no stale layer on the way", async ({
  page,
}, info) => {
  const errors = pageErrors(page);
  await open(page, `<style>.grown { transform: scale(1.5); } .shrunk { zoom: 0.5; }</style>` + PAGE({ surface: "" }));
  // Every frame: a visible layer must have the surface's box (an outdated one would not).
  await page.evaluate(() => {
    const el = document.getElementById("s")!;
    const record = ((window as unknown as { misaligned: string[] }).misaligned = [] as string[]);
    const loop = () => {
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      if (layer && layer.style.visibility !== "hidden") {
        const a = el.getBoundingClientRect();
        const b = layer.getBoundingClientRect();
        if (Math.abs(a.width - b.width) > 0.2 || Math.abs(a.left - b.left) > 0.2 || Math.abs(a.top - b.top) > 0.2)
          record.push(`${a.width} ${b.width}`);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const out: Record<string, unknown> = {};
  const step = async (name: string, change: () => void) => {
    await page.evaluate(change);
    await settle(page);
    out[name] = { ...(await boxes(page)), region: await region(page), silhouette: await silhouette(page) };
  };
  await step("initial", () => {});
  await step("scale 1.5", () => {
    document.getElementById("s")!.style.transform = "scale(1.5)";
  });
  await step("scale 0.75", () => {
    document.getElementById("s")!.style.transform = "scale(0.75)";
  });
  await step("individual scale", () => {
    const { style } = document.getElementById("s")!;
    style.transform = "";
    style.scale = "1.25";
  });
  await step("parent scale", () => {
    document.getElementById("s")!.style.scale = "";
    document.getElementById("region")!.style.transform = "scale(1.5)";
  });
  await step("parent and zoom", () => {
    document.getElementById("region")!.style.transform = "scale(1.25)";
    document.getElementById("stage")!.style.zoom = "1.2";
  });
  await step("class on an ancestor", () => {
    document.getElementById("region")!.style.transform = "";
    document.getElementById("stage")!.style.zoom = "";
    document.getElementById("stage")!.classList.add("grown");
  });
  await step("class removed", () => {
    document.getElementById("stage")!.classList.remove("grown");
  });
  // A CSS transition of the scale: the CSS material animates, the layer returns aligned.
  const during = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const el = document.getElementById("s")!;
    el.style.transition = "scale 250ms linear";
    const before = getComputedStyle(el).scale;
    el.style.scale = "1.5";
    const visible: number[] = [];
    await h.frames(3);
    for (let i = 0; i < 60 && el.getAnimations().length; i++) {
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      if (layer && layer.style.visibility !== "hidden") visible.push(layer.getBoundingClientRect().width);
      await h.frames(1);
    }
    return { before, visible };
  });
  await step("after the transition", () => {});
  const misaligned = await page.evaluate(() => (window as unknown as { misaligned: string[] }).misaligned);
  test.info().annotations.push({
    type: "transform-dynamic",
    description: JSON.stringify({ out, during, misaligned }),
  });
  for (const [name, v] of Object.entries(
    out as Record<
      string,
      Awaited<ReturnType<typeof boxes>> & { region: { same: boolean }; silhouette: MaskError | null }
    >,
  )) {
    expect(v.path, name).toBe("layer");
    for (let i = 0; i < 4; i++) expect(Math.abs(v.layer![i]! - v.surface[i]!), name).toBeLessThanOrEqual(0.1);
    expect(v.region.same, name).toBe(true);
    expect(v.silhouette!.outside, name).toBe(0);
    expect(v.silhouette!.max, name).toBeLessThanOrEqual(AA(info.project.name));
  }
  expect(during.visible).toEqual([]);
  expect(misaligned).toEqual([]);
  expect(errors).toEqual([]);
});

test("unsupported transforms keep the CSS material: rotation, skew, mirror, 3D, and elliptical corners under a non-uniform scale", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  const cases: readonly [string, Omit<Case, "id" | "size">, string][] = [
    ["rotate", { surface: "transform: rotate(8deg) scale(1.5)" }, "transform-unsupported"],
    ["individual rotate", { surface: "rotate: 5deg; scale: 1.5" }, "transform-unsupported"],
    ["skew", { surface: "transform: skewX(10deg)" }, "transform-unsupported"],
    ["mirror", { surface: "transform: scale(-1, 1); transform-origin: 50% 50%" }, "transform-unsupported"],
    ["3D", { surface: "transform: perspective(400px) rotateY(20deg)" }, "transform-unsupported"],
    ["rotated parent", { region: "transform: rotate(3deg)" }, "transform-unsupported"],
    ["rotated source", { image: "transform: rotate(2deg)" }, "transform-unsupported"],
    ["mirrored source", { image: "transform: scale(-1, 1)" }, "transform-unsupported"],
    ["non-uniform, round corners", { surface: "transform: scale(1.5, 0.75)" }, "corner-geometry-unsupported"],
  ];
  for (const [id, c] of cases) {
    await open(page, PAGE(c));
    out[id] = await boxes(page);
  }
  // Supported, unsupported, supported on one element: no canvas may remain while it is unsupported.
  await open(page, PAGE({ surface: "transform: scale(1.5)" }));
  const steps: Record<string, unknown> = { scaled: await boxes(page) };
  await page.evaluate(() => {
    document.getElementById("s")!.style.transform = "rotate(10deg)";
  });
  await settle(page);
  steps["rotated"] = await boxes(page);
  await page.evaluate(() => {
    document.getElementById("s")!.style.transform = "scale(0.75)";
  });
  await settle(page);
  steps["again"] = await boxes(page);
  test.info().annotations.push({ type: "transform-fallback", description: JSON.stringify({ out, steps }) });
  for (const [id, , reason] of cases) {
    const v = (out as Record<string, Awaited<ReturnType<typeof boxes>>>)[id]!;
    expect(v.path, id).toBe("css");
    // Rotated boxes may also miss a backdrop sample or the source's bounds; either way no layer exists.
    expect([reason, "backdrop-b0:surface-not-hit-testable", "backdrop-b0:partial-overlap"], id).toContain(v.reason);
    expect(v.layer, id).toBeNull();
  }
  const s = steps as Record<string, Awaited<ReturnType<typeof boxes>>>;
  expect(s["scaled"]!.path).toBe("layer");
  expect(s["rotated"]).toMatchObject({ path: "css", layer: null });
  expect(s["again"]!.path).toBe("layer");
  for (let i = 0; i < 4; i++)
    expect(Math.abs(s["again"]!.layer![i]! - s["again"]!.surface[i]!)).toBeLessThanOrEqual(0.1);
  expect(errors).toEqual([]);
});

test("scaled media: object-fit, object-position, borders, and padding map to the same source pixels", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const [id, stage, image] of [
    ["none at an offset", "transform: scale(1.5)", "object-position: 20px 10px"],
    ["cover", "zoom: 1.5", "object-fit: cover; object-position: 50% 50%; height: 260px"],
    [
      "border and padding",
      "transform: scale(1.5)",
      "box-sizing: border-box; border: 8px solid #000; padding: 6px; object-fit: fill",
    ],
  ] as const) {
    const results: Record<string, unknown> = {};
    for (const scaled of [false, true]) {
      await open(page, PAGE({ stage: scaled ? stage : "", image }));
      results[scaled ? "scaled" : "plain"] = await page.evaluate(async () => {
        const h = await import("glass-harness");
        const { state } = (window as unknown as { glass: Glass }).glass;
        const r = h.lastRegion(state, document.getElementById("s")!);
        return r && { x: r.x, y: r.y, width: r.width, height: r.height };
      });
    }
    out[id] = results;
  }
  test.info().annotations.push({ type: "transform-media", description: JSON.stringify(out) });
  // Scaling the surface and its source together shows the same source pixels.
  for (const [id, v] of Object.entries(
    out as Record<string, Record<string, { x: number; y: number; width: number; height: number } | null>>,
  )) {
    expect(v["plain"], id).not.toBeNull();
    for (const k of ["x", "y", "width", "height"] as const)
      expect(Math.abs(v["scaled"]![k] - v["plain"]![k]), `${id} ${k}`).toBeLessThanOrEqual(0.3);
  }
  expect(errors).toEqual([]);
});

test("groups and morphs under a scale: the shared layer covers its members, and a morph keeps its shape while the scale changes", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const stage of ["", "transform: scale(1.5)", "zoom: 1.5"]) {
    await open(
      page,
      `<div id="stage" style="position: relative; width: 600px; height: 300px; margin: 20px; transform-origin: 0 0; ${stage}">
        <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 600px; height: 300px">
        <div id="region" data-appearance="glass" data-theme="light">
          <div id="group" data-glass-group style="position: absolute; left: 60px; top: 60px; display: flex; gap: 8px">
            ${["g0", "g1", "g2"].map((g) => `<button type="button" class="btn btn-circle" id="${g}" style="width: 56px; height: 56px; border: 0"></button>`).join("")}
          </div>
          <button type="button" class="btn" id="m" data-glass-morph="circle" style="position: absolute; left: 60px; top: 160px; width: 200px; height: 60px; padding: 0; border: 0; border-radius: 30px; --ab-glass-morph-align: start center"></button>
        </div>
      </div>`,
    );
    out[stage || "none"] = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const group = document.getElementById("group")!;
      await h.waitFor(() => controller.stats().groups === 1, 4000).catch(() => {});
      await h.quiet(state);
      const layer = group.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      const members = ["g0", "g1", "g2"].map((id) => document.getElementById(id)!);
      if (!layer) return { layer: null };
      const c = layer.getBoundingClientRect();
      const k = members[0]!.getBoundingClientRect().width / 56;
      const sx = layer.width / c.width;
      const shapes = await h.domShapes(layer, members);
      // The merge distance is a CSS length of the group: it scales with it.
      const error = await h.fieldAlphaError(
        layer,
        shapes.map((s) => ({ ...s, radii: [s.hw, s.hw, s.hw, s.hw] as const })),
        {
          // The computed token: Firefox converts lengths inherited from outside a zoomed subtree into its pixels.
          distance: Number.parseFloat(getComputedStyle(group).getPropertyValue("--ab-glass-merge-distance")) * k * sx,
          smoothness: 1,
        },
      );
      const covers = members.every((m) => {
        const r = m.getBoundingClientRect();
        return r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom;
      });
      // A morph at 0.4 on a scaled surface: the interpolated shape in screen px.
      const m = document.getElementById("m")!;
      controller.morph(m, 0.4);
      await h.frames(3);
      await h.quiet(state);
      const { boxShape, interpolateShape } = await import("glass-internal/shape");
      const ml = m.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const r = m.getBoundingClientRect();
      const rest = boxShape("rect", 0, 0, r.width, r.height, [r.height / 2, r.height / 2, r.height / 2, r.height / 2]);
      const origin = boxShape("circle", 0, 0, r.height, r.height);
      const morph = await h.fieldAlphaError(ml, [interpolateShape(origin, rest, 0.4)]);
      const mb = ml.getBoundingClientRect();
      return {
        layer: [c.width, c.height],
        k,
        covers,
        error: error.max,
        morph: morph.max,
        aligned: Math.abs(mb.width - r.width) < 0.1 && Math.abs(mb.left - r.left) < 0.1,
        paths: members.map((e) => controller.inspect(e)?.path),
      };
    });
  }
  // The scale changes during a morph.
  await page.evaluate(() => {
    document.getElementById("stage")!.style.zoom = "";
    document.getElementById("stage")!.style.transform = "scale(0.75)";
  });
  await settle(page);
  const changed = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { boxShape, interpolateShape } = await import("glass-internal/shape");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const m = document.getElementById("m")!;
    const ml = m.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
    const r = m.getBoundingClientRect();
    const b = ml.getBoundingClientRect();
    const rest = boxShape("rect", 0, 0, r.width, r.height, [r.height / 2, r.height / 2, r.height / 2, r.height / 2]);
    const error = await h.fieldAlphaError(ml, [
      interpolateShape(boxShape("circle", 0, 0, r.height, r.height), rest, 0.4),
    ]);
    return {
      morph: controller.inspect(m)?.shape.morph,
      error: error.max,
      width: [r.width, b.width],
    };
  });
  test.info().annotations.push({ type: "transform-group", description: JSON.stringify({ out, changed }) });
  for (const [id, v] of Object.entries(
    out as Record<
      string,
      { layer: number[] | null; covers: boolean; error: number; morph: number; aligned: boolean; paths: string[] }
    >,
  )) {
    expect(v.layer, id).not.toBeNull();
    expect(v.paths, id).toEqual(["group", "group", "group"]);
    expect(v.covers, id).toBe(true);
    // Layout rounds positions to 1/64 px before the scale: the reference may be 0.02 px off at an edge.
    expect(v.error, id).toBeLessThanOrEqual(6);
    expect(v.morph, id).toBeLessThanOrEqual(1);
    expect(v.aligned, id).toBe(true);
  }
  expect(changed.morph).toBe(0.4);
  expect(changed.error).toBeLessThanOrEqual(1);
  expect(Math.abs(changed.width[0]! - changed.width[1]!)).toBeLessThanOrEqual(0.1);
  expect(errors).toEqual([]);
});

for (const dpr of [2]) {
  test.describe(`device pixel ratio ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr, viewport: { width: 1280, height: 720 } });

    test("scaled surfaces have device-pixel layers of their screen size", async ({ page }) => {
      const errors = pageErrors(page);
      const out: Record<string, unknown> = {};
      for (const c of STATIC.filter((v) => ["scale 1.5", "zoom on the stage", "nested ancestors"].includes(v.id))) {
        await open(page, PAGE(c));
        out[c.id] = { ...(await boxes(page)), silhouette: await silhouette(page) };
      }
      test.info().annotations.push({ type: "transform-dpr", description: JSON.stringify(out) });
      for (const [id, v] of Object.entries(
        out as Record<string, Awaited<ReturnType<typeof boxes>> & { silhouette: MaskError | null }>,
      )) {
        for (let i = 0; i < 4; i++) expect(Math.abs(v.layer![i]! - v.surface[i]!), id).toBeLessThanOrEqual(0.1);
        expect(v.pixels, id).toEqual([300, 120]);
        expect(v.silhouette!.outside, id).toBe(0);
        expect(v.silhouette!.missing, id).toBe(0);
      }
      expect(errors).toEqual([]);
    });
  });
}

test("window resizing keeps scaled surfaces aligned, with no resize event from the test", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    PAGE({ stage: "transform: scale(1.25); width: 80vw", surface: "left: 10vw; transform: scale(1.2)" }),
  );
  const before = await boxes(page);
  await page.setViewportSize({ width: 1000, height: 700 });
  await settle(page);
  const after = await boxes(page);
  test.info().annotations.push({ type: "transform-resize", description: JSON.stringify({ before, after }) });
  for (const v of [before, after]) {
    expect(v.path).toBe("layer");
    for (let i = 0; i < 4; i++) expect(Math.abs(v.layer![i]! - v.surface[i]!)).toBeLessThanOrEqual(0.1);
  }
  expect(after.surface[0]).not.toBe(before.surface[0]);
  expect(errors).toEqual([]);
});
