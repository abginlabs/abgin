// User preferences while the engine runs (Phase 08): every one can change at any time, by the system or by an attribute.
// The optical work stops at once, nothing stays deformed, focus stays, and the glass returns when the preference does.
// prefers-reduced-transparency and prefers-contrast are emulated through Chromium's protocol; Firefox runs the attribute
// alternatives and what Playwright emulates there.

import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { pageErrors } from "./helpers.ts";

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
  canvas: HTMLCanvasElement;
  running: boolean;
}

// These tests load the GPU: one worker per browser.
test.describe.configure({ mode: "default", timeout: 120_000 });

/** A canvas source that can be redrawn every frame, a press and drag target, a morph, and a group. */
const STAGE = `
  <div style="position: relative; width: 800px; height: 420px; margin: 20px">
    <canvas id="src" data-backdrop-source width="800" height="420" style="position: absolute; inset: 0"></canvas>
    <div id="region" data-appearance="glass" data-theme="light">
      <button type="button" class="btn" id="b" data-glass-drag="x" style="position: absolute; left: 40px; top: 40px; width: 160px; height: 56px">Button</button>
      <button type="button" class="btn" id="m" data-glass-morph="circle" style="position: absolute; left: 240px; top: 40px; width: 200px; height: 56px">Morph</button>
      <div id="g" data-glass-group style="position: absolute; left: 40px; top: 160px; display: flex; gap: 12px; --ab-glass-merge-distance: 0px">
        <button type="button" class="btn btn-circle" id="g0" style="width: 60px; height: 60px">1</button>
        <button type="button" class="btn btn-circle" id="g1" style="width: 60px; height: 60px">2</button>
      </div>
    </div>
  </div>`;

async function start(page: Page): Promise<void> {
  await page.mouse.move(1270, 710);
  await glassPage(page, STAGE);
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const canvas = document.getElementById("src") as HTMLCanvasElement;
    const x = canvas.getContext("2d")!;
    const paint = (t: number) => {
      x.fillStyle = `hsl(${(t / 20) % 360} 60% 45%)`;
      x.fillRect(0, 0, 800, 420);
    };
    paint(0);
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor, gracePeriod: 400 });
    const glass: Glass = { controller, state, canvas, running: false };
    (window as unknown as { glass: Glass }).glass = glass;
    const tick = (t: number) => {
      if (glass.running) {
        paint(t);
        controller.invalidateSource(canvas);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await h.waitFor(() => controller.stats().layered >= 2 && controller.stats().groups === 1, 8000);
    await h.quiet(state);
  });
}

const read = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    await h.frames(4);
    const b = document.getElementById("b")!;
    const style = getComputedStyle(b);
    return {
      paths: ["b", "m", "g0", "g1"].map((id) => controller.inspect(document.getElementById(id)!)!.path),
      reason: controller.inspect(b)!.pathReason,
      canvases: document.querySelectorAll("[data-abgin-layer]").length,
      attributes: document.querySelectorAll("[data-abgin-motion], [data-abgin-shared]").length,
      renders: state.backend?.renders ?? 0,
      backend: controller.stats().backend.state,
      filter: style.backdropFilter || "none",
      alpha: window.probe.rgba(style.backgroundColor)[3],
      focus: document.activeElement?.id ?? "",
    };
  });

const GLASS = ["layer", "layer", "group", "group"];
/** The glass is back (transitions ended, backend ready). */
const back = (page: Page) =>
  page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    await h.waitFor(() => controller.stats().layered >= 2 && controller.stats().groups === 1, 8000);
    await h.quiet(state);
  });

type Switch = (on: boolean) => Promise<void>;

