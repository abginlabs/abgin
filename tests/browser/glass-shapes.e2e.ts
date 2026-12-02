// Phase 06 geometry in real browsers (D-76): shapes, morphing, glass groups that merge and separate, against the
// CPU reference of shape.ts (the layer's alpha over an opaque source is the coverage of the field). Also: no
// internal rim and a continuous tint across junctions, dynamic membership, scrolling, source replacement during a
// morph, direction, standard isolation, the lite fallback, preferences, context loss, idle rendering, shared GPU
// resources, the shader program's capacity, focus and pointer interaction, and the geometry page.

import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

// These tests load the GPU and read every pixel of their layers: one worker per browser runs them in order.
test.describe.configure({ mode: "default" });

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

/** A 600 x 260 stage with an image source and a glass region; `extra` styles the stage. */
const STAGE = (inner: string, extra = "") => `
  <div id="stage" style="position: relative; width: 600px; height: 260px; margin: 10px; ${extra}">
    <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 600px; height: 260px; object-fit: none; object-position: 0 0">
    <div id="region" data-appearance="glass" data-theme="light">${inner}</div>
  </div>`;

/** Absolutely positioned glass button. */
const at = (id: string, x: number, y: number, w: number, h: number, attrs = "", cls = "btn") =>
  `<button type="button" class="${cls}" id="${id}" ${attrs} style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; padding: 0">${id}</button>`;

/** Starts the engine over a generated image (`paint`, or two color bands); resolves with the WebGL state. */
async function start(page: Page, flat = "") {
  await page.evaluate(async (flat) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = flat
      ? await h.painted(600, 260, () => {}, flat)
      : await h.image("rgb(40, 120, 200)", "rgb(240, 200, 60)", 600, 260);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as Record<string, unknown>)["glass"] = { controller, state };
    await h.waitFor(() => (state.backend?.renders ?? 0) > 0, 5000);
    await h.quiet(state);
  }, flat);
}

/** Waits until the engine has drawn the latest change and settled. */
const settle = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const { state } = (window as unknown as { glass: { state: import("glass-harness").WebGLState } }).glass;
    await h.frames(2);
    await h.waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
    await h.quiet(state);
  });

test("shapes: rounded rectangles, capsules, circles, and squircles render the CPU reference field", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      [
        at("rect", 20, 20, 200, 72, 'data-glass-shape="rect"'),
        at("capsule", 240, 20, 200, 56, 'data-glass-shape="capsule"'),
        at("circle", 460, 20, 64, 64, 'data-glass-shape="circle"'),
        at("squircle", 20, 120, 160, 100, 'data-glass-shape="squircle"'),
        at("pill", 200, 130, 180, 48, "", "btn btn-pill"),
        at("corners", 400, 120, 180, 100, ""),
      ].join(""),
    ).replace('id="corners"', 'id="corners" data-glass-shape="rect"'),
  );
  await page.evaluate(() => {
    const el = (id: string) => document.getElementById(id)!;
    el("rect").style.setProperty("--ab-glass-radius", "14px");
    el("squircle").style.setProperty("--ab-glass-radius", "30px");
    // Per-corner radii through the radius token.
    el("corners").style.setProperty("--ab-glass-radius", "0 24px 48px 8px");
  });
  await start(page);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
      .glass;
    const out: Record<string, unknown> = {};
    for (const id of ["rect", "capsule", "circle", "squircle", "pill", "corners"]) {
      const el = document.getElementById(id)!;
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const shapes = await h.domShapes(layer, [el]);
      const style = getComputedStyle(el);
      out[id] = {
        info: controller.inspect(el)?.shape,
        path: controller.inspect(el)?.path,
        error: await h.fieldAlphaError(layer, shapes),
        radius: style.borderTopLeftRadius,
        corner: style.getPropertyValue("corner-shape"),
      };
    }
    return { out, cornerShape: CSS.supports("corner-shape", "squircle") };
  });
  test.info().annotations.push({ type: "shapes", description: JSON.stringify(r) });
  const o = r.out as Record<
    string,
    {
      info: { kind: string; exponent: number };
      path: string;
      error: { max: number; mean: number; opaque: number };
      radius: string;
      corner: string;
    }
  >;
  expect(o["rect"]!.info.kind).toBe("rect");
  expect(o["capsule"]!.info.kind).toBe("capsule");
  expect(o["circle"]!.info.kind).toBe("circle");
  expect(o["squircle"]!.info).toMatchObject({ kind: "squircle", exponent: 4 });
  expect(o["pill"]!.info.kind).toBe("capsule");
  for (const [id, v] of Object.entries(o)) {
    expect(v.path, id).toBe("layer");
    // Anti-aliased edge within one 8-bit level of the reference (two for the squircle's distance estimate).
    expect(v.error.max, id).toBeLessThanOrEqual(id === "squircle" ? 2 : 1);
    expect(v.error.mean, id).toBeLessThan(0.05);
    expect(v.error.opaque, id).toBeGreaterThan(1000);
  }
  // The CSS material has the same shape (one markup, one geometry).
  expect(o["capsule"]!.radius).toBe("9999px");
  expect(o["rect"]!.radius).toBe("14px");
  if (r.cornerShape) expect(o["squircle"]!.corner).toMatch(/superellipse\(2\)|squircle/);
  expect(errors).toEqual([]);
});

