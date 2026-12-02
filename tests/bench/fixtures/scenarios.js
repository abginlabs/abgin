// Benchmark scenarios (Phase 09). They use the public API only, so the same file runs against any version of the engine.
// Every scenario returns raw samples in milliseconds and counters; statistics are computed outside the page.

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const frames = async (n) => {
  for (let i = 0; i < n; i++) await frame();
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, timeout = 15000) {
  const end = performance.now() + timeout;
  while (performance.now() < end) {
    if (check()) return;
    await frame();
  }
  throw new Error(`timed out: ${check}`);
}

let current = null;

function paint(context, width, height, t = 0) {
  const g = context.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, `hsl(${(200 + t / 20) % 360} 60% 70%)`);
  g.addColorStop(1, `hsl(${(330 + t / 20) % 360} 60% 35%)`);
  context.fillStyle = g;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "rgb(255 255 255 / 0.5)";
  for (let i = (t / 10) % 40; i < width; i += 40) context.fillRect(i, 0, 5, height);
}

async function imageUrl(width, height) {
  const canvas = new OffscreenCanvas(width, height);
  paint(canvas.getContext("2d"), width, height);
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 }));
}

/** A short clip recorded in the page, so no binary has to be stored. */
async function videoUrl(width, height, seconds = 1.2) {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: "video/webm" });
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const stopped = new Promise((resolve) => (recorder.onstop = resolve));
  recorder.start();
  const started = performance.now();
  while (performance.now() - started < seconds * 1000) {
    paint(context, width, height, performance.now() - started);
    await frame();
  }
  recorder.stop();
  await stopped;
  return URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
}

/** Builds the stage, starts the engine, and waits until every surface is drawn. */
export async function setup({ n, source = "image", media = [1200, 640], quality = "" }) {
  await teardown();
  const style = "position: absolute; inset: 0; width: 1200px; height: 640px; object-fit: fill";
  const element =
    source === "image"
      ? `<img id="src" data-backdrop-source alt="" style="${style}">`
      : source === "video"
        ? `<video id="src" data-backdrop-source muted loop playsinline style="${style}"></video>`
        : `<canvas id="src" data-backdrop-source width="${media[0]}" height="${media[1]}" style="${style}"></canvas>`;
  document.body.innerHTML = `
    <style>
      body { margin: 0; min-height: 2400px }
      #above { height: 10px }
      #above.move { transition: height 0.6s linear; height: 130px }
      #list { position: absolute; left: 1210px; top: 0; width: 60px; font-size: 10px }
      #grid { display: flex; flex-wrap: wrap; gap: 12px; padding: 12px }
      .btn { width: 120px; height: 48px }
    </style>
    <div id="stage" style="position: relative; width: 1200px; height: 640px">${element}
      <div style="position: relative"><div id="above"></div>
        <div id="region" data-appearance="glass" data-theme="light" ${quality ? `data-quality="${quality}"` : ""}>
          <div id="grid">${Array.from({ length: n }, (_, i) => `<button type="button" class="btn">Button ${i}</button>`).join("")}</div>
        </div>
      </div>
      <ul id="list"></ul>
    </div>
    <p id="clock" style="position: absolute; left: 0; top: 660px">0</p>`;
  const src = document.getElementById("src");
  if (source === "image") {
    src.src = await imageUrl(...media);
    await src.decode();
  } else if (source === "video") {
    src.src = await videoUrl(...media);
    await new Promise((resolve) => (src.onloadeddata = resolve));
    await src.play();
  } else paint(src.getContext("2d"), ...media);
  const { startGlass } = await import("@abgin/glass");
  const { createWebGLDescriptor } = await import("@abgin/glass/webgl");
  const manifest = await (await fetch("/packages/css/dist/surfaces.json")).json();
  const base = createWebGLDescriptor({ allowSoftware: true });
  const bench = { controller: null, backend: null, src, n, source, media, started: performance.now(), ready: 0 };
  const descriptor = {
    ...base,
    load: async () => {
      const factory = await base.load();
      return () => (bench.backend = factory());
    },
  };
  bench.controller = await startGlass({ surfaces: manifest.surfaces, backend: descriptor });
  current = bench;
  await until(() => {
    const s = bench.controller.stats();
    return s.layered + s.grouped >= n;
  });
  bench.ready = performance.now() - bench.started;
  if (source === "image") await wait(400);
  return { ready: bench.ready, initMs: bench.backend.stats().initMs };
}

export async function teardown() {
  current?.controller.stop();
  current = null;
  document.body.innerHTML = "";
  await frames(2);
}

const counters = () => {
  const c = current.controller.stats();
  const b = current.backend.stats();
  return {
    passes: c.passes,
    frames: c.framesRequested,
    renders: b.renders,
    surfaces: b.surfacesRendered,
    uploads: b.uploads,
    uploadMs: b.uploadMs,
    reads: b.backdropReads,
    readMs: b.backdropReadMs,
  };
};
const delta = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, b[k] - a[k]]));

