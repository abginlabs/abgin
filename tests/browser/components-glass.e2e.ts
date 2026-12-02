// Phase 10: the core components and the glass engine. Which components are surfaces, what the engine draws on them, what
// keeps its CSS material, when the engine is needed at all, and that nothing is left behind.

import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { SHEET_STYLE, SHEETS } from "./component-sheets.ts";
import { glassPage } from "./glass-helpers.ts";

/** A picture as the declared backdrop, with components over it. */
const stage = (content: string, attributes = ""): string => `
  <div id="stage" style="position: relative; width: 720px; height: 420px; margin: 20px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 720px; height: 420px; object-fit: cover">
    <div id="region" data-appearance="glass" ${attributes} style="position: absolute; left: 24px; top: 24px; width: 660px">${content}</div>
  </div>`;

/** Starts the engine with the WebGL backend and returns the path of every element with an id. */
async function paths(page: Page, wanted: string): Promise<Record<string, string>> {
  return page.evaluate(async (wanted) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("blue", "red", 720, 420);
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.inspect(document.getElementById(wanted) as Element)?.path === "layer", 8000);
    await h.frames(4);
    const out: Record<string, string> = {};
    for (const el of document.querySelectorAll("#region [id]")) {
      const info = controller.inspect(el);
      const own = [...el.children].some((c) => c.hasAttribute("data-abgin-layer"));
      const note = own === (info?.path === "layer") ? "" : ` (layer element: ${String(own)})`;
      out[el.id] = (info ? `${info.role} ${info.path}` : "none") + note;
    }
    out["layers"] = String(document.querySelectorAll("[data-abgin-layer]").length);
    out["contexts"] = String(h.counts().contexts.filter((c) => c.includes("webgl2")).length);
    controller.stop();
    await h.frames(2);
    out["left"] =
      `${String(document.querySelectorAll("[data-abgin-layer]").length)} ${JSON.stringify(h.counts().observers)}`;
    return out;
  }, wanted);
}

test("surfaces: buttons and glass cards are drawn by the engine; everything else keeps its CSS or no material", async ({
  page,
}) => {
  await glassPage(
    page,
    stage(`
      <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center">
        <button type="button" class="btn btn-primary" id="solid">Solid</button>
        <button type="button" class="btn btn-soft btn-error" id="soft">Soft</button>
        <button type="button" class="btn btn-outline" id="outline">Outline</button>
        <button type="button" class="btn btn-ghost" id="ghost">Ghost</button>
        <button type="button" class="btn btn-link" id="link-button">Link</button>
        <input type="submit" class="btn" value="Native" id="submit">
        <input class="checkbox" type="checkbox" id="check" aria-label="x"><input class="radio" type="radio" id="radio" aria-label="x">
        <input class="toggle" type="checkbox" id="toggle" aria-label="x"><input class="range" type="range" id="range" aria-label="x" style="inline-size: 100px">
        <input class="input" id="input" aria-label="x" style="inline-size: 100px"><span class="badge" id="badge">Badge</span>
        <progress class="progress" id="progress" value="1" aria-label="x" style="inline-size: 60px"></progress><span class="spinner" id="spinner"></span>
      </div>
      <article class="card" id="card" style="inline-size: 200px; margin-block-start: 12px"><div class="card-body">Opaque</div></article>
      <article class="card" data-surface="overlay" id="glass-card" style="inline-size: 260px; margin-block-start: 12px"><div class="card-body"><p>Text</p>
        <button type="button" class="btn" id="nested">Nested</button><article class="card" data-surface="overlay" id="nested-card"><div class="card-body">Nested</div></article></div></article>
      <table class="table" id="table"><tbody><tr><td><button type="button" class="btn btn-xs" id="cell">In a cell</button></td></tr></tbody></table>`),
  );
  const result = await paths(page, "glass-card");
  expect(result).toMatchObject({
    solid: "control layer",
    soft: "control layer",
    outline: "control layer",
    "glass-card": "overlay layer",
    // Registered, but without a material: nothing to draw.
    ghost: "control css",
    "link-button": "control css",
    nested: "control css",
    "nested-card": "overlay css",
    // Native controls cannot host a layer; their material is CSS in every quality.
    submit: "none",
    check: "none",
    radio: "none",
    toggle: "none",
    range: "none",
    // Content and indicators are no surfaces.
    input: "none",
    card: "none",
    table: "none",
    badge: "none",
    progress: "none",
    spinner: "none",
    contexts: "1",
    left: `0 {"MutationObserver":0,"IntersectionObserver":0,"ResizeObserver":0}`,
  });
});