test("morphing: every progress renders the interpolated shape, reversibly; rapid retargeting leaves no stale frame", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(
      at("m", 60, 60, 240, 64, 'data-glass-morph="circle"') + at("e", 340, 40, 220, 180, 'data-glass-morph="capsule"'),
    ),
  );
  await page.evaluate(() => {
    document.getElementById("m")!.style.setProperty("--ab-glass-morph-align", "start");
    // A compact capsule anchored at the end, inside an expanded surface.
    const e = document.getElementById("e")!;
    e.style.setProperty("--ab-glass-morph-width", "120px");
    e.style.setProperty("--ab-glass-morph-height", "44px");
    e.style.setProperty("--ab-glass-morph-align", "end start");
  });
  await start(page);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { boxShape, interpolateShape, scaleShape } = await import("glass-internal/shape");
    const { readRadii } = await import("glass-internal/optics");
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    const results: Record<string, unknown> = {};
    // Hidden layers during the sequence would mean re-measurement (the CSS material showing): none may occur.
    let hidden = 0;
    const watch = setInterval(() => {
      for (const c of document.querySelectorAll<HTMLCanvasElement>("canvas[data-abgin-layer]"))
        if (c.style.visibility === "hidden") hidden++;
    }, 0);
    const reference = (el: HTMLElement, origin: (w: number, h: number) => ReturnType<typeof boxShape>, t: number) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const rest = boxShape("rect", 0, 0, r.width, r.height, readRadii(style, r.width, r.height));
      return scaleShape(interpolateShape(origin(r.width, r.height), rest, t), devicePixelRatio);
    };
    const origins: Record<string, (w: number, hh: number) => ReturnType<typeof boxShape>> = {
      m: (w, hh) => boxShape("circle", 0, 0, Math.min(w, hh), hh),
      e: (w) => boxShape("capsule", w - 120, 0, 120, 44),
    };
    const snaps: Record<string, Uint8ClampedArray[]> = { m: [], e: [] };
    for (const id of ["m", "e"]) {
      const el = document.getElementById(id)!;
      const layer = () => el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const sequence = [0, 0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25, 0];
      const errors: number[] = [];
      const shared: boolean[] = [];
      for (const t of sequence) {
        const before = state.backend!.renders;
        controller.morph(el, t);
        if (t !== (sequence[sequence.indexOf(t) - 1] ?? 1))
          await h.waitFor(() => state.backend!.renders > before, 3000);
        await h.quiet(state);
        const e = await h.fieldAlphaError(layer(), [reference(el, origins[id]!, t)]);
        errors.push(e.max);
        shared.push(el.hasAttribute("data-abgin-shared"));
        snaps[id]!.push(h.layerPixels(el)!.data.slice());
      }
      results[id] = { errors, shared, info: controller.inspect(el)?.shape };
    }
    // Rapid retargeting within one task: only the last value is drawn.
    const m = document.getElementById("m")!;
    const before = state.backend!.renders;
    for (const t of [0.1, 0.9, 0.3, 0.95, 0.05, 0.6]) controller.morph(m, t);
    await h.waitFor(() => state.backend!.renders > before, 3000);
    await h.quiet(state);
    const retarget = {
      renders: state.backend!.renders - before,
      error: (await h.fieldAlphaError(m.querySelector("canvas")!, [reference(m, origins["m"]!, 0.6)])).max,
      progress: controller.inspect(m)?.shape.morph,
    };
    // Invalid input is ignored; null returns to the token (1).
    controller.morph(m, Number.NaN);
    const afterNaN = controller.inspect(m)?.shape.morph;
    controller.morph(m, null);
    await h.frames(2);
    await h.quiet(state);
    clearInterval(watch);
    // The same progress on the way back gives the same pixels (one level for the canvas copy's rounding).
    const reversal: Record<string, number> = {};
    for (const id of ["m", "e"]) {
      let max = 0;
      const list = snaps[id]!;
      for (let i = 0; i < 4; i++) {
        const a = list[i]!;
        const b = list[8 - i]!;
        for (let k = 0; k < a.length; k++) max = Math.max(max, Math.abs(a[k]! - b[k]!));
      }
      reversal[id] = max;
    }
    return { results, reversal, retarget, afterNaN, reset: controller.inspect(m)?.shape.morph, hidden };
  });
  test.info().annotations.push({ type: "morph", description: JSON.stringify(r) });
  for (const id of ["m", "e"]) {
    const v = r.results[id] as { errors: number[]; shared: boolean[] };
    for (const e of v.errors) expect(e, id).toBeLessThanOrEqual(1);
    // The CSS material is hidden while the shape differs from the surface's own shape.
    expect(v.shared, id).toEqual([true, true, true, true, false, true, true, true, true]);
    // Reversible: the same progress gives the same pixels on the way back.
    expect(r.reversal[id], id).toBeLessThanOrEqual(1);
  }
  expect(r.retarget.renders).toBe(1);
  expect(r.retarget.error).toBeLessThanOrEqual(1);
  expect(r.retarget.progress).toBe(0.6);
  expect(r.afterNaN).toBe(0.6);
  expect(r.reset).toBe(1);
  expect(r.hidden).toBe(0);
  expect(errors).toEqual([]);
});

/** A glass group of `n` 56 x 56 circles, `gap` px apart, at (40, 80). */
const GROUP = (n: number, gap: number, attrs = "") =>
  `<div id="group" data-glass-group="nav" ${attrs} style="position: absolute; left: 40px; top: 80px; display: flex; gap: ${gap}px">${Array.from(
    { length: n },
    (_, i) =>
      `<button type="button" class="btn btn-circle" id="g${i}" style="width: 56px; height: 56px">${String.fromCharCode(65 + i)}</button>`,
  ).join("")}</div>`;

/** The group's shared layer, its members, and the CPU reference comparison. */
const groupError = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const group = document.getElementById("group")!;
    const layer = group.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
    if (!layer) return null;
    const members = [...group.querySelectorAll<HTMLElement>("button")].filter((b) =>
      b.hasAttribute("data-abgin-shared"),
    );
    const style = getComputedStyle(group);
    const sx = layer.width / layer.getBoundingClientRect().width;
    const merge = {
      distance: Number.parseFloat(style.getPropertyValue("--ab-glass-merge-distance")) * sx,
      smoothness: Number.parseFloat(style.getPropertyValue("--ab-glass-merge-smoothness")),
    };
    const shapes = await h.domShapes(layer, members);
    return { members: members.length, ...(await h.fieldAlphaError(layer, shapes, merge)) };
  });

test("merging: a glass group renders the smooth union of its members (CPU reference) for any distance and smoothness", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(GROUP(3, 10)));
  await start(page);
  const out: Record<string, unknown> = {};
  for (const [distance, smoothness] of [
    [16, 1],
    [24, 0.5],
    [8, 0],
    [0, 1],
  ] as const) {
    await page.evaluate(
      ([d, s]) => {
        const g = document.getElementById("group")!;
        g.style.setProperty("--ab-glass-merge-distance", `${d}px`);
        g.style.setProperty("--ab-glass-merge-smoothness", String(s));
      },
      [distance, smoothness],
    );
    await settle(page);
    const e = await groupError(page);
    const bridge = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const g = document.getElementById("group")!;
      const layer = g.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const c = layer.getBoundingClientRect();
      const a = document.getElementById("g0")!.getBoundingClientRect();
      // The middle of the first gap, at the members' center line.
      return h.layerAt(layer, (a.right + 5 - c.left) * devicePixelRatio, (a.top + 28 - c.top) * devicePixelRatio)[3];
    });
    out[`${distance}/${smoothness}`] = { ...e, bridge };
  }
  test.info().annotations.push({ type: "merge", description: JSON.stringify(out) });
  const o = out as Record<string, { members: number; max: number; mean: number; bridge: number }>;
  for (const [k, v] of Object.entries(o)) {
    expect(v.members, k).toBe(3);
    expect(v.max, k).toBeLessThanOrEqual(2);
    expect(v.mean, k).toBeLessThan(0.05);
  }
  // A 10 px gap is bridged at distances 16 and 24, not at 8 or 0.
  expect(o["16/1"]!.bridge).toBe(255);
  expect(o["24/0.5"]!.bridge).toBe(255);
  expect(o["8/0"]!.bridge).toBe(0);
  expect(o["0/1"]!.bridge).toBe(0);
  expect(errors).toEqual([]);
});

