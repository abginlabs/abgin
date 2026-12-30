// Phase 07 motion in real browsers (D-79): press, hover, focus, drag, animated morph, merge, and scale, through the real
// input events, the layer's pixels (against the CPU reference of the deformed shape), and the DOM. Also: no stuck states,
// native activation, reduced motion, isolation from the standard and lite designs, direction, context loss, removal,
// and no frames, uploads, contexts, or listeners beyond what the motion needs.

import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";

test.describe.configure({ mode: "default", timeout: 60000 });

function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  return errors;
}

const STAGE = (inner: string, attrs = "", region = "") => `
  <div id="stage" ${attrs} style="position: relative; width: 800px; height: 420px; margin: 20px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; left: 0; top: 0; width: 800px; height: 420px">
    <div id="region" data-style="glass" data-theme="light" ${region}>${inner}</div>
  </div>`;

const at = (id: string, x: number, y: number, w: number, h: number, css = "", attrs = "") =>
  `<button type="button" class="btn" id="${id}" ${attrs} style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; height: ${h}px; padding: 0; border-radius: ${h / 2}px; ${css}">${id}</button>`;

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
}

async function start(page: Page, html: string, options: { wait?: boolean; dark?: boolean } = {}): Promise<void> {
  await page.mouse.move(1200, 700);
  await glassPage(page, html);
  await page.evaluate(async ({ wait, dark }) => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.painted(800, 420, () => {}, dark ? "rgb(30, 60, 110)" : "rgb(90, 130, 180)");
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as { glass: unknown }).glass = { controller, state };
    if (wait !== false) {
      await h.waitFor(() => controller.motion.stats().managed > 0, 8000);
      await h.quiet(state);
    } else await h.frames(10);
  }, options);
}

/** Records at least `count` frames, continuing through spring return when tracking a drag. */
async function record(page: Page, id: string, count: number, dragSourceId?: string): Promise<void> {
  await page.evaluate(
    async ({ id, count, dragSourceId }) => {
      const h = dragSourceId ? await import("glass-harness") : null;
      const source = dragSourceId ? (document.getElementById(dragSourceId) as HTMLImageElement) : null;
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById(id)!;
      const log: unknown[] = [];
      (window as unknown as { log: unknown[] }).log = log;
      let n = 0;
      let sawDrag = false;
      const loop = () => {
        const layer =
          el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]") ??
          el.parentElement!.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
        const m = controller.motion.inspect(el);
        const r = el.getBoundingClientRect();
        const c = layer?.getBoundingClientRect();
        log.push({
          path: controller.inspect(el)?.path,
          press: m?.press,
          glow: m?.glow,
          x: m?.x,
          y: m?.y,
          scale: m?.scale,
          morph: m?.morph,
          pressed: m?.pressed,
          dragging: m?.dragging,
          visible: layer ? layer.style.visibility !== "hidden" : false,
          rect: [r.left, r.top, r.width, r.height],
          // The layer may extend beyond the box symmetrically (a deformed shape): its center must stay.
          center: c
            ? [c.left + c.width / 2 - (r.left + r.width / 2), c.top + c.height / 2 - (r.top + r.height / 2)]
            : null,
          sourceAligned:
            h && source && layer
              ? h.sameRegion(
                  h.lastRegion(state, el),
                  h.expectedRegion(
                    source,
                    layer,
                    [0, 0, source.width, source.height],
                    source.naturalWidth,
                    source.naturalHeight,
                  ),
                  0.6,
                )
              : null,
          transform: getComputedStyle(el).transform,
        });
        sawDrag ||= m?.dragging === true;
        const returned = sawDrag && m?.dragging === false && !m.moving && m.x === 0 && m.y === 0;
        if (++n < count || (dragSourceId && !returned)) requestAnimationFrame(loop);
        else (window as unknown as { logged: boolean }).logged = true;
      };
      (window as unknown as { logged: boolean }).logged = false;
      requestAnimationFrame(loop);
    },
    { id, count, dragSourceId },
  );
}

interface Frame {
  path: string;
  press: number;
  glow: number;
  x: number;
  y: number;
  scale: number;
  morph: number | null;
  pressed: boolean;
  dragging: boolean;
  visible: boolean;
  rect: [number, number, number, number];
  center: [number, number] | null;
  sourceAligned: boolean | null;
  transform: string;
}

const recorded = async (page: Page): Promise<Frame[]> => {
  await page.waitForFunction(() => (window as unknown as { logged: boolean }).logged, null, { timeout: 20000 });
  return page.evaluate(() => (window as unknown as { log: unknown[] }).log) as Promise<Frame[]>;
};

const settle = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    await h.frames(2);
    await h.waitFor(() => controller.motion.stats().channels === 0, 8000);
    await h.frames(3);
    await h.quiet(state);
  });

const motion = (page: Page, id: string) =>
  page.evaluate((id) => {
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById(id)!;
    return {
      ...controller.motion.inspect(el)!,
      path: controller.inspect(el)?.path,
      attribute: el.getAttribute("data-abgin-motion"),
      shared: el.hasAttribute("data-abgin-shared"),
      style: el.getAttribute("style"),
      transform: getComputedStyle(el).transform,
    };
  }, id);

const pixels = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    const h = await import("glass-harness");
    const layer = document.getElementById(id)?.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
    if (!layer?.width) return null;
    // Reading a live layer repeatedly can switch its acceleration mode. Sample a fresh readback canvas each time.
    const p = h.sourcePixels(layer);
    let covered = 0;
    let light = 0;
    for (let i = 0; i < p.data.length; i += 4) {
      covered += p.data[i + 3]! / 255;
      light += p.data[i]! + p.data[i + 1]! + p.data[i + 2]!;
    }
    let hash = 0;
    for (let i = 0; i < p.data.length; i++) hash = (hash * 31 + p.data[i]!) | 0;
    return { width: p.width, height: p.height, covered, light: light / (p.width * p.height), hash };
  }, id);

/** Largest alpha error of the layer against the CPU reference of the surface's deformed shape, now. */
const shapeError = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    const h = await import("glass-harness");
    const { deformShape, translateShape } = await import("glass-internal/shape");
    // An input event sets the channel at once; the next frame draws it.
    await h.frames(2);
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById(id)!;
    const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
    const m = controller.motion.inspect(el)!;
    const style = getComputedStyle(el);
    const token = (name: string) => Number.parseFloat(style.getPropertyValue(name));
    const limit = token("--ab-motion-drag-limit");
    const r = el.getBoundingClientRect();
    const c = layer.getBoundingClientRect();
    const pad = (c.width - r.width) / 2;
    const [rest] = await h.domShapes(layer, [el]);
    const stretch = token("--ab-motion-stretch");
    const deformed = deformShape(translateShape(rest!, 0, 0), {
      press: token("--ab-motion-press") * m.press,
      stretchX: m.dragging || m.moving ? stretch * Math.min(1, Math.abs(m.x) / limit) : 0,
      stretchY: m.dragging || m.moving ? stretch * Math.min(1, Math.abs(m.y) / limit) : 0,
      maxInset: 4,
    });
    return { pad, ...(await h.fieldAlphaError(layer, [deformed])) };
  }, id);

const center = async (page: Page, id: string): Promise<[number, number]> => {
  const b = (await page.locator(`#${id}`).boundingBox())!;
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test("press and release: the drawn shape compresses and returns, with the GPU material throughout and the same pixels after", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page, STAGE(at("b", 100, 100, 160, 56)));
  await page.evaluate(() => {
    const clicks: number[] = [];
    (window as unknown as { clicks: number[] }).clicks = clicks;
    document.getElementById("b")!.addEventListener("click", (e) => clicks.push(e.detail));
  });
  const before = { ...(await motion(page, "b")), pixels: await pixels(page, "b") };
  const [x, y] = await center(page, "b");
  await page.mouse.move(x, y);
  await settle(page);
  const hovered = { ...(await motion(page, "b")), pixels: await pixels(page, "b") };
  await record(page, "b", 120);
  await page.mouse.down();
  await settle(page);
  const held = { ...(await motion(page, "b")), pixels: await pixels(page, "b"), error: await shapeError(page, "b") };
  await page.mouse.up();
  await settle(page);
  const released = { ...(await motion(page, "b")), pixels: await pixels(page, "b") };
  await page.mouse.move(1200, 700);
  await settle(page);
  const after = { ...(await motion(page, "b")), pixels: await pixels(page, "b") };
  const frames = await recorded(page);
  const clicks = await page.evaluate(() => (window as unknown as { clicks: number[] }).clicks);
  test.info().annotations.push({
    type: "motion-press",
    description: JSON.stringify({ before, hovered, held, released, after, frames: frames.length, clicks }),
  });
  expect(before).toMatchObject({ managed: true, path: "layer", attribute: "press", shared: false, press: 0 });
  expect(hovered).toMatchObject({ hovered: true, path: "layer", press: 0 });
  expect(hovered.pixels!.light).toBeGreaterThan(before.pixels!.light + 4);
  expect(held).toMatchObject({ pressed: true, press: 1, path: "layer", shared: true, transform: "none" });
  // 4% smaller, at most 4 px per edge; the layer and the DOM box keep their size.
  expect(held.pixels!.covered).toBeLessThan(before.pixels!.covered * 0.95);
  expect(held.pixels!.covered).toBeGreaterThan(before.pixels!.covered * 0.88);
  expect([held.pixels!.width, held.pixels!.height]).toEqual([before.pixels!.width, before.pixels!.height]);
  expect(held.error.max).toBeLessThanOrEqual(1);
  expect(released).toMatchObject({ pressed: false, press: 0, shared: false });
  expect(after.pixels!.hash).toBe(before.pixels!.hash);
  expect(after.style).toBe(before.style);
  for (const f of frames) {
    expect(f.path).toBe("layer");
    expect(f.visible).toBe(true);
    expect(f.transform).toBe("none");
    expect(f.rect).toEqual(frames[0]!.rect);
  }
  // Continuous: no step of the spring is larger than a fast spring can move in a frame.
  for (let i = 1; i < frames.length; i++) expect(Math.abs(frames[i]!.press - frames[i - 1]!.press)).toBeLessThan(0.45);
  expect(Math.max(...frames.map((f) => f.press))).toBeGreaterThan(0.95);
  expect(clicks).toEqual([1]);
  expect(errors).toEqual([]);
});

