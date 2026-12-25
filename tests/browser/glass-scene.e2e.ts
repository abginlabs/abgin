// The scene engine in real browsers: discovery and registration, framework-style DOM changes, nested design,
// visibility, idle scheduling, scroll relationships, resize, direction, shadow roots, backend failure and context
// loss, and complete teardown. The diagnostic backend (Canvas 2D, no optics) draws the layers.

import { expect, test } from "@playwright/test";
import { glassPage, IMAGE_STAGE } from "./glass-helpers.ts";

test("registration: incremental discovery, idempotent attach, removal, and no duplicate observers", async ({
  page,
}) => {
  await glassPage(page, '<div id="region" data-style="glass"></div><div id="standard"></div>');
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const controller = await startGlass({ surfaces: await h.manifest() });
    const region = document.getElementById("region")!;
    const observers = () => h.counts().observers;
    const button = Object.assign(document.createElement("button"), {
      className: "btn",
      type: "button",
      textContent: "A",
    });
    region.append(button);
    const standard = Object.assign(document.createElement("button"), {
      className: "btn",
      type: "button",
      textContent: "B",
    });
    document.getElementById("standard")!.append(standard);
    await h.frames(2);
    const inserted = { glass: controller.inspect(button) !== null, standard: controller.inspect(standard) !== null };
    const started = observers();
    const box = document.createElement("div");
    region.append(box);
    controller.attach(box, "container");
    controller.attach(box, "container");
    controller.attach(button, "control");
    await h.frames(2);
    const attached = {
      surfaces: controller.stats().surfaces,
      role: controller.inspect(box)?.role,
      observers: observers(),
    };
    controller.detach(box);
    button.remove();
    await h.frames(2);
    const removed = {
      surfaces: controller.stats().surfaces,
      button: controller.inspect(button),
      box: controller.inspect(box),
    };
    controller.stop();
    return { started, inserted, attached, removed, stopped: observers() };
  });
  expect(result.inserted).toEqual({ glass: true, standard: false });
  expect(result.attached).toMatchObject({ surfaces: 2, role: "container" });
  expect(result.attached.observers).toEqual(result.started);
  expect(result.started).toEqual({ MutationObserver: 1, IntersectionObserver: 2, ResizeObserver: 1 });
  expect(result.removed).toEqual({ surfaces: 0, button: null, box: null });
  expect(result.stopped).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
});

test("framework-style DOM changes: replacement re-registers, a move keeps the registration, a removed layer is put back once", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    const region = document.getElementById("region")!;
    const first = document.getElementById("s1")!;
    await h.waitFor(() => controller.inspect(first)?.path === "layer");
    // A morphing library strips what the server markup lacks: the engine's layer and inline styles.
    first.querySelector("[data-abgin-layer]")!.remove();
    first.removeAttribute("style");
    await h.waitFor(() => first.querySelector("[data-abgin-layer]") !== null);
    await h.frames(5);
    const repaired = {
      reinsertions: controller.stats().layerReinsertions,
      isolation: first.style.isolation,
      color: h.dominant(h.layerPixel(first)),
    };
    // Moving the element within one task keeps its registration and its layer.
    region.append(first);
    await h.frames(2);
    const moved = { path: controller.inspect(first)?.path, layers: controller.stats().layers };
    // A re-render with new element instances: the old one is released, the new one registered.
    region.innerHTML = '<button type="button" class="btn" id="s1">Glass</button>';
    const second = document.getElementById("s1")!;
    await h.waitFor(() => controller.inspect(second)?.path === "layer");
    const replaced = {
      old: controller.inspect(first),
      surfaces: controller.stats().surfaces,
      layers: document.querySelectorAll("[data-abgin-layer]").length,
    };
    controller.stop();
    return { repaired, moved, replaced, oldStyle: first.getAttribute("style") };
  });
  expect(result.repaired).toEqual({ reinsertions: 1, isolation: "isolate", color: "red" });
  expect(result.moved).toEqual({ path: "layer", layers: 1 });
  expect(result.replaced).toEqual({ old: null, surfaces: 1, layers: 1 });
});

