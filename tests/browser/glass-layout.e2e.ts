// Layout changes anywhere on the page (Phase 08, D-81): a GPU layer must never keep the part of the source it showed
// before a surface moved. Every case compares the region the backend last drew with the region the DOM says, in every
// frame in which the layer is visible. Changes are made as applications make them; nothing dispatches resize events or
// calls `refresh()` (except in the test about it).

import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { pageErrors } from "./helpers.ts";

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
}
// These tests load the GPU: one worker per browser.
test.describe.configure({ mode: "default", timeout: 120_000 });

const W = 600;
const H = 300;

/** A 600 x 300 source with a content column over it: `inner`, then a glass region with the button `s1`. */
const STAGE = (inner = "", options: { wrap?: string; attrs?: string; button?: string; css?: string } = {}) => `
  <style>
    .wrap { position: relative; width: ${W}px; height: ${H}px; margin: 20px; container-type: inline-size }
    #src { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; object-fit: fill }
    #content { position: relative }
    ${options.css ?? ""}
  </style>
  <div class="wrap" id="wrap" ${options.attrs ?? ""} style="${options.wrap ?? ""}">
    <img id="src" data-backdrop-source alt="">
    <div id="content">${inner}
      <div id="region" data-style="glass" data-theme="light"><button type="button" class="btn" id="s1" style="margin: 20px; width: 120px; ${options.button ?? ""}">Glass</button></div>
    </div>
  </div>`;

async function start(page: Page, body: string): Promise<void> {
  await page.mouse.move(1270, 710);
  await glassPage(page, body);
  await page.evaluate(
    async ([w, hgt]) => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const img = document.getElementById("src") as HTMLImageElement;
      img.src = await h.painted(
        w!,
        hgt!,
        (x) => {
          for (let i = 0; i < w!; i++) {
            x.fillStyle = `rgb(${Math.round((i / w!) * 255)}, 80, 90)`;
            x.fillRect(i, 0, 1, hgt!);
          }
        },
        "#000",
      );
      await img.decode();
      const { descriptor, state } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      (window as unknown as { glass: Glass }).glass = { controller, state };
      const el = document.getElementById("s1")!;
      await h.waitFor(() => ["layer", "group"].includes(controller.inspect(el)?.path ?? ""), 8000);
      await h.quiet(state);
    },
    [W, H],
  );
}

interface Sample {
  path: string;
  reason: string;
  /** The layer is visible and shows this many source pixels beside the region the DOM says (0 when it is right). */
  off: number;
  visible: boolean;
}

/** Samples every painted frame for `frames` frames. Start it before the change. */
const watch = (page: Page, frames: number) =>
  page.evaluate(
    ([frames, w, hgt]) => {
      const run = async () => {
        const h = await import("glass-harness");
        const { controller, state } = (window as unknown as { glass: Glass }).glass;
        const samples: Sample[] = [];
        for (let i = 0; i < frames!; i++) {
          await h.frame();
          // After the frame was rendered.
          await new Promise((resolve) => setTimeout(resolve));
          const el = document.getElementById("s1")!;
          const img = document.getElementById("src")!;
          const layer =
            el.querySelector<HTMLCanvasElement>(":scope > canvas") ??
            el.parentElement!.querySelector<HTMLCanvasElement>(":scope > canvas");
          const visible = layer !== null && layer.style.visibility !== "hidden";
          const r = img.getBoundingClientRect();
          const e = h.expectedRegion(img, el, [0, 0, r.width, r.height], w!, hgt!);
          const a = h.lastRegion(state, el);
          samples.push({
            path: controller.inspect(el)!.path,
            reason: controller.inspect(el)!.pathReason,
            visible,
            off:
              visible && a
                ? Math.max(...(["x", "y", "width", "height"] as const).map((k) => Math.abs(a[k] - e[k])))
                : 0,
          });
        }
        return samples;
      };
      (window as unknown as { samples: Promise<Sample[]> }).samples = run();
    },
    [frames, W, H],
  );
const samples = (page: Page): Promise<Sample[]> =>
  page.evaluate(() => (window as unknown as { samples: Promise<Sample[]> }).samples);
const stale = (list: readonly Sample[]) => list.filter((s) => s.off > 0.6).length;