test("a pressed control keeps its shadow, around the smaller shape, and leaves nothing behind", async ({ page }) => {
  await start(page, STAGE(at("b1", 100, 100, 160, 48)));
  const read = () =>
    page.evaluate(() => {
      const el = document.getElementById("b1")!;
      const [layer, cast] = el.querySelectorAll<HTMLElement>(":scope > [data-abgin-layer]");
      // The parts of a shadow outside the box, wherever it is drawn now.
      const outside = (e: Element) =>
        getComputedStyle(e)
          .boxShadow.split(/,(?![^(]*\))/)
          .map((part) => part.trim())
          .filter((part) => !/inset|none/.test(part));
      const box = el.getBoundingClientRect();
      const drawn = cast?.getBoundingClientRect();
      return {
        layer: layer !== undefined,
        own: outside(el),
        cast: cast ? outside(cast) : null,
        inset: drawn ? [drawn.left - box.left, box.right - drawn.right, drawn.top - box.top] : null,
      };
    });
  await page.mouse.move(180, 130);
  const rest = await read();
  expect(rest).toMatchObject({ layer: true, cast: null });
  expect(rest.own.length).toBeGreaterThan(0);
  await page.mouse.down();
  await expect.poll(async () => (await read()).inset?.[0] ?? 0).toBeGreaterThan(1.5);
  const pressed = await read();
  expect(pressed.own).toEqual([]);
  expect(pressed.cast).toEqual(rest.own);
  expect(pressed.inset![1]).toBeCloseTo(pressed.inset![0]!, 1);
  expect(pressed.inset![2]).toBeGreaterThan(0.5);
  await page.mouse.up();
  await expect.poll(read).toEqual(rest);
});

test("rapid presses are continuous and never stick: repeated, moved out, cancelled, right button, blur, removal", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page, STAGE(at("b", 100, 100, 160, 56) + at("c", 400, 100, 160, 56)));
  const [x, y] = await center(page, "b");
  await page.mouse.move(x, y);
  await record(page, "b", 90);
  for (let i = 0; i < 6; i++) {
    await page.mouse.down();
    await page.waitForTimeout(40);
    await page.mouse.up();
    await page.waitForTimeout(30);
  }
  const frames = await recorded(page);
  await settle(page);
  const repeated = await motion(page, "b");
  // Moved out of the surface while held: released; back: pressed again; outside: no click.
  await page.mouse.down();
  await settle(page);
  await page.mouse.move(x, y + 200);
  await settle(page);
  const outside = await motion(page, "b");
  await page.mouse.move(x, y);
  await settle(page);
  const back = await motion(page, "b");
  await page.mouse.move(x, y + 200);
  await page.mouse.up();
  await settle(page);
  const away = await motion(page, "b");
  // Cancelled by the browser (a scroll or a system gesture), by a context menu, and by losing the window.
  const cancelled = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("b")!;
    const r = el.getBoundingClientRect();
    const fire = (type: string, id = 7) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: id,
          pointerType: "touch",
          isPrimary: true,
          button: type === "pointermove" ? -1 : 0,
          clientX: r.left + 20,
          clientY: r.top + 20,
        }),
      );
    const out: Record<string, [boolean, boolean]> = {};
    for (const [name, end] of [
      ["pointercancel", () => fire("pointercancel")],
      ["contextmenu", () => el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }))],
      ["blur", () => window.dispatchEvent(new Event("blur"))],
      ["lostpointercapture", () => fire("lostpointercapture")],
    ] as const) {
      fire("pointerdown");
      const pressed = controller.motion.inspect(el)!.pressed;
      end();
      out[name] = [pressed, controller.motion.inspect(el)!.pressed];
    }
    // A second button of the same pointer, and a secondary pointer, do not press.
    el.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        pointerId: 1,
        button: 2,
        isPrimary: true,
        pointerType: "mouse",
      }),
    );
    out["right"] = [true, controller.motion.inspect(el)!.pressed];
    el.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        pointerId: 9,
        button: 0,
        isPrimary: false,
        pointerType: "touch",
      }),
    );
    out["secondary"] = [true, controller.motion.inspect(el)!.pressed];
    await h.frames(60);
    return { out, press: controller.motion.inspect(el)!.press };
  });
  // Removed while pressed: nothing is left moving.
  const removed = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const c = document.getElementById("c")!;
    const r = c.getBoundingClientRect();
    c.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        composed: true,
        pointerId: 3,
        button: 0,
        isPrimary: true,
        clientX: r.left + 5,
        clientY: r.top + 5,
      }),
    );
    await h.frames(3);
    const during = controller.motion.stats().channels;
    c.remove();
    await h.frames(4);
    return { during, after: controller.motion.stats(), attr: c.getAttribute("data-abgin-motion") };
  });
  test.info().annotations.push({
    type: "motion-rapid",
    description: JSON.stringify({ repeated, outside, back, away, cancelled, removed }),
  });
  for (let i = 1; i < frames.length; i++) expect(Math.abs(frames[i]!.press - frames[i - 1]!.press)).toBeLessThan(0.45);
  for (const f of frames) expect(f.path).toBe("layer");
  expect(repeated).toMatchObject({ pressed: false, press: 0 });
  expect(outside).toMatchObject({ pressed: false, press: 0 });
  expect(back).toMatchObject({ pressed: true, press: 1 });
  expect(away).toMatchObject({ pressed: false, press: 0 });
  for (const name of ["pointercancel", "contextmenu", "blur", "lostpointercapture"])
    expect(cancelled.out[name], name).toEqual([true, false]);
  expect(cancelled.out["right"]).toEqual([true, false]);
  expect(cancelled.out["secondary"]).toEqual([true, false]);
  expect(cancelled.press).toBe(0);
  expect(removed.during).toBeGreaterThan(0);
  expect(removed.after).toMatchObject({ channels: 0, targets: 0, pressed: 0 });
  expect(removed.attr).toBeNull();
  expect(errors).toEqual([]);
});

test("keyboard and programmatic activation: Space holds, Enter and click() pulse, native activation and focus indicators stay", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(at("b", 100, 100, 160, 56) + at("d", 400, 100, 160, 56, "", "disabled") + at("e", 100, 220, 160, 56)),
  );
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { events: string[] }).events = log;
    for (const id of ["b", "d", "e"])
      document.getElementById(id)!.addEventListener("click", () => log.push(`${id} click`));
  });
  await page.keyboard.press("Tab");
  await settle(page);
  const focused = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const s = getComputedStyle(el);
    const { controller } = (window as unknown as { glass: Glass }).glass;
    return { id: el.id, outline: s.outlineStyle, shadow: s.boxShadow, glow: controller.motion.inspect(el)!.glow };
  });
  await page.keyboard.down("Space");
  await settle(page);
  const space = await motion(page, "b");
  const whileHeld = await page.evaluate(() => {
    const s = getComputedStyle(document.getElementById("b")!);
    return {
      outline: s.outlineStyle,
      shadow: s.boxShadow,
      clicks: [...(window as unknown as { events: string[] }).events],
    };
  });
  await page.keyboard.up("Space");
  await settle(page);
  const afterSpace = await motion(page, "b");
  await record(page, "b", 60);
  await page.keyboard.press("Enter");
  const enter = await recorded(page);
  await settle(page);
  await record(page, "e", 60);
  await page.evaluate(() => {
    document.getElementById("e")!.click();
    // Keep the main thread busy past the pulse duration before its first animation frame.
    const resume = performance.now() + 150;
    while (performance.now() < resume) {
      // Simulate a long task after activation.
    }
  });
  const click = await recorded(page);
  await settle(page);
  // Focus leaving while Space is held releases it.
  await page.keyboard.down("Space");
  await page.evaluate(() => {
    document.getElementById("b")!.blur();
  });
  await page.keyboard.up("Space");
  await settle(page);
  const blurred = await motion(page, "b");
  // A disabled control does not respond.
  const [dx, dy] = await center(page, "d");
  await page.mouse.move(dx, dy);
  await page.mouse.down();
  await page.waitForTimeout(100);
  const disabled = await motion(page, "d");
  await page.mouse.up();
  const events = await page.evaluate(() => (window as unknown as { events: string[] }).events);
  test.info().annotations.push({
    type: "motion-keyboard",
    description: JSON.stringify({ focused, space, whileHeld, afterSpace, blurred, disabled, events }),
  });
  expect(focused).toMatchObject({ id: "b", outline: "solid" });
  expect(focused.shadow).not.toBe("none");
  expect(focused.glow).toBeGreaterThan(0.3);
  expect(space).toMatchObject({ pressed: true, press: 1, path: "layer" });
  // The focus indicator stays while the engine draws the pressed material.
  expect(whileHeld.outline).toBe("solid");
  expect(whileHeld.shadow).not.toBe("none");
  expect(whileHeld.clicks).toEqual([]);
  expect(afterSpace).toMatchObject({ pressed: false, press: 0 });
  for (const [activation, f] of [
    ["Enter", enter],
    ["click()", click],
  ] as const) {
    expect(Math.max(...f.map((v) => v.press)), activation).toBeGreaterThan(0.25);
    expect(f.at(-1)!.pressed).toBe(false);
  }
  expect(blurred).toMatchObject({ pressed: false, press: 0 });
  expect(disabled).toMatchObject({ pressed: false, press: 0 });
  // One native click per activation (Space released after the focus left activates nothing in the engine's way).
  expect(events.filter((e) => e === "b click").length).toBe(2);
  expect(events.filter((e) => e === "e click").length).toBe(1);
  expect(events.filter((e) => e === "d click").length).toBe(0);
  expect(errors).toEqual([]);
});

