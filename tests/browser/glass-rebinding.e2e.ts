// Phase 03 review fix R01: media rebinding and observer ownership of declared sources.
// - A declared <picture> keeps its identity while its <img> is replaced; the previous image is released at once.
// - Every source deregistration path stops observing the source's size (ResizeObserver targets, not counts).
// - <video> <source> children: a declaration change is not a media change; the media element's reset is.
// The registry tests use the built production module (packages/glass/dist/sources.js) directly; the controller
// tests use the public API with the non-optical diagnostic backend, whose layer pixels are sampled every frame.

import { expect, test } from "@playwright/test";
import { glassPage, IMAGE_STAGE } from "./glass-helpers.ts";

const IMG_STYLE = "position: absolute; inset: 0; width: 600px; height: 300px; object-fit: cover";
const PICTURE_STAGE = IMAGE_STAGE.replace(
  `<img id="src" data-backdrop-source alt="" style="${IMG_STYLE}">`,
  `<picture id="pic" data-backdrop-source><img id="src" alt="" style="${IMG_STYLE}"></picture>`,
);
const VIDEO_STAGE = IMAGE_STAGE.replace(
  `<img id="src" data-backdrop-source alt="" style="${IMG_STYLE}">`,
  `<video id="src" data-backdrop-source muted loop playsinline preload="auto" style="${IMG_STYLE}"><source id="vs" type="video/webm" src="/tests/browser/fixtures/media/red.webm"></video>`,
);