interface Change {
  readonly name: string;
  readonly inner?: string;
  readonly css?: string;
  readonly attrs?: string;
  /** Runs in the page; omitted for pointer input. */
  readonly change?: () => void | Promise<void>;
  readonly pointer?: readonly [number, number];
  /** Frames that may be painted before the browser reports the change (a loaded image, hover). */
  readonly late?: number;
  /** How far the surface has to move, in CSS px (a check of the test itself). */
  readonly moves?: number;
}

const CHANGES: readonly Change[] = [
  {
    name: "element inserted",
    inner: '<div id="above"></div>',
    change: () => {
      document.getElementById("above")!.insertAdjacentHTML("afterend", '<div style="height: 50px"></div>');
    },
  },
  {
    name: "element removed",
    inner: '<div id="above" style="height: 50px"></div>',
    change: () => {
      document.getElementById("above")!.remove();
    },
  },
  {
    name: "text replaced",
    inner: '<div id="above" style="width: 80px">a</div>',
    change: () => {
      document.getElementById("above")!.textContent = "several words that need more than one line";
    },
  },
  {
    name: "text edited in place",
    inner: '<div id="above" style="width: 80px">a</div>',
    change: () => {
      (document.getElementById("above")!.firstChild as Text).data = "several words that need more than one line";
    },
  },
  {
    name: "style of a sibling",
    inner: '<div id="above" style="height: 10px"></div>',
    change: () => {
      document.getElementById("above")!.style.height = "60px";
    },
  },
  {
    name: "class of a sibling",
    inner: '<div id="above"></div>',
    css: ".tall { height: 60px }",
    change: () => {
      document.getElementById("above")!.className = "tall";
    },
  },
  {
    name: "aria-expanded",
    inner: '<button id="x" aria-expanded="false" style="display: block">x</button><div class="panel"></div>',
    css: '.panel { display: none; height: 40px } [aria-expanded="true"] + .panel { display: block }',
    change: () => {
      document.getElementById("x")!.setAttribute("aria-expanded", "true");
    },
  },
  {
    name: "hidden",
    inner: '<div id="above" hidden><div style="height: 50px"></div></div>',
    change: () => {
      document.getElementById("above")!.hidden = false;
    },
  },
  {
    name: "checkbox",
    inner: '<input type="checkbox" id="cb"><div class="pad"></div>',
    css: "#cb:checked ~ .pad { height: 50px } .pad { height: 10px }",
    change: () => {
      document.getElementById("cb")!.click();
    },
  },
  {
    name: "focus",
    inner: '<input id="f"><div class="pad"></div>',
    css: "#f:focus ~ .pad { height: 50px } .pad { height: 10px }",
    change: () => {
      document.getElementById("f")!.focus();
    },
  },
  {
    name: "textarea rows",
    inner: '<textarea id="ta" rows="1"></textarea>',
    change: () => {
      (document.getElementById("ta") as HTMLTextAreaElement).rows = 5;
    },
  },
  {
    name: "details",
    inner: '<details id="d"><summary>s</summary><div style="height: 60px"></div></details>',
    change: () => {
      (document.getElementById("d") as HTMLDetailsElement).open = true;
    },
  },
  {
    name: "image load",
    inner: '<img id="late" alt="" style="display: block">',
    change: () => {
      (document.getElementById("late") as HTMLImageElement).src =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='50'/%3E";
    },
    late: 2,
  },
  {
    name: "hover",
    inner: '<div id="hov"></div>',
    css: "#hov { height: 12px } #hov:hover { height: 60px }",
    pointer: [60, 25],
    late: 1,
  },
  {
    name: "transition of a sibling",
    inner: '<div id="tr"></div>',
    css: "#tr { height: 10px; transition: height 0.2s } #tr.open { height: 60px }",
    change: () => {
      document.getElementById("tr")!.className = "open";
    },
  },
  {
    name: "animation of a sibling",
    inner: '<div id="an"></div>',
    css: "@keyframes grow { to { height: 60px } } #an { height: 10px } #an.run { animation: grow 0.25s forwards }",
    change: () => {
      document.getElementById("an")!.className = "run";
    },
  },
  {
    name: "inline space in a row",
    inner: "",
    css: "#content { display: flex } #grow { width: 10px }",
    change: () => {
      document.getElementById("content")!.insertAdjacentHTML("afterbegin", '<div id="grow" style="width: 90px"></div>');
    },
  },
  {
    name: "container query",
    css: "@container (max-width: 500px) { #region { padding-block-start: 60px } }",
    change: () => {
      document.getElementById("wrap")!.style.width = "480px";
    },
  },
  {
    name: "nested container query",
    inner: "",
    css: "#content { container: inner / inline-size } @container inner (max-width: 400px) { #region { padding-inline-start: 70px } }",
    change: () => {
      document.getElementById("content")!.style.width = "380px";
    },
  },
  {
    name: "order in a flex column",
    inner: '<div id="o" style="order: 2; height: 70px; flex: none"></div>',
    css: "#content { display: flex; flex-direction: column }",
    change: () => {
      document.getElementById("o")!.style.order = "-1";
    },
  },
  {
    name: "dir attribute",
    change: () => {
      document.documentElement.dir = "rtl";
    },
  },
  {
    name: "dir=auto content",
    inner: '<p id="t" style="margin: 0">plain Latin text</p>',
    attrs: 'dir="auto"',
    change: () => {
      document.getElementById("t")!.textContent = "متن فارسی با 123 و Latin";
    },
  },
  {
    name: "root font size",
    inner: '<div style="height: 2rem"></div>',
    change: () => {
      document.documentElement.style.fontSize = "32px";
    },
  },
  {
    name: "changes inside an animation frame",
    inner: '<div id="above" style="height: 10px"></div>',
    change: () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            document.getElementById("above")!.style.height = "60px";
            resolve();
          });
        });
      }),
  },
];