test("hover light: follows the pointer, keeps the GPU material and 4.5:1, and leaves no trace", async ({ page }) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(
      at("b", 100, 100, 260, 100, "--ab-motion-glow: 1") +
        at("p", 420, 100, 200, 64, "--ab-motion-glow: 1").replace('class="btn"', 'class="btn btn-primary"'),
    ),
  );
  const before = await pixels(page, "b");
  const box = (await page.locator("#b").boundingBox())!;
  const spotAt = async (fx: number) => {
    await page.mouse.move(box.x + box.width * fx, box.y + box.height / 2);
    await settle(page);
    return page.evaluate(async () => {
      const h = await import("glass-harness");
      const el = document.getElementById("b")!;
      const lum = (a: number[]) => a[0]! + a[1]! + a[2]!;
      return {
        left: lum(h.layerMean(el, 0.15, 0.4, 0.25, 0.6)),
        right: lum(h.layerMean(el, 0.75, 0.4, 0.85, 0.6)),
        contrast: await h.layerContrast(el),
      };
    });
  };
  await record(page, "b", 100);
  const left = await spotAt(0.2);
  const right = await spotAt(0.8);
  const frames = await recorded(page);
  // The strongest light on a colored surface: hover and press together.
  const [px, py] = await center(page, "p");
  await page.mouse.move(px, py);
  await page.mouse.down();
  await settle(page);
  const primary = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { contrast, luminance } = await import("glass-internal/optics");
    const el = document.getElementById("p")!;
    const { width, height, data } = h.layerPixels(el)!;
    const [lr = 0, lg = 0, lb = 0] = h.rgb(getComputedStyle(el).color);
    const label = luminance(lr / 255, lg / 255, lb / 255);
    const solid = (x: number, y: number) => data[(y * width + x) * 4 + 3] === 255;
    let min = Infinity;
    let samples = 0;
    let below = 0;
    // Pixels at least 6 px inside the drawn (pressed, smaller) shape: beyond the rim line.
    for (let y = 6; y < height - 6; y++)
      for (let x = 6; x < width - 6; x++) {
        if (![solid(x - 6, y), solid(x + 6, y), solid(x, y - 6), solid(x, y + 6)].every(Boolean)) continue;
        const i = (y * width + x) * 4;
        const c = contrast(luminance(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255), label);
        samples++;
        min = Math.min(min, c);
        if (c < 4.5) below++;
      }
    return { min, samples, below };
  });
  await page.mouse.up();
  await page.mouse.move(1200, 700);
  await settle(page);
  const after = await pixels(page, "b");
  test.info().annotations.push({
    type: "motion-hover",
    description: JSON.stringify({ left, right, primary, before, after }),
  });
  expect(left.left).toBeGreaterThan(left.right + 6);
  expect(right.right).toBeGreaterThan(right.left + 6);
  for (const c of [left.contrast, right.contrast, primary]) {
    expect(c.samples).toBeGreaterThan(1000);
    expect(c.min).toBeGreaterThanOrEqual(4.5);
    expect(c.below).toBe(0);
  }
  // A hover used to show the CSS material while its color transition ran (D-61); with motion the layer stays.
  for (const f of frames) expect([f.path, f.visible]).toEqual(["layer", true]);
  expect(after!.hash).toBe(before!.hash);
  expect(errors).toEqual([]);
});

test("elastic drag: bounded displacement, stretched glass, aligned layer and source every frame, and a spring back", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page, STAGE(at("d", 300, 180, 160, 56, "", 'data-glass-drag="both"') + at("n", 40, 40, 120, 48)));
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { events: string[] }).events = log;
    for (const id of ["d", "n"]) document.getElementById(id)!.addEventListener("click", () => log.push(id));
  });
  const before = { ...(await motion(page, "d")), pixels: await pixels(page, "d") };
  const touch = await page.evaluate(() => [
    getComputedStyle(document.getElementById("d")!).touchAction,
    getComputedStyle(document.getElementById("n")!).touchAction,
  ]);
  const [x, y] = await center(page, "d");
  await record(page, "d", 150, "src");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 2, y, { steps: 2 });
  const below = await motion(page, "d");
  await page.mouse.move(x + 90, y - 20, { steps: 12 });
  // Read the shape and its pixels after the press spring settles with the pointer still held.
  await settle(page);
  const dragged = {
    ...(await motion(page, "d")),
    pixels: await pixels(page, "d"),
    error: await shapeError(page, "d"),
    region: await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { state } = (window as unknown as { glass: Glass }).glass;
      const img = document.getElementById("src") as HTMLImageElement;
      const el = document.getElementById("d")!;
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas")!;
      // The region covers the layer, which extends beyond the box for the stretched shape.
      return h.sameRegion(h.lastRegion(state, el), h.expectedRegion(img, layer, [0, 0, 800, 420], 800, 420), 0.6);
    }),
    hit: await page.evaluate(() => {
      const r = document.getElementById("d")!.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id;
    }),
  };
  // Far beyond the limit: never reached.
  await page.mouse.move(x + 700, y, { steps: 8 });
  await settle(page);
  const far = await motion(page, "d");
  await page.mouse.up();
  const frames = await recorded(page);
  const returnFrames = frames.filter((f) => !f.dragging && Math.hypot(f.x, f.y) > 0).length;
  await page.mouse.move(1200, 700);
  await settle(page);
  const after = { ...(await motion(page, "d")), pixels: await pixels(page, "d") };
  // An ordinary button cannot be dragged and is still clicked.
  const [nx, ny] = await center(page, "n");
  await page.mouse.move(nx, ny);
  await page.mouse.down();
  await page.mouse.move(nx + 20, ny + 4, { steps: 4 });
  const ordinary = await motion(page, "n");
  await page.mouse.up();
  await settle(page);
  // A press without movement on a draggable surface is a click.
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await settle(page);
  const events = await page.evaluate(() => [...(window as unknown as { events: string[] }).events]);
  // A drag that the browser ends without a click (a touch, always) must not swallow the next activation.
  const silent = await page.evaluate(() => {
    const el = document.getElementById("d")!;
    const r = el.getBoundingClientRect();
    const send = (type: string, dx: number, buttons: number) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          composed: true,
          pointerId: 77,
          pointerType: "touch",
          isPrimary: true,
          button: type === "pointermove" ? -1 : 0,
          buttons,
          clientX: r.left + r.width / 2 + dx,
          clientY: r.top + r.height / 2,
        }),
      );
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const log = (window as unknown as { events: string[] }).events;
    send("pointerdown", 0, 1);
    send("pointermove", 20, 1);
    send("pointermove", 60, 1);
    const dragging = controller.motion.inspect(el)!.dragging;
    send("pointerup", 60, 0);
    log.length = 0;
    el.click();
    return { dragging, clicks: log.length };
  });
  await settle(page);
  await page.locator("#d").focus();
  await page.keyboard.press("Enter");
  await settle(page);
  const entered = await page.evaluate(() => (window as unknown as { events: string[] }).events.length);
  test.info().annotations.push({
    type: "motion-drag",
    description: JSON.stringify({
      before,
      below,
      dragged,
      far,
      after,
      ordinary,
      frameCount: frames.length,
      returnFrames,
      events,
      touch,
      silent,
      entered,
    }),
  });
  expect(before.attribute).toBe("press drag");
  expect(touch).toEqual(["none", "auto"]);
  expect(below).toMatchObject({ dragging: false, x: 0, y: 0 });
  expect(dragged).toMatchObject({
    dragging: true,
    pressed: false,
    path: "layer",
    shared: true,
    hit: "d",
    region: true,
  });
  expect(dragged.x).toBeGreaterThan(20);
  expect(dragged.x).toBeLessThan(64);
  expect(dragged.y).toBeLessThan(-4);
  expect(dragged.style).toContain("translate:");
  // The glass is stretched beyond its box, as the CPU reference says.
  expect(dragged.error.pad).toBeGreaterThan(4);
  expect(dragged.error.max).toBeLessThanOrEqual(1);
  expect(dragged.pixels!.covered).not.toBe(before.pixels!.covered);
  expect(far.x).toBeLessThan(64);
  expect(far.x).toBeGreaterThan(dragged.x);
  expect(frames.some((f) => f.dragging && f.x > 20)).toBe(true);
  expect(returnFrames).toBeGreaterThan(0);
  // Every frame: the optical layer stays centered and samples the source at the layer's position.
  for (const f of frames) {
    expect(f).toMatchObject({ path: "layer", visible: true, sourceAligned: true });
    for (const c of f.center!) expect(Math.abs(c)).toBeLessThanOrEqual(0.6);
  }
  expect(after).toMatchObject({ x: 0, y: 0, dragging: false, shared: false });
  expect(after.style).toBe(before.style);
  expect(after.pixels!.hash).toBe(before.pixels!.hash);
  expect(ordinary).toMatchObject({ dragging: false, x: 0, y: 0 });
  // The drag was not a click; the other two were.
  expect(events).toEqual(["n", "d"]);
  expect(silent).toEqual({ dragging: true, clicks: 1 });
  expect(entered).toBe(2);
  expect(errors).toEqual([]);
});