test("merged surfaces: no internal rim and no doubled tint at a junction, and a continuous tint between different colors", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // Two 160 x 90 members that touch, over a flat backdrop: any rim or doubled tint at the seam would show.
  const pair = (prefix: string, x: number, y: number, second = "btn") =>
    `<div id="${prefix}" data-glass-group style="position: absolute; left: ${x}px; top: ${y}px; display: flex; gap: 0">
       <button type="button" class="btn" id="${prefix}a" style="width: 160px; height: 90px; padding: 0"></button>
       <button type="button" class="${second}" id="${prefix}b" style="width: 160px; height: 90px; padding: 0"></button>
     </div>`;
  await glassPage(
    page,
    STAGE(
      pair("same", 20, 20) +
        pair("mixed", 20, 140, "btn btn-primary") +
        // A control: the same two surfaces without a group (each has its own rim).
        `<div style="position: absolute; left: 380px; top: 20px; display: flex">${at("c1", 0, 0, 100, 90).replace("position: absolute; left: 0px; top: 0px; ", "")}${at("c2", 0, 0, 100, 90).replace("position: absolute; left: 0px; top: 0px; ", "")}</div>`,
    ),
  );
  await start(page, "rgb(120, 140, 170)");
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const row = (layer: HTMLCanvasElement, y: number, x0: number, x1: number) => {
      const out: number[][] = [];
      for (let x = Math.floor(x0); x < x1; x++) out.push(h.layerAt(layer, x, y).slice(0, 3));
      return out;
    };
    const dpr = devicePixelRatio;
    const measure = (id: string) => {
      const g = document.getElementById(id)!;
      const layer = g.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const c = layer.getBoundingClientRect();
      const a = document.getElementById(`${id}a`)!.getBoundingClientRect();
      const seam = (a.right - c.left) * dpr;
      const y = (a.top + 45 - c.top) * dpr;
      // From the middle of the first member to the middle of the second, through the seam.
      const values = row(layer, y, seam - 80 * dpr, seam + 80 * dpr);
      let step = 0;
      let spread = 0;
      for (let i = 1; i < values.length; i++)
        for (let k = 0; k < 3; k++) step = Math.max(step, Math.abs(values[i]![k]! - values[i - 1]![k]!));
      for (const v of values) for (let k = 0; k < 3; k++) spread = Math.max(spread, Math.abs(v[k]! - values[0]![k]!));
      return { step, spread, n: values.length };
    };
    // The control: the two separate layers meet at the seam; read across it on the page.
    const c1 = document.getElementById("c1")!;
    const l1 = c1.querySelector<HTMLCanvasElement>("canvas")!;
    const edge = h.layerAt(l1, l1.width - 0.5, l1.height / 2);
    const inner = h.layerAt(l1, l1.width / 2, l1.height / 2);
    return {
      same: measure("same"),
      mixed: measure("mixed"),
      control: { edge, inner, rimStep: Math.max(...[0, 1, 2].map((k) => Math.abs(edge[k]! - inner[k]!))) },
    };
  });
  test.info().annotations.push({ type: "junction", description: JSON.stringify(r) });
  // Same material on both sides: the band across the seam is uniform (no rim, no doubled tint).
  expect(r.same.spread).toBeLessThanOrEqual(2);
  // Different colors: the tint changes gradually across the junction, without a step.
  expect(r.mixed.spread).toBeGreaterThan(30);
  expect(r.mixed.step).toBeLessThanOrEqual(10);
  // The control shows what a rim is: separate surfaces have a bright edge at the seam.
  expect(r.control.rimStep).toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test("splitting: members merge and separate as their gap changes, reversibly and without a stale mask", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(GROUP(2, 2)));
  await start(page);
  const gaps = [2, 8, 14, 18, 26, 40, 26, 18, 14, 8, 2];
  const out: { gap: number; bridge: number; hash: number; error: number }[] = [];
  for (const gap of gaps) {
    await page.evaluate((gap) => {
      document.getElementById("group")!.style.gap = `${gap}px`;
    }, gap);
    await settle(page);
    const v = await page.evaluate(async (gap) => {
      const h = await import("glass-harness");
      const g = document.getElementById("group")!;
      const layer = g.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const c = layer.getBoundingClientRect();
      const a = document.getElementById("g0")!.getBoundingClientRect();
      const dpr = devicePixelRatio;
      const bridge = h.layerAt(layer, (a.right + gap / 2 - c.left) * dpr, (a.top + 28 - c.top) * dpr)[3]!;
      // The hash of each member's area (the layer itself moves with the members' extent).
      let hash = 0;
      for (const b of g.querySelectorAll("button")) {
        const r = b.getBoundingClientRect();
        const data = layer
          .getContext("2d")!
          .getImageData((r.left - c.left) * dpr, (r.top - c.top) * dpr, r.width * dpr, r.height * dpr).data;
        for (let i = 3; i < data.length; i += 4) hash = (hash * 31 + data[i]!) | 0;
      }
      return { bridge, hash };
    }, gap);
    const e = await groupError(page);
    out.push({ gap, bridge: v.bridge, hash: v.hash, error: e?.max ?? -1 });
  }
  test.info().annotations.push({ type: "split", description: JSON.stringify(out) });
  for (const v of out) {
    expect(v.error, `gap ${v.gap}`).toBeLessThanOrEqual(2);
    // Merge distance 16: bridged below it, separated above it.
    expect(v.bridge, `gap ${v.gap}`).toBe(v.gap < 16 ? 255 : 0);
  }
  // The same gap gives the same member pixels approaching and separating.
  for (let i = 0; i < 5; i++) expect(out[i]!.hash).toBe(out[gaps.length - 1 - i]!.hash);
  expect(errors).toEqual([]);
});

