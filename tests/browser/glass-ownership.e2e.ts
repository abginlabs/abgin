// Author-controlled transforms (Phase 08, D-82). While the engine moves or scales an element it owns the element's inline
// `translate` and `scale`; what the application writes to them meanwhile must neither be lost nor corrupt hit testing.
// Every frame of every case checks that the layer is on the element and that the element receives the pointer.

import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { pageErrors } from "./helpers.ts";

interface Glass {
  controller: import("@abgin/glass").GlassController;
  state: import("glass-harness").WebGLState;
}

// These tests load the GPU: one worker per browser.
test.describe.configure({ mode: "default", timeout: 120_000 });

const STAGE = (style = "", css = "", attributes = "") => `
  <style>${css}</style>
  <div style="position: relative; width: 800px; height: 420px; margin: 20px">
    <img id="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 800px; height: 420px; object-fit: fill">
    <div data-appearance="glass" data-theme="light"><button type="button" class="btn" id="s" ${attributes} style="position: absolute; left: 200px; top: 150px; width: 160px; height: 56px; ${style}">Glass</button></div>
  </div>`;

function warnings(page: Page): string[] {
  const list: string[] = [];
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "warning" && message.text().startsWith("Abgin:")) list.push(message.text());
  });
  return list;
}

async function start(page: Page, body: string): Promise<void> {
  await page.mouse.move(1270, 710);
  await glassPage(page, body);
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const img = document.getElementById("src") as HTMLImageElement;
    img.src = await h.image("red", "blue", 800, 420);
    await img.decode();
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    (window as unknown as { glass: Glass }).glass = { controller, state };
    const el = document.getElementById("s")!;
    await h
      .waitFor(() => {
        const i = controller.inspect(el);
        return i !== null && (i.path === "layer" || i.pathReason === "geometry-animating");
      }, 8000)
      .catch(() => {});
    await h.quiet(state);
  });
}

interface Outcome {
  done: unknown;
  frames: number;
  /** Frames in which the layer was not on the element, or the element did not receive the pointer at its center. */
  misaligned: number;
  missed: number;
  paths: string[];
  /** Left edge per frame, relative to the start. */
  x: number[];
  /** Computed values when the motion came to rest on its target, and inline style after it returned to 0. */
  at: { translate: string; scale: string; left: number; top: number; width: number };
  rest: { style: string; translate: string; scale: string; left: number; top: number; width: number };
  conflict: string | null;
}

/** Animates to `targets`, runs `change` (a statement about `el`) in the sixth frame, waits for rest, and animates back. */
async function run(
  page: Page,
  targets: Readonly<Record<string, number>>,
  change = "",
  back: Readonly<Record<string, number>> = { x: 0, scale: 1 },
): Promise<Outcome> {
  await page.evaluate(`window.change = (el) => { ${change} }`);
  return page.evaluate(
    async ({ targets, back }) => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("s")!;
      const origin = el.getBoundingClientRect();
      const out = { misaligned: 0, missed: 0, paths: new Set<string>(), x: [] as number[] };
      const look = () => {
        const r = el.getBoundingClientRect();
        const layer = el.querySelector<HTMLCanvasElement>(":scope > canvas");
        const c = layer?.style.visibility === "hidden" ? undefined : layer?.getBoundingClientRect();
        if (
          c &&
          (Math.abs(c.left + c.width / 2 - r.left - r.width / 2) > 0.6 ||
            Math.abs(c.top + c.height / 2 - r.top - r.height / 2) > 0.6)
        )
          out.misaligned++;
        if (document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) !== el) out.missed++;
        out.paths.add(controller.inspect(el)!.path);
        out.x.push(Math.round((r.left - origin.left) * 10) / 10);
      };
      const read = () => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          translate: s.translate,
          scale: s.scale,
          left: Math.round(r.left - origin.left),
          top: Math.round(r.top - origin.top),
          width: Math.round(r.width),
        };
      };
      const follow = async (p: Promise<boolean>, change?: (el: HTMLElement) => void) => {
        let result: unknown = "pending";
        void p.then((v) => (result = v));
        for (let i = 0; i < 400; i++) {
          await h.frame();
          look();
          if (i === 6) change?.(el);
          if (
            i > 8 &&
            result !== "pending" &&
            controller.motion.stats().channels === 0 &&
            el.getAnimations().every((a) => !("transitionProperty" in a) || a.playState === "finished")
          )
            break;
        }
        await h.frames(4);
        await h.quiet(state);
        look();
        return result;
      };
      const { change } = window as unknown as { change: (el: HTMLElement) => void };
      const done = await follow(controller.motion.animate(el, targets), change);
      const at = read();
      const conflict = controller.motion.inspect(el)!.conflict;
      const frames = out.x.length;
      await follow(controller.motion.animate(el, back));
      const rest = { style: el.getAttribute("style") ?? "", ...read() };
      return { done, frames, ...out, paths: [...out.paths], at, rest, conflict };
    },
    { targets, back },
  );
}