test("drag rules: axes, Escape and pointercancel, grabbing on the way back, form controls inside, and author translate", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(
      at("x", 60, 60, 140, 56, "", 'data-glass-drag="x"') +
        at("y", 260, 60, 140, 56, "", 'data-glass-drag="y"') +
        at("a", 460, 60, 140, 56, "translate: 10px 5px", 'data-glass-drag=""') +
        at("i", 60, 200, 140, 56, "", 'data-glass-drag="nonsense"') +
        `<div class="btn" id="f" data-glass-drag style="position: absolute; left: 260px; top: 200px; width: 240px; height: 80px; border-radius: 20px"><input id="field" style="width: 120px" value="text to select"></div>`,
    ),
  );
  const drag = async (id: string, dx: number, dy: number) => {
    const [cx, cy] = await center(page, id);
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + dx, cy + dy, { steps: 8 });
    await page.waitForTimeout(60);
    return motion(page, id);
  };
  const touch = await page.evaluate(() =>
    ["x", "y", "a", "i"].map((id) => getComputedStyle(document.getElementById(id)!).touchAction),
  );
  const alongX = await drag("x", 80, 60);
  await page.mouse.up();
  const alongY = await drag("y", 80, 60);
  await page.keyboard.press("Escape");
  const escaped = await motion(page, "y");
  await page.mouse.up();
  await settle(page);
  const invalid = await drag("i", 60, 0);
  await page.mouse.up();
  await settle(page);
  // Author's own translate: composed while dragging, restored exactly.
  const authored = await page.evaluate(() => document.getElementById("a")!.style.translate);
  const composed = await drag("a", 60, 0);
  // Released and grabbed again on the way back: no jump.
  await record(page, "a", 60);
  await page.mouse.up();
  await page.waitForTimeout(50);
  const box = (await page.locator("#a").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2, { steps: 3 });
  const regrab = await recorded(page);
  await page.mouse.up();
  await settle(page);
  const restored = await page.evaluate(() => document.getElementById("a")!.style.translate);
  // Dragged off the source: the CSS material follows the pointer, and the layer returns with the surface.
  const edge = await page.evaluate(() => {
    const el = document.getElementById("a")!;
    el.style.left = "650px";
    el.style.setProperty("--ab-motion-drag-limit", "200px");
    el.style.setProperty("--ab-motion-drag-elasticity", "1");
    return el.getAttribute("style");
  });
  await settle(page);
  const off = await drag("a", 150, 0);
  const offRect = (await page.locator("#a").boundingBox())!;
  await page.mouse.up();
  await settle(page);
  const onAgain = { ...(await motion(page, "a")), edge };
  // A library that removes the attribute: put back by the next pass.
  const attribute = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("x")!;
    el.removeAttribute("data-abgin-motion");
    controller.refresh();
    await h.frames(3);
    return el.getAttribute("data-abgin-motion");
  });
  // Selecting text in a field inside a draggable surface does not drag it.
  const field = (await page.locator("#field").boundingBox())!;
  await page.mouse.move(field.x + 5, field.y + field.height / 2);
  await page.mouse.down();
  await page.mouse.move(field.x + 90, field.y + field.height / 2, { steps: 6 });
  const inField = await motion(page, "f");
  await page.mouse.up();
  const selected = await page.evaluate(() => {
    const el = document.getElementById("field") as HTMLInputElement;
    return (el.selectionEnd ?? 0) - (el.selectionStart ?? 0);
  });
  test.info().annotations.push({
    type: "motion-drag-rules",
    description: JSON.stringify({ touch, alongX, alongY, escaped, invalid, composed, restored, inField, selected }),
  });
  expect(touch).toEqual(["pan-y pinch-zoom", "pan-x pinch-zoom", "none", "auto"]);
  expect(alongX).toMatchObject({ dragging: true, y: 0 });
  expect(alongX.x).toBeGreaterThan(15);
  expect(alongY).toMatchObject({ dragging: true, x: 0 });
  expect(alongY.y).toBeGreaterThan(15);
  expect(escaped.dragging).toBe(false);
  expect(invalid).toMatchObject({ dragging: false, x: 0 });
  // Composed with the author's 10px and 5px (browsers simplify the sum differently).
  const [cx, cy] = [...(composed.style ?? "").matchAll(/translate: (.*?);/g)][0]![1]!
    .match(/-?[\d.]+px/g)!
    .map((v) => Number.parseFloat(v));
  expect(cx).toBeGreaterThanOrEqual(10);
  expect(composed.style).toContain("translate");
  expect(cy).toBeDefined();
  expect(restored).toBe(authored);
  for (let i = 1; i < regrab.length; i++)
    expect(Math.abs(regrab[i]!.rect[0] - regrab[i - 1]!.rect[0])).toBeLessThan(26);
  expect(off).toMatchObject({ dragging: true, path: "css" });
  expect(off.x).toBeGreaterThan(50);
  expect(offRect.x).toBeGreaterThan(650 + 50);
  expect(onAgain).toMatchObject({ path: "layer", x: 0, dragging: false });
  // The same declarations (a layer that was released and created again appends its own last).
  const sorted = (v: string | null) =>
    (v ?? "")
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .sort();
  expect(sorted(onAgain.style)).toEqual(sorted(onAgain.edge));
  expect(attribute).toBe("press drag-x");
  expect(inField).toMatchObject({ dragging: false, x: 0 });
  expect(selected).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test("animated morph: a changed token and animate() move through the interpolated shapes, retarget, cancel, and survive a resize", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(
      at("m", 60, 60, 240, 64, "--ab-glass-morph-align: start center", 'data-glass-morph="circle"') +
        at(
          "k",
          60,
          200,
          280,
          120,
          "border-radius: 24px; --ab-glass-morph-width: 120px; --ab-glass-morph-height: 44px; --ab-glass-morph-align: start start",
          'data-glass-morph="capsule"',
        ),
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { boxShape, interpolateShape } = await import("glass-internal/shape");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const b = state.backend!;
    const uploads = b.stats().uploads;
    const check = async (id: string) => {
      const el = document.getElementById(id)!;
      const q = el.getBoundingClientRect();
      const progress = controller.inspect(el)!.shape.morph;
      const radius = id === "m" ? q.height / 2 : 24;
      const rest = boxShape("rect", 0, 0, q.width, q.height, [radius, radius, radius, radius]);
      const origin =
        id === "m" ? boxShape("circle", 0, 0, q.height, q.height) : boxShape("capsule", 0, 0, 120, 44, [0, 0, 0, 0]);
      // The pixels of this moment, with the progress they belong to: the comparison below awaits.
      const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas")!;
      const copy = Object.assign(document.createElement("canvas"), { width: layer.width, height: layer.height });
      copy.getContext("2d", { willReadFrequently: true })!.drawImage(layer, 0, 0);
      const path = controller.inspect(el)!.path;
      const hidden = layer.style.visibility === "hidden";
      return {
        progress,
        path,
        hidden,
        error: (await h.fieldAlphaError(copy, [interpolateShape(origin, rest, progress)])).max,
      };
    };
    const m = document.getElementById("m")!;
    const k = document.getElementById("k")!;
    const series: Awaited<ReturnType<typeof check>>[] = [];
    // Declarative: the token changes, the engine animates.
    m.style.setProperty("--ab-glass-morph-progress", "0");
    for (let i = 0; i < 60; i++) {
      await h.frames(1);
      series.push(await check("m"));
      if (i > 5 && controller.motion.stats().channels === 0) break;
    }
    await h.waitFor(() => controller.motion.stats().channels === 0);
    const collapsed = await check("m");
    // Programmatic, retargeted in the middle: the first promise resolves false, the second true.
    const first = controller.motion.animate(k, { morph: 0 });
    const way: number[] = [];
    for (let i = 0; i < 6; i++) {
      await h.frames(1);
      way.push(controller.inspect(k)!.shape.morph);
    }
    const mid = await check("k");
    const before = controller.inspect(k)!.shape.morph;
    const second = controller.motion.animate(k, { morph: 1 });
    await h.frames(1);
    const jump = Math.abs(controller.inspect(k)!.shape.morph - before);
    // The surface is resized while it morphs.
    const back = controller.motion.animate(k, { morph: 0 });
    await h.frames(3);
    k.style.width = "200px";
    k.style.height = "90px";
    await h.frames(3);
    const resized = await check("k");
    const promises = await Promise.all([first, second, back]);
    const settled = await check("k");
    // Reversible: expanded again through the same shapes; cancelled on the way it ends on its target.
    void controller.motion.animate(k, { morph: 1 });
    await h.frames(4);
    controller.motion.cancel(k);
    await h.frames(3);
    const cancelled = await check("k");
    // Setting the progress directly ends the animation at once.
    void controller.motion.animate(k, { morph: 0 });
    await h.frames(3);
    controller.morph(k, 0.5);
    await h.frames(3);
    const direct = await check("k");
    controller.morph(k, null);
    m.style.setProperty("--ab-glass-morph-progress", "1");
    await h.frames(4);
    await h.waitFor(() => controller.motion.stats().channels === 0, 5000);
    await h.frames(3);
    const expanded = await check("m");
    return {
      series,
      collapsed,
      way,
      mid,
      jump,
      resized,
      promises,
      settled,
      cancelled,
      direct,
      expanded,
      uploads: b.stats().uploads - uploads,
      contexts: h.counts().contexts.filter((c) => c === "webgl2").length,
      capacity: b.stats().capacity,
    };
  });
  test.info().annotations.push({ type: "motion-morph", description: JSON.stringify(r) });
  expect(r.series.length).toBeGreaterThan(3);
  for (const s of r.series) {
    expect(s.error, `progress ${s.progress}`).toBeLessThanOrEqual(1);
    expect(s.path).toBe("layer");
  }
  const between = r.series.filter((s) => s.progress > 0.02 && s.progress < 0.98);
  // A loaded machine shows fewer frames; what matters is that there are intermediate shapes and each one is exact.
  expect(between.length).toBeGreaterThan(1);
  expect(r.collapsed.progress).toBe(0);
  expect(r.collapsed.error).toBeLessThanOrEqual(1);
  expect(r.mid.error).toBeLessThanOrEqual(1);
  expect(r.mid.progress).toBeGreaterThan(0);
  expect(r.mid.progress).toBeLessThan(1);
  for (let i = 1; i < r.way.length; i++) expect(r.way[i]!).toBeLessThanOrEqual(r.way[i - 1]!);
  expect(r.jump).toBeLessThan(0.4);
  expect(r.resized.error).toBeLessThanOrEqual(1);
  expect(r.promises).toEqual([false, false, true]);
  expect(r.settled).toMatchObject({ progress: 0 });
  expect(r.settled.error).toBeLessThanOrEqual(1);
  expect(r.cancelled.progress).toBe(1);
  expect(r.direct).toMatchObject({ progress: 0.5 });
  expect(r.direct.error).toBeLessThanOrEqual(1);
  expect(r.expanded.progress).toBe(1);
  // Geometry only: no texture upload, no second context, no larger shader program.
  expect(r.uploads).toBe(0);
  expect(r.contexts).toBe(1);
  expect(r.capacity).toBe(1);
  expect(errors).toEqual([]);
});