test("dynamic membership: members join and leave, opt out of merging, and the last member gets its own layer", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(GROUP(3, 8)));
  await start(page);
  const snapshot = () =>
    page.evaluate(() => {
      const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
        .glass;
      const group = document.getElementById("group")!;
      return {
        stats: { grouped: controller.stats().grouped, groups: controller.stats().groups },
        paths: [...group.querySelectorAll("button")].map((b) => controller.inspect(b)?.path),
        shared: group.querySelectorAll("[data-abgin-shared]").length,
        canvases: document.querySelectorAll("canvas[data-abgin-layer]").length,
      };
    });
  const steps: Record<string, unknown> = {};
  steps["three"] = await snapshot();
  await page.evaluate(() => {
    document.getElementById("g2")!.remove();
  });
  await settle(page);
  steps["removed"] = { ...(await snapshot()), error: await groupError(page) };
  await page.evaluate(() => {
    const b = Object.assign(document.createElement("button"), {
      type: "button",
      className: "btn btn-circle",
      id: "g3",
    });
    b.style.cssText = "width: 56px; height: 56px";
    b.textContent = "D";
    document.getElementById("group")!.append(b);
  });
  await settle(page);
  steps["added"] = { ...(await snapshot()), error: await groupError(page) };
  await page.evaluate(() => {
    document.getElementById("g1")!.setAttribute("data-glass-merge", "off");
  });
  await settle(page);
  steps["optOut"] = await snapshot();
  await page.evaluate(() => {
    document.getElementById("g3")!.remove();
  });
  await settle(page);
  steps["single"] = await snapshot();
  test.info().annotations.push({ type: "membership", description: JSON.stringify(steps) });
  const s = steps as Record<
    string,
    {
      stats: { grouped: number; groups: number };
      paths: string[];
      shared: number;
      canvases: number;
      error?: { max: number };
    }
  >;
  expect(s["three"]).toMatchObject({ stats: { grouped: 3, groups: 1 }, shared: 3, canvases: 1 });
  expect(s["removed"]).toMatchObject({ stats: { grouped: 2, groups: 1 }, shared: 2, canvases: 1 });
  expect(s["removed"]!.error!.max).toBeLessThanOrEqual(2);
  expect(s["added"]).toMatchObject({ stats: { grouped: 3, groups: 1 }, shared: 3, canvases: 1 });
  expect(s["added"]!.error!.max).toBeLessThanOrEqual(2);
  // Opting out: g1 has its own layer; g0 and g3 share the group's layer.
  expect(s["optOut"]).toMatchObject({
    stats: { grouped: 2, groups: 1 },
    paths: ["group", "layer", "group"],
    canvases: 2,
  });
  // One member left in the group: the shared layer goes; both remaining surfaces have their own layer.
  expect(s["single"]).toMatchObject({
    stats: { grouped: 0, groups: 0 },
    paths: ["layer", "layer"],
    shared: 0,
    canvases: 2,
  });
  expect(errors).toEqual([]);
});

test("scrolling: a group and a morph stay aligned with their members and source while the page scrolls", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    `<div id="scroller" style="height: 320px; overflow: auto; margin: 10px">${STAGE(GROUP(3, 8) + at("m", 360, 60, 200, 56, 'data-glass-morph="circle"'), "margin: 80px 0 600px")}</div>`,
  );
  await start(page);
  await page.evaluate(() => {
    const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
      .glass;
    controller.morph(document.getElementById("m")!, 0.4);
  });
  await settle(page);
  // Pixels of both layers and the shared layer's offset from its first member, kept in the page.
  const snapshot = (name: string) =>
    page.evaluate((name) => {
      const group = document.getElementById("group")!;
      const layer = group.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
      const morph = document.querySelector<HTMLCanvasElement>("#m > canvas[data-abgin-layer]")!;
      const a = document.getElementById("g0")!.getBoundingClientRect();
      const c = layer.getBoundingClientRect();
      const read = (canvas: HTMLCanvasElement) =>
        canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.slice();
      (window as unknown as Record<string, unknown>)[name] = { group: read(layer), morph: read(morph) };
      return { offset: [a.left - c.left, a.top - c.top], top: a.top };
    }, name);
  const before = await snapshot("before");
  await page.evaluate(() => (document.getElementById("scroller")!.scrollTop = 60));
  await page.waitForTimeout(400);
  await settle(page);
  const after = await snapshot("after");
  const diff = await page.evaluate(() => {
    const w = window as unknown as Record<string, { group: Uint8ClampedArray; morph: Uint8ClampedArray }>;
    const compare = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
      let max = a.length === b.length ? 0 : 255;
      for (let i = 0; i < Math.min(a.length, b.length); i++) max = Math.max(max, Math.abs(a[i]! - b[i]!));
      return max;
    };
    return {
      group: compare(w["before"]!.group, w["after"]!.group),
      morph: compare(w["before"]!.morph, w["after"]!.morph),
    };
  });
  const error = await groupError(page);
  test.info().annotations.push({ type: "scroll", description: JSON.stringify({ before, after, diff, error }) });
  expect(after.top).toBeCloseTo(before.top - 60, 0);
  // The shared layer moved with its members, and both layers show the same pixels (same source region); one level
  // allows for the canvas copy's rounding of anti-aliased edge pixels.
  expect(after.offset).toEqual(before.offset);
  expect(diff.group).toBeLessThanOrEqual(1);
  expect(diff.morph).toBeLessThanOrEqual(1);
  expect(error!.max).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});

test("source replacement during a morph: the new content shows at the current shape, with no stale frame", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(at("m", 300, 60, 240, 64, 'data-glass-morph="circle"') + GROUP(2, 8)));
  await page.evaluate(() => {
    document.getElementById("m")!.style.setProperty("--ab-glass-morph-align", "start");
  });
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.image("red", "red", 600, 260);
    await img.decode();
    const { descriptor, state } = await h.webgl({ output: "backdrop" });
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as Record<string, unknown>)["glass"] = { controller, state };
    await h.waitFor(() => (state.backend?.renders ?? 0) > 0, 5000);
    await h.quiet(state);
  });
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    const m = document.getElementById("m")!;
    controller.morph(m, 0.3);
    await h.quiet(state);
    const watches = [h.watchLayer(m, ["red"]), h.watchLayer(document.getElementById("g0")!, ["red"])];
    const img = document.getElementById("src") as HTMLImageElement;
    const uploads = state.backend!.stats().uploads;
    img.src = await h.image("blue", "blue", 600, 260);
    // Keep morphing while the new image loads and after it arrives.
    for (const t of [0.4, 0.5, 0.6, 0.7]) {
      controller.morph(m, t);
      await h.frame();
    }
    await h.waitFor(() => controller.sources()[0]?.state === "ready" && controller.inspect(m)?.path === "layer", 5000);
    await h.quiet(state);
    const group = document.getElementById("group")!;
    await h.waitFor(() => controller.inspect(document.getElementById("g0")!)?.path === "group", 5000);
    await h.quiet(state);
    return {
      stale: watches.flatMap((w) => w.stop()),
      morph: h.dominant(h.layerPixel(m, 0.15, 0.5)),
      group: h.dominant(h.layerAt(group.querySelector("canvas")!, 20, 38)),
      uploads: state.backend!.stats().uploads - uploads,
      progress: controller.inspect(m)?.shape.morph,
    };
  });
  test.info().annotations.push({ type: "source-during-morph", description: JSON.stringify(r) });
  expect(r.stale).toEqual([]);
  expect(r.morph).toBe("blue");
  expect(r.group).toBe("blue");
  expect(r.uploads).toBe(1);
  expect(r.progress).toBe(0.7);
  expect(errors).toEqual([]);
});