test("nested design: suppressed controls, standard regions, lite, reduced transparency, and switching design", async ({
  page,
}) => {
  await glassPage(
    page,
    `<div id="g" data-style="glass">
       <div data-surface="bar" id="bar"><button type="button" class="btn" id="in-bar">A</button></div>
       <div data-style="standard"><button type="button" class="btn" id="std">B</button></div>
       <button type="button" class="btn" id="plain">C</button>
       <div data-quality="lite"><button type="button" class="btn" id="lite">D</button></div>
       <div data-transparency="reduced"><button type="button" class="btn" id="reduced">E</button></div>
     </div>
     <button type="button" class="btn" id="outside">F</button>`,
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    const ids = ["bar", "in-bar", "std", "plain", "lite", "reduced", "outside"];
    const read = () =>
      Object.fromEntries(
        ids.map((id) => {
          const info = controller.inspect(document.getElementById(id)!);
          return [id, info ? { role: info.role, material: info.materialActive, reason: info.pathReason } : null];
        }),
      );
    const settled = async () => {
      // CSS transitions (for example the button background after an design change) must end first: a
      // transitioning surface shows the CSS material by design.
      await h.waitFor(() => document.getAnimations().length === 0);
      await h.frames(2);
      await h.waitFor(
        () =>
          controller.stats().surfaces > 0 &&
          controller.stats().visible === controller.stats().surfaces &&
          controller.stats().dirty === 0,
      );
    };
    await settled();
    const initial = read();
    const g = document.getElementById("g")!;
    g.dataset["style"] = "standard";
    await h.frames(2);
    const standard = controller.stats().surfaces;
    g.dataset["style"] = "glass";
    await h.frames(2);
    await settled();
    const again = read();
    controller.stop();
    return { initial, standard, again };
  });
  expect(result.initial["bar"]).toMatchObject({ role: "bar", material: false });
  expect(result.initial["in-bar"]).toEqual({ role: "control", material: false, reason: "css-material-inactive" });
  expect(result.initial["std"]).toBeNull();
  expect(result.initial["plain"]).toMatchObject({ role: "control", material: true });
  expect(result.initial["lite"]).toMatchObject({ material: true, reason: "quality-lite" });
  expect(result.initial["reduced"]).toMatchObject({ material: false, reason: "css-material-inactive" });
  expect(result.initial["outside"]).toBeNull();
  expect(result.standard).toBe(0);
  expect(result.again).toEqual(result.initial);
});

test("visibility: offscreen surfaces drop their layer and refresh on return; a hidden document stops rendering", async ({
  page,
}) => {
  await glassPage(page, `${IMAGE_STAGE}<div style="height: 3000px"></div>`);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    const surface = document.getElementById("s1")!;
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    window.scrollTo(0, 2000);
    await h.waitFor(() => controller.inspect(surface)?.pathReason === "offscreen");
    const offscreen = { layers: controller.stats().layers, visible: controller.inspect(surface)?.visible };
    window.scrollTo(0, 0);
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const back = h.dominant(h.layerPixel(surface));
    let hidden = true;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
    await h.waitFor(() => controller.inspect(surface)?.pathReason === "document-hidden");
    const rafBefore = h.counts().frames;
    window.dispatchEvent(new Event("resize")); // work while hidden runs in a task, not an animation frame
    await new Promise((r) => setTimeout(r, 100));
    const whileHidden = { layers: controller.stats().layers, rafRequests: h.counts().frames - rafBefore };
    hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const restored = h.dominant(h.layerPixel(surface));
    controller.stop();
    return { offscreen, back, whileHidden, restored };
  });
  expect(result.offscreen).toEqual({ layers: 0, visible: false });
  expect(result.back).toBe("red");
  expect(result.whileHidden).toEqual({ layers: 0, rafRequests: 0 });
  expect(result.restored).toBe("red");
});