test("animated merge and split: the distance and moving members bridge and separate smoothly, on one layer, with one upload", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(
      `<div id="group" data-glass-group style="position: absolute; left: 100px; top: 100px; display: flex; gap: 14px; --ab-glass-merge-distance: 0px">
        ${["g0", "g1", "g2"].map((g) => `<button type="button" class="btn btn-circle" id="${g}" style="width: 64px; height: 64px">${g}</button>`).join("")}
      </div>`,
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const group = document.getElementById("group")!;
    const members = ["g0", "g1", "g2"].map((id) => document.getElementById(id)!);
    await h.waitFor(() => controller.stats().groups === 1, 6000);
    await h.quiet(state);
    const b = state.backend!;
    const uploads = b.stats().uploads;
    const layer = () => group.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]")!;
    /** Alpha between the first two members, on their center line. */
    const bridge = () => {
      const c = layer().getBoundingClientRect();
      const a = members[0]!.getBoundingClientRect();
      const z = members[1]!.getBoundingClientRect();
      return h.layerAt(layer(), (a.right + z.left) / 2 - c.left, a.top + a.height / 2 - c.top)[3]!;
    };
    const error = async (distance: number) =>
      (
        await h.fieldAlphaError(layer(), await h.domShapes(layer(), members), {
          distance,
          smoothness: Number.parseFloat(getComputedStyle(group).getPropertyValue("--ab-glass-merge-smoothness")),
        })
      ).max;
    const paths = () => members.map((m) => controller.inspect(m)!.path);
    const follow = async () => {
      const series: number[] = [];
      for (let i = 0; i < 90; i++) {
        await h.frames(1);
        series.push(bridge());
        if (i > 4 && controller.motion.stats().channels === 0) break;
      }
      await h.quiet(state);
      return series;
    };
    const apart = { bridge: bridge(), error: await error(0) };
    // Declarative: the token changes, the bridge grows.
    group.style.setProperty("--ab-glass-merge-distance", "24px");
    const growing = await follow();
    const joined = { bridge: bridge(), error: await error(24), paths: paths() };
    // Programmatic, retargeted in the middle.
    const down = controller.motion.merge(group, 0);
    await h.frames(5);
    const up = controller.motion.merge(group, 24);
    const promises = await Promise.all([down, up]);
    await h.quiet(state);
    const rejoined = { bridge: bridge(), error: await error(24) };
    const split = controller.motion.merge(group, 0);
    const shrinking = await follow();
    await split;
    const separate = { bridge: bridge(), error: await error(0) };
    // A member moves away and back: merged while near, split while far, its own glass all the way.
    await controller.motion.merge(group, 24, { instant: true });
    await h.frames(3);
    const before = members[2]!.getAttribute("style");
    const away = controller.motion.animate(members[2]!, { x: 120 });
    const moving: { alpha: number; contains: boolean; path: string }[] = [];
    for (let i = 0; i < 60; i++) {
      await h.frames(1);
      const c = layer().getBoundingClientRect();
      const a = members[1]!.getBoundingClientRect();
      const z = members[2]!.getBoundingClientRect();
      moving.push({
        alpha: h.layerAt(layer(), (a.right + z.left) / 2 - c.left, a.top + a.height / 2 - c.top)[3]!,
        contains: z.left >= c.left - 0.5 && z.right <= c.right + 0.5,
        path: controller.inspect(members[2]!)!.path,
      });
      if (i > 4 && controller.motion.stats().channels === 0) break;
    }
    await away;
    await h.quiet(state);
    const far = { error: await error(24), paths: paths(), x: members[2]!.getBoundingClientRect().left };
    await controller.motion.animate(members[2]!, { x: 0 });
    await h.quiet(state);
    const home = { error: await error(24), style: members[2]!.getAttribute("style"), before };
    // cancel() ends every motion: members return to rest, a merge distance ends on its target.
    const movingAll = controller.motion.animate(members[2]!, { x: 60 });
    const mergingAll = controller.motion.merge(group, 0);
    await h.frames(3);
    controller.motion.cancel();
    await h.frames(3);
    const channels = controller.motion.stats().channels;
    const x = controller.motion.inspect(members[2]!)!.x;
    const cancelled = { results: await Promise.all([movingAll, mergingAll]), channels, x };
    await h.quiet(state);
    const cancelledError = await error(0);
    await controller.motion.merge(group, 24, { instant: true });
    await h.quiet(state);
    // A member removed in the middle of a merge: the others continue and nothing is left behind.
    const pending = controller.motion.animate(members[1]!, { x: -10 });
    const merging = controller.motion.merge(group, 0);
    await h.frames(3);
    members[1]!.remove();
    const results = await Promise.all([pending, merging]);
    await h.quiet(state);
    const removed = {
      results,
      paths: [members[0]!, members[2]!].map((m) => controller.inspect(m)!.path),
      stats: controller.motion.stats(),
      layers: document.querySelectorAll("canvas[data-abgin-layer]").length,
    };
    return {
      apart,
      growing,
      joined,
      promises,
      rejoined,
      shrinking,
      separate,
      moving,
      far,
      home,
      cancelled,
      cancelledError,
      removed,
      uploads: b.stats().uploads - uploads,
      contexts: h.counts().contexts.filter((c) => c === "webgl2").length,
    };
  });
  test.info().annotations.push({ type: "motion-merge", description: JSON.stringify(r) });
  expect(r.apart.bridge).toBe(0);
  expect(r.apart.error).toBeLessThanOrEqual(1);
  expect(r.growing[0]!).toBeLessThan(255);
  expect(r.growing.at(-1)).toBe(255);
  // The bridge appears once and stays: monotonic, no flicker.
  for (let i = 1; i < r.growing.length; i++) expect(r.growing[i]!).toBeGreaterThanOrEqual(r.growing[i - 1]! - 2);
  expect(r.joined).toMatchObject({ bridge: 255, paths: ["group", "group", "group"] });
  expect(r.joined.error).toBeLessThanOrEqual(1);
  expect(r.promises).toEqual([false, true]);
  expect(r.rejoined.bridge).toBe(255);
  expect(r.rejoined.error).toBeLessThanOrEqual(1);
  for (let i = 1; i < r.shrinking.length; i++) expect(r.shrinking[i]!).toBeLessThanOrEqual(r.shrinking[i - 1]! + 2);
  expect(r.separate.bridge).toBe(0);
  expect(r.separate.error).toBeLessThanOrEqual(1);
  expect(r.moving.length).toBeGreaterThan(3);
  for (const m of r.moving) expect([m.contains, m.path]).toEqual([true, "group"]);
  expect(r.moving[0]!.alpha).toBe(255);
  expect(r.moving.at(-1)!.alpha).toBe(0);
  expect(r.far.error).toBeLessThanOrEqual(1);
  expect(r.far.paths).toEqual(["group", "group", "group"]);
  expect(r.home.error).toBeLessThanOrEqual(1);
  // The style is restored (a browser may add the final semicolon when it serializes it again).
  const plain = (v: string | null) => v?.replace(/;\s*$/, "");
  expect(plain(r.home.style)).toBe(plain(r.home.before));
  expect(r.cancelled).toEqual({ results: [false, true], channels: 0, x: 0 });
  expect(r.cancelledError).toBeLessThanOrEqual(1);
  expect(r.removed.results[0]).toBe(false);
  expect(r.removed.stats).toMatchObject({ channels: 0, targets: 0 });
  expect(r.removed.paths).toEqual(["group", "group"]);
  expect(r.removed.layers).toBe(1);
  expect(r.uploads).toBe(0);
  expect(r.contexts).toBe(1);
  expect(errors).toEqual([]);
});

test("animated scale: the layer has the surface's box in every frame, ends at the right size, and restores the element", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(
      at("s", 200, 120, 100, 40, "transform-origin: 0 0") +
        at("o", 480, 120, 100, 40, "transform-origin: 50% 100%; scale: 1.2"),
    ),
  );
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const s = document.getElementById("s")!;
    const o = document.getElementById("o")!;
    const before = [s.getAttribute("style"), o.getAttribute("style")];
    const frames: { box: number[]; off: number; path: string; visible: boolean; pixels: number }[] = [];
    const follow = async (el: HTMLElement) => {
      for (let i = 0; i < 80; i++) {
        await h.frames(1);
        const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas")!;
        const a = el.getBoundingClientRect();
        const c = layer.getBoundingClientRect();
        frames.push({
          box: [a.width, c.width],
          off: Math.max(
            Math.abs(a.left - c.left),
            Math.abs(a.top - c.top),
            Math.abs(a.width - c.width),
            Math.abs(a.height - c.height),
          ),
          path: controller.inspect(el)!.path,
          visible: layer.style.visibility !== "hidden",
          pixels: layer.width / a.width,
        });
        if (i > 4 && controller.motion.stats().channels === 0) break;
      }
    };
    const up = controller.motion.animate(s, { scale: 1.5 });
    await follow(s);
    const grown = {
      ok: await up,
      rect: s.getBoundingClientRect().width,
      layer: s.querySelector("canvas")!.getBoundingClientRect().width,
      scale: controller.inspect(s)!.scale,
    };
    const composed = controller.motion.animate(o, { scale: 1.25 });
    await follow(o);
    await composed;
    const author = { rect: o.getBoundingClientRect().width, scale: o.style.scale };
    const down = Promise.all([controller.motion.animate(s, { scale: 1 }), controller.motion.animate(o, { scale: 1 })]);
    await follow(s);
    await down;
    await h.quiet(state);
    return { frames, grown, author, before, after: [s.getAttribute("style"), o.getAttribute("style")] };
  });
  test.info().annotations.push({ type: "motion-scale", description: JSON.stringify(r) });
  expect(r.frames.length).toBeGreaterThan(10);
  for (const f of r.frames) {
    expect(f.off).toBeLessThanOrEqual(0.1);
    expect(f.path).toBe("layer");
    expect(f.visible).toBe(true);
    // One device pixel per pixel on screen: no oversized or resampled bitmap.
    expect(Math.abs(f.pixels - 1)).toBeLessThan(0.03);
  }
  expect(r.grown.ok).toBe(true);
  expect(r.grown.rect).toBeCloseTo(150, 1);
  expect(r.grown.layer).toBeCloseTo(150, 1);
  expect(r.grown.scale.x).toBeCloseTo(1.5, 4);
  expect(r.author.rect).toBeCloseTo(150, 1);
  expect(r.author.scale).toBe("1.5");
  expect(r.after).toEqual(r.before);
  expect(errors).toEqual([]);
});