test("picture rebinding (registry): a replaced <img> is rebound, the previous one is released at once, and late completions are ignored", async ({
  page,
}) => {
  await glassPage(
    page,
    `<picture id="pic" data-backdrop-source><img id="first" alt="" style="width: 200px; height: 100px"></picture>`,
  );
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { createSourceRegistry } = await import("glass-internal/sources");
    const picture = document.getElementById("pic")!;
    const first = document.getElementById("first") as HTMLImageElement;
    const [red, blue, green, blue2] = await Promise.all([
      h.image("red"),
      h.image("blue"),
      h.image("green"),
      h.image("blue"),
    ]);
    const loadImage = async (img: HTMLImageElement, url: string) => {
      const load = new Promise<void>((resolve, reject) => {
        img.onload = () => {
          resolve();
        };
        img.onerror = () => {
          reject(new Error("Fixture image did not load."));
        };
      });
      img.src = url;
      // Firefox may decode before dispatching load. Finish both before the registry binds its listener.
      try {
        await Promise.all([img.decode(), load]);
      } finally {
        img.onload = img.onerror = null;
      }
    };
    await loadImage(first, red);
    const log: { cause: string; state: string; url: string }[] = [];
    const resize = new ResizeObserver(() => {});
    const registry = createSourceRegistry(
      document,
      {
        changed(r, cause) {
          log.push({ cause, state: r.state, url: r.url });
        },
        frame() {},
      },
      resize,
    );
    const record = registry.register(picture);
    await h.waitFor(() => record.state === "ready");
    const initial = {
      id: record.id,
      url: record.url === red,
      observed: h.observed().length === 1 && h.observed()[0] === first,
      listeners: h.listenersOn(first) > 0,
    };

    // 1. Replace the image with a loaded blue one.
    const second = Object.assign(new Image(), { alt: "" });
    second.style.cssText = first.style.cssText;
    await loadImage(second, blue);
    const version = record.version;
    first.replaceWith(second);
    registry.childrenChanged(picture);
    const atOnce = {
      state: record.state,
      media: record.media === second,
      lookupNew: registry.lookup(second) === record,
      lookupOld: registry.lookup(first) === undefined,
      observedNew: h.observed().includes(second),
      observedOld: h.observed().includes(first),
      oldListeners: h.listenersOn(first),
      versionAdvanced: record.version > version,
    };
    await h.waitFor(() => record.state === "ready");
    const rebound = { id: record.id === initial.id, url: record.url === blue, kind: record.kind };

    // 2. The detached image loads new content: nothing may change.
    const before = { version: record.version, events: log.length };
    await loadImage(first, green);
    await h.frames(3);
    const detachedLoad = {
      version: record.version === before.version,
      events: log.length === before.events,
      url: record.url === blue,
    };

    // 3. Race: an image that is still loading is replaced before it completes; its completion must be ignored.
    const slow = Object.assign(new Image(), { alt: "", src: green });
    second.replaceWith(slow);
    registry.childrenChanged(picture);
    await Promise.resolve();
    const third = Object.assign(new Image(), { alt: "", src: blue2 });
    slow.replaceWith(third);
    registry.childrenChanged(picture);
    await h.waitFor(() => record.state === "ready" && record.media === third);
    await slow.decode().catch(() => {});
    await new Promise((r) => setTimeout(r, 100));
    const raced = {
      url: record.url === blue2,
      greenReady: log.some((e) => e.state === "ready" && e.url === green),
      slowLookup: registry.lookup(slow) === undefined,
      slowListeners: h.listenersOn(slow),
    };

    // 4. An empty picture falls back; inserting an image recovers.
    third.remove();
    registry.childrenChanged(picture);
    const empty = {
      state: record.state,
      reason: record.reason,
      kind: record.kind,
      media: record.media,
      lookupOld: registry.lookup(third) === undefined,
      observed: h.observed().length,
      oldListeners: h.listenersOn(third),
    };
    const fourth = Object.assign(new Image(), { alt: "", src: red });
    picture.append(fourth);
    registry.childrenChanged(picture);
    await h.waitFor(() => record.state === "ready");
    const recovered = {
      id: record.id === initial.id,
      url: record.url === red,
      kind: record.kind,
      lookup: registry.lookup(fourth) === record,
      observed: h.observed().length === 1 && h.observed()[0] === fourth,
    };

    // 5. Twenty replacements, some within one task: nothing accumulates.
    const replaced: HTMLImageElement[] = [];
    let current = fourth;
    for (let i = 0; i < 20; i++) {
      const next = Object.assign(new Image(), { alt: "", src: i % 2 ? red : blue });
      current.replaceWith(next);
      registry.childrenChanged(picture);
      replaced.push(current);
      current = next;
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    await h.waitFor(() => record.state === "ready" && record.media === current);
    await h.frames(2);
    const repeated = {
      url: record.url === red,
      observed: h.observed().length === 1 && h.observed()[0] === current,
      oldListeners: replaced.reduce((n, img) => n + h.listenersOn(img), 0),
      oldLookups: replaced.filter((img) => registry.lookup(img)).length,
      // The origin-clean probe canvas is the only resource left once acquisition has finished.
      resources: registry.resources,
      records: registry.all().length,
    };

    // 6. Explicit deregistration releases the observed target and the listeners.
    registry.unregister(picture, "undeclared");
    const unregistered = { observed: h.observed().length, listeners: h.listenersOn(current), state: record.state };
    registry.dispose();
    resize.disconnect();
    return { initial, atOnce, rebound, detachedLoad, raced, empty, recovered, repeated, unregistered };
  });
  expect(result.initial).toMatchObject({ url: true, observed: true, listeners: true });
  expect(result.atOnce).toEqual({
    state: "pending",
    media: true,
    lookupNew: true,
    lookupOld: true,
    observedNew: true,
    observedOld: false,
    oldListeners: 0,
    versionAdvanced: true,
  });
  expect(result.rebound).toEqual({ id: true, url: true, kind: "image" });
  expect(result.detachedLoad).toEqual({ version: true, events: true, url: true });
  expect(result.raced).toEqual({ url: true, greenReady: false, slowLookup: true, slowListeners: 0 });
  expect(result.empty).toEqual({
    state: "ineligible",
    reason: "picture-without-image",
    kind: "unsupported",
    media: null,
    lookupOld: true,
    observed: 0,
    oldListeners: 0,
  });
  expect(result.recovered).toEqual({ id: true, url: true, kind: "image", lookup: true, observed: true });
  expect(result.repeated).toEqual({
    url: true,
    observed: true,
    oldListeners: 0,
    oldLookups: 0,
    resources: 1,
    records: 1,
  });
  expect(result.unregistered).toEqual({ observed: 0, listeners: 0, state: "disposed" });
});

