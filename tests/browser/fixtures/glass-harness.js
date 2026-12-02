// Browser test harness for the glass engine (ES module, loaded through the fixture page's import map). Images
// are generated in the page (PNG blobs from a canvas); the two video clips are tiny locally recorded files.
// Instrumentation counts live observers and the targets each one observes, listeners, animation frames, video frame
// callbacks, and canvas contexts by type, so tests can assert that resources return to their baseline.

const live = {
  observers: new Map(),
  // Observer type -> (observer instance -> targets it observes now).
  targets: new Map(),
  listeners: new Set(),
  frames: 0,
  frameCallbacks: new Set(),
  contexts: [],
};
let installed = false;

/** Installs the counters. Call before the engine starts. Idempotent. */
export function instrument() {
  if (installed) return live;
  installed = true;
  for (const name of ["MutationObserver", "IntersectionObserver", "ResizeObserver"]) {
    const Base = window[name];
    live.observers.set(name, 0);
    const instances = new Map();
    live.targets.set(name, instances);
    window[name] = class extends Base {
      #active = false;
      observe(target, ...rest) {
        if (!this.#active) live.observers.set(name, live.observers.get(name) + 1);
        this.#active = true;
        if (!instances.has(this)) instances.set(this, new Set());
        instances.get(this).add(target);
        return super.observe(target, ...rest);
      }
      unobserve(target) {
        instances.get(this)?.delete(target);
        return super.unobserve(target);
      }
      disconnect() {
        if (this.#active) live.observers.set(name, live.observers.get(name) - 1);
        this.#active = false;
        instances.delete(this);
        return super.disconnect();
      }
    };
  }
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  const key = (target, type, listener, options) => {
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    return { target, type, listener, capture };
  };
  const find = (k) =>
    [...live.listeners].find(
      (e) => e.target === k.target && e.type === k.type && e.listener === k.listener && e.capture === k.capture,
    );
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    const k = key(this, type, listener, options);
    if (listener && !find(k)) {
      live.listeners.add(k);
      options?.signal?.addEventListener("abort", () => live.listeners.delete(find(k)), { once: true });
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    const found = find(key(this, type, listener, options));
    if (found) live.listeners.delete(found);
    return remove.call(this, type, listener, options);
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    live.frames++;
    return raf(callback);
  };
  const rvfc = HTMLVideoElement.prototype.requestVideoFrameCallback;
  const cvfc = HTMLVideoElement.prototype.cancelVideoFrameCallback;
  if (rvfc) {
    HTMLVideoElement.prototype.requestVideoFrameCallback = function (callback) {
      const handle = rvfc.call(this, (...args) => {
        live.frameCallbacks.delete(`${handle}`);
        callback(...args);
      });
      live.frameCallbacks.add(`${handle}`);
      return handle;
    };
    HTMLVideoElement.prototype.cancelVideoFrameCallback = function (handle) {
      live.frameCallbacks.delete(`${handle}`);
      return cvfc.call(this, handle);
    };
  }
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    live.contexts.push(type);
    return getContext.call(this, type, ...rest);
  };
  if (navigator.gpu) {
    const request = navigator.gpu.requestAdapter.bind(navigator.gpu);
    navigator.gpu.requestAdapter = (...args) => {
      live.contexts.push("webgpu-adapter");
      return request(...args);
    };
  }
  return live;
}

const nonFiniteDraws = [];
let drawsWatched = false;

/**
 * Records the numeric arguments of every `drawImage()` call that has a non-finite one (installed once per page).
 * Returns the live list.
 */
export function nonFiniteDrawCalls() {
  if (!drawsWatched) {
    drawsWatched = true;
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      const numbers = args.slice(1);
      if (numbers.some((v) => typeof v === "number" && !Number.isFinite(v))) nonFiniteDraws.push(numbers);
      return drawImage.apply(this, args);
    };
  }
  return nonFiniteDraws;
}

/** Listener count on document-level targets (window, document, media query lists). */
export function documentListeners() {
  return [...live.listeners].filter(
    (e) => e.target === window || e.target === document || e.target instanceof MediaQueryList,
  ).length;
}