test("transparency, contrast, and forced colors: optical work stops at once, the backend is released, and the glass returns", async ({
  page,
}, info) => {
  const errors = pageErrors(page);
  await start(page);
  const chromium = info.project.name !== "firefox";
  const client: CDPSession | null = chromium ? await page.context().newCDPSession(page) : null;
  const attribute =
    (target: string, name: string, value: string): Switch =>
    async (on) => {
      await page.evaluate(
        ([target, name, value, on]) => {
          const el = target === "root" ? document.documentElement : document.getElementById(target as string)!;
          if (on) el.setAttribute(name as string, value as string);
          else el.removeAttribute(name as string);
        },
        [target, name, value, on],
      );
    };
  const switches: [string, Switch][] = [
    ["data-transparency on the root", attribute("root", "data-transparency", "reduced")],
    ["data-transparency on a region", attribute("region", "data-transparency", "reduced")],
    ["forced colors", (on) => page.emulateMedia({ forcedColors: on ? "active" : "none" })],
  ];
  if (client) {
    switches.push(
      ["prefers-contrast", (on) => page.emulateMedia({ contrast: on ? "more" : "no-preference" })],
      [
        "prefers-reduced-transparency",
        async (on) => {
          await client.send("Emulation.setEmulatedMedia", {
            features: [{ name: "prefers-reduced-transparency", value: on ? "reduce" : "no-preference" }],
          });
        },
      ],
    );
  }
  const out: Record<string, unknown> = {};
  for (const [name, set] of switches) {
    await page.locator("#b").focus();
    const before = await read(page);
    // The source changes in every frame, so glass would be drawn in every frame.
    await page.evaluate(() => {
      (window as unknown as { glass: Glass }).glass.running = true;
    });
    await page.waitForTimeout(200);
    await set(true);
    const during = await read(page);
    await page.waitForTimeout(400);
    const later = await read(page);
    await page.waitForTimeout(700);
    const released = await read(page);
    const idle = await page.evaluate(async () => {
      const { controller } = (window as unknown as { glass: Glass }).glass;
      const a = controller.stats();
      await new Promise((resolve) => setTimeout(resolve, 600));
      const b = controller.stats();
      return { resources: b.backend.resources, renders: b.passes - a.passes };
    });
    await page.evaluate(() => {
      (window as unknown as { glass: Glass }).glass.running = false;
    });
    await set(false);
    await back(page);
    const returned = await read(page);
    out[name] = { before, during, later, released, idle, returned };
  }
  test.info().annotations.push({ type: "preference-transparency", description: JSON.stringify(out) });
  for (const [name, v] of Object.entries(
    out as Record<
      string,
      Record<"before" | "during" | "later" | "released" | "returned", Awaited<ReturnType<typeof read>>> & {
        idle: { resources: number };
      }
    >,
  )) {
    expect(v.before, name).toMatchObject({ paths: GLASS, focus: "b" });
    for (const state of [v.during, v.later, v.released])
      expect(state, name).toMatchObject({
        paths: ["css", "css", "css", "css"],
        canvases: 0,
        attributes: 0,
        focus: "b",
      });
    // Opaque enough to read on any backdrop, without a filter, after the color transition.
    expect(v.released.filter, name).toBe("none");
    if (name !== "forced colors") expect(v.released.alpha, name).toBe(1);
    // No render once the preference applied, and the GPU is released after the grace period.
    expect(v.later.renders, name).toBe(v.during.renders);
    expect(v.released.backend, name).toBe("none");
    expect(v.idle.resources, name).toBe(0);
    expect(v.returned, name).toMatchObject({ paths: GLASS, focus: "b" });
  }
  expect(errors).toEqual([]);
});