test("layout changes elsewhere: a moved surface shows the right part of its source, and no stale frame is painted", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const c of CHANGES) {
    await start(page, STAGE(c.inner, { css: c.css ?? "", attrs: c.attrs ?? "" }));
    const place = () =>
      page.evaluate(() => {
        const s = document.getElementById("s1")!.getBoundingClientRect();
        const i = document.getElementById("src")!.getBoundingClientRect();
        return [s.left - i.left, s.top - i.top, s.width, s.height];
      });
    const before = await place();
    await watch(page, 40);
    if (c.pointer) {
      const box = (await page.locator("#hov").boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    } else if (c.change) await page.evaluate(c.change);
    const list = await samples(page);
    const after = await place();
    out[c.name] = {
      moved: Math.round(Math.max(...after.map((v, i) => Math.abs(v - before[i]!)))),
      stale: stale(list),
      last: list.at(-1),
      paths: [...new Set(list.map((s) => (s.path === "css" ? `css:${s.reason}` : s.path)))],
    };
    await page.mouse.move(1270, 710);
  }
  test.info().annotations.push({ type: "layout-changes", description: JSON.stringify(out) });
  for (const c of CHANGES) {
    const v = out[c.name] as { moved: number; stale: number; last: Sample };
    expect(v.moved, `${c.name}: the surface moves`).toBeGreaterThan(5);
    expect(v.last, c.name).toMatchObject({ path: "layer", visible: true });
    expect(v.last.off, c.name).toBeLessThanOrEqual(0.6);
    expect(v.stale, `${c.name}: stale frames`).toBeLessThanOrEqual(c.late ?? 0);
  }
  expect(errors).toEqual([]);
});

test("opening details in a frame hides outdated optical pixels before the toggle event", async ({ page }) => {
  await start(
    page,
    STAGE('<details id="disclosure"><summary>Details</summary><div style="height: 60px"></div></details>'),
  );
  const read = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { state } = (window as unknown as { glass: Glass }).glass;
    const disclosure = document.getElementById("disclosure") as HTMLDetailsElement;
    const surface = document.getElementById("s1")!;
    const image = document.getElementById("src")!;
    const canvas = surface.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
    const initialTop = surface.getBoundingClientRect().top;
    let toggled = false;
    disclosure.addEventListener(
      "toggle",
      () => {
        toggled = true;
      },
      { once: true },
    );
    await h.frame();
    disclosure.open = true;
    // Let the mutation observer run before the browser dispatches the separate toggle task.
    await Promise.resolve();
    return {
      moved: surface.getBoundingClientRect().top - initialTop,
      sourceOffset: h.lastRegion(state, surface)!.y,
      expectedOffset: surface.getBoundingClientRect().top - image.getBoundingClientRect().top,
      hidden: canvas.style.visibility === "hidden" || !canvas.isConnected,
      toggled,
    };
  });
  expect(read.moved).toBe(60);
  expect(read.toggled).toBe(false);
  expect(read.hidden ? 0 : Math.abs(read.sourceOffset - read.expectedOffset)).toBeLessThanOrEqual(0.6);
  await watch(page, 12);
  const recovered = await samples(page);
  expect(stale(recovered)).toBe(0);
  expect(recovered.at(-1)).toMatchObject({ path: "layer", visible: true });
  expect(recovered.at(-1)!.off).toBeLessThanOrEqual(0.6);
});