/** Every target currently observed by a live observer of the given type (one entry per observer and target). */
export function observed(name = "ResizeObserver") {
  return [...(live.targets.get(name)?.values() ?? [])].flatMap((set) => [...set]);
}

/** Listeners currently registered on `target` (added and not removed or aborted). */
export function listenersOn(target) {
  return [...live.listeners].filter((e) => e.target === target).length;
}

export function counts() {
  return {
    observers: Object.fromEntries(live.observers),
    targets: Object.fromEntries([...live.targets.keys()].map((name) => [name, observed(name).length])),
    documentListeners: documentListeners(),
    frames: live.frames,
    frameCallbacks: live.frameCallbacks.size,
    contexts: [...live.contexts],
  };
}

export const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export async function frames(n) {
  for (let i = 0; i < n; i++) await frame();
}

export async function waitFor(check, timeout = 5000) {
  const end = performance.now() + timeout;
  for (;;) {
    const value = check();
    if (value) return value;
    if (performance.now() > end) throw new Error(`waitFor timed out: ${check.toString()}`);
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

/** A PNG blob URL: two vertical bands (`left` and `right` colors), so mirrored layouts are detectable. */
export async function image(left, right = left, width = 400, height = 200) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = left;
  context.fillRect(0, 0, width / 2, height);
  context.fillStyle = right;
  context.fillRect(width / 2, 0, width / 2, height);
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/png" }));
}

/**
 * A 4-second WebM clip of one solid color (`red` or `blue`). The two clips in fixtures/media (about 3 KB each) were
 * recorded from a canvas with MediaRecorder in Firefox by this test suite; Chromium's headless MediaRecorder does
 * not record from a canvas here, so they are stored instead of generated per run.
 */
export function video(color) {
  return Promise.resolve(`/tests/browser/fixtures/media/${color}.webm`);
}

/** The color of a layer canvas pixel at fractional position (fx, fy), as [r, g, b, a]. */
export function layerPixel(surface, fx = 0.5, fy = 0.5) {
  const layer = surface.querySelector(":scope > canvas[data-abgin-layer]");
  if (!layer || !layer.width) return null;
  const context = layer.getContext("2d");
  return [...context.getImageData(Math.floor(layer.width * fx), Math.floor(layer.height * fy), 1, 1).data];
}

/** Which of the named reference colors a pixel is closest to by its dominant channels. */
export function dominant(pixel) {
  if (!pixel) return "none";
  const [r, g, b] = pixel;
  if (r > g + 40 && r > b + 40) return "red";
  if (b > r + 40 && b > g + 20) return "blue";
  if (g > r + 40 && g > b + 20) return "green";
  return "other";
}

/** Like `layerPixel()`, but null while the layer is hidden (an invalidated layer awaiting its redraw shows nothing). */
export function visibleLayerPixel(surface, fx = 0.5, fy = 0.5) {
  const layer = surface.querySelector(":scope > canvas[data-abgin-layer]");
  if (!layer || getComputedStyle(layer).visibility === "hidden") return null;
  return layerPixel(surface, fx, fy);
}

/**
 * Samples a surface's layer once per animation frame until `stop()` and records every frame in which the visible
 * layer showed a color listed in `forbidden`.
 */
export function watchLayer(surface, forbidden) {
  const seen = [];
  let running = true;
  const tick = () => {
    if (!running) return;
    const color = dominant(visibleLayerPixel(surface));
    if (forbidden.includes(color)) seen.push(color);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return {
    stop() {
      running = false;
      return seen;
    },
  };
}

/**
 * A backend descriptor wrapping the non-optical diagnostic backend that records, for every surface it renders,
 * the source id and version and the source region it was given. `log.renders` counts `render()` calls.
 */
export async function captureBackend() {
  const { createDiagnosticBackend } = await import("@abgin/glass/diagnostic");
  const log = { renders: 0, regions: [] };
  const descriptor = {
    name: "capture",
    supported: () => true,
    load: () =>
      Promise.resolve(() => {
        const backend = createDiagnosticBackend();
        const render = backend.render.bind(backend);
        backend.render = (surfaces) => {
          log.renders++;
          for (const s of surfaces) {
            log.regions.push({
              surface: s.element,
              sourceId: s.source.id,
              version: s.source.version,
              fill: s.fill,
              ...s.region,
            });
          }
          render(surfaces);
        };
        return backend;
      }),
  };
  return { descriptor, log };
}

/**
 * The source region expected behind `surface` when the browser draws the media's image (`naturalWidth` x
 * `naturalHeight`) at `drawn` = [x, y, width, height], relative to the media's border box (no border or padding).
 */
export function expectedRegion(media, surface, drawn, naturalWidth, naturalHeight) {
  const box = media.getBoundingClientRect();
  const s = surface.getBoundingClientRect();
  const [dx, dy, dw, dh] = drawn;
  const sx = naturalWidth / dw;
  const sy = naturalHeight / dh;
  return {
    x: (s.left - (box.left + dx)) * sx,
    y: (s.top - (box.top + dy)) * sy,
    width: s.width * sx,
    height: s.height * sy,
  };
}

/** Two regions agree within `tolerance` source pixels. */
export function sameRegion(a, b, tolerance = 0.51) {
  return Boolean(a && b) && ["x", "y", "width", "height"].every((k) => Math.abs(a[k] - b[k]) <= tolerance);
}

/** The last region a capture backend rendered for `surface`, or null. */
export function lastRegion(log, surface) {
  for (let i = log.regions.length - 1; i >= 0; i--) if (log.regions[i].surface === surface) return log.regions[i];
  return null;
}

/**
 * Animation frames until `check()` is true, or -1 after `max` frames. The first check runs after pending mutation
 * observer callbacks (one microtask), so a change made just before the call is seen by the engine first.
 */
export async function framesUntil(check, max = 120) {
  await Promise.resolve();
  for (let n = 0; n <= max; n++) {
    if (check()) return n;
    await frame();
  }
  return -1;
}

/**
 * The production WebGL 2 descriptor (`@abgin/glass/webgl`) with `options`, wrapped so tests can reach each backend
 * instance it creates (`state.backend`, `state.instances`) and the regions it rendered (`state.regions`).
 * Software renderers are allowed here (CI machines have no GPU); production keeps the hardware-only default, which
 * the isolation and fallback tests use through `webglBackend` itself.
 */
export async function webgl(options = {}) {
  const { createWebGLDescriptor } = await import("@abgin/glass/webgl");
  const base = createWebGLDescriptor({ allowSoftware: true, ...options });
  const state = { backend: null, instances: 0, regions: [] };
  const descriptor = {
    name: base.name,
    supported: base.supported,
    load: async () => {
      const factory = await base.load();
      return () => {
        const backend = factory();
        // Tests must not depend on how fast the machine is: without `backlog()` the level of `auto` surfaces never
        // changes (D-84). The adaptive tests put one back.
        backend.backlog = undefined;
        state.backend = backend;
        state.instances++;
        const render = backend.render.bind(backend);
        backend.render = (surfaces) => {
          for (const s of surfaces) {
            state.regions.push({
              surface: s.element,
              sourceId: s.source.id,
              version: s.source.version,
              fill: s.fill,
              ...s.region,
            });
          }
          render(surfaces);
        };
        return backend;
      };
    },
  };
  return { descriptor, state };
}

/** All pixels of a surface's layer as RGBA bytes, with its size, or null. */
export function layerPixels(surface) {
  const layer = surface.querySelector(":scope > canvas[data-abgin-layer]");
  if (!layer || !layer.width) return null;
  const data = layer.getContext("2d").getImageData(0, 0, layer.width, layer.height).data;
  return { width: layer.width, height: layer.height, data };
}

/** sRGB bytes of any CSS color, through a 1 x 1 canvas. */
export function rgb(css) {
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = css;
  x.fillRect(0, 0, 1, 1);
  return [...x.getImageData(0, 0, 1, 1).data];
}

/** Pixels of an image or canvas at its natural size, as RGBA bytes. */
export function sourcePixels(element) {
  const width = element.naturalWidth ?? element.videoWidth ?? element.width;
  const height = element.naturalHeight ?? element.videoHeight ?? element.height;
  const c = Object.assign(document.createElement("canvas"), { width, height });
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(element, 0, 0, width, height);
  return { width, height, data: x.getImageData(0, 0, width, height).data };
}

/** Bilinear sample of RGBA source pixels at (x, y) in source pixels, texel centers at +0.5, edges clamped. */
function bilinear(src, x, y) {
  const tx = x - 0.5;
  const ty = y - 0.5;
  const x0 = Math.floor(tx);
  const y0 = Math.floor(ty);
  const fx = tx - x0;
  const fy = ty - y0;
  const at = (ix, iy) => {
    const cx = Math.min(src.width - 1, Math.max(0, ix));
    const cy = Math.min(src.height - 1, Math.max(0, iy));
    return (cy * src.width + cx) * 4;
  };
  const a = at(x0, y0);
  const b = at(x0 + 1, y0);
  const c = at(x0, y0 + 1);
  const d = at(x0 + 1, y0 + 1);
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const top = src.data[a + k] * (1 - fx) + src.data[b + k] * fx;
    const bottom = src.data[c + k] * (1 - fx) + src.data[d + k] * fx;
    out[k] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

/**
 * Compares a layer rendered with the `backdrop` or `displacement` output against the CPU reference in
 * `glass-internal/optics` (the same signed distance, bevel profile, refraction, lens, and bound as the shader).
 * `settings`: `{ mode, dpr, radii (CSS px), optics (CSS px lengths), region, visible }`.
 * Returns per-channel errors (0 to 255), displacement errors (device px), clipping and coverage results. With
 * `settings.skipDiscontinuities`, pixels where the reference displacement itself jumps within 0.002 px (ties between two
 * edges, for example the diagonal of a sharp corner) are counted in `discontinuous` and not compared.
 */
export async function opticalError(surface, media, settings) {
  const { displacement, roundedRectField } = await import("glass-internal/optics");
  const layer = layerPixels(surface);
  const src = sourcePixels(media);
  const { mode, dpr, optics, region, visible } = settings;
  const W = layer.width;
  const H = layer.height;
  const radii = settings.radii.map((r) => r * dpr);
  const dev = {
    bevel: optics.bevel * dpr,
    thickness: optics.thickness * dpr,
    ior: optics.ior,
    maxShift: optics.maxShift * dpr,
    lens: optics.lens,
  };
  const sx = region.width / W;
  const sy = region.height / H;
  const r = {
    pixels: 0,
    meanError: 0,
    maxError: 0,
    maxDisplacement: 0,
    maxDisplacementError: 0,
    encodingStep: (2 * dev.maxShift) / 255,
    outsideNotTransparent: 0,
    insideNotOpaque: 0,
    maxEdgeAlphaError: 0,
    discontinuous: 0,
  };
  let sum = 0;
  let count = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const field = roundedRectField(px, py, W, H, radii);
      const coverage = Math.min(1, Math.max(0, 0.5 - field.d));
      const i = (y * W + x) * 4;
      const alpha = layer.data[i + 3];
      if (coverage <= 0) {
        if (alpha !== 0) r.outsideNotTransparent++;
        continue;
      }
      if (coverage < 1) {
        if (mode === "backdrop") r.maxEdgeAlphaError = Math.max(r.maxEdgeAlphaError, Math.abs(alpha - coverage * 255));
        continue;
      }
      if (alpha !== 255) {
        r.insideNotOpaque++;
        continue;
      }
      r.pixels++;
      const [dx, dy] = displacement(px, py, W, H, radii, dev);
      r.maxDisplacement = Math.max(r.maxDisplacement, Math.hypot(dx, dy));
      if (settings.skipDiscontinuities) {
        const near = [
          [0.002, 0],
          [-0.002, 0],
          [0, 0.002],
          [0, -0.002],
        ].some(([ex, ey]) => {
          const [nx, ny] = displacement(px + ex, py + ey, W, H, radii, dev);
          return Math.hypot(nx - dx, ny - dy) > r.encodingStep / 2;
        });
        if (near) {
          r.discontinuous++;
          continue;
        }
      }
      if (mode === "displacement") {
        const gx = (layer.data[i] / 255 - 0.5) * 2 * dev.maxShift;
        const gy = (layer.data[i + 1] / 255 - 0.5) * 2 * dev.maxShift;
        r.maxDisplacementError = Math.max(r.maxDisplacementError, Math.hypot(gx - dx, gy - dy));
        continue;
      }
      const ux = Math.min(visible.x + visible.width - 0.5, Math.max(visible.x + 0.5, region.x + (px + dx) * sx));
      const uy = Math.min(visible.y + visible.height - 0.5, Math.max(visible.y + 0.5, region.y + (py + dy) * sy));
      const expected = bilinear(src, ux, uy);
      for (let k = 0; k < 3; k++) {
        const e = Math.abs(layer.data[i + k] - expected[k]);
        sum += e;
        count++;
        r.maxError = Math.max(r.maxError, e);
      }
    }
  }
  r.meanError = count ? sum / count : 0;
  return r;
}

export async function manifest() {
  const response = await fetch("/packages/css/dist/surfaces.json");
  return (await response.json()).surfaces;
}

/**
 * A PNG blob URL of a `width` x `height` image painted by `paint(context)` over `background` (Phase 05 backdrops).
 */
export async function painted(width, height, paint, background = "#fff") {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  paint(context);
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/png" }));
}

/**
 * Waits until no animation runs and every surface shows a layer drawn from the current version of its source, then
 * until the backend has rendered nothing for three frames. `state` comes from `webgl()`.
 */
export async function settled(controller, state, surfaces, timeout = 6000) {
  await frames(2);
  await waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
  await waitFor(
    () =>
      surfaces.every((s) => {
        if (controller.inspect(s)?.path !== "layer" || !s.querySelector(":scope > canvas[data-abgin-layer]")?.width)
          return false;
        const last = lastRegion(state, s);
        const source = last && controller.sources().find((x) => x.id === last.sourceId);
        return source?.state === "ready" && last.version === source.version;
      }),
    timeout,
  );
  await quiet(state);
}

/** Waits until the backend of `state` has rendered nothing for three consecutive frames. */
export async function quiet(state, max = 240) {
  let still = 0;
  let last = state.backend?.renders ?? 0;
  for (let i = 0; i < max && still < 3; i++) {
    await frame();
    const now = state.backend?.renders ?? 0;
    still = now === last ? still + 1 : 0;
    last = now;
  }
}

/** Applies `change()`, then waits for the backend to render and to settle again (no transitions running). */
export async function rerender(state, change, timeout = 4000) {
  const before = state.backend?.renders ?? 0;
  change();
  await frames(2);
  await waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
  await waitFor(() => (state.backend?.renders ?? 0) > before, timeout);
  await quiet(state);
}

/**
 * Label contrast of the interior pixels of a surface's layer (beyond the rim line, which labels never touch),
 * against the surface's computed text color: minimum, pixels measured, and pixels below 4.5:1.
 */
export async function layerContrast(surface) {
  const { contrast, luminance, readOptics, readRadii, roundedRectField } = await import("glass-internal/optics");
  const layer = layerPixels(surface);
  const style = getComputedStyle(surface);
  const rect = surface.getBoundingClientRect();
  const radii = readRadii(style, rect.width, rect.height).map((v) => v * devicePixelRatio);
  const edge = readOptics(style).edgeWidth * devicePixelRatio + 2;
  const label = rgb(style.color);
  const lumLabel = luminance(label[0] / 255, label[1] / 255, label[2] / 255);
  let min = Infinity;
  let samples = 0;
  let below = 0;
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      if (-roundedRectField(x + 0.5, y + 0.5, layer.width, layer.height, radii).d <= edge) continue;
      const k = (y * layer.width + x) * 4;
      const c = contrast(luminance(layer.data[k] / 255, layer.data[k + 1] / 255, layer.data[k + 2] / 255), lumLabel);
      min = Math.min(min, c);
      samples++;
      if (c < 4.5) below++;
    }
  }
  return { min: Math.round(min * 100) / 100, samples, below };
}