test("direction: groups and morph origins mirror in RTL with the same markup", async ({ page }) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(GROUP(3, 8) + at("m", 340, 60, 240, 64, 'data-glass-morph="circle"')));
  await page.evaluate(() => {
    document.getElementById("m")!.style.setProperty("--ab-glass-morph-align", "start");
  });
  await start(page);
  const measure = async () => {
    await page.evaluate(() => {
      const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
        .glass;
      controller.morph(document.getElementById("m")!, 0);
    });
    await settle(page);
    return page.evaluate(async () => {
      const h = await import("glass-harness");
      const m = document.getElementById("m")!;
      const order = [...document.querySelectorAll("#group button")]
        .map((b) => [b.id, b.getBoundingClientRect().left] as const)
        .sort((a, b) => a[1] - b[1])
        .map((x) => x[0]);
      return {
        order,
        start: h.layerPixel(m, 0.1, 0.5)?.[3],
        end: h.layerPixel(m, 0.9, 0.5)?.[3],
      };
    });
  };
  const ltr = { ...(await measure()), error: await groupError(page) };
  await page.evaluate(() => (document.getElementById("stage")!.dir = "rtl"));
  await settle(page);
  const rtl = { ...(await measure()), error: await groupError(page) };
  test.info().annotations.push({ type: "direction", description: JSON.stringify({ ltr, rtl }) });
  expect(ltr.order).toEqual(["g0", "g1", "g2"]);
  expect(rtl.order).toEqual(["g2", "g1", "g0"]);
  expect(ltr.error!.max).toBeLessThanOrEqual(2);
  expect(rtl.error!.max).toBeLessThanOrEqual(2);
  // Morph origin aligned to the start: the left end in LTR, the right end in RTL.
  expect([ltr.start, ltr.end]).toEqual([255, 0]);
  expect([rtl.start, rtl.end]).toEqual([0, 255]);
  expect(errors).toEqual([]);
});

test("standard appearance: geometry attributes are inert and no engine module or GPU context is loaded", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  const markup = (attrs: string) =>
    `<div data-theme="light" ${attrs}>
       <button type="button" class="btn" id="plain">A</button>
       <div data-glass-group style="display: flex; gap: 4px"><button type="button" class="btn" id="member">A</button><button type="button" class="btn" id="member2">A</button></div>
       <button type="button" class="btn" id="shaped" data-glass-shape="capsule" style="--ab-glass-radius: 30px; --ab-glass-corner-smoothing: 1">A</button>
       <button type="button" class="btn" id="morphing" data-glass-morph="circle" style="--ab-glass-morph-progress: 0">A</button>
     </div>`;
  await glassPage(page, markup('data-appearance="standard"'));
  requests.length = 0;
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { webglBackend } = await import("@abgin/glass/webgl");
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [webglBackend] });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const props = ["border-top-left-radius", "background-color", "backdrop-filter", "box-shadow", "corner-shape"];
    const styles = ["plain", "member", "shaped", "morphing"].map((id) => {
      const s = getComputedStyle(document.getElementById(id)!);
      return props.map((p) => s.getPropertyValue(p));
    });
    const out = {
      state: loader.state,
      contexts: h.counts().contexts.filter((c) => c === "webgl2").length,
      styles,
      layers: document.querySelectorAll("[data-abgin-layer], [data-abgin-shared]").length,
    };
    loader.close();
    return out;
  });
  test.info().annotations.push({ type: "standard", description: JSON.stringify(r) });
  expect(r.state).toBe("idle");
  expect(r.contexts).toBe(0);
  expect(r.layers).toBe(0);
  for (const s of r.styles) expect(s).toEqual(r.styles[0]);
  expect(requests.filter((p) => /webgl-backend|engine|controller|shape/.test(p))).toEqual([]);
  expect(errors).toEqual([]);
});

test("lite and preferences: CSS shapes without the engine; reduced transparency and forced colors leave groups to CSS", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // lite: the CSS material has the glass shape; members keep their own CSS material; no layer.
  await glassPage(
    page,
    STAGE(
      GROUP(3, 8) +
        at("cap", 360, 40, 200, 56, 'data-glass-shape="capsule"') +
        at("sq", 360, 140, 160, 90, 'data-glass-shape="squircle"'),
    ),
  );
  await page.evaluate(() => {
    document.getElementById("region")!.dataset["quality"] = "lite";
    document.getElementById("sq")!.style.setProperty("--ab-glass-radius", "30px");
  });
  const lite = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.image("rgb(40, 120, 200)", "rgb(240, 200, 60)", 600, 260);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as Record<string, unknown>)["glass"] = { controller, state };
    await h.frames(5);
    const s = (id: string) => getComputedStyle(document.getElementById(id)!);
    return {
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      shared: document.querySelectorAll("[data-abgin-shared]").length,
      member: s("g0").backdropFilter,
      capsule: s("cap").borderTopLeftRadius,
      squircle: s("sq").getPropertyValue("corner-shape"),
      cornerShape: CSS.supports("corner-shape", "squircle"),
    };
  });
  // Reduced transparency and forced colors on a running engine.
  await page.bringToFront();
  await page.evaluate(() => (document.getElementById("region")!.dataset["quality"] = "balanced"));
  const grouped = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
      .glass;
    try {
      await h.waitFor(() => controller.stats().groups === 1, 6000);
    } catch (error) {
      const members = ["g0", "g1", "g2"].map((id) => controller.inspect(document.getElementById(id)!));
      throw new Error(JSON.stringify({ stats: controller.stats(), members, visibility: document.visibilityState }), {
        cause: error,
      });
    }
    await h.frames(3);
    return document.querySelectorAll("[data-abgin-shared]").length;
  });
  await page.evaluate(() => (document.getElementById("region")!.dataset["transparency"] = "reduced"));
  await settle(page);
  const reduced = await page.evaluate(() => {
    const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
      .glass;
    return {
      paths: ["g0", "g1", "g2"].map((id) => controller.inspect(document.getElementById(id)!)?.path),
      shared: document.querySelectorAll("[data-abgin-shared]").length,
      canvases: document.querySelectorAll("canvas[data-abgin-layer]").length,
      alpha: window.probe.rgba(getComputedStyle(document.getElementById("g0")!).backgroundColor)[3],
    };
  });
  await page.evaluate(() => delete document.getElementById("region")!.dataset["transparency"]);
  await page.emulateMedia({ forcedColors: "active" });
  await page.waitForTimeout(300);
  await settle(page);
  const forced = await page.evaluate(() => ({
    shared: document.querySelectorAll("[data-abgin-shared]").length,
    canvases: document.querySelectorAll("canvas[data-abgin-layer]").length,
    filter: getComputedStyle(document.getElementById("g0")!).backdropFilter,
  }));
  await page.emulateMedia({ forcedColors: "none" });
  test
    .info()
    .annotations.push({ type: "lite-preferences", description: JSON.stringify({ lite, grouped, reduced, forced }) });
  expect(lite.layers).toBe(0);
  expect(lite.shared).toBe(0);
  expect(lite.member).toMatch(/blur\(/);
  expect(lite.capsule).toBe("9999px");
  if (lite.cornerShape) expect(lite.squircle).toMatch(/superellipse\(2\)|squircle/);
  expect(grouped).toBe(3);
  expect(reduced).toEqual({ paths: ["css", "css", "css"], shared: 0, canvases: 0, alpha: 1 });
  expect(forced.shared).toBe(0);
  expect(forced.canvases).toBe(0);
  expect(forced.filter).toBe("none");
  expect(errors).toEqual([]);
});