test("an idle scene requests no animation frames", async ({ page }) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(document.getElementById("s1")!)?.path === "layer");
    await new Promise((r) => setTimeout(r, 300));
    const before = {
      engine: controller.stats().framesRequested,
      raf: h.counts().frames,
      passes: controller.stats().passes,
    };
    await new Promise((r) => setTimeout(r, 1500));
    const after = {
      engine: controller.stats().framesRequested,
      raf: h.counts().frames,
      passes: controller.stats().passes,
    };
    const stats = controller.stats();
    controller.stop();
    return { before, after, stats };
  });
  expect(result.after).toEqual(result.before);
  expect(result.stats.dirty).toBe(0);
  expect(result.stats.maxPassMs).toBeGreaterThan(0);
});

test("scroll relationships (D-54): GPU layers only where surface and source move together", async ({ page }) => {
  const img = (id: string, extra = "") =>
    `<img id="${id}" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 600px; height: 300px; ${extra}">`;
  await glassPage(
    page,
    // Two columns, so every stage starts in the viewport (offscreen surfaces are not classified).
    `<div style="display: grid; grid-template-columns: 600px 600px; gap: 0">
     <div style="position: relative; width: 600px; height: 300px">${img("doc-src")}
       <div data-style="glass" style="position: absolute; left: 300px; top: 120px"><button type="button" class="btn" id="doc">Document</button></div>
     </div>
     <nav data-style="glass" style="position: fixed; left: 300px; top: 40px"><button type="button" class="btn" id="fixed">Fixed</button></nav>
     <div style="position: relative; width: 600px; height: 300px">${img("sticky-src")}
       <div data-style="glass" style="position: sticky; top: 0; padding: 40px"><button type="button" class="btn" id="sticky">Sticky</button></div>
     </div>
     <div id="scroller" style="position: relative; width: 600px; height: 200px; overflow: auto">
       <div style="position: relative; height: 600px">${img("nested-src")}
         <div data-style="glass" style="position: absolute; left: 40px; top: 60px"><button type="button" class="btn" id="nested">Nested</button></div>
       </div>
     </div>
     <div style="position: relative; width: 600px; height: 200px">
       <div id="scroller2" style="position: absolute; inset: 0; overflow: auto"><div style="position: relative; height: 600px">${img("independent-src")}</div></div>
       <div data-style="glass" style="position: absolute; left: 40px; top: 60px"><button type="button" class="btn" id="independent">Independent</button></div>
     </div>
     </div>
     <div style="height: 1500px"></div>`,
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const url = await h.image("red", "blue", 600, 300);
    for (const id of ["doc-src", "sticky-src", "nested-src", "independent-src"])
      (document.getElementById(id) as HTMLImageElement).src = url;
    const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
    let instance: ReturnType<typeof createDiagnosticBackend> | null = null;
    const backend = {
      ...diagnosticBackend,
      load: () =>
        Promise.resolve(() => {
          instance = createDiagnosticBackend();
          return instance;
        }),
    };
    const controller = await startGlass({ surfaces: await h.manifest(), backend });
    const ids = ["doc", "fixed", "sticky", "nested", "independent"];
    const read = () =>
      Object.fromEntries(
        ids.map((id) => {
          const el = document.getElementById(id)!;
          const info = controller.inspect(el);
          return [
            id,
            {
              reason: info?.pathReason,
              scroll: info?.scroll,
              cls: info?.classification?.class,
              color: h.dominant(h.layerPixel(el)),
            },
          ];
        }),
      );
    await h.waitFor(
      () =>
        controller.inspect(document.getElementById("doc")!)?.path === "layer" &&
        controller.inspect(document.getElementById("nested")!)?.path === "layer",
    );
    await h.waitFor(() => controller.stats().visible === controller.stats().surfaces && controller.stats().dirty === 0);
    const initial = read();
    const renders = instance!.renders;
    // Scroll the document and the nested container; layers that move with their source stay correct.
    for (let i = 0; i < 5; i++) {
      window.scrollBy(0, 10);
      document.getElementById("scroller")!.scrollBy(0, 5);
      await h.frame();
    }
    await new Promise((r) => setTimeout(r, 400));
    const scrolled = read();
    const rendersDuringScroll = instance!.renders - renders;
    controller.stop();
    return { initial, scrolled, rendersDuringScroll };
  });
  expect(result.initial["doc"]).toMatchObject({ reason: "layer", scroll: "together", cls: "B1", color: "blue" });
  expect(result.initial["fixed"]).toMatchObject({
    reason: "scroll-independent",
    scroll: "independent",
    cls: "B1",
    color: "none",
  });
  expect(result.initial["sticky"]).toMatchObject({ reason: "scroll-independent", color: "none" });
  expect(result.initial["nested"]).toMatchObject({ reason: "layer", scroll: "together", color: "red" });
  expect(result.initial["independent"]).toMatchObject({
    reason: "scroll-independent",
    scroll: "independent",
    color: "none",
  });
  expect(result.scrolled["doc"]).toMatchObject({ reason: "layer", color: "blue" });
  expect(result.scrolled["nested"]).toMatchObject({ reason: "layer", color: "red" });
  expect(result.scrolled["fixed"]?.color).toBe("none");
  // Layers that move with their source need no redraw while scrolling (no JavaScript in the scroll path).
  expect(result.rendersDuringScroll).toBe(0);
});