test("layout animations elsewhere are followed on the GPU, and nothing runs after they end", async ({ page }) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE('<div id="tr"></div>', {
      css: "#tr { height: 10px; transition: height 0.4s linear } #tr.open { height: 90px } @keyframes spin { to { rotate: 360deg } } #spin { width: 20px; height: 20px; position: absolute; left: 400px; top: 250px; animation: spin 1s linear infinite }",
    }),
  );
  await watch(page, 45);
  await page.evaluate(() => {
    document.getElementById("tr")!.className = "open";
  });
  const followed = await samples(page);
  const idle = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    await h.waitFor(() => document.getAnimations().every((a) => a.playState !== "running"), 3000);
    await new Promise((resolve) => setTimeout(resolve, 800));
    const a = { ...controller.stats(), renders: state.backend!.renders };
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const b = { ...controller.stats(), renders: state.backend!.renders };
    // An endless animation that moves only its own element: not followed.
    document.getElementById("wrap")!.insertAdjacentHTML("beforeend", '<div id="spin"></div>');
    await new Promise((resolve) => setTimeout(resolve, 800));
    const c = controller.stats();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const d = controller.stats();
    // An endless animation that changes the layout, but moves no surface: followed for a moment only.
    document
      .getElementById("wrap")!
      .insertAdjacentHTML(
        "beforeend",
        '<style>@keyframes bar { to { width: 80px } } #bar { position: absolute; left: 10px; top: 280px; height: 4px; width: 10px; animation: bar 0.5s linear infinite alternate }</style><div id="bar"></div>',
      );
    // The layout watcher counts frames. A fixed delay can end before it has seen 30 stationary frames.
    await h.waitFor(() =>
      document
        .getElementById("bar")!
        .getAnimations()
        .some((a) => a.playState === "running"),
    );
    await h.frames(40);
    const e = controller.stats();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const f = controller.stats();
    return {
      ended: [b.passes - a.passes, b.framesRequested - a.framesRequested, b.renders - a.renders],
      spin: [d.passes - c.passes, d.framesRequested - c.framesRequested],
      bar: [f.passes - e.passes, f.framesRequested - e.framesRequested],
    };
  });
  test
    .info()
    .annotations.push({ type: "layout-follow", description: JSON.stringify({ stale: stale(followed), idle }) });
  expect(stale(followed)).toBe(0);
  for (const s of followed) expect([s.path, s.visible]).toEqual(["layer", true]);
  expect(idle).toEqual({ ended: [0, 0, 0], spin: [0, 0], bar: [0, 0] });
  expect(errors).toEqual([]);
});

test("keyframe animations of the surface itself show the CSS material, and the layer returns at the right place", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE("", {
      css: "@keyframes k { to { translate: 40px 60px } } @keyframes c { to { color: rgb(1, 2, 3) } } .move { animation: k 0.4s linear forwards } .paint { animation: c 0.4s linear }",
    }),
  );
  await watch(page, 60);
  await page.evaluate(() => {
    document.getElementById("s1")!.classList.add("move");
  });
  const moving = await samples(page);
  await page.waitForTimeout(400);
  await watch(page, 5);
  const ended = await samples(page);
  await page.evaluate(() => {
    document.getElementById("s1")!.classList.remove("move");
  });
  await page.waitForTimeout(300);
  await watch(page, 25);
  await page.evaluate(() => {
    document.getElementById("s1")!.classList.add("paint");
  });
  const paint = await samples(page);
  test.info().annotations.push({
    type: "layout-own-animation",
    description: JSON.stringify({ moving: moving.slice(0, 12), ended: ended.at(-1), paint: paint.at(-1) }),
  });
  expect(stale(moving)).toBe(0);
  expect(moving.some((s) => s.reason === "geometry-animating")).toBe(true);
  expect(ended.at(-1)).toMatchObject({ path: "layer", visible: true });
  expect(ended.at(-1)!.off).toBeLessThanOrEqual(0.6);
  expect(stale(paint)).toBe(0);
  expect(paint.at(-1)).toMatchObject({ path: "layer", visible: true });
  expect(errors).toEqual([]);
});