test("picture rebinding (controller): replacing the <img> of a declared picture never shows the previous image", async ({
  page,
}) => {
  await glassPage(page, PICTURE_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const first = document.getElementById("src") as HTMLImageElement;
    const picture = document.getElementById("pic")!;
    const surface = document.getElementById("s1")!;
    const [red, blue, green, blue2] = await Promise.all([
      h.image("red"),
      h.image("blue"),
      h.image("green"),
      h.image("blue"),
    ]);
    const make = (url: string) => {
      const img = Object.assign(new Image(), { alt: "", src: url });
      img.style.cssText = first.style.cssText;
      return img;
    };
    first.src = red;
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer" && h.dominant(h.layerPixel(surface)) === "red");
    const initial = { source: controller.sources()[0], targets: h.observed().length };

    // Replace the image with a loaded blue one: the red layer must be gone before the next frame. The watch starts
    // in the same task as the replacement (red is still the current image until then).
    const second = make(blue);
    await second.decode();
    const watch = h.watchLayer(surface, ["red", "green"]);
    first.replaceWith(second);
    await Promise.resolve();
    const atOnce = {
      layer: surface.querySelector("[data-abgin-layer]") !== null,
      state: controller.sources()[0]?.state,
    };
    await h.waitFor(() => h.dominant(h.layerPixel(surface)) === "blue");
    const rebound = {
      source: controller.sources()[0],
      observedNew: h.observed().includes(second),
      observedOld: h.observed().includes(first),
    };

    // The detached image loads green; a loading image is replaced before it completes.
    first.src = green;
    await first.decode().catch(() => {});
    const slow = make(green);
    second.replaceWith(slow);
    await Promise.resolve();
    const third = make(blue2);
    slow.replaceWith(third);
    await h.waitFor(() => controller.inspect(surface)?.path === "layer" && controller.sources()[0]?.url === blue2);
    await slow.decode().catch(() => {});
    await h.frames(5);
    const stale = watch.stop();

    // Empty picture: CSS material; an inserted image recovers the layer.
    third.remove();
    await Promise.resolve();
    const emptied = {
      layer: surface.querySelector("[data-abgin-layer]") !== null,
      source: controller.sources()[0],
    };
    await h.frames(2);
    const emptyPath = controller.inspect(surface)?.path;
    picture.append(make(red));
    await h.waitFor(() => controller.inspect(surface)?.path === "layer" && h.dominant(h.layerPixel(surface)) === "red");

    // Twenty further replacements: one source, one observed media element, no stale listeners.
    const replaced: HTMLImageElement[] = [];
    for (let i = 0; i < 20; i++) {
      const current = picture.querySelector("img")!;
      const next = make(i % 2 ? red : blue);
      current.replaceWith(next);
      replaced.push(current);
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    await h.waitFor(() => controller.inspect(surface)?.path === "layer" && h.dominant(h.layerPixel(surface)) === "red");
    const repeated = {
      sources: controller.sources().length,
      id: controller.sources()[0]?.id === initial.source?.id,
      targets: h.observed().length,
      oldObserved: replaced.filter((img) => h.observed().includes(img)).length,
      oldListeners: replaced.reduce((n, img) => n + h.listenersOn(img), 0),
    };
    controller.stop();
    return { initial, atOnce, rebound, stale, emptied, emptyPath, repeated, afterStop: h.observed().length };
  });
  expect(result.initial.source).toMatchObject({ kind: "image", state: "ready" });
  expect(result.atOnce).toEqual({ layer: false, state: "pending" });
  expect(result.rebound.source).toMatchObject({ id: result.initial.source?.id, state: "ready" });
  expect(result.rebound.observedNew).toBe(true);
  expect(result.rebound.observedOld).toBe(false);
  expect(result.stale).toEqual([]);
  expect(result.emptied.layer).toBe(false);
  expect(result.emptied.source).toMatchObject({
    kind: "unsupported",
    state: "ineligible",
    reason: "picture-without-image",
  });
  expect(result.emptyPath).toBe("css");
  expect(result.repeated).toEqual({
    sources: 1,
    id: true,
    targets: result.initial.targets,
    oldObserved: 0,
    oldListeners: 0,
  });
  expect(result.afterStop).toBe(0);
});