/**
 * Mean and standard deviation of the relative luminance of a layer's pixels deeper than `inset` CSS px inside the
 * surface, and their count.
 */
export async function layerLuminance(surface, inset = 0) {
  const { luminance, readRadii, roundedRectField } = await import("glass-internal/optics");
  const layer = layerPixels(surface);
  const style = getComputedStyle(surface);
  const rect = surface.getBoundingClientRect();
  const radii = readRadii(style, rect.width, rect.height).map((v) => v * devicePixelRatio);
  const values = [];
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      if (-roundedRectField(x + 0.5, y + 0.5, layer.width, layer.height, radii).d <= inset * devicePixelRatio) continue;
      const k = (y * layer.width + x) * 4;
      values.push(luminance(layer.data[k] / 255, layer.data[k + 1] / 255, layer.data[k + 2] / 255));
    }
  }
  const mean = values.reduce((a, v) => a + v, 0) / values.length;
  const deviation = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  return { mean, deviation, pixels: values.length };
}

/** Mean straight RGBA bytes of a layer over a box given in fractions of its size. */
export function layerMean(surface, fx0, fy0, fx1, fy1) {
  const layer = layerPixels(surface);
  const sum = [0, 0, 0, 0];
  let n = 0;
  for (let y = Math.floor(fy0 * layer.height); y < Math.ceil(fy1 * layer.height); y++) {
    for (let x = Math.floor(fx0 * layer.width); x < Math.ceil(fx1 * layer.width); x++) {
      const k = (y * layer.width + x) * 4;
      for (let c = 0; c < 4; c++) sum[c] += layer.data[k + c];
      n++;
    }
  }
  return sum.map((v) => v / n);
}