test("legibility: merged members and a morphing shape keep 4.5:1 against their labels over bright, dark, and high-contrast backdrops", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const member = (id: string, cls: string) =>
    `<button type="button" class="${cls}" id="${id}" style="width: 130px; height: 64px">Label</button>`;
  await glassPage(
    page,
    STAGE(
      `<div id="group" data-glass-group style="position: absolute; left: 20px; top: 20px; display: flex; gap: 4px">${member("ga", "btn")}${member("gb", "btn btn-primary")}${member("gc", "btn btn-warning")}</div>` +
        `<button type="button" class="btn" id="m" data-glass-morph="capsule" style="position: absolute; left: 20px; top: 140px; width: 300px; height: 64px; --ab-glass-morph-width: 200px; --ab-glass-morph-align: center; padding: 0">Label</button>`,
    ),
  );
  await start(page);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { contrast, luminance, readOptics, readRadii } = await import("glass-internal/optics");
    const { boxShape, cornerExponent, interpolateShape, sceneField, scaleShape, shapeField } =
      await import("glass-internal/shape");
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    const img = document.getElementById("src") as HTMLImageElement;
    const backdrops: Record<string, string> = {
      white: await h.painted(600, 260, () => {}, "#fff"),
      black: await h.painted(600, 260, () => {}, "#000"),
      stripes: await h.painted(600, 260, (x) => {
        x.fillStyle = "#000";
        for (let i = 0; i < 600; i += 6) x.fillRect(i, 0, 3, 260);
      }),
      bright: await h.painted(600, 260, (x) => {
        const g = x.createLinearGradient(0, 0, 600, 260);
        g.addColorStop(0, "rgb(255, 230, 120)");
        g.addColorStop(0.5, "rgb(120, 220, 255)");
        g.addColorStop(1, "rgb(255, 160, 200)");
        x.fillStyle = g;
        x.fillRect(0, 0, 600, 260);
      }),
    };
    const m = document.getElementById("m")!;
    const out: Record<string, { min: number; samples: number; below: number }> = {};
    for (const theme of ["light", "dark"]) {
      document.getElementById("region")!.dataset["theme"] = theme;
      for (const [name, url] of Object.entries(backdrops)) {
        img.src = url;
        await h.frames(2);
        await h.waitFor(() => controller.sources()[0]?.state === "ready", 5000);
        controller.morph(m, 0.4);
        await h.waitFor(
          () =>
            controller.stats().groups === 1 &&
            document.querySelector("#group > canvas") !== null &&
            controller.inspect(m)?.path === "layer" &&
            document.getAnimations().length === 0,
          8000,
        );
        await h.quiet(state);
        const label = (el: Element) => {
          const c = h.rgb(getComputedStyle(el).color);
          return luminance(c[0]! / 255, c[1]! / 255, c[2]! / 255);
        };
        const check = (
          key: string,
          canvas: HTMLCanvasElement,
          inside: (x: number, y: number) => boolean,
          lum: number,
        ) => {
          const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
          let min = Infinity;
          let samples = 0;
          let below = 0;
          for (let y = 0; y < canvas.height; y++)
            for (let x = 0; x < canvas.width; x++) {
              if (!inside(x + 0.5, y + 0.5)) continue;
              const k = (y * canvas.width + x) * 4;
              const c = contrast(luminance(data[k]! / 255, data[k + 1]! / 255, data[k + 2]! / 255), lum);
              min = Math.min(min, c);
              samples++;
              if (c < 4.5) below++;
            }
          out[key] = { min: Math.round(min * 100) / 100, samples, below };
        };
        // Group: the pixels one member dominates, inside its own shape and beyond the rim line.
        const layer = document.querySelector<HTMLCanvasElement>("#group > canvas[data-abgin-layer]")!;
        const members = [...document.querySelectorAll<HTMLElement>("#group button")];
        const shapes = await h.domShapes(layer, members);
        const sx = layer.width / layer.getBoundingClientRect().width;
        const merge = { distance: 16 * sx, smoothness: 1 };
        for (const [i, el] of members.entries()) {
          const edge = readOptics(getComputedStyle(el)).edgeWidth * devicePixelRatio + 2;
          check(
            `${theme}/${name}/${el.id}`,
            layer,
            (x, y) => {
              const f = sceneField(x, y, shapes, merge);
              return f.weights[i]! >= 0.9 && -shapeField(x, y, shapes[i]!).d > edge;
            },
            label(el),
          );
        }
        // Morph: the pixels inside the drawn shape, beyond the rim.
        const mc = m.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
        const r = m.getBoundingClientRect();
        const style = getComputedStyle(m);
        const edge = readOptics(style).edgeWidth * devicePixelRatio + 2;
        const rest = boxShape("rect", 0, 0, r.width, r.height, readRadii(style, r.width, r.height), cornerExponent(0));
        const origin = boxShape("capsule", (r.width - 200) / 2, 0, 200, r.height);
        const shape = scaleShape(interpolateShape(origin, rest, 0.4), devicePixelRatio);
        check(`${theme}/${name}/morph`, mc, (x, y) => -shapeField(x, y, shape).d > edge, label(m));
      }
    }
    return out;
  });
  test.info().annotations.push({ type: "geometry-legibility", description: JSON.stringify(r) });
  expect(Object.keys(r)).toHaveLength(2 * 4 * 4);
  for (const [name, v] of Object.entries(r)) {
    expect(v.samples, name).toBeGreaterThan(1000);
    expect(v.below, `${name} min ${v.min}`).toBe(0);
    expect(v.min, name).toBeGreaterThanOrEqual(4.5);
  }
  expect(errors).toEqual([]);
});