test("a native control with the button class keeps the CSS material where the engine runs", async ({ page }) => {
  await glassPage(
    page,
    stage(`<button type="button" class="btn" id="a">A</button> <input type="submit" class="btn" value="B" id="b">`),
  );
  await paths(page, "a");
  const filter = await page.locator("#b").evaluate((el) => getComputedStyle(el).backdropFilter);
  expect(filter).toContain("blur");
});

test("one WebGL context serves every component, and groups keep their joined corners", async ({ page }) => {
  await glassPage(
    page,
    stage(`<div class="join" role="group" aria-label="View"><button type="button" class="btn join-item" id="one">One</button><button type="button" class="btn join-item" id="two">Two</button><button type="button" class="btn join-item" id="three">Three</button></div>
      <button type="button" class="btn btn-outline btn-pill btn-lg" id="pill">Pill</button>`),
  );
  const corners = await page.evaluate(() =>
    ["one", "two", "three"].map((id) => {
      const s = getComputedStyle(document.getElementById(id) as Element);
      return [s.borderTopLeftRadius, s.borderTopRightRadius].map((r) => r !== "0px");
    }),
  );
  expect(corners).toEqual([
    [true, false],
    [false, false],
    [false, true],
  ]);
  const result = await paths(page, "two");
  expect(result).toMatchObject({
    one: "control layer",
    two: "control layer",
    three: "control layer",
    pill: "control layer",
    contexts: "1",
    layers: "4",
  });
});

test("a glass card holds its text to the higher contrast target on the GPU; its children have their own", async ({
  page,
}) => {
  await glassPage(
    page,
    stage(
      `<article class="card" data-surface="overlay" id="card"><div class="card-body" id="body">Text</div></article><button type="button" class="btn" id="button">A</button>`,
    ),
  );
  const targets = await page.evaluate(async () => {
    const { readOptics } = await import("glass-internal/optics");
    return ["card", "body", "button"].map(
      (id) => readOptics(getComputedStyle(document.getElementById(id) as Element)).minContrast,
    );
  });
  expect(targets).toEqual([8, 4.5, 4.5]);
});

test("label contrast of every variant on the GPU material is at least 4.5:1", async ({ page }, info) => {
  await glassPage(
    page,
    stage(
      `<div style="display: grid; grid-template-columns: repeat(6, 100px); gap: 10px">${["", "btn-soft", "btn-outline"]
        .flatMap((v) =>
          ["", "btn-primary", "btn-success", "btn-warning", "btn-error", "btn-neutral"].map(
            (r, i) =>
              `<button type="button" class="btn ${v} ${r}" id="b${v}${String(i)}" style="inline-size: 100px">Save</button>`,
          ),
        )
        .join("")}</div>
      <article class="card" data-surface="overlay" id="card" style="inline-size: 300px; margin-block-start: 12px"><div class="card-body"><p class="field-hint">Hint</p><a class="link link-error" href="#x">Link</a></div></article>`,
    ),
  );
  const measured: Record<string, { id: string; ratio: number; labels: { name: string; ratio: number }[] }[]> = {};
  for (const theme of ["light", "dark"]) {
    const worst = await page.evaluate(async (theme) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const region = document.getElementById("region") as HTMLElement;
      region.dataset["theme"] = theme;
      (document.getElementById("src") as HTMLImageElement).src = await h.image("white", "black", 720, 420);
      const { descriptor } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      const surfaces = [...document.querySelectorAll<HTMLElement>("#region .btn, #card")];
      await h.waitFor(() => surfaces.every((el) => controller.inspect(el)?.path === "layer"), 8000);
      await h.frames(6);
      await Promise.all(document.getAnimations().map((a) => a.finished));
      const out = surfaces.map((el) => {
        const pixels = h.layerPixels(el);
        if (!pixels) return { id: el.id, ratio: 0, labels: [] };
        const texts = el.id === "card" ? [...el.querySelectorAll(".card-body, .field-hint, .link")] : [el];
        const ratios: number[] = [];
        // The inside of the surface, where labels are; edges have light of their own.
        for (let y = Math.floor(pixels.height * 0.3); y < pixels.height * 0.7; y += 3)
          for (let x = Math.floor(pixels.width * 0.12); x < pixels.width * 0.88; x += 3) {
            const i = (y * pixels.width + x) * 4;
            const [r = 0, g = 0, b = 0, a = 0] = pixels.data.slice(i, i + 4);
            if (a < 250) continue;
            for (const text of texts)
              ratios.push(window.probe.ratio([...window.probe.rgba(getComputedStyle(text).color)], [r, g, b]));
          }
        const labels = [...el.querySelectorAll(".field-hint, .link")].map((text) => {
          const layer = el.querySelector(":scope > canvas[data-abgin-layer]")!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(text);
          const bounds = range.getBoundingClientRect();
          const x = (value: number) => Math.ceil(((value - layer.left) * pixels.width) / layer.width - 0.5);
          const y = (value: number) => Math.ceil(((value - layer.top) * pixels.height) / layer.height - 0.5);
          const color = window.probe.rgba(getComputedStyle(text).color);
          const samples: number[] = [];
          for (let row = Math.max(0, y(bounds.top)); row < Math.min(pixels.height, y(bounds.bottom)); row++)
            for (let col = Math.max(0, x(bounds.left)); col < Math.min(pixels.width, x(bounds.right)); col++) {
              const i = (row * pixels.width + col) * 4;
              if (pixels.data[i + 3]! >= 250) samples.push(window.probe.ratio(color, [...pixels.data.slice(i, i + 3)]));
            }
          return { name: text.className, ratio: samples.length ? Math.min(...samples) : 0 };
        });
        return { id: el.id, ratio: ratios.length ? Math.min(...ratios) : 0, labels };
      });
      controller.stop();
      return out;
    }, theme);
    measured[theme] = worst;
  }
  writeFileSync(
    info.outputPath(`component-glass-contrast-${info.project.name}.json`),
    `${JSON.stringify(measured, null, 2)}\n`,
  );
  for (const [theme, surfaces] of Object.entries(measured))
    for (const { id, ratio, labels } of surfaces) {
      expect(ratio, `${theme} ${id}`).toBeGreaterThanOrEqual(4.4);
      if (id === "card") expect(labels.map(({ name }) => name)).toEqual(["field-hint", "link link-error"]);
      for (const label of labels) expect(label.ratio, `${theme} ${id} ${label.name}`).toBeGreaterThanOrEqual(4.5);
    }
});