test("observer ownership: every source deregistration path stops observing the source while the controller runs", async ({
  page,
}) => {
  await glassPage(page, `${IMAGE_STAGE}<div id="pool"></div>`);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const img = document.getElementById("src") as HTMLImageElement;
    const stage = document.getElementById("stage")!;
    const surface = document.getElementById("s1")!;
    const pool = document.getElementById("pool")!;
    const settle = async () => {
      await Promise.resolve();
      await h.frames(2);
    };
    const red = await h.image("red");
    img.src = red;
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => controller.inspect(surface)?.path === "layer");
    const baseline = {
      targets: h.observed().length,
      img: h.observed().includes(img),
      surface: h.observed().includes(surface),
    };

    // Passive removal, then re-insertion.
    img.remove();
    await settle();
    const removed = {
      sources: controller.sources().length,
      img: h.observed().includes(img),
      targets: h.observed().length,
    };
    stage.prepend(img);
    await settle();
    const reinserted = {
      sources: controller.sources().length,
      img: h.observed().includes(img),
      targets: h.observed().length,
    };

    // Attribute removal, then restoration.
    img.removeAttribute("data-backdrop-source");
    await settle();
    const undeclared = {
      sources: controller.sources().length,
      img: h.observed().includes(img),
      targets: h.observed().length,
    };
    img.setAttribute("data-backdrop-source", "");
    await settle();
    const redeclared = { sources: controller.sources().length, img: h.observed().includes(img) };

    // Ownership: a declared picture and its declared <img> share the media element. Removing either declaration
    // keeps it observed for the other; removing both stops observing it.
    const picture = document.createElement("picture");
    picture.setAttribute("data-backdrop-source", "");
    img.replaceWith(picture);
    picture.append(img);
    await settle();
    const shared = { sources: controller.sources().length, img: h.observed().includes(img) };
    picture.removeAttribute("data-backdrop-source");
    await settle();
    const pictureUndeclared = { sources: controller.sources().length, img: h.observed().includes(img) };
    picture.setAttribute("data-backdrop-source", "");
    img.removeAttribute("data-backdrop-source");
    await settle();
    const imgUndeclared = { sources: controller.sources().length, img: h.observed().includes(img) };
    picture.removeAttribute("data-backdrop-source");
    await settle();
    const neither = {
      sources: controller.sources().length,
      img: h.observed().includes(img),
      targets: h.observed().length,
    };
    // An <img> moved from one declared picture to another follows its new owner.
    const a = Object.assign(document.createElement("picture"), { id: "a" });
    const b = Object.assign(document.createElement("picture"), { id: "b" });
    a.setAttribute("data-backdrop-source", "");
    b.setAttribute("data-backdrop-source", "");
    const moving = Object.assign(new Image(), { alt: "", src: red });
    a.append(moving);
    pool.append(a, b);
    await settle();
    const beforeMove = {
      sources: controller.sources().length,
      moving: h.observed().filter((t) => t === moving).length,
    };
    b.append(moving);
    await settle();
    const moved = {
      a: controller.sources().find((s) => s.element === a),
      b: controller.sources().find((s) => s.element === b),
      moving: h.observed().filter((t) => t === moving).length,
    };
    a.remove();
    b.remove();
    await settle();
    const poolCleared = { sources: controller.sources().length, targets: h.observed().length };

    // Churn: many sources of every kind inserted and removed, three times.
    const cycles: number[] = [];
    for (let cycle = 0; cycle < 3; cycle++) {
      const items: Element[] = [];
      for (let i = 0; i < 40; i++) {
        const kind = i % 4;
        let el: Element;
        if (kind === 0) el = Object.assign(new Image(), { alt: "", src: red });
        else if (kind === 1) {
          el = document.createElement("picture");
          el.append(Object.assign(new Image(), { alt: "", src: red }));
        } else if (kind === 2) el = document.createElement("canvas");
        else {
          el = document.createElement("div");
          (el as HTMLElement).style.cssText = "width: 20px; height: 20px; background: rgb(10, 20, 30)";
        }
        el.setAttribute("data-backdrop-source", "");
        items.push(el);
      }
      pool.append(...items);
      await settle();
      const during = controller.sources().length;
      for (const el of items) el.remove();
      await settle();
      cycles.push(during, controller.sources().length, h.observed().length);
    }
    const final = { targets: h.observed().length };
    controller.stop();
    return {
      baseline,
      removed,
      reinserted,
      undeclared,
      redeclared,
      shared,
      pictureUndeclared,
      imgUndeclared,
      neither,
      beforeMove,
      moved: { a: moved.a?.state, aReason: moved.a?.reason, b: moved.b?.kind, moving: moved.moving },
      poolCleared,
      cycles,
      final,
      afterStop: { targets: h.observed().length, observers: h.counts().observers },
    };
  });
  const base = result.baseline.targets;
  expect(result.baseline).toMatchObject({ img: true, surface: true });
  expect(result.removed).toEqual({ sources: 0, img: false, targets: base - 1 });
  expect(result.reinserted).toEqual({ sources: 1, img: true, targets: base });
  expect(result.undeclared).toEqual({ sources: 0, img: false, targets: base - 1 });
  expect(result.redeclared).toEqual({ sources: 1, img: true });
  expect(result.shared).toEqual({ sources: 2, img: true });
  expect(result.pictureUndeclared).toEqual({ sources: 1, img: true });
  expect(result.imgUndeclared).toEqual({ sources: 1, img: true });
  expect(result.neither).toEqual({ sources: 0, img: false, targets: base - 1 });
  expect(result.beforeMove).toEqual({ sources: 2, moving: 1 });
  expect(result.moved).toEqual({ a: "ineligible", aReason: "picture-without-image", b: "image", moving: 1 });
  expect(result.poolCleared).toEqual({ sources: 0, targets: base - 1 });
  expect(result.cycles).toEqual([40, 0, base - 1, 40, 0, base - 1, 40, 0, base - 1]);
  expect(result.final.targets).toBe(base - 1);
  expect(result.afterStop).toEqual({
    targets: 0,
    observers: { MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 },
  });
});