/**
 * Phase 06: the shapes of `elements` as the engine builds them (shape.ts): each border box with its computed radii
 * and corner exponent, in the device pixels of `layer` (a layer canvas), whose top-left corner is the origin.
 */
export async function domShapes(layer, elements) {
  const { boxShape, cornerExponent, scaleShape, translateShape } = await import("glass-internal/shape");
  const { readRadii } = await import("glass-internal/optics");
  const c = layer.getBoundingClientRect();
  const sx = layer.width / c.width;
  return elements.map((el) => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const e = cornerExponent(Number.parseFloat(style.getPropertyValue("--ab-glass-corner-smoothing")));
    const rest = boxShape(e > 2 ? "squircle" : "rect", 0, 0, r.width, r.height, readRadii(style, r.width, r.height), e);
    return scaleShape(translateShape(rest, r.left - c.left, r.top - c.top), sx);
  });
}

/**
 * Phase 06: compares a layer's alpha with the coverage of the CPU reference field of `shapes` (device px, layer
 * origin) merged with `merge` (device px). Over an opaque source the layer's alpha is the coverage. Returns the
 * largest and mean errors in 8-bit levels, the pixels compared, and the opaque pixels.
 */
export async function fieldAlphaError(layer, shapes, merge) {
  const { coverage, sceneField } = await import("glass-internal/shape");
  const data = layer.getContext("2d").getImageData(0, 0, layer.width, layer.height).data;
  let max = 0;
  let sum = 0;
  let opaque = 0;
  let expectedOpaque = 0;
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const f = sceneField(x + 0.5, y + 0.5, shapes, merge);
      const expected = coverage(f) * 255;
      const alpha = data[(y * layer.width + x) * 4 + 3];
      const e = Math.abs(alpha - expected);
      max = Math.max(max, e);
      sum += e;
      if (alpha === 255) opaque++;
      if (expected >= 254.5) expectedOpaque++;
    }
  }
  return { max: Math.round(max * 100) / 100, mean: sum / (layer.width * layer.height), opaque, expectedOpaque };
}