test.describe("device pixel ratio 2", () => {
  test.use({ deviceScaleFactor: 2 });
  test("resize: the layer follows the surface size in device pixels", async ({ page }) => {
    await glassPage(page, IMAGE_STAGE);
    const result = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
      (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
      const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
      const surface = document.getElementById("s1")!;
      await h.waitFor(() => controller.inspect(surface)?.path === "layer");
      const size = () => {
        const layer = surface.querySelector("canvas")!;
        const r = surface.getBoundingClientRect();
        return { pixels: [layer.width, layer.height], expected: [Math.round(r.width * 2), Math.round(r.height * 2)] };
      };
      const before = size();
      surface.style.width = "240px";
      await h.waitFor(
        () => surface.querySelector("canvas")!.width === Math.round(surface.getBoundingClientRect().width * 2),
      );
      const after = size();
      controller.stop();
      return { dpr: devicePixelRatio, before, after };
    });
    expect(result.dpr).toBe(2);
    expect(result.before.pixels).toEqual(result.before.expected);
    expect(result.after.pixels).toEqual(result.after.expected);
    expect(result.after.pixels[0]).toBe(480);
  });
});

test.describe("device pixel ratio 3", () => {
  test.use({ deviceScaleFactor: 3 });
  test("a layer is drawn with at most two device pixels per CSS pixel, and with all three in ultra", async ({
    page,
  }) => {
    await glassPage(page, IMAGE_STAGE);
    const result = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
      (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
      const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
      const surface = document.getElementById("s1")!;
      await h.waitFor(() => controller.inspect(surface)?.path === "layer");
      const ratio = (): number => surface.querySelector("canvas")!.width / surface.getBoundingClientRect().width;
      const usual = ratio();
      document.getElementById("region")!.dataset["quality"] = "ultra";
      await h.waitFor(() => Math.abs(ratio() - 3) < 0.05);
      const ultra = ratio();
      controller.stop();
      return { dpr: devicePixelRatio, usual, ultra };
    });
    expect(result.dpr).toBe(3);
    expect(result.usual).toBeCloseTo(2, 1);
    expect(result.ultra).toBeCloseTo(3, 1);
  });
});

test("RTL and LTR: the same markup gives mirrored geometry and the matching part of the source", async ({ page }) => {
  const stage = (dir: string) => `
    <div dir="${dir}" style="position: relative; width: 600px; height: 300px; margin: 10px">
      <img id="src-${dir}" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px">
      <div data-style="glass" style="position: absolute; inset-inline-start: 40px; top: 40px"><button type="button" class="btn" id="s-${dir}">Glass</button></div>
    </div>`;
  await glassPage(page, stage("ltr") + stage("rtl"));
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const url = await h.image("red", "blue", 600, 300);
    for (const dir of ["ltr", "rtl"]) (document.getElementById(`src-${dir}`) as HTMLImageElement).src = url;
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    const ltr = document.getElementById("s-ltr")!;
    const rtl = document.getElementById("s-rtl")!;
    await h.waitFor(() => controller.inspect(ltr)?.path === "layer" && controller.inspect(rtl)?.path === "layer");
    const stage = (el: Element) => el.parentElement!.parentElement!.getBoundingClientRect();
    const offset = (el: Element) => ({
      start: Math.round(el.getBoundingClientRect().left - stage(el).left),
      end: Math.round(stage(el).right - el.getBoundingClientRect().right),
    });
    const out = {
      ltr: { color: h.dominant(h.layerPixel(ltr)), ...offset(ltr) },
      rtl: { color: h.dominant(h.layerPixel(rtl)), ...offset(rtl) },
    };
    controller.stop();
    return out;
  });
  expect(result.ltr.color).toBe("red");
  expect(result.rtl.color).toBe("blue");
  expect(result.ltr.start).toBe(40);
  expect(result.rtl.end).toBe(40);
});