test("reduced motion: no deformation, movement, or animation; the preference, the attribute, and a change in the middle", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const html = STAGE(
    at("b", 60, 60, 160, 56, "", 'data-glass-drag="both"') +
      at("m", 60, 180, 200, 56, "--ab-glass-morph-align: start center", 'data-glass-morph="circle"') +
      at("q", 340, 60, 160, 56),
  );
  const results: Record<string, unknown> = {};
  for (const mode of ["media", "attribute"] as const) {
    await page.emulateMedia({ reducedMotion: mode === "media" ? "reduce" : "no-preference" });
    await start(page, mode === "attribute" ? html.replace('id="region"', 'id="region" data-motion="reduced"') : html);
    const [x, y] = await center(page, "b");
    const before = await pixels(page, "b");
    await record(page, "b", 40);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y, { steps: 6 });
    await page.waitForTimeout(100);
    const held = { ...(await motion(page, "b")), pixels: await pixels(page, "b") };
    const frames = await recorded(page);
    await page.mouse.up();
    await page.mouse.move(1200, 700);
    const animated = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller } = (window as unknown as { glass: Glass }).glass;
      const m = document.getElementById("m")!;
      const q = document.getElementById("q")!;
      m.style.setProperty("--ab-glass-morph-progress", "0");
      await h.frames(3);
      const morph = controller.inspect(m)!.shape.morph;
      const done = await controller.motion.animate(q, { x: 50, scale: 1.2 });
      await h.frames(3);
      const moved = controller.motion.inspect(q)!;
      return { morph, done, x: moved.x, scale: moved.scale, channels: controller.motion.stats().channels };
    });
    results[mode] = {
      before,
      held,
      animated,
      presses: Math.max(...frames.map((f) => f.press)),
      frames: frames.map((f) => f.glow),
    };
  }
  // The preference arrives while a surface moves: it ends on its target at once.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await start(page, html);
  const during = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const q = document.getElementById("q")!;
    const done = controller.motion.animate(q, { x: 60 }, { spring: { stiffness: 20, damping: 8 } });
    await h.frames(5);
    const x = controller.motion.inspect(q)!.x;
    document.getElementById("region")!.dataset["motion"] = "reduced";
    await h.frames(4);
    return {
      x,
      after: controller.motion.inspect(q)!.x,
      done: await done,
      channels: controller.motion.stats().channels,
    };
  });
  test.info().annotations.push({ type: "motion-reduced", description: JSON.stringify({ results, during }) });
  for (const [mode, v] of Object.entries(
    results as Record<
      string,
      {
        before: { covered: number; light: number };
        held: {
          press: number;
          x: number;
          dragging: boolean;
          reduced: boolean;
          attribute: string;
          pixels: { covered: number; light: number };
        };
        animated: { morph: number; done: boolean; x: number; scale: number; channels: number };
        presses: number;
        frames: number[];
      }
    >,
  )) {
    expect(v.held, mode).toMatchObject({ reduced: true, press: 0, x: 0, dragging: false, attribute: "press" });
    expect(v.presses, mode).toBe(0);
    expect(v.held.pixels.covered, mode).toBeCloseTo(v.before.covered, 3);
    // The light response stays, without animation: it has only its end values.
    expect(v.held.pixels.light, mode).toBeGreaterThan(v.before.light + 2);
    for (const g of v.frames) expect([0, 0.65, 1], mode).toContain(g);
    expect(v.animated, mode).toEqual({ morph: 0, done: true, x: 50, scale: 1.2, channels: 0 });
  }
  expect(during.x).toBeGreaterThan(0);
  expect(during.x).toBeLessThan(60);
  expect(during.after).toBe(60);
  expect(during.done).toBe(true);
  expect(during.channels).toBe(0);
  expect(errors).toEqual([]);
});

test("configuration: presets, subtree and component tokens, none, and the CSS press response where the engine does not drive motion", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(
    page,
    STAGE(
      `<div data-glass-motion="none">${at("off", 40, 40, 160, 56)}</div>` +
        `<div data-glass-motion="bouncy">${at("bouncy", 240, 40, 160, 56)}</div>` +
        `<div style="--ab-motion-press: 0.1">${at("sub", 440, 40, 160, 56)}</div>` +
        at("own", 40, 160, 160, 56, "--ab-motion-press: 0") +
        at(
          "bad",
          240,
          160,
          160,
          56,
          "--ab-motion-press: nonsense; --ab-motion-stiffness: nonsense; --ab-motion-mass: -3",
        ),
    ),
  );
  const press = async (id: string) => {
    const before = await pixels(page, id);
    const [x, y] = await center(page, id);
    await record(page, id, 70);
    await page.mouse.move(x, y);
    await page.mouse.down();
    const frames = await recorded(page);
    const held = { ...(await motion(page, id)), pixels: await pixels(page, id) };
    await page.mouse.up();
    await page.mouse.move(1200, 700);
    await page.evaluate(async () => {
      const h = await import("glass-harness");
      await h.waitFor(() => document.getAnimations().length === 0, 3000).catch(() => {});
    });
    await settle(page);
    return {
      before,
      held,
      peak: Math.max(...frames.map((f) => f.press)),
      paths: [...new Set(frames.map((f) => f.path))],
    };
  };
  const out: Record<string, Awaited<ReturnType<typeof press>>> = {};
  for (const id of ["off", "bouncy", "sub", "own", "bad"]) out[id] = await press(id);
  // Motion switched off for the whole region, then on again.
  const switched = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    const region = document.getElementById("region")!;
    const el = document.getElementById("sub")!;
    region.setAttribute("data-glass-motion", "none");
    await h.frames(4);
    const off = [controller.motion.inspect(el)!.managed, el.getAttribute("data-abgin-motion")];
    region.removeAttribute("data-glass-motion");
    await h.frames(4);
    return { off, on: [controller.motion.inspect(el)!.managed, el.getAttribute("data-abgin-motion")] };
  });
  test.info().annotations.push({ type: "motion-config", description: JSON.stringify({ out, switched }) });
  // Without engine motion the CSS press response applies, on the CSS material while it runs, as before Phase 07.
  expect(out["off"]!.held).toMatchObject({ managed: false, attribute: null, press: 0 });
  expect(out["off"]!.held.transform).toContain("0.97");
  expect(out["bouncy"]!.peak).toBeGreaterThan(1.02);
  expect(out["sub"]!.held.pixels!.covered).toBeLessThan(out["sub"]!.before!.covered * 0.9);
  expect(out["own"]!.held.pixels!.covered).toBeCloseTo(out["own"]!.before!.covered, 2);
  expect(out["bad"]!.held.pixels!.covered).toBeLessThan(out["bad"]!.before!.covered * 0.97);
  for (const id of ["bouncy", "sub", "own", "bad"]) expect(out[id]!.paths, id).toEqual(["layer"]);
  expect(switched.off).toEqual([false, null]);
  expect(switched.on).toEqual([true, "press"]);
  expect(errors).toEqual([]);
});

test("isolation: standard and lite surfaces get no motion attributes, listeners, or GPU modules, and keep their CSS response", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  const out: Record<string, unknown> = {};
  for (const mode of ["standard", "lite"] as const) {
    await page.mouse.move(1200, 700);
    const html = STAGE(at("b", 100, 100, 160, 56, "", 'data-glass-drag="both"'));
    await glassPage(
      page,
      mode === "standard"
        ? html.replace('data-style="glass"', 'data-style="standard"')
        : html.replace('id="region"', 'id="region" data-quality="lite"'),
    );
    requests.length = 0;
    await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { createGlassLoader } = await import("@abgin/glass/loader");
      const { webglBackend } = await import("@abgin/glass/webgl");
      (document.getElementById("src") as HTMLImageElement).src = await h.image("red");
      (window as unknown as { loader: unknown }).loader = createGlassLoader({
        surfaces: await h.manifest(),
        backends: [webglBackend],
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    const [x, y] = await center(page, "b");
    const frames = await page.evaluate(async () => {
      const h = await import("glass-harness");
      return h.counts().frames;
    });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.waitForTimeout(400);
    out[mode] = await page.evaluate(async (frames) => {
      const h = await import("glass-harness");
      const el = document.getElementById("b")!;
      const s = getComputedStyle(el);
      return {
        state: (window as unknown as { loader: { state: string } }).loader.state,
        attribute: el.getAttribute("data-abgin-motion"),
        transform: s.transform,
        touch: s.touchAction,
        translate: s.translate,
        frames: h.counts().frames - frames,
        contexts: h.counts().contexts.filter((c) => c.startsWith("webgl")).length,
        listeners: h.counts().documentListeners,
      };
    }, frames);
    await page.mouse.up();
    (out[mode] as Record<string, unknown>)["modules"] = requests.filter((p) =>
      /controller|engine|motion|spring|gestures|webgl-backend/.test(p),
    );
  }
  test.info().annotations.push({ type: "motion-isolation", description: JSON.stringify(out) });
  for (const [mode, v] of Object.entries(
    out as Record<
      string,
      {
        state: string;
        attribute: string | null;
        transform: string;
        touch: string;
        translate: string;
        frames: number;
        contexts: number;
        modules: string[];
      }
    >,
  )) {
    expect(v, mode).toMatchObject({ state: "idle", attribute: null, touch: "auto", frames: 0, contexts: 0 });
    expect(v.translate, mode).toBe("none");
    expect(v.modules, mode).toEqual([]);
    // The CSS spring press response.
    expect(v.transform, mode).toContain("0.97");
  }
  expect(errors).toEqual([]);
});

test("direction: drags are physical, inline targets follow the direction, and layouts mirror", async ({ page }) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const dir of ["ltr", "rtl"]) {
    await start(page, STAGE(at("d", 300, 180, 160, 56, "", 'data-glass-drag="x"'), `dir="${dir}"`));
    const [x, y] = await center(page, "d");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 6 });
    // Keep the drag held while the press spring settles before reading the shape and canvas.
    await settle(page);
    const dragged = await motion(page, "d");
    expect(dragged).toMatchObject({ dragging: true, path: "layer" });
    const error = await shapeError(page, "d");
    await page.mouse.up();
    await settle(page);
    out[dir] = {
      x: dragged.x,
      error: error.max,
      inline: await page.evaluate(async () => {
        const h = await import("glass-harness");
        const { controller, state } = (window as unknown as { glass: Glass }).glass;
        const el = document.getElementById("d")!;
        const left = el.getBoundingClientRect().left;
        await controller.motion.animate(el, { inline: 30 });
        await h.quiet(state);
        const moved = el.getBoundingClientRect().left - left;
        await controller.motion.animate(el, { inline: 0 });
        return moved;
      }),
    };
  }
  test.info().annotations.push({ type: "motion-direction", description: JSON.stringify(out) });
  const o = out as Record<string, { x: number; error: number; inline: number }>;
  expect(o["ltr"]!.x).toBeGreaterThan(10);
  expect(o["rtl"]!.x).toBeCloseTo(o["ltr"]!.x, 1);
  expect(o["ltr"]!.inline).toBeCloseTo(30, 1);
  expect(o["rtl"]!.inline).toBeCloseTo(-30, 1);
  for (const dir of ["ltr", "rtl"]) expect(o[dir]!.error).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test("motion under transforms: drags and presses on scaled and zoomed surfaces follow the pointer and stay aligned", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  for (const css of ["", "transform: scale(1.5)", "zoom: 1.5", "scale: 0.75"]) {
    await start(
      page,
      STAGE(at("d", 100, 60, 120, 48, "", 'data-glass-drag="both"')).replace(
        "margin: 20px",
        `margin: 20px; transform-origin: 0 0; ${css}`,
      ),
    );
    const before = (await page.locator("#d").boundingBox())!;
    const [x, y] = await center(page, "d");
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y, { steps: 6 });
    await page.waitForTimeout(80);
    const box = (await page.locator("#d").boundingBox())!;
    out[css || "none"] = {
      moved: box.x - before.x,
      k: before.width / 120,
      layer: await page.evaluate(() => {
        const el = document.getElementById("d")!;
        const a = el.getBoundingClientRect();
        const c = el.querySelector("canvas")!.getBoundingClientRect();
        return Math.max(
          Math.abs(a.left + a.width / 2 - c.left - c.width / 2),
          Math.abs(a.top + a.height / 2 - c.top - c.height / 2),
        );
      }),
      path: (await motion(page, "d")).path,
    };
    await page.mouse.up();
    await settle(page);
  }
  test.info().annotations.push({ type: "motion-transforms", description: JSON.stringify(out) });
  for (const [css, v] of Object.entries(
    out as Record<string, { moved: number; k: number; layer: number; path: string }>,
  )) {
    expect(v.path, css).toBe("layer");
    expect(v.layer, css).toBeLessThanOrEqual(0.6);
    // The displacement on screen follows the pointer by the elasticity (0.6 at first), at every scale.
    expect(v.moved, css).toBeGreaterThan(9);
    expect(v.moved, css).toBeLessThan(30 * 0.6);
  }
  expect(errors).toEqual([]);
});