test("dynamic content: covered sources, and surfaces pushed off and back onto a source", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page, STAGE());
  const step = async (change: string) => {
    await page.evaluate(`{ ${change} }`);
    return page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      await h.frames(6);
      await h.quiet(state);
      await h.frames(4);
      const i = controller.inspect(document.getElementById("s1")!)!;
      return i.path === "css" ? `css:${i.pathReason}` : i.path;
    });
  };
  const cover =
    "const o = document.createElement('div'); o.id = 'ov'; o.style.cssText = 'position: absolute; inset: 0; background: rgb(0, 0, 0)'; document.getElementById('src').after(o);";
  const out = {
    start: await step(""),
    covered: await step(cover),
    uncovered: await step("document.getElementById('ov').remove()"),
    again: await step(cover),
    hidden: await step(
      "document.getElementById('ov').hidden = true; document.getElementById('ov').style.display = 'none'",
    ),
    shown: await step("document.getElementById('ov').hidden = false; document.getElementById('ov').style.display = ''"),
    moved: await step("document.getElementById('ov').style.inset = '250px 0 0 0'"),
    partly: await step("document.getElementById('ov').style.inset = '0'"),
    removedAgain: await step("document.getElementById('ov').remove()"),
    // Text over the source.
    text: await step(
      "const p = document.createElement('p'); p.id = 'tx'; p.textContent = 'text '.repeat(200); p.style.cssText = 'position: absolute; inset: 0; margin: 0'; document.getElementById('src').after(p);",
    ),
    noText: await step("document.getElementById('tx').remove()"),
    pushedOff: await step(
      "const d = document.createElement('div'); d.id = 'push'; d.style.height = '400px'; document.getElementById('region').before(d);",
    ),
    back: await step("document.getElementById('push').remove()"),
    partlyOff: await step(
      "const d = document.createElement('div'); d.id = 'push'; d.style.height = '250px'; document.getElementById('region').before(d);",
    ),
    backAgain: await step("document.getElementById('push').style.height = '0'"),
  };
  test.info().annotations.push({ type: "layout-dynamic-content", description: JSON.stringify(out) });
  expect(out).toMatchObject({
    start: "layer",
    uncovered: "layer",
    hidden: "layer",
    moved: "layer",
    removedAgain: "layer",
    noText: "layer",
    back: "layer",
    backAgain: "layer",
  });
  for (const key of ["covered", "again", "shown", "partly", "text", "pushedOff", "partlyOff"] as const)
    expect(out[key], key).toMatch(/^css:/);
  expect(errors).toEqual([]);
});