test("shadow roots: tracked only after observe(); surfaces and sources inside work; host removal releases them", async ({
  page,
}) => {
  await glassPage(page, '<div id="host" data-style="glass" style="width: 600px; height: 300px"></div>');
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const host = document.getElementById("host")!;
    const root = host.attachShadow({ mode: "open" });
    const url = await h.image("red");
    const link = Object.assign(document.createElement("link"), {
      rel: "stylesheet",
      href: "/tests/browser/.generated/abgin.css",
    });
    const loaded = new Promise((r) => (link.onload = r));
    root.append(link);
    const stage = document.createElement("div");
    stage.style.cssText = "position: relative; width: 600px; height: 300px";
    stage.innerHTML =
      '<img data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px"><div style="position: absolute; left: 40px; top: 40px"><button type="button" class="btn">Shadow</button></div>';
    root.append(stage);
    stage.querySelector("img")!.src = url;
    await loaded;
    const button = root.querySelector("button")!;
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.frames(3);
    const before = controller.inspect(button);
    controller.observe(root);
    controller.observe(root);
    await h.waitFor(() => controller.inspect(button)?.path === "layer");
    const observed = {
      info: controller.inspect(button),
      color: h.dominant(h.layerPixel(button)),
      observers: h.counts().observers["MutationObserver"],
    };
    host.remove();
    await h.frames(2);
    const removed = { surface: controller.inspect(button), sources: controller.sources().length };
    controller.stop();
    return { before, observed, removed };
  });
  expect(result.before).toBeNull();
  expect(result.observed.info).toMatchObject({ path: "layer", classification: { class: "B1" } });
  expect(result.observed.color).toBe("red");
  expect(result.observed.observers).toBe(2);
  expect(result.removed).toEqual({ surface: null, sources: 0 });
});

test("context loss: layers drop at once, one restore is attempted, a second loss keeps the CSS material", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
    const instances: ReturnType<typeof createDiagnosticBackend>[] = [];
    const backend = {
      name: "lossy",
      supported: () => true,
      load: () =>
        Promise.resolve(() => {
          const instance = createDiagnosticBackend();
          instances.push(instance);
          return instance;
        }),
    };
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const controller = await startGlass({ surfaces: await h.manifest(), backend });
    const surface = document.getElementById("s1")!;
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    instances[0]!.simulateContextLoss();
    const atOnce = { layer: surface.querySelector("[data-abgin-layer]") !== null, resources: instances[0]!.resources };
    await h.waitFor(() => instances.length === 2 && controller.inspect(surface)?.path === "layer");
    const restored = { instances: instances.length, color: h.dominant(h.layerPixel(surface)) };
    instances[1]!.simulateContextLoss();
    await h.frames(5);
    const lost = {
      info: controller.inspect(surface),
      backend: controller.stats().backend,
      instances: instances.length,
      layers: controller.stats().layers,
    };
    controller.stop();
    return { atOnce, restored, lost };
  });
  expect(result.atOnce).toEqual({ layer: false, resources: 0 });
  expect(result.restored).toEqual({ instances: 2, color: "red" });
  expect(result.lost.info?.pathReason).toBe("context-lost");
  expect(result.lost.backend).toMatchObject({ state: "lost", resources: 0 });
  expect(result.lost.instances).toBe(2);
  expect(result.lost.layers).toBe(0);
});