test("context loss and disposal in the middle of motion: the element is restored, nothing sticks, motion works again after recovery", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page, STAGE(at("d", 300, 180, 160, 56, "", 'data-glass-drag="both"') + at("q", 40, 40, 140, 56)));
  const style = await page.evaluate(() => document.getElementById("d")!.getAttribute("style"));
  const [x, y] = await center(page, "d");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 6 });
  await page.waitForTimeout(60);
  const dragging = await motion(page, "d");
  const lost = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("d")!;
    const states: string[] = [];
    state.backend!.simulateContextLoss();
    await h.framesUntil(() => !controller.motion.inspect(el)!.managed, 240);
    states.push(el.getAttribute("style") ?? "");
    const m = controller.motion.inspect(el)!;
    return { states, m, attribute: el.getAttribute("data-abgin-motion"), stats: controller.motion.stats() };
  });
  await page.mouse.up();
  const recovered = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("d")!;
    await h.waitFor(() => state.instances === 2, 8000);
    await h.waitFor(() => controller.motion.inspect(el)!.managed && controller.inspect(el)!.path === "layer", 8000);
    await h.quiet(state);
    controller.motion.press(el, true);
    await h.waitFor(() => controller.motion.inspect(el)!.press === 1, 3000);
    controller.motion.press(el, false);
    await h.waitFor(() => controller.motion.inspect(el)!.press === 0, 3000);
    // Stopped in the middle of motion.
    const q = document.getElementById("q")!;
    const done = controller.motion.animate(q, { x: 80, scale: 1.3 });
    const merged = controller.motion.animate(el, { y: 30 });
    await h.frames(4);
    const moving = q.style.translate !== "" && q.style.scale !== "";
    controller.stop();
    const results = [await done, await merged];
    const frames = h.counts().frames;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      moving,
      results,
      styles: [q.getAttribute("style"), el.getAttribute("style")],
      attributes: document.querySelectorAll("[data-abgin-motion], [data-abgin-shared], [data-abgin-layer]").length,
      frames: h.counts().frames - frames,
      after: await controller.motion.animate(q, { x: 10 }),
    };
  });
  test.info().annotations.push({ type: "motion-loss", description: JSON.stringify({ dragging, lost, recovered }) });
  expect(dragging.dragging).toBe(true);
  // Without its layer the element has only the author's style again.
  expect(lost.states[0]).toBe(style!.replace(" isolation: isolate;", ""));
  expect(lost.m).toMatchObject({ managed: false, dragging: false, pressed: false, x: 0, y: 0 });
  expect(lost.attribute).toBeNull();
  expect(lost.stats).toMatchObject({ channels: 0, pressed: 0 });
  expect(recovered.moving).toBe(true);
  expect(recovered.results).toEqual([false, false]);
  expect(recovered.styles[1]).toBe(style!.replace(" isolation: isolate;", ""));
  expect(recovered.styles[0]).not.toContain("translate");
  expect(recovered.styles[0]).not.toContain("scale");
  expect(recovered.attributes).toBe(0);
  expect(recovered.frames).toBe(0);
  expect(recovered.after).toBe(false);
  expect(errors).toEqual([]);
});

test("idle, listeners, and resources: no frames after rest, one listener set for any number of surfaces, all of it released", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const many = (n: number) =>
    // Keep all 40 surfaces and the 20 concurrent animations, with less raster work per surface.
    Array.from({ length: n }, (_, i) => at(`b${i}`, 10 + (i % 8) * 68, 10 + Math.floor(i / 8) * 44, 60, 32)).join("");
  const counts: Record<string, unknown> = {};
  for (const n of [1, 40]) {
    await start(page, STAGE(many(n)));
    counts[n] = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller } = (window as unknown as { glass: Glass }).glass;
      return { listeners: h.counts().documentListeners, managed: controller.motion.stats().managed };
    });
  }
  // Hovering adds the one pointermove listener and leaving removes it.
  const [x, y] = await center(page, "b3");
  const listeners = () =>
    page.evaluate(async () => {
      const h = await import("glass-harness");
      return h.listenersOn(document);
    });
  const away = await listeners();
  await page.mouse.move(x, y);
  await settle(page);
  const over = await listeners();
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.move(1200, 700);
  await settle(page);
  const left = await listeners();
  const idle = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const b = state.backend!;
    const stats = controller.motion.stats();
    const r0 = {
      frames: h.counts().frames,
      renders: b.renders,
      passes: controller.stats().passes,
      uploads: b.stats().uploads,
    };
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const quiet = {
      frames: h.counts().frames - r0.frames,
      renders: b.renders - r0.renders,
      passes: controller.stats().passes - r0.passes,
    };
    // Check whether all 20 surfaces share one request per browser frame, regardless of refresh rate.
    const before = controller.stats().framesRequested;
    const browserBefore = h.counts().frames;
    const requestFrame = window.requestAnimationFrame.bind(window);
    const frameTimes: number[] = [];
    window.requestAnimationFrame = (callback) =>
      requestFrame((time) => {
        frameTimes.push(time);
        callback(time);
      });
    let completed: boolean[];
    try {
      completed = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          controller.motion.animate(document.getElementById(`b${i}`)!, { scale: 1.1 }),
        ),
      );
      // Let requests queued during the completion frame run. Exclude this test request from the count.
      await new Promise<number>(requestFrame);
    } finally {
      window.requestAnimationFrame = requestFrame;
    }
    const busy = {
      completed: completed.every(Boolean),
      frameRequests: controller.stats().framesRequested - before,
      browserRequests: h.counts().frames - browserBefore - 1,
      frameTimes,
      updates: controller.motion.stats().updates - stats.updates,
      uploads: b.stats().uploads - r0.uploads,
      contexts: h.counts().contexts.filter((c) => c === "webgl2").length,
      capacity: b.stats().capacity,
      maxUpdateMs: controller.motion.stats().maxUpdateMs,
    };
    // The page is hidden in the middle of motion: it ends on its target and asks for no frame.
    const el = document.getElementById("b0")!;
    const done = controller.motion.animate(el, { x: 90 });
    await h.frames(3);
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    const ended = await done;
    await new Promise((resolve) => setTimeout(resolve, 100));
    const hiddenFrames = h.counts().frames;
    await new Promise((resolve) => setTimeout(resolve, 300));
    const hidden = { ended, x: controller.motion.inspect(el)!.x, frames: h.counts().frames - hiddenFrames };
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
    await h.frames(5);
    const before_ = h.counts().documentListeners;
    controller.stop();
    return {
      quiet,
      busy,
      hidden,
      // Playwright's own input listeners are in the count, so what `stop()` released is compared.
      released: before_ - h.counts().documentListeners,
      onDocument: h.listenersOn(document),
    };
  });
  test.info().annotations.push({
    type: "motion-idle",
    description: JSON.stringify({ counts, away, over, left, idle }),
  });
  const c = counts as Record<string, { listeners: number; managed: number }>;
  expect(c["1"]!.managed).toBe(1);
  expect(c["40"]!.managed).toBe(40);
  expect(c["40"]!.listeners).toBe(c["1"]!.listeners);
  expect(JSON.stringify(left)).toBe(JSON.stringify(away));
  expect(over).not.toEqual(away);
  expect(idle.quiet).toEqual({ frames: 0, renders: 0, passes: 0 });
  expect(idle.busy.completed).toBe(true);
  expect(idle.busy.frameRequests).toBeGreaterThan(1);
  expect(idle.busy.frameRequests).toBe(idle.busy.browserRequests);
  expect(new Set(idle.busy.frameTimes).size).toBe(idle.busy.browserRequests);
  expect(idle.busy.uploads).toBe(0);
  expect(idle.busy.contexts).toBe(1);
  expect(idle.busy.capacity).toBe(1);
  expect(idle.hidden).toEqual({ ended: true, x: 90, frames: 0 });
  expect(idle.released).toBe(c["40"]!.listeners);
  expect(idle.onDocument).toBe(0);
  expect(errors).toEqual([]);
});