/** Straight RGBA of a layer pixel at (x, y) in device px. */
export function layerAt(layer, x, y) {
  return [...layer.getContext("2d").getImageData(Math.floor(x), Math.floor(y), 1, 1).data];
}

/**
 * Phase 06 R01: compares a layer's alpha (over an opaque source: the coverage of its shape) with a CSS mask rendered by
 * the browser: `png` (base64) shows black shapes on white, `margin` CSS px larger than the layer on every side.
 * `samplesPerAxis` is the reference's device scale relative to the layer. Each block is averaged into one layer pixel.
 * `disagree` counts pixels on different sides of one half with a difference above 0.25 (beyond anti-aliasing
 * differences); `outside` and `missing` count pixels that are clearly wrong: at least a quarter of a pixel drawn where
 * CSS draws nothing, or left out where CSS fills. `corners` and `centerline` are the largest differences in the four
 * quarters and within one pixel of either center line.
 */
export async function maskError(layer, png, margin, samplesPerAxis = 1) {
  const img = new Image();
  img.src = `data:image/png;base64,${png}`;
  await img.decode();
  const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const mask = x.getImageData(0, 0, img.width, img.height).data;
  const W = layer.width;
  const H = layer.height;
  const m = Math.round(margin * devicePixelRatio);
  if (img.width !== (W + 2 * m) * samplesPerAxis || img.height !== (H + 2 * m) * samplesPerAxis)
    throw new Error(
      `mask ${img.width} x ${img.height} for a layer of ${W} x ${H}, margin ${m}, scale ${samplesPerAxis}`,
    );
  const data = layer.getContext("2d").getImageData(0, 0, W, H).data;
  const r = { pixels: W * H, max: 0, disagree: 0, outside: 0, missing: 0, corners: [0, 0, 0, 0], centerline: 0 };
  const white = 255 * samplesPerAxis ** 2;
  let covered = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x0 = (i + m) * samplesPerAxis;
      const y0 = (j + m) * samplesPerAxis;
      let brightness = 0;
      for (let dy = 0; dy < samplesPerAxis; dy++) {
        const row = ((y0 + dy) * img.width + x0) * 4;
        for (let dx = 0; dx < samplesPerAxis; dx++) brightness += mask[row + dx * 4];
      }
      const css = 1 - brightness / white;
      const gpu = data[(j * W + i) * 4 + 3] / 255;
      const d = Math.abs(css - gpu);
      covered += css;
      r.max = Math.max(r.max, d);
      if (css > 0.5 !== gpu > 0.5 && d > 0.25) r.disagree++;
      if (css <= 0.02 && gpu >= 0.25) r.outside++;
      if (css >= 0.98 && gpu <= 0.75) r.missing++;
      const quarter = (j < H / 2 ? 0 : 2) + (i < W / 2 ? 0 : 1);
      r.corners[quarter] = Math.max(r.corners[quarter], d);
      if (Math.abs(i + 0.5 - W / 2) <= 1.5 || Math.abs(j + 0.5 - H / 2) <= 1.5)
        r.centerline = Math.max(r.centerline, d);
    }
  }
  const round = (v) => Math.round(v * 1000) / 1000;
  return {
    ...r,
    max: round(r.max),
    corners: r.corners.map(round),
    centerline: round(r.centerline),
    covered: Math.round(covered),
  };
}

/** The computed CSS geometry of a surface, as plain property values for `cssMask`. */
export function cssGeometry(element) {
  const s = getComputedStyle(element);
  const corner = (name) => s.getPropertyValue(`corner-${name}-shape`);
  return {
    width: element.getBoundingClientRect().width,
    height: element.getBoundingClientRect().height,
    radii: [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius],
    shapes: [corner("top-left"), corner("top-right"), corner("bottom-right"), corner("bottom-left")],
  };
}