test("video <source> children: a declaration change is not a media change; the media element's reset invalidates before new media can show", async ({
  page,
}) => {
  await glassPage(page, VIDEO_STAGE);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const { diagnosticBackend } = await import("@abgin/glass/diagnostic");
    const video = document.getElementById("src") as HTMLVideoElement;
    const source = document.getElementById("vs") as HTMLSourceElement;
    const surface = document.getElementById("s1")!;
    const [red, blue] = [await h.video("red"), await h.video("blue")];
    const absolute = (url: string) => new URL(url, location.href).href;
    const elementColor = () => {
      const c = Object.assign(document.createElement("canvas"), { width: 4, height: 4 });
      const context = c.getContext("2d")!;
      context.drawImage(video, 0, 0, 4, 4);
      return h.dominant([...context.getImageData(2, 2, 1, 1).data]);
    };
    const layerShows = (color: string) =>
      controller.inspect(surface)?.path === "layer" && h.dominant(h.layerPixel(surface)) === color;
    const play = () => Promise.race([video.play().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    await play();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: diagnosticBackend });
    await h.waitFor(() => layerShows("red"), 8000);
    video.pause();
    await h.frames(3);
    const info = () => controller.sources()[0]!;

    // A. Declaration change only: the browser keeps the selected media, so the layer is still accurate.
    const v0 = info().version;
    source.src = blue;
    await new Promise((r) => setTimeout(r, 300));
    await h.frames(3);
    const declaration = {
      state: info().state,
      reason: info().reason,
      versionUnchanged: info().version === v0,
      currentSrc: video.currentSrc === absolute(red),
      element: elementColor(),
      layer: h.dominant(h.layerPixel(surface)),
    };

    // B. load() in a later task applies it. The engine cannot observe the call; it reacts to the element's own
    // emptied and loadstart events, which the browser queues. Frames in between are counted, not assumed.
    const atEvents: Record<string, { state: string; reason: string; layer: boolean }> = {};
    for (const type of ["emptied", "loadstart"]) {
      video.addEventListener(
        type,
        () => {
          atEvents[type] = {
            state: info().state,
            reason: info().reason,
            layer: surface.querySelector("[data-abgin-layer]") !== null,
          };
        },
        { once: true },
      );
    }
    const samples: string[] = [];
    let sampling = true;
    const sample = () => {
      if (!sampling) return;
      samples.push(`${h.dominant(h.layerPixel(surface))}:${video.readyState}`);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    video.load();
    const resetSync = video.readyState;
    await play();
    await h.waitFor(() => layerShows("blue"), 8000);
    await h.frames(3);
    sampling = false;
    // Frames that still showed the previous media after load(), and frames that showed it once new media had data.
    const redFrames = samples.filter((s) => s.startsWith("red:")).length;
    const firstBlue = samples.findIndex((s) => s.startsWith("blue:"));
    const redAfterBlue = samples.slice(Math.max(firstBlue, 0)).filter((s) => s.startsWith("red:")).length;

    // C. A declaration change and load() in the same task: invalidated before any frame.
    video.pause();
    await h.frames(2);
    const watchC = h.watchLayer(surface, ["blue"]);
    source.src = red;
    video.load();
    await Promise.resolve();
    const sameTask = {
      layer: surface.querySelector("[data-abgin-layer]") !== null,
      state: info().state,
      reason: info().reason,
    };
    await play();
    await h.waitFor(() => layerShows("red"), 8000);
    await h.frames(3);
    const staleC = watchC.stop();

    // D. load() in a later task followed by invalidateSource(): invalidated in the same task.
    video.pause();
    source.src = blue;
    await new Promise((r) => setTimeout(r, 50));
    const watchD = h.watchLayer(surface, ["red"]);
    video.load();
    controller.invalidateSource(video);
    const explicit = { layer: surface.querySelector("[data-abgin-layer]") !== null, state: info().state };
    await play();
    await h.waitFor(() => layerShows("blue"), 8000);
    await h.frames(3);
    const staleD = watchD.stop();

    // E. Rapid src changes during acquisition: media replaced before it had data is never shown. The two blue
    // changes are replaced within the same task (after the first acquisition attempt started); the last change
    // comes one task later, while the red media of the third change is still loading.
    const watchE = h.watchLayer(surface, ["blue"]);
    video.src = `${blue}?e1`;
    await Promise.resolve();
    video.src = `${blue}?e2`;
    await Promise.resolve();
    video.src = `${red}?e3`;
    await new Promise((r) => setTimeout(r, 0));
    video.src = `${red}?e4`;
    await play();
    await h.waitFor(() => layerShows("red") && info().url.endsWith("?e4"), 8000);
    await h.frames(5);
    const staleE = watchE.stop();
    const rapid = { url: info().url.endsWith("?e4"), state: info().state };

    // F. Removing every <source> child is a declaration change too (the src attribute still selects the media).
    video.pause();
    await h.frames(2);
    const v2 = info().version;
    for (const s of [...video.querySelectorAll("source")]) s.remove();
    await new Promise((r) => setTimeout(r, 200));
    const removedChildren = {
      state: info().state,
      versionUnchanged: info().version === v2,
      layer: h.dominant(h.layerPixel(surface)),
    };
    controller.stop();
    return {
      declaration,
      atEvents,
      resetSync,
      redFrames,
      redAfterBlue,
      sampled: samples.length,
      sameTask,
      staleC,
      explicit,
      staleD,
      staleE,
      rapid,
      removedChildren,
    };
  });
  expect(result.declaration).toEqual({
    state: "ready",
    reason: "source-declaration-changed",
    versionUnchanged: true,
    currentSrc: true,
    element: "red",
    layer: "red",
  });
  // Evidence for the report: frames presented between load() and the browser's emptied event.
  test.info().annotations.push({
    type: "video-reset-window",
    description: JSON.stringify({ redFrames: result.redFrames, sampledFrames: result.sampled }),
  });
  expect(result.resetSync).toBe(0);
  expect(result.atEvents["emptied"]).toMatchObject({ state: "pending", layer: false });
  expect(result.atEvents["loadstart"]).toMatchObject({ state: "pending", layer: false });
  // Measured bound: the browser queues emptied after load(); at most one frame can be presented before it, and
  // no frame shows the previous media once the new media has data.
  expect(result.redFrames).toBeLessThanOrEqual(1);
  expect(result.redAfterBlue).toBe(0);
  expect(result.sameTask).toMatchObject({ layer: false, state: "pending" });
  expect(result.staleC).toEqual([]);
  expect(result.explicit).toEqual({ layer: false, state: "pending" });
  expect(result.staleD).toEqual([]);
  expect(result.staleE).toEqual([]);
  expect(result.rapid).toEqual({ url: true, state: "ready" });
  expect(result.removedChildren).toEqual({ state: "ready", versionUnchanged: true, layer: "red" });
});