test.describe("touch input", () => {
  test.use({ hasTouch: true });

  test("touch: swiping over a control scrolls the page and cancels the press; a draggable axis drags, the other scrolls", async ({
    page,
  }, info) => {
    test.skip(info.project.name === "firefox", "Playwright sends real touch gestures through Chromium's protocol only");
    const errors = pageErrors(page);
    await start(
      page,
      STAGE(
        at("b", 60, 160, 160, 56) +
          // The touch starts on a child, which then holds its implicit capture.
          at("x", 300, 160, 160, 56, "", 'data-glass-drag="x"').replace(
            ">x</button>",
            '><span style="display: grid; place-items: center; width: 100%; height: 100%">x</span></button>',
          ),
      ) + '<div style="height: 3000px"></div>',
    );
    const client = await page.context().newCDPSession(page);
    const swipe = async (id: string, dx: number, dy: number) => {
      await page.evaluate(() => {
        window.scrollTo(0, 0);
      });
      await settle(page);
      const [cx, cy] = await center(page, id);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
        client.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x, y }],
        });
      await record(page, id, 50);
      await touch("touchStart", cx, cy);
      await page.waitForTimeout(60);
      const down = await motion(page, id);
      for (let i = 1; i <= 8; i++) {
        await touch("touchMove", cx + (dx * i) / 8, cy + (dy * i) / 8);
        await page.waitForTimeout(16);
      }
      const during = { ...(await motion(page, id)), scroll: await page.evaluate(() => window.scrollY) };
      await touch("touchEnd", cx + dx, cy + dy);
      await recorded(page);
      await settle(page);
      return { down, during, after: await motion(page, id) };
    };
    const ordinary = await swipe("b", 0, -90);
    const across = await swipe("x", 0, -90);
    const along = await swipe("x", 90, 0);
    // A touch drag ends without a click, so the next activation is a real one.
    const clicks = await page.evaluate(() => {
      const el = document.getElementById("x")!;
      let count = 0;
      el.addEventListener("click", () => count++);
      el.click();
      return count;
    });
    test.info().annotations.push({ type: "motion-touch", description: JSON.stringify({ ordinary, across, along }) });
    // Pressed by the touch, released when the browser takes the gesture for scrolling.
    expect(ordinary.down.pressed).toBe(true);
    expect(ordinary.during.scroll).toBeGreaterThan(20);
    expect(ordinary.during).toMatchObject({ pressed: false, dragging: false });
    expect(across.during.scroll).toBeGreaterThan(20);
    expect(across.during).toMatchObject({ dragging: false, x: 0 });
    expect(along.during).toMatchObject({ dragging: true, scroll: 0 });
    expect(along.during.x).toBeGreaterThan(15);
    expect(clicks).toBe(1);
    for (const v of [ordinary, across, along])
      expect(v.after).toMatchObject({ pressed: false, dragging: false, x: 0, press: 0 });
    expect(errors).toEqual([]);
  });
});

test("pen: hover light, press, native click, and drag with its own threshold", async ({ page }, info) => {
  test.skip(info.project.name === "firefox", "Playwright sends pen input through Chromium's protocol only");
  const errors = pageErrors(page);
  await start(page, STAGE(at("b", 60, 160, 160, 56) + at("x", 300, 160, 160, 56, "", 'data-glass-drag="x"')));
  await page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { events: string[] }).events = log;
    for (const id of ["b", "x"])
      for (const type of ["pointerdown", "click"])
        document.getElementById(id)!.addEventListener(type, (e) => {
          log.push(`${id} ${type} ${(e as PointerEvent).pointerType}`);
        });
  });
  const client = await page.context().newCDPSession(page);
  const pen = (type: "mouseMoved" | "mousePressed" | "mouseReleased", x: number, y: number, down: boolean) =>
    client.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: type === "mouseMoved" && !down ? "none" : "left",
      buttons: down ? 1 : 0,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "pen",
    });
  const [bx, by] = await center(page, "b");
  await pen("mouseMoved", bx - 10, by, false);
  await pen("mouseMoved", bx, by, false);
  await page.waitForTimeout(400);
  const hovered = await motion(page, "b");
  await pen("mousePressed", bx, by, true);
  await page.waitForTimeout(400);
  const pressed = await motion(page, "b");
  await pen("mouseReleased", bx, by, false);
  const [x, y] = await center(page, "x");
  await pen("mouseMoved", x, y, false);
  await pen("mousePressed", x, y, true);
  await pen("mouseMoved", x + 5, y, true);
  await page.waitForTimeout(60);
  const below = await motion(page, "x");
  for (let i = 1; i <= 8; i++) await pen("mouseMoved", x + 5 + i * 10, y, true);
  await page.waitForTimeout(60);
  const dragged = await motion(page, "x");
  await pen("mouseReleased", x + 85, y, false);
  await pen("mouseMoved", 700, 400, false);
  await settle(page);
  const after = [await motion(page, "b"), await motion(page, "x")];
  const events = await page.evaluate(() => (window as unknown as { events: string[] }).events);
  test.info().annotations.push({
    type: "motion-pen",
    description: JSON.stringify({ hovered, pressed, below, dragged, after, events }),
  });
  expect(hovered).toMatchObject({ hovered: true, pressed: false });
  expect(hovered.glow).toBeGreaterThan(0.5);
  expect(pressed).toMatchObject({ pressed: true, path: "layer" });
  expect(pressed.press).toBeGreaterThan(0.95);
  expect(below).toMatchObject({ dragging: false, pressed: true, x: 0 });
  expect(dragged).toMatchObject({ dragging: true, pressed: false, path: "layer" });
  expect(dragged.x).toBeGreaterThan(15);
  for (const v of after) expect(v).toMatchObject({ pressed: false, dragging: false, hovered: false, x: 0, press: 0 });
  // A press is a native click; the drag is not.
  expect(events).toEqual(["b pointerdown pen", "b click pen", "x pointerdown pen"]);
  expect(errors).toEqual([]);
});

test("motion page (apps/playground/motion.html): every control drives the implementation", async ({ page }) => {
  const errors = pageErrors(page);
  await page.setViewportSize({ width: 1280, height: 2600 });
  await page.goto("/apps/playground/dist/motion.html?software", { waitUntil: "domcontentloaded" });
  // This scenario exercises the controls and rendered layers. The performance suite drives adaptive quality.
  await page.locator("#scenes").evaluate((scenes) => {
    scenes.setAttribute("data-quality", "balanced");
  });
  await page.locator("html[data-ready]").waitFor({ state: "attached" });
  const status = page.locator("#status");
  const diagnostics = page.locator("#diagnostics");
  await expect(status).toContainText("webgl2 ready", { timeout: 10000 });
  await expect(diagnostics).toContainText(/button\s+layer\s+layer/, { timeout: 8000 });
  // Transforms: each layer has its surface's width on screen; a rotation keeps the CSS material.
  const widths = async () => {
    const text = (await diagnostics.textContent()) ?? "";
    const rows: Record<string, [string, number, number]> = {};
    for (const line of text.split("\n")) {
      const m = /^(.{13}) (layer|group)\s+\S+\s+[\d.]+x[\d.]+\s+(\d+)\s+(\d+|-)/.exec(line);
      if (m) rows[m[1]!.trim()] = [m[2]!, Number(m[3]), Number(m[4])];
    }
    return rows;
  };
  await expect(diagnostics).toContainText(/nested\s+layer/, { timeout: 8000 });
  const rows = await widths();
  for (const name of ["scale 1.5", "scale 0.75", "scale prop", "parent", "zoomed", "nested"]) {
    expect(rows[name], name).toBeDefined();
    expect(Math.abs(rows[name]![1] - rows[name]![2]), name).toBeLessThanOrEqual(1);
  }
  await expect(diagnostics).toContainText(/rotated\s+css\s+transform-unsupported/);
  await page.locator('input[name="parent-scale"]').fill("1.75");
  await page.locator('input[name="zoom"]').fill("0.75");
  await expect(diagnostics).toContainText(/parent\s+layer\s+layer\s+1\.75x1\.75/);
  await expect(diagnostics).toContainText(/zoomed\s+layer\s+layer\s+0\.75x0\.75/);
  // Press: the token changes how far the drawn shape compresses.
  const button = page.locator('[data-label="button"]');
  const covered = () =>
    button.evaluate((el) => {
      const c = el.querySelector("canvas")!;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 127) n++;
      return n;
    });
  const rest = await covered();
  await page.locator('input[name="press"]').fill("0.2");
  await button.hover();
  await page.mouse.down();
  await expect(diagnostics).toContainText(/button\s+layer.*1\.00\s+1\.00.*pressed/, { timeout: 4000 });
  const pressed = await covered();
  await page.mouse.up();
  expect(pressed).toBeLessThan(rest * 0.92);
  await expect(page.locator("#clicked")).toHaveText("button");
  // Drag.
  const drag = (await page.locator('[data-label="drag"]').boundingBox())!;
  await page.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2);
  await page.mouse.down();
  await page.mouse.move(drag.x + drag.width / 2 + 60, drag.y + drag.height / 2, { steps: 6 });
  await expect(diagnostics).toContainText(/^drag\s.*dragging/m, { timeout: 4000 });
  await page.mouse.up();
  await expect(diagnostics).not.toContainText(/dragging/, { timeout: 4000 });
  // Morph and merge tokens, animate(), and the animated scale.
  const action = (name: string) => page.locator(`[data-action="${name}"]`);
  await action("morph").click();
  await expect
    .poll(() => page.evaluate(() => document.querySelector("#morph")!.hasAttribute("data-abgin-shared")))
    .toBe(true);
  await action("expand").click();
  await expect
    .poll(() => page.evaluate(() => document.querySelector("#expand")!.hasAttribute("data-abgin-shared")))
    .toBe(true);
  await action("merge").click();
  await expect(diagnostics).toContainText(/home\s+group\s+group/);
  await action("move").click();
  await expect(diagnostics).toContainText(/profile\s+group.*70\.0/, { timeout: 4000 });
  await action("cancel").click();
  await expect(diagnostics).toContainText(/profile\s+group.*\s0\.0\s+0\.0\s+managed\n?/, { timeout: 4000 });
  await action("scale").click();
  await expect(diagnostics).toContainText(/animated\s+layer\s+layer\s+1\.(?!00)/, { timeout: 4000 });
  await expect(diagnostics).toContainText(/animated\s+layer\s+layer\s+1\.00x1\.00/, { timeout: 6000 });
  // Preference, preset, design, renderer.
  const radio = (name: string) => page.getByRole("radio", { name, exact: true });
  await radio("reduced").check();
  await expect(diagnostics).toContainText(/button\s+layer.*reduced/);
  await radio("none").check();
  await expect(diagnostics).toContainText(/button\s+layer.*css/);
  await radio("bouncy").check();
  await radio("auto").check();
  await expect(diagnostics).toContainText(/button\s+layer.*managed/);
  await radio("rtl").check();
  await radio("dark").check();
  await expect(diagnostics).toContainText(/button\s+layer.*managed/, { timeout: 4000 });
  await radio("CSS material only").check();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.querySelectorAll("[data-abgin-layer], [data-abgin-shared], [data-abgin-motion]").length,
      ),
    )
    .toBe(0);
  await radio("standard").check();
  await expect(diagnostics).toContainText("not registered");
  expect(errors).toEqual([]);
});