const check = (v: Outcome, name: string) => {
  expect([v.misaligned, v.missed], name).toEqual([0, 0]);
};

test("values the application writes during motion are kept: composed while the element moves, and what remains at rest", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const log = warnings(page);
  const out: Record<string, Outcome> = {};
  const cases: readonly [string, string, string, string][] = [
    ["plain", "", "", ""],
    ["translate", "", "", "el.style.translate = '0px 30px'"],
    ["scale", "", "", "el.style.scale = '1.25'"],
    ["both", "", "", "el.style.translate = '10px 20px'; el.style.scale = '0.8'"],
    ["removed", "translate: 0 24px", "", "el.style.translate = ''"],
    ["replaced", "translate: 0 24px", "", "el.style.translate = '0px 48px'"],
    ["class", "", ".shift { translate: 0 25px }", "el.classList.add('shift')"],
    ["transform", "", "", "el.style.transform = 'translateY(16px)'"],
    ["style attribute rewritten", "", "", "el.setAttribute('style', el.dataset.original)"],
  ];
  for (const [name, style, css, change] of cases) {
    await start(page, STAGE(style, css));
    await page.evaluate(() => {
      const el = document.getElementById("s")!;
      // What a framework would write back.
      el.dataset["original"] =
        "position: absolute; left: 200px; top: 150px; width: 160px; height: 56px; translate: 0px 12px";
    });
    out[name] = await run(page, { x: 90 }, change);
  }
  // Written while the element rests on a displacement.
  await start(page, STAGE());
  const displaced = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (window as unknown as { glass: Glass }).glass;
    const el = document.getElementById("s")!;
    const origin = el.getBoundingClientRect();
    await controller.motion.animate(el, { x: 90 });
    await h.frames(3);
    el.style.translate = "0px 30px";
    await h.frames(1);
    const r = el.getBoundingClientRect();
    const c = el.querySelector("canvas")!.getBoundingClientRect();
    const during = {
      x: Math.round(r.left - origin.left),
      y: Math.round(r.top - origin.top),
      off: Math.abs(c.top - r.top),
    };
    await h.quiet(state);
    await controller.motion.animate(el, { x: 0 });
    await h.frames(3);
    return { during, translate: el.style.translate };
  });
  test.info().annotations.push({ type: "ownership-writes", description: JSON.stringify({ out, displaced }) });
  for (const [name, v] of Object.entries(out)) {
    check(v, name);
    expect(v.done, name).toBe(true);
    expect(v.conflict, name).toBeNull();
    expect(v.at.left, name).toBe(name === "both" ? 100 + 16 : name === "scale" ? 90 - 20 : 90);
  }
  expect(out["plain"]!.rest).toMatchObject({ translate: "none", scale: "none", left: 0, top: 0, width: 160 });
  expect(out["plain"]!.rest.style).not.toContain("translate");
  expect(out["translate"]!.at.top).toBe(30);
  expect(out["translate"]!.rest).toMatchObject({ translate: "0px 30px", left: 0, top: 30 });
  expect(out["scale"]!.at.width).toBe(200);
  expect(out["scale"]!.rest).toMatchObject({ scale: "1.25", width: 200 });
  expect(out["both"]!.rest).toMatchObject({ translate: "10px 20px", scale: "0.8", width: 128 });
  expect(out["removed"]!.rest).toMatchObject({ translate: "none", top: -24 });
  expect(out["replaced"]!.rest).toMatchObject({ translate: "0px 48px", top: 24 });
  // A class changes the base at once; no jump remains for the end of the motion.
  expect(out["class"]!.at.top).toBe(25);
  expect(out["class"]!.rest).toMatchObject({ translate: "0px 25px", top: 25 });
  expect(out["transform"]!.rest).toMatchObject({ translate: "none", top: 16 });
  expect(out["style attribute rewritten"]!.at.top).toBe(12);
  expect(out["style attribute rewritten"]!.rest).toMatchObject({ translate: "0px 12px", top: 12 });
  expect(displaced.during).toMatchObject({ x: 90, y: 30 });
  expect(displaced.during.off).toBeLessThanOrEqual(0.6);
  expect(displaced.translate).toBe("0px 30px");
  expect(log).toEqual([]);
  expect(errors).toEqual([]);
});