test("reduced motion in the middle of everything: presses, drags, morphs, and merges end in a valid state and nothing runs", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const out: Record<string, unknown> = {};
  const modes: [string, Switch][] = [
    ["media", (on) => page.emulateMedia({ reducedMotion: on ? "reduce" : "no-preference" })],
    [
      "attribute",
      (on) =>
        page.evaluate((on) => {
          document.documentElement.setAttribute("data-motion", on ? "reduced" : "auto");
        }, on),
    ],
  ];
  for (const [mode, set] of modes) {
    await start(page);
    const rest = await page.evaluate(() => ({
      box: document.getElementById("b")!.getBoundingClientRect().left,
      style: document.getElementById("b")!.getAttribute("style"),
    }));
    // A drag, a morph, a merge, and a moving member at the same time.
    const box = (await page.locator("#b").boundingBox())!;
    await page.mouse.move(box.x + 80, box.y + 28);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 28, { steps: 6 });
    await page.evaluate(() => {
      const { controller } = (window as unknown as { glass: Glass }).glass;
      const w = window as unknown as { done: Promise<boolean[]> };
      w.done = Promise.all([
        controller.motion.animate(document.getElementById("m")!, { morph: 0 }),
        controller.motion.merge(document.getElementById("g")!, 24),
        controller.motion.animate(document.getElementById("g1")!, { x: 40 }),
      ]);
    });
    await page.waitForTimeout(40);
    await set(true);
    const during = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller } = (window as unknown as { glass: Glass }).glass;
      await h.frames(4);
      const b = controller.motion.inspect(document.getElementById("b")!)!;
      return {
        channels: controller.motion.stats().channels,
        drag: [b.dragging, b.x, b.press, b.reduced],
        morph: controller.inspect(document.getElementById("m")!)!.shape.morph,
        member: controller.motion.inspect(document.getElementById("g1")!)!.x,
      };
    });
    await page.mouse.move(box.x + 260, box.y + 28, { steps: 4 });
    await page.mouse.up();
    const after = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      // The pointer release and preference change can leave a frame-based layout watcher running.
      await h.frames(40);
      await h.quiet(state);
      const a = controller.stats();
      const renders = state.backend!.renders;
      await new Promise((resolve) => setTimeout(resolve, 700));
      const b = controller.stats();
      const el = document.getElementById("b")!;
      const m = controller.motion.inspect(el)!;
      return {
        idle: [b.passes - a.passes, b.framesRequested - a.framesRequested, state.backend!.renders - renders],
        box: el.getBoundingClientRect().left,
        style: el.getAttribute("style"),
        state: [m.pressed, m.dragging, m.press, m.x, m.moving],
        pointer: getComputedStyle(el).touchAction,
      };
    });
    // Feedback stays understandable: pressed shows as light and color, without movement.
    await page.mouse.move(box.x + 80, box.y + 28);
    await page.mouse.down();
    await page.waitForTimeout(120);
    const pressed = await page.evaluate(() => {
      const { controller } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("b")!;
      const m = controller.motion.inspect(el)!;
      return { pressed: m.pressed, press: m.press, glow: m.glow, transform: getComputedStyle(el).transform };
    });
    await page.mouse.up();
    await page.mouse.move(1270, 710);
    await set(false);
    const returned = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      await h.frames(4);
      const el = document.getElementById("b")!;
      const p = controller.motion.animate(el, { x: 30 });
      await h.frames(2);
      const moving = controller.motion.inspect(el)!.moving;
      await p;
      await controller.motion.animate(el, { x: 0 });
      await h.quiet(state);
      return moving;
    });
    out[mode] = { rest, during, after, pressed, returned };
  }
  test.info().annotations.push({ type: "preference-motion", description: JSON.stringify(out) });
  for (const [mode, value] of Object.entries(out)) {
    const v = value as {
      rest: { box: number; style: string };
      during: { channels: number; drag: unknown[]; morph: number; member: number };
      after: { idle: number[]; box: number; style: string; state: unknown[]; pointer: string };
      pressed: { pressed: boolean; press: number; glow: number; transform: string };
      returned: boolean;
    };
    expect(v.during, mode).toEqual({ channels: 0, drag: [false, 0, 0, true], morph: 0, member: 40 });
    expect(v.after.idle, mode).toEqual([0, 0, 0]);
    expect(v.after.box, mode).toBe(v.rest.box);
    expect(v.after.style, mode).toBe(v.rest.style);
    expect(v.after.state, mode).toEqual([false, false, 0, 0, false]);
    // Dragging is off, so the axis belongs to scrolling again.
    expect(v.after.pointer, mode).toBe("auto");
    expect(v.pressed, mode).toMatchObject({ pressed: true, press: 0, transform: "none" });
    expect(v.pressed.glow, mode).toBeGreaterThan(0.5);
    expect(v.returned, mode).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("CSS press feedback with reduced motion: the color changes, nothing moves (standard and lite)", async ({
  page,
}) => {
  await glassPage(
    page,
    `<div data-theme="light"><button type="button" class="btn" id="standard">Standard</button>
     <span data-appearance="glass" data-quality="lite"><button type="button" class="btn" id="lite">Lite</button></span></div>`,
  );
  for (const reduced of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    for (const id of ["standard", "lite"]) {
      const target = page.locator(`#${id}`);
      await page.mouse.move(1200, 700);
      // Wait for the previous pointer interaction's transitions to finish.
      await target.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
      const rest = await target.evaluate((el) => getComputedStyle(el).backgroundColor);
      await target.hover();
      await page.mouse.down();
      try {
        await expect
          .poll(
            () =>
              target.evaluate((el, rest) => {
                const style = getComputedStyle(el);
                const scale = style.transform;
                const color = style.backgroundColor !== rest;
                return {
                  active: el.matches(":active"),
                  settled: el.getAnimations().every((a) => a.playState === "idle" || a.playState === "finished"),
                  scale,
                  color,
                };
              }, rest),
            { message: `${id} with reduced motion ${reduced}` },
          )
          .toEqual({
            active: true,
            settled: true,
            scale: reduced ? "matrix(1, 0, 0, 1, 0, 0)" : "matrix(0.97, 0, 0, 0.97, 0, 0)",
            color: true,
          });
      } finally {
        await page.mouse.up();
      }
    }
  }
});

test("precedence: the system can only reduce, an author can reduce further, and explicit themes win over the system", async ({
  page,
}) => {
  await glassPage(
    page,
    `<div id="plain" data-motion="auto" data-transparency="auto" data-appearance="glass"><button class="btn">a</button></div>
     <div data-motion="reduced" data-transparency="reduced" data-appearance="glass"><div id="nested" data-motion="auto" data-transparency="auto"><button class="btn">b</button></div></div>
     <div id="light" data-theme="light"></div><div id="dark" data-theme="dark"></div><div id="auto" data-theme="auto"></div>`,
  );
  const state = () =>
    page.evaluate(async () => {
      const { resolve } = await import("@abgin/core/config");
      const of = (id: string) => {
        const el = document.getElementById(id)!;
        const r = resolve(el);
        const button = el.querySelector(".btn");
        return {
          motion: r.reducedMotion,
          scale: getComputedStyle(el).getPropertyValue("--ab-motion-scale").trim(),
          transparency: r.reducedTransparency,
          filter: button ? getComputedStyle(button).backdropFilter === "none" : null,
          scheme: r.colorScheme,
          css: getComputedStyle(el).colorScheme,
        };
      };
      return { plain: of("plain"), nested: of("nested"), light: of("light"), dark: of("dark"), auto: of("auto") };
    });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  const normal = await state();
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  const system = await state();
  expect(normal.plain).toMatchObject({ motion: false, scale: "1", transparency: false, filter: false });
  expect(normal.nested).toMatchObject({ motion: true, scale: "0", transparency: true, filter: true });
  expect([normal.light.css, normal.dark.css, normal.auto.css]).toEqual(["light", "dark", "light"]);
  // The system's preference reduces everything; `auto` cannot undo it.
  expect(system.plain).toMatchObject({ motion: true, scale: "0" });
  expect(system.nested).toMatchObject({ motion: true, scale: "0" });
  expect([system.light.css, system.dark.css, system.auto.css]).toEqual(["light", "dark", "dark"]);
  expect([system.light.scheme, system.dark.scheme, system.auto.scheme]).toEqual(["light", "dark", "dark"]);
});

test("repeated and rapid preference, theme, and direction changes leak nothing and end idle", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page);
  const r = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const root = document.documentElement;
    const region = document.getElementById("region")!;
    const snapshot = () => ({
      observers: h.counts().observers,
      listeners: h.documentListeners(),
      layers: document.querySelectorAll("[data-abgin-layer]").length,
      live: h.counts().contexts.filter((c) => c === "webgl2").length,
    });
    const before = snapshot();
    const steps: (() => void)[] = [
      () => {
        root.dataset["transparency"] = "reduced";
      },
      () => {
        root.dir = "rtl";
      },
      () => {
        root.dataset["transparency"] = "auto";
      },
      () => {
        region.dataset["theme"] = "dark";
      },
      () => {
        root.dataset["motion"] = "reduced";
      },
      () => {
        root.dir = "ltr";
      },
      () => {
        root.dataset["motion"] = "auto";
      },
      () => {
        region.dataset["theme"] = "light";
      },
      () => {
        region.dataset["quality"] = "lite";
      },
      () => {
        delete region.dataset["quality"];
      },
    ];
    for (let i = 0; i < 60; i++) {
      steps[i % steps.length]!();
      if (i % 3 === 0) await h.frame();
    }
    await h.waitFor(() => controller.stats().layered >= 2 && controller.stats().groups === 1, 8000);
    await h.quiet(state);
    await new Promise((resolve) => setTimeout(resolve, 700));
    const after = snapshot();
    const a = controller.stats();
    await new Promise((resolve) => setTimeout(resolve, 800));
    const b = controller.stats();
    const idle = [b.passes - a.passes, b.framesRequested - a.framesRequested];
    controller.stop();
    return { before, after, idle, stopped: { ...snapshot(), resources: controller.stats().backend.resources } };
  });
  test.info().annotations.push({ type: "preference-churn", description: JSON.stringify(r) });
  expect({ ...r.after, live: 0 }).toEqual({ ...r.before, live: 0 });
  expect(r.idle).toEqual([0, 0]);
  expect(r.stopped).toMatchObject({
    observers: { MutationObserver: 0, IntersectionObserver: 0, ResizeObserver: 0 },
    layers: 0,
    resources: 0,
  });
  expect(errors).toEqual([]);
});