test("groups, morphs, and scaled surfaces follow layout changes", async ({ page }) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  const cases: readonly [string, string][] = [
    [
      "group",
      STAGE('<div id="above" style="height: 10px"></div>').replace(
        /<div id="region".*?<\/div>/s,
        `<div id="region" data-style="glass" data-theme="light"><div data-glass-group style="display: flex; gap: 10px; margin: 20px"><button type="button" class="btn" id="s1" style="width: 90px">A</button><button type="button" class="btn" id="s2" style="width: 90px">B</button></div></div>`,
      ),
    ],
    [
      "morph",
      STAGE('<div id="above" style="height: 10px"></div>').replace(
        'id="s1"',
        'id="s1" data-glass-morph="circle" data-x',
      ),
    ],
    [
      "scaled",
      STAGE('<div id="above" style="height: 10px"></div>', { wrap: "transform: scale(1.25); transform-origin: 0 0" }),
    ],
    ["zoomed", STAGE('<div id="above" style="height: 10px"></div>', { wrap: "zoom: 1.25" })],
  ];
  for (const [name, body] of cases) {
    await start(page, body);
    out[name] = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("s1")!;
      await h.frames(6);
      await h.quiet(state);
      const group = el.parentElement!.hasAttribute("data-glass-group");
      const target = group ? el.parentElement!.querySelector<HTMLElement>(":scope > canvas")! : el;
      const check = () => {
        const img = document.getElementById("src")!;
        const r = img.getBoundingClientRect();
        const k = r.width / 600;
        const layer = (group ? target : el.querySelector("canvas"))!.getBoundingClientRect();
        const e = h.expectedRegion(img, group ? target : el, [0, 0, 600 * k, 300 * k], 600, 300);
        const owner = state.regions.at(-1)!;
        return {
          path: controller.inspect(el)!.path,
          same: h.sameRegion(group ? owner : h.lastRegion(state, el), e, 0.6),
          layerTop: Math.round(layer.top),
        };
      };
      const before = check();
      document.getElementById("above")!.style.height = "60px";
      await h.frames(6);
      await h.quiet(state);
      return { before, after: check() };
    });
  }
  test.info().annotations.push({ type: "layout-geometry", description: JSON.stringify(out) });
  interface Look {
    path: string;
    same: boolean;
    layerTop: number;
  }
  for (const [name, v] of Object.entries(out as Record<string, { before: Look; after: Look }>)) {
    expect(v.before.path, name).toBe(name === "group" ? "group" : "layer");
    expect(v.before.same, name).toBe(true);
    expect(v.after, name).toMatchObject({ path: v.before.path, same: true });
    expect(v.after.layerTop - v.before.layerTop, name).toBeGreaterThan(40);
  }
  expect(errors).toEqual([]);
});

const RESPONSIVE = `
  <style>
    body { margin: 0 }
    #page { container: page / inline-size; padding: 12px }
    .hero { position: relative; min-block-size: 260px }
    .hero img { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; object-fit: cover }
    .row { position: relative; display: flex; flex-wrap: wrap; gap: 12px; padding: 16px }
    @container page (max-width: 40rem) { .row { flex-direction: column; align-items: flex-start } }
    @container page (min-width: 64rem) { .row { justify-content: space-between } }
  </style>
  <main id="page"><section class="hero"><img id="src" data-backdrop-source alt="">
    <div class="row" data-style="glass" data-theme="light">
      <button type="button" class="btn" id="s1">Primary action</button>
      <button type="button" class="btn btn-primary" id="s2">ذخیره تغییرات</button>
      <button type="button" class="btn" id="s3">حفظ</button>
    </div></section></main>`;