test("authored transitions and animations of translate or scale win: the target applies at once, a warning names the conflict, and hits stay right", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const log = warnings(page);
  const out: Record<string, Outcome & { warned: number }> = {};
  const cases: readonly [string, string, string, Record<string, number>][] = [
    ["transition all", "transition: all 0.25s", "", { x: 90 }],
    ["transition translate", "transition: translate 0.25s", "", { x: 90 }],
    ["transition scale", "transition: color 1s, scale 250ms", "", { scale: 1.25 }],
    ["delayed", "transition: translate 0s 0.2s", "", { x: 90 }],
    ["unrelated transition", "transition: color 0.3s, transform 0.3s", "", { x: 90 }],
    ["no duration", "transition: all 0s", "", { x: 90 }],
    [
      "animation",
      "",
      "@keyframes bob { from { translate: 0 0 } to { translate: 0 20px } } .bob { animation: bob 0.8s linear infinite alternate }",
      { x: 90 },
    ],
    ["important", "", "#s { translate: 0 10px !important }", { x: 90 }],
  ];
  for (const [name, style, css, targets] of cases) {
    await start(page, STAGE(style, css));
    const before = log.length;
    // Started after the surface was drawn (an animated surface shows the CSS material and needs no backend).
    if (name === "animation")
      await page.evaluate(async () => {
        const h = await import("glass-harness");
        document.getElementById("s")!.classList.add("bob");
        await h.frames(3);
      });
    const v = await run(page, targets);
    // Repeat the request to check warning deduplication. The first out-and-back already samples both trajectories.
    const repeated = await page.evaluate((targets) => {
      const { controller } = (window as unknown as { glass: Glass }).glass;
      return controller.motion.animate(document.getElementById("s")!, targets);
    }, targets);
    expect(repeated, name).toBe(v.done);
    out[name] = { ...v, warned: log.length - before };
  }
  test.info().annotations.push({ type: "ownership-conflicts", description: JSON.stringify({ out, log }) });
  for (const [name, v] of Object.entries(out)) {
    check(v, name);
    expect(v.done, name).toBe(true);
  }
  for (const name of ["transition all", "transition translate", "delayed"]) {
    expect(out[name], name).toMatchObject({ conflict: "transition", warned: 1 });
    expect(out[name]!.at.left, name).toBe(90);
    expect(out[name]!.rest, name).toMatchObject({ translate: "none", left: 0 });
    // One movement in one direction: the transition is never restarted. (Firefox reports the target once, in the frame
    // of the write, before it starts a transition of `all`.)
    const x = out[name]!.x.slice(3, out[name]!.frames);
    for (let i = 1; i < x.length; i++) expect(x[i]!, name).toBeGreaterThanOrEqual(x[i - 1]! - 0.5);
  }
  expect(out["transition scale"]).toMatchObject({ conflict: "transition", warned: 1, at: { width: 200 } });
  expect(out["animation"]).toMatchObject({ conflict: "animation", warned: 1 });
  expect(out["animation"]!.rest.style).not.toContain("translate");
  for (const name of ["unrelated transition", "no duration"])
    expect(out[name], name).toMatchObject({ conflict: null, warned: 0, at: { left: 90 } });
  // `!important` author values cannot be moved: nothing happens, and nothing is misaligned.
  expect(out["important"]).toMatchObject({ conflict: null, warned: 0, at: { left: 0 } });
  expect(log[0]).toContain("transition");
  expect(errors).toEqual([]);
});