/** Runs `step` in every frame for `ms`, recording each frame's interval and the passes and renders in it. */
async function record(ms, step = () => {}) {
  const passMs = [];
  const renderMs = [];
  const interval = [];
  const before = counters();
  let previous = await frame();
  let passes = current.controller.stats().passes;
  let renders = current.backend.renders;
  const started = performance.now();
  for (let i = 0; performance.now() - started < ms; i++) {
    step(i, performance.now() - started);
    const t = await frame();
    interval.push(t - previous);
    previous = t;
    const s = current.controller.stats();
    if (s.passes !== passes) {
      passes = s.passes;
      passMs.push(s.lastPassMs);
    }
    if (current.backend.renders !== renders) {
      renders = current.backend.renders;
      renderMs.push(current.backend.stats().lastRenderMs);
    }
  }
  return { passMs, renderMs, interval, counters: delta(before, counters()) };
}

const buttons = () => [...document.querySelectorAll("#grid .btn")];

const scenarios = {
  async idle() {
    await wait(300);
    const a = counters();
    await wait(1200);
    return { counters: delta(a, counters()) };
  },
  async unrelated() {
    const clock = document.getElementById("clock").firstChild;
    const cost = [];
    const a = counters();
    for (let i = 0; i < 80; i++) {
      await frame();
      await new Promise((resolve) => setTimeout(resolve));
      document.body.getBoundingClientRect();
      const t = performance.now();
      clock.data = String(i);
      await Promise.resolve();
      await Promise.resolve();
      cost.push(performance.now() - t);
    }
    return { cost, counters: delta(a, counters()) };
  },
  /** A transition elsewhere moves every surface in every frame (Phase 08, D-81). */
  async layoutFollow() {
    const above = document.getElementById("above");
    above.classList.add("move");
    const r = await record(750);
    above.classList.remove("move");
    await wait(900);
    return r;
  },
  async layoutInsert() {
    const above = document.getElementById("above");
    const block = document.createElement("div");
    block.style.height = "40px";
    const r = await record(900, (i) => {
      if (i % 2) block.remove();
      else above.after(block);
    });
    block.remove();
    await wait(300);
    return r;
  },
  async scroll() {
    const r = await record(900, () => {
      window.scrollBy(0, 6);
    });
    window.scrollTo(0, 0);
    await wait(500);
    return r;
  },
  async move() {
    const all = buttons();
    const p = Promise.all(all.map((el) => current.controller.motion.animate(el, { x: 10, y: 6 })));
    const r = await record(600);
    await p;
    await Promise.all(all.map((el) => current.controller.motion.animate(el, { x: 0, y: 0 }, { instant: true })));
    await wait(200);
    return r;
  },
  async press() {
    const all = buttons();
    for (const el of all) current.controller.motion.press(el, true);
    const r = await record(500);
    for (const el of all) current.controller.motion.press(el, false);
    await wait(700);
    return r;
  },
  /** Full measurement and drawing of every surface. */
  async refresh() {
    const r = await record(900, (i) => {
      if (i % 3 === 0) current.controller.refresh();
    });
    await wait(200);
    return r;
  },
  async theme() {
    const region = document.getElementById("region");
    const passMs = [];
    for (let i = 0; i < 4; i++) {
      region.dataset.theme = i % 2 ? "light" : "dark";
      passMs.push(...(await record(400)).passMs);
    }
    return { passMs };
  },
  /** An application that changes its DOM all the time, next to and above the surfaces. */
  async app() {
    const list = document.getElementById("list");
    const above = document.getElementById("above");
    const clock = document.getElementById("clock").firstChild;
    const r = await record(1200, (i) => {
      clock.data = String(i);
      const item = document.createElement("li");
      item.textContent = `Row ${i}`;
      list.append(item);
      if (list.children.length > 12) list.firstElementChild.remove();
      if (i % 15 === 0) above.style.height = `${10 + ((i / 15) % 4) * 12}px`;
    });
    above.style.height = "";
    list.textContent = "";
    await wait(400);
    return r;
  },
  /** Video plays by itself; a canvas is redrawn and invalidated in every frame. */
  async continuous() {
    if (current.source !== "canvas") return record(1200);
    const context = current.src.getContext("2d");
    return record(1200, (i, t) => {
      paint(context, ...current.media, t);
      current.controller.invalidateSource(current.src);
    });
  },
};

export async function run(name) {
  return scenarios[name]();
}

/** For the report of a browser that stalled. */
export function diagnose() {
  return {
    visibility: document.visibilityState,
    controller: current?.controller?.stats() ?? null,
    motion: current?.controller?.motion.stats() ?? null,
    renders: current?.backend?.renders ?? null,
  };
}

export function resources() {
  const b = current.backend.stats();
  const c = current.controller.stats();
  return {
    contexts: b.contexts,
    textures: b.textures,
    textureBytes: b.textureBytes,
    canvas: b.canvas,
    uploads: b.uploads,
    uploadMs: b.uploadMs,
    readMs: b.backdropReadMs,
    initMs: b.initMs,
    layers: c.layers,
    resources: c.backend.resources,
    renderer: b.renderer,
    qualities: [...new Set(buttons().map((button) => current.controller.inspect(button)?.quality))],
    levelChanges: c.adaptive?.changes ?? 0,
  };
}

export async function stopped() {
  const { controller } = current;
  controller.stop();
  current = null;
  await wait(100);
  return controller.stats().backend.resources;
}