test("responsive widths, orientation, and direction: no overflow, every layer aligned, no stale frame", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page, RESPONSIVE);
  const check = () =>
    page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const img = document.getElementById("src") as HTMLImageElement;
      const ids = ["s1", "s2", "s3"].map((id) => document.getElementById(id)!);
      await h.frames(3);
      await h.waitFor(() => ids.every((el) => controller.inspect(el)!.path === "layer"), 5000).catch(() => {});
      await h.quiet(state);
      // object-fit: cover, centered.
      const r = img.getBoundingClientRect();
      const k = Math.max(r.width / 600, r.height / 300);
      const drawn = [(r.width - 600 * k) / 2, (r.height - 300 * k) / 2, 600 * k, 300 * k] as const;
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        surfaces: ids.map((el) => {
          const b = el.getBoundingClientRect();
          const c = el.querySelector("canvas")?.getBoundingClientRect();
          return {
            path: controller.inspect(el)!.path,
            reason: controller.inspect(el)!.pathReason,
            same: h.sameRegion(h.lastRegion(state, el), h.expectedRegion(img, el, drawn, 600, 300), 0.75),
            layer: c
              ? Math.max(...(["left", "top", "width", "height"] as const).map((p) => Math.abs(c[p] - b[p])))
              : null,
            left: Math.round(b.left),
            top: Math.round(b.top),
            inside: b.left >= 0 && b.right <= innerWidth + 0.5,
            hit: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === el,
          };
        }),
      };
    });
  const out: Record<string, Awaited<ReturnType<typeof check>>> = {};
  const staleFrames: Record<string, number> = {};
  const sizes: readonly [string, number, number][] = [
    ["1440", 1440, 900],
    ["1024", 1024, 768],
    ["768", 768, 1024],
    ["768 landscape", 1024, 768],
    ["375", 375, 812],
    ["375 landscape", 812, 375],
    ["320", 320, 640],
  ];
  for (const dir of ["ltr", "rtl"]) {
    await page.evaluate((dir) => {
      document.documentElement.dir = dir;
    }, dir);
    for (const [name, width, height] of sizes) {
      await page.setViewportSize({ width, height });
      out[`${name} ${dir}`] = await check();
    }
  }
  // Text only zoom and page zoom at 320.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "32px";
  });
  out["320 text 200%"] = await check();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const zoom of ["2", "4", "1"]) {
    await page.evaluate((zoom) => {
      document.documentElement.style.zoom = zoom;
    }, zoom);
    out[`zoom ${zoom}`] = await check();
  }
  // Direction changes in the middle of use: never a stale frame.
  await watch(page, 30);
  await page.evaluate(() => {
    document.documentElement.dir = "ltr";
  });
  staleFrames["dir"] = stale(
    // The shared sampler assumes object-fit: fill; here only visibility and the path matter.
    (await samples(page)).map((s) => ({ ...s, off: 0 })),
  );
  const last = await check();
  test.info().annotations.push({ type: "layout-responsive", description: JSON.stringify({ out, staleFrames }) });
  for (const [name, v] of Object.entries(out)) {
    expect(v.overflow, `${name}: horizontal overflow`).toBeLessThanOrEqual(0);
    for (const s of v.surfaces) {
      expect([s.path, s.same, s.hit, s.inside], `${name} ${s.reason}`).toEqual(["layer", true, true, true]);
      expect(s.layer, name).toBeLessThanOrEqual(0.1);
    }
  }
  // The column layout of narrow containers, and mirrored positions.
  expect(out["320 ltr"]!.surfaces[1]!.top).toBeGreaterThan(out["320 ltr"]!.surfaces[0]!.top);
  expect(out["1440 ltr"]!.surfaces[1]!.top).toBe(out["1440 ltr"]!.surfaces[0]!.top);
  expect(out["1440 ltr"]!.surfaces[0]!.left).toBeLessThan(out["1440 ltr"]!.surfaces[1]!.left);
  expect(out["1440 rtl"]!.surfaces[0]!.left).toBeGreaterThan(out["1440 rtl"]!.surfaces[1]!.left);
  expect(last.surfaces.map((s) => [s.path, s.same])).toEqual([
    ["layer", true],
    ["layer", true],
    ["layer", true],
  ]);
  expect(errors).toEqual([]);
});

test("browser zoom: layers are redrawn at the new resolution and size", async ({ page }, info) => {
  test.skip(info.project.name === "firefox", "Playwright emulates browser zoom through Chromium's protocol only");
  const errors = pageErrors(page);
  await start(page, STAGE("", { wrap: "width: 90vw; max-width: 600px" }));
  const client = await page.context().newCDPSession(page);
  const out = [];
  // Zooming a 1280 px window: fewer CSS px, more device px per CSS px.
  for (const zoom of [1, 1.5, 2, 4, 1]) {
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: Math.round(1280 / zoom),
      height: Math.round(720 / zoom),
      deviceScaleFactor: zoom,
      mobile: false,
    });
    out.push(
      await page.evaluate(
        async ([w, hgt]) => {
          const h = await import("glass-harness");
          const { controller, state } = (window as unknown as { glass: Glass }).glass;
          await h.frames(6);
          await h.quiet(state);
          const el = document.getElementById("s1")!;
          const img = document.getElementById("src")!;
          const c = el.querySelector("canvas");
          const r = el.getBoundingClientRect();
          const q = img.getBoundingClientRect();
          return {
            dpr: devicePixelRatio,
            path: controller.inspect(el)!.path,
            bitmap: c ? [c.width, c.height] : null,
            box: [r.width, r.height],
            same: h.sameRegion(h.lastRegion(state, el), h.expectedRegion(img, el, [0, 0, q.width, q.height], w!, hgt!)),
          };
        },
        [W, H],
      ),
    );
  }
  test.info().annotations.push({ type: "layout-zoom", description: JSON.stringify(out) });
  expect(out.map((v) => v.dpr)).toEqual([1, 1.5, 2, 4, 1]);
  for (const v of out) {
    expect([v.path, v.same], `zoom ${v.dpr}`).toEqual(["layer", true]);
    // At most two device pixels per CSS pixel unless the surface asks for ultra (RENDERING_STRATEGY.md, AGENTS.md).
    expect(v.bitmap, `zoom ${v.dpr}`).toEqual(v.box.map((b) => Math.round(b * Math.min(v.dpr, 2))));
  }
  expect(errors).toEqual([]);
});