test("context loss and disposal: shared layers go at once, the CSS material returns, and stop() releases everything", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(GROUP(3, 8) + at("m", 360, 60, 200, 56, 'data-glass-morph="circle"')));
  await start(page);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    const m = document.getElementById("m")!;
    controller.morph(m, 0.5);
    await h.quiet(state);
    const first = state.backend!;
    const count = () => ({
      canvases: document.querySelectorAll("canvas[data-abgin-layer]").length,
      shared: document.querySelectorAll("[data-abgin-shared]").length,
    });
    const before = count();
    // The loss arrives as the browser's queued webglcontextlost event and the restore follows within a frame: read
    // the state in the moment the shared layer is removed (as glass-webgl.e2e.ts does).
    const observed = new Promise<ReturnType<typeof count>>((resolve) => {
      const observer = new MutationObserver(() => {
        if (document.querySelector("#group > canvas[data-abgin-layer]")) return;
        observer.disconnect();
        resolve(count());
      });
      observer.observe(document.getElementById("group")!, { childList: true });
    });
    first.simulateContextLoss();
    const atLoss = await observed;
    await h.waitFor(() => state.instances === 2 && controller.stats().groups === 1, 6000);
    await h.quiet(state);
    const restored = { ...count(), morph: controller.inspect(m)?.shape.morph };
    const groupStyle = document.getElementById("group")!.getAttribute("style");
    controller.stop();
    const second = state.backend!;
    return {
      before,
      atLoss,
      restored,
      stopped: { ...count(), resources: second.resources, contexts: second.stats().contexts },
      groupStyleRestored:
        document.getElementById("group")!.getAttribute("style") === groupStyle?.replace(/ ?isolation: isolate;/, ""),
      groupStyle: document.getElementById("group")!.getAttribute("style"),
    };
  });
  test.info().annotations.push({ type: "context-loss", description: JSON.stringify(r) });
  expect(r.before).toEqual({ canvases: 2, shared: 4 });
  expect(r.atLoss).toEqual({ canvases: 0, shared: 0 });
  expect(r.restored).toEqual({ canvases: 2, shared: 4, morph: 0.5 });
  expect(r.stopped).toEqual({ canvases: 0, shared: 0, resources: 0, contexts: 0 });
  expect(r.groupStyle).not.toContain("isolation");
  expect(errors).toEqual([]);
});

test("idle and shared resources: stable geometry renders nothing; one context and one texture serve groups, morphs, and surfaces", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(
    page,
    STAGE(GROUP(4, 8) + at("m", 360, 40, 200, 56, 'data-glass-morph="capsule"') + at("s", 360, 140, 200, 56)),
  );
  await start(page);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    const m = document.getElementById("m")!;
    controller.morph(m, 0.3);
    await h.quiet(state);
    const b = state.backend!;
    const r0 = { renders: b.renders, frames: h.counts().frames, passes: controller.stats().passes };
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const idle = {
      renders: b.renders - r0.renders,
      frames: h.counts().frames - r0.frames,
      passes: controller.stats().passes - r0.passes,
    };
    // The same progress again changes nothing; a new one is one render of one layer.
    controller.morph(m, 0.3);
    await h.frames(3);
    const same = b.renders - r0.renders;
    controller.morph(m, 0.6);
    await h.waitFor(() => b.renders > r0.renders, 3000);
    await h.quiet(state);
    const changed = { renders: b.renders - r0.renders, layers: b.lastRendered.length };
    // One token change on the region re-renders the group and both surfaces in one call.
    const before = b.renders;
    document.getElementById("region")!.style.setProperty("--ab-optics-ior", "1.6");
    await h.waitFor(() => b.renders > before, 3000);
    await h.quiet(state);
    const all = { renders: b.renders - before, layers: Math.max(b.lastRendered.length, 0) };
    return {
      idle,
      same,
      changed,
      all,
      contexts: h.counts().contexts.filter((c) => c === "webgl2").length,
      textures: b.stats().textures,
      stats: controller.stats(),
    };
  });
  test.info().annotations.push({ type: "idle-resources", description: JSON.stringify(r) });
  expect(r.idle).toEqual({ renders: 0, frames: 0, passes: 0 });
  expect(r.same).toBe(0);
  expect(r.changed).toEqual({ renders: 1, layers: 1 });
  expect(r.contexts).toBe(1);
  expect(r.textures).toBe(1);
  expect(r.stats.groups).toBe(1);
  expect(r.stats.grouped).toBe(4);
  expect(errors).toEqual([]);
});