test("a system theme change redraws the glass and keeps it legible", async ({ page }) => {
  const errors = pageErrors(page);
  await page.emulateMedia({ colorScheme: "light" });
  await start(page);
  await page.evaluate(() => {
    document.getElementById("region")!.dataset["theme"] = "auto";
  });
  const out: Record<string, { label: string; min: number; below: number; paths: string[] }> = {};
  for (const scheme of ["light", "dark", "light"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(450);
    await back(page);
    out[`${scheme} ${Object.keys(out).length}`] = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("b")!;
      const c = await h.layerContrast(el);
      return {
        label: getComputedStyle(el).color,
        min: c.min,
        below: c.below,
        paths: ["b", "m", "g0", "g1"].map((id) => controller.inspect(document.getElementById(id)!)!.path),
      };
    });
  }
  test.info().annotations.push({ type: "preference-scheme", description: JSON.stringify(out) });
  const list = Object.values(out);
  expect(list[0]!.label).not.toBe(list[1]!.label);
  expect(list[2]!.label).toBe(list[0]!.label);
  for (const v of list) {
    expect(v.paths).toEqual(GLASS);
    expect(v.min).toBeGreaterThanOrEqual(4.5);
    expect(v.below).toBe(0);
  }
  expect(errors).toEqual([]);
});