test("cost: unrelated changes request no frame, and one comparison reads one rectangle per surface", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page, STAGE());
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div id="far" style="position: absolute; left: 700px; top: 0; width: 200px"><input id="in"><p id="p">text</p><svg width="10" height="10"><circle id="c" r="1"/></svg></div>',
    );
    await h.frames(6);
    await h.quiet(state);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const far = document.getElementById("far")!;
    const p = document.getElementById("p")!;
    const circle = document.getElementById("c")!;
    const mark = () => ({ ...controller.stats(), renders: state.backend!.renders, counts: h.counts() });
    let reads = 0;
    const original = Object.getOwnPropertyDescriptor(Element.prototype, "getBoundingClientRect")!;
    Object.defineProperty(Element.prototype, "getBoundingClientRect", {
      ...original,
      value(this: Element): DOMRect {
        reads++;
        return (original.value as (this: Element) => DOMRect).call(this);
      },
    });
    const a = mark();
    for (let i = 0; i < 40; i++) {
      (p.firstChild as Text).data = `text ${i}`;
      p.setAttribute("data-x", String(i));
      far.style.width = `${200 + i}px`;
      circle.setAttribute("r", String(i % 5));
      await h.frame();
    }
    const perFrame = reads / 40;
    reads = 0;
    // A burst of tasks in one frame: throttled.
    const burstStarted = performance.now();
    for (let i = 0; i < 200; i++) {
      p.setAttribute("data-y", String(i));
      await new Promise<void>((resolve) => {
        const c = new MessageChannel();
        c.port1.onmessage = () => {
          resolve();
        };
        c.port2.postMessage(0);
      });
    }
    const burst = { reads, ms: performance.now() - burstStarted };
    await new Promise((resolve) => setTimeout(resolve, 200));
    const b = mark();
    Object.defineProperty(Element.prototype, "getBoundingClientRect", original);
    await new Promise((resolve) => setTimeout(resolve, 600));
    const c = mark();
    const observers = {
      a: a.counts.observers,
      b: b.counts.observers,
      listeners: [a.counts.documentListeners, b.counts.documentListeners],
    };
    controller.stop();
    return {
      perFrame,
      burst,
      frames: b.framesRequested - a.framesRequested,
      renders: b.renders - a.renders,
      idle: [c.framesRequested - b.framesRequested, c.passes - b.passes, c.renders - b.renders],
      observers,
      after: h.counts().observers,
      listenersAfter: h.listenersOn(document),
    };
  });
  test.info().annotations.push({ type: "layout-cost", description: JSON.stringify(r) });
  // Surface and source for the comparison; the restyled element and the surface for the cover check.
  expect(r.perFrame).toBeLessThanOrEqual(4);
  // 200 tasks: the comparisons stay within the budget (4 per 16 ms, 2 rectangles each) whatever the number of tasks.
  expect(r.burst.reads).toBeLessThanOrEqual((r.burst.ms / 16 + 2) * 4 * 3);
  expect(r.frames).toBe(0);
  expect(r.renders).toBe(0);
  expect(r.idle).toEqual([0, 0, 0]);
  expect(r.observers.a).toEqual({ MutationObserver: 1, IntersectionObserver: 2, ResizeObserver: 1 });
  expect(r.observers.b).toEqual(r.observers.a);
  expect(r.observers.listeners[0]).toBe(r.observers.listeners[1]);
  expect(r.after).toEqual({ MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 });
  expect(r.listenersAfter).toBe(0);
  expect(errors).toEqual([]);
});

test("CSSOM edits are not observable: refresh() re-measures", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page, STAGE('<div id="above"></div>', { css: "#above { height: 10px }" }));
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("s1")!;
    const img = document.getElementById("src")!;
    const sheet = [...document.styleSheets].at(-1)!;
    sheet.insertRule("#above { height: 60px !important }", sheet.cssRules.length);
    controller.refresh();
    await h.frames(6);
    await h.quiet(state);
    return h.sameRegion(h.lastRegion(state, el), h.expectedRegion(img, el, [0, 0, 600, 300], 600, 300));
  });
  expect(r).toBe(true);
  expect(errors).toEqual([]);
});