test("backend failure and an unsupported backend: CSS material, no uncaught error, no retry", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    let created = 0;
    let disposed = 0;
    const failing = {
      name: "failing",
      supported: () => true,
      load: () =>
        Promise.resolve(() => {
          created++;
          return {
            name: "failing",
            resources: 0,
            init: () => Promise.reject(new Error("init failed")),
            render() {},
            releaseSource() {},
            removeSurface() {},
            dispose() {
              disposed++;
            },
          };
        }),
    };
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const surface = document.getElementById("s1")!;
    let controller = await startGlass({ surfaces: await h.manifest(), backend: failing });
    await h.waitFor(() => controller.inspect(surface)?.pathReason === "backend-failed");
    for (let i = 0; i < 3; i++) {
      window.dispatchEvent(new Event("resize"));
      await h.frames(2);
    }
    const failed = {
      info: controller.inspect(surface)?.pathReason,
      backend: controller.stats().backend,
      created,
      disposed,
      layers: controller.stats().layers,
    };
    controller.stop();
    let loaded = 0;
    controller = await startGlass({
      surfaces: await h.manifest(),
      backend: { name: "absent", supported: () => false, load: () => (loaded++, Promise.reject(new Error("never"))) },
    });
    await h.waitFor(() => controller.inspect(surface)?.pathReason === "backend-failed");
    const unsupported = { backend: controller.stats().backend, loaded };
    controller.stop();
    return { failed, unsupported };
  });
  expect(result.failed).toMatchObject({
    info: "backend-failed",
    backend: { state: "failed", error: "init failed" },
    created: 1,
    disposed: 1,
    layers: 0,
  });
  expect(result.unsupported).toEqual({
    backend: { name: "absent", state: "failed", resources: 0, error: "unsupported" },
    loaded: 0,
  });
  expect(errors).toEqual([]);
});

test("stop() and repeated initialization: observers, listeners, frame callbacks, layers, and inline styles return to the baseline", async ({
  page,
}) => {
  await glassPage(page, IMAGE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
    const surface = document.getElementById("s1")!;
    const manifest = await h.manifest();
    const baseline = h.counts();
    const style = surface.getAttribute("style");
    const first = await startGlass({ surfaces: manifest, backend: diagnosticBackend });
    const same = (await startGlass({ surfaces: manifest, backend: diagnosticBackend })) === first;
    await h.waitFor(() => first.inspect(surface)?.path === "layer");
    const running = h.counts();
    first.stop();
    first.stop();
    const afterStop = h.counts();
    for (let i = 0; i < 20; i++) {
      const controller = await startGlass({ surfaces: manifest, backend: diagnosticBackend });
      if (i % 2) await h.waitFor(() => controller.inspect(surface)?.path === "layer");
      controller.stop();
    }
    const afterCycles = h.counts();
    return {
      same,
      baseline: { observers: baseline.observers, listeners: baseline.documentListeners },
      running: { observers: running.observers, listeners: running.documentListeners > baseline.documentListeners },
      afterStop: {
        observers: afterStop.observers,
        listeners: afterStop.documentListeners,
        callbacks: afterStop.frameCallbacks,
      },
      afterCycles: {
        observers: afterCycles.observers,
        listeners: afterCycles.documentListeners,
        callbacks: afterCycles.frameCallbacks,
      },
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      style: surface.getAttribute("style") === style,
      marker: Symbol.for("abgin.glass") in document,
      gpu: afterCycles.contexts.filter((c) => c !== "2d"),
    };
  });
  expect(result.same).toBe(true);
  expect(result.running.listeners).toBe(true);
  expect(result.afterStop).toEqual({
    observers: result.baseline.observers,
    listeners: result.baseline.listeners,
    callbacks: 0,
  });
  expect(result.afterCycles).toEqual({
    observers: result.baseline.observers,
    listeners: result.baseline.listeners,
    callbacks: 0,
  });
  expect(result.layers).toBe(0);
  expect(result.style).toBe(true);
  expect(result.marker).toBe(false);
  expect(result.gpu).toEqual([]);
});