test("drags: application writes compose, conflicts end cleanly, and no style attribute is left behind", async ({
  page,
}) => {
  const errors = pageErrors(page);
  const log = warnings(page);
  const drag = async (change: string) => {
    const box = (await page.locator("#s").boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y, { steps: 6 });
    await page.evaluate(`{ const el = document.getElementById("s"); ${change} }`);
    await page.mouse.move(x + 100, y, { steps: 4 });
    await page.waitForTimeout(80);
    const during = await page.evaluate(() => {
      const { controller } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("s")!;
      const r = el.getBoundingClientRect();
      return {
        ...controller.motion.inspect(el)!,
        hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el,
      };
    });
    await page.mouse.up();
    await page.mouse.move(1270, 710);
    const after = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { controller, state } = (window as unknown as { glass: Glass }).glass;
      const el = document.getElementById("s")!;
      await h.waitFor(() => controller.motion.stats().channels === 0 && el.getAnimations().length === 0, 8000);
      await h.frames(4);
      await h.quiet(state);
      return { translate: el.style.translate, x: controller.motion.inspect(el)!.x, path: controller.inspect(el)!.path };
    });
    return { during, after };
  };
  const out: Record<string, Awaited<ReturnType<typeof drag>>> = {};
  for (const [name, style, change] of [
    ["plain", "", ""],
    ["written", "", "el.style.translate = '0px 30px'"],
    ["transition", "transition: all 0.2s", ""],
  ] as const) {
    await start(page, STAGE(style, "", 'data-glass-drag="x"'));
    out[name] = await drag(change);
  }
  // A surface without a style attribute, on the CSS material (no layer, so no engine styles either).
  await start(page, STAGE());
  const attribute = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller } = (window as unknown as { glass: Glass }).glass;
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div data-appearance="glass"><button type="button" class="btn" id="bare">Bare</button></div>',
    );
    const el = document.getElementById("bare")!;
    await h.frames(6);
    const path = controller.inspect(el)!.path;
    await controller.motion.animate(el, { x: 40 });
    const moved = el.style.translate;
    await controller.motion.animate(el, { x: 0 });
    await h.frames(3);
    const markup = el.outerHTML;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { path, moved, markup, has: el.hasAttribute("style"), later: el.outerHTML };
  });
  test.info().annotations.push({ type: "ownership-drag", description: JSON.stringify({ out, attribute, log }) });
  for (const v of Object.values(out)) {
    expect(v.during).toMatchObject({ dragging: true, hit: true });
    expect(v.after).toMatchObject({ x: 0, path: "layer" });
  }
  expect(out["plain"]!.after.translate).toBe("");
  expect(out["written"]!.after.translate).toBe("0px 30px");
  expect(out["transition"]).toMatchObject({ during: { conflict: "transition" }, after: { translate: "" } });
  expect(log).toHaveLength(1);
  expect(attribute).toMatchObject({ path: "css", moved: "40px", has: false });
  expect(attribute.markup).not.toContain("style");
  expect(attribute.later).not.toContain("style");
  expect(errors).toEqual([]);
});