test("shader program: pages without groups use the one-shape program; a group that appears later upgrades it once", async ({
  page,
}) => {
  const errors = pageErrors(page);
  // A page that starts with a group compiles the larger program once, at initialization.
  await glassPage(page, STAGE(GROUP(3, 8)));
  await start(page);
  const withGroup = await page.evaluate(() => {
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    return { capacity: state.backend!.stats().capacity, grouped: controller.stats().grouped };
  });

  const late = async (fail: boolean) => {
    await glassPage(page, STAGE(at("a", 380, 20, 160, 56) + at("b", 380, 160, 160, 56)));
    await start(page);
    return page.evaluate(
      async ({ html, fail }) => {
        const h = await import("glass-harness");
        const { controller, state } = (
          window as unknown as {
            glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
          }
        ).glass;
        const b = state.backend!;
        const before = { capacity: b.stats().capacity, shapes: b.shapes, layers: controller.stats().layers };
        let asked = 0;
        const prepare = b.prepareShapes!.bind(b);
        b.prepareShapes = () => {
          asked++;
          return fail ? Promise.reject(new Error("no larger program")) : prepare();
        };
        const region = document.getElementById("region")!;
        region.insertAdjacentHTML("beforeend", html);
        const g0 = document.getElementById("g0")!;
        const paths: string[] = [];
        await h.framesUntil(() => {
          const path = controller.inspect(g0)?.path ?? "none";
          if (paths.at(-1) !== path) paths.push(path);
          return path === "group" || (fail && asked > 0 && path === "layer" && paths.length > 0);
        }, 600);
        // More passes while the members keep their own layers must not ask again.
        for (let i = 0; i < 3; i++) {
          region.style.setProperty("--ab-optics-ior", String(1.4 + i / 10));
          await h.frames(3);
        }
        await h.quiet(state);
        return {
          before,
          asked,
          paths,
          members: ["g0", "g1", "g2"].map((id) => controller.inspect(document.getElementById(id)!)?.path),
          surfaces: ["a", "b"].map((id) => controller.inspect(document.getElementById(id)!)?.path),
          capacity: b.stats().capacity,
          contexts: h.counts().contexts.filter((c) => c === "webgl2").length,
          errors: b.stats().errors,
        };
      },
      { html: GROUP(3, 8), fail },
    );
  };
  const upgraded = await late(false);
  const error = await groupError(page);
  const failed = await late(true);
  test.info().annotations.push({
    type: "shader-program",
    description: JSON.stringify({ withGroup, upgraded, error, failed }),
  });
  expect(withGroup).toEqual({ capacity: 16, grouped: 3 });
  for (const r of [upgraded, failed]) {
    expect(r.before).toMatchObject({ capacity: 1, shapes: false, layers: 2 });
    expect(r.asked).toBe(1);
    expect(r.surfaces).toEqual(["layer", "layer"]);
    expect(r.contexts).toBe(1);
    expect(r.errors).toEqual([]);
  }
  // Until the larger program is ready, members keep their own layers; then they merge.
  expect(upgraded.paths.at(-1)).toBe("group");
  expect(upgraded.members).toEqual(["group", "group", "group"]);
  expect(upgraded.capacity).toBe(16);
  expect(error!.max).toBeLessThanOrEqual(2);
  // Without it, they stay complete glass surfaces that do not merge.
  expect(failed.members).toEqual(["layer", "layer", "layer"]);
  expect(failed.capacity).toBe(1);
  expect(errors).toEqual([]);
});

test("members stay separate controls: focus order, focus indicators, and pointer hits are unchanged by merging", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await glassPage(page, STAGE(GROUP(3, 8)));
  await start(page);
  const focus: { id: string; visible: boolean; outline: string; shadow: string; shared: boolean }[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(100);
    focus.push(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const s = getComputedStyle(el);
        return {
          id: el.id,
          visible: el.matches(":focus-visible"),
          outline: s.outlineStyle,
          shadow: s.boxShadow,
          shared: el.hasAttribute("data-abgin-shared"),
        };
      }),
    );
  }
  const hits = await page.evaluate(() => {
    const out: string[] = [];
    for (const id of ["g0", "g1", "g2"]) {
      const r = document.getElementById(id)!.getBoundingClientRect();
      out.push(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id ?? "");
    }
    const a = document.getElementById("g0")!.getBoundingClientRect();
    const bridge = document.elementFromPoint(a.right + 4, a.top + 28);
    const clicked: string[] = [];
    (window as unknown as { clicked: string[] }).clicked = clicked;
    document.getElementById("group")!.addEventListener("click", (e) => clicked.push((e.target as Element).id));
    return { out, bridge: bridge?.closest("button")?.id ?? null };
  });
  await page.mouse.click(
    ...(await page.evaluate(() => {
      const r = document.getElementById("g1")!.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2] as [number, number];
    })),
  );
  const clicked = await page.evaluate(() => (window as unknown as { clicked: string[] }).clicked);
  const roles = await page.getByRole("button").count();
  test.info().annotations.push({ type: "interaction", description: JSON.stringify({ focus, hits, clicked }) });
  expect(focus.map((f) => f.id)).toEqual(["g0", "g1", "g2"]);
  for (const f of focus) {
    expect(f.visible, f.id).toBe(true);
    expect(f.outline, f.id).toBe("solid");
    // The halo stays while the CSS material is hidden.
    expect(f.shadow, f.id).not.toBe("none");
  }
  expect(hits.out).toEqual(["g0", "g1", "g2"]);
  // The junction belongs to no button: merging is visual only.
  expect(hits.bridge).toBeNull();
  expect(clicked).toEqual(["g1"]);
  expect(roles).toBe(3);
  expect(errors).toEqual([]);
});

test("geometry page (apps/playground/geometry.html): shapes, morph, and merging controls change the renderer", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 1280, height: 2400 });
  await page.goto("/apps/playground/dist/geometry.html?software");
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const status = page.locator("#status");
  const diagnostics = page.locator("#diagnostics");
  await expect(status).toContainText("webgl2 ready", { timeout: 10000 });
  for (const label of ["home", "search", "profile"])
    await expect(diagnostics).toContainText(new RegExp(String.raw`${label}\s+group\s+group\s+circle`), {
      timeout: 8000,
    });
  await expect(diagnostics).toContainText(/shape\s+layer\s+layer\s+rect/);
  await page.locator('select[name="shape"]').selectOption("capsule");
  await expect(diagnostics).toContainText(/shape\s+layer\s+layer\s+capsule/);
  await page.locator('select[name="shape"]').selectOption("squircle");
  await expect(diagnostics).toContainText(/shape\s+layer\s+layer\s+squircle\s+4\.00/);
  await page.locator('input[name="progress"]').fill("0.4");
  await expect(diagnostics).toContainText(/morph\s+layer\s+layer\s+\w+\s+2\.00\s+0\.40/);
  // Merging off: the members keep one shared layer as a plain union.
  await page.locator('input[name="merge"]').uncheck();
  await expect(diagnostics).toContainText(/home\s+group/);
  await page.locator('input[name="middle-off"]').check();
  await expect(diagnostics).toContainText(/search\s+layer\s+layer/);
  await page.locator('input[name="fourth"]').check();
  await expect(diagnostics).toContainText(/settings\s+group\s+group/, { timeout: 8000 });
  await page.getByRole("button", { name: "Profile" }).click();
  await expect(page.locator("#clicked")).toHaveText("Profile");
  await page.getByRole("radio", { name: "CSS material only", exact: true }).check();
  await expect
    .poll(() => page.evaluate(() => document.querySelectorAll("[data-abgin-layer], [data-abgin-shared]").length))
    .toBe(0);
  expect(errors).toEqual([]);
});