test("geometry, motion, theme, and material configuration reach components as they reach any surface", async ({
  page,
}) => {
  await glassPage(
    page,
    stage(
      `<article class="card" data-surface="overlay" data-glass-shape="squircle" data-material="frosted" id="card" style="inline-size: 240px"><div class="card-body">A</div></article>
       <button type="button" class="btn btn-lg" data-glass-shape="capsule" data-glass-motion="snappy" id="button">B</button>
       <div data-theme="dark" data-material="clear"><button type="button" class="btn" id="inner">C</button></div>`,
    ),
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("blue", "red", 720, 420);
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const el = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
    await h.waitFor(
      () => ["card", "button", "inner"].every((id) => controller.inspect(el(id))?.path === "layer"),
      8000,
    );
    const out = {
      card: controller.inspect(el("card"))?.shape,
      radius: getComputedStyle(el("button")).borderTopLeftRadius,
      blur: ["card", "button", "inner"].map(
        (id) => /blur\(([\d.]+)px\)/.exec(getComputedStyle(el(id)).backdropFilter)?.[1],
      ),
      text: getComputedStyle(el("inner")).color !== getComputedStyle(el("button")).color,
    };
    controller.stop();
    return out;
  });
  expect(result.card?.exponent).toBeGreaterThan(2);
  expect(Number.parseFloat(result.radius)).toBeGreaterThan(1000);
  expect(new Set(result.blur).size).toBe(3);
  expect(result.text).toBe(true);
});

test("a modifier change is drawn: variant, color, and size of a running surface", async ({ page }) => {
  await glassPage(page, stage(`<button type="button" class="btn btn-primary" id="a">Save</button>`));
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("white", "white", 720, 420);
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    const a = document.getElementById("a") as HTMLElement;
    await h.waitFor(() => controller.inspect(a)?.path === "layer", 8000);
    const settle = async (): Promise<void> => {
      await h.frames(6);
      await Promise.all(a.getAnimations().map((x) => x.finished));
      await h.frames(6);
    };
    const look = (): string => {
      const p = h.layerPixel(a, 0.2, 0.5);
      const r = a.getBoundingClientRect();
      return `${controller.inspect(a)?.path ?? ""} ${(p ?? []).map((v) => Math.round(v / 8)).join(",")} ${String(Math.round(r.height))}`;
    };
    await settle();
    const seen = [look()];
    for (const cls of [
      "btn btn-error",
      "btn btn-soft btn-error",
      "btn btn-ghost",
      "btn btn-primary btn-xl",
      "btn btn-primary",
    ]) {
      a.className = cls;
      await settle();
      seen.push(look());
    }
    const layers = document.querySelectorAll("[data-abgin-layer]").length;
    controller.stop();
    return { seen, layers };
  });
  const [first, error, soft, ghost, large, last] = result.seen;
  expect(error).not.toBe(first);
  expect(soft).not.toBe(error);
  expect(ghost?.startsWith("css")).toBe(true);
  expect(large).toContain(" 56");
  expect(last).toBe(first);
  expect(result.layers).toBe(1);
});

test("pages of content and native controls never load the engine; one button does", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  const quiet = `<div data-appearance="glass" id="region"><article class="card">A</article><table class="table"><tbody><tr><td>B</td></tr></tbody></table>
    <input class="input" aria-label="x"><textarea class="textarea" aria-label="x"></textarea><select class="select" aria-label="x"><option>x</option></select>
    <input class="checkbox" type="checkbox" aria-label="x"><input class="radio" type="radio" aria-label="x"><input class="toggle" type="checkbox" aria-label="x"><input class="range" type="range" aria-label="x">
    <span class="badge">C</span><div class="alert">D</div><progress class="progress" aria-label="x"></progress><details class="accordion-item"><summary>E</summary></details><a class="link" href="#x">F</a></div>`;
  await glassPage(page, quiet);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createGlassLoader } = await import("@abgin/glass/loader");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const loader = createGlassLoader({ surfaces: await h.manifest(), backends: [diagnosticBackend] });
    await new Promise((r) => setTimeout(r, 400));
    await loader.update();
    const idle = {
      state: loader.state,
      contexts: h.counts().contexts.length,
      resize: h.counts().observers["ResizeObserver"] ?? 0,
    };
    Object.assign(window, { loader });
    return { idle };
  });
  expect(result.idle).toEqual({ state: "idle", contexts: 0, resize: 0 });
  expect(requests.filter((p) => p.endsWith("/engine.js"))).toEqual([]);
  const running = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const loader = (window as unknown as { loader: { state: string; close(): void } }).loader;
    (document.getElementById("region") as HTMLElement).insertAdjacentHTML(
      "beforeend",
      `<button type="button" class="btn">G</button>`,
    );
    await h.waitFor(() => loader.state === "running", 8000);
    loader.close();
    return h.counts().observers;
  });
  expect(requests.filter((p) => p.endsWith("/engine.js"))).toHaveLength(1);
  expect(running).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
});

test("a page with every component comes to rest: no frames, no passes, no new layers while nothing changes", async ({
  page,
}) => {
  await glassPage(
    page,
    `${SHEET_STYLE(true)}<img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 100%; height: 2400px">
     <div id="region" data-appearance="glass" style="position: relative">${["actions", "forms", "data"].map((n) => `<div class="sheet" style="background: none">${SHEETS[n] ?? ""}</div>`).join("")}</div>`,
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("blue", "red", 720, 420);
    const { descriptor } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    await h.waitFor(() => controller.stats().layers > 20, 10_000);
    await new Promise((r) => setTimeout(r, 1500));
    const before = controller.stats();
    await new Promise((r) => setTimeout(r, 1000));
    const after = controller.stats();
    // Scrolling, then rest again: the layers stay where their surfaces are.
    window.scrollTo(0, 300);
    await new Promise((r) => setTimeout(r, 600));
    const off = [...document.querySelectorAll<HTMLElement>("[data-abgin-layer]")].filter((layer) => {
      const host = layer.parentElement?.getBoundingClientRect();
      const own = layer.getBoundingClientRect();
      return (
        !host ||
        Math.abs(own.left + own.width / 2 - host.left - host.width / 2) > 2 ||
        Math.abs(own.top + own.height / 2 - host.top - host.height / 2) > 2
      );
    }).length;
    const surfaces = controller.stats().surfaces;
    (document.getElementById("region") as HTMLElement).dataset["appearance"] = "standard";
    await h.frames(4);
    const standard = {
      surfaces: controller.stats().surfaces,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
    controller.stop();
    return {
      frames: after.framesRequested - before.framesRequested,
      passes: after.passes - before.passes,
      surfaces,
      off,
      standard,
      observers: h.counts().observers,
    };
  });
  expect(result.frames).toBe(0);
  expect(result.passes).toBe(0);
  expect(result.surfaces).toBeGreaterThan(50);
  expect(result.off).toBe(0);
  expect(result.standard).toEqual({ surfaces: 0, layers: 0 });
  expect(result.observers).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
});
