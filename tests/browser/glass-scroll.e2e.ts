// Glass while the page scrolls (D-117): it is ready before it reaches the screen, keeps its layer when it leaves, and
// never lets go of its surface.
import { expect, test, type Page } from "@playwright/test";
import { glassPage } from "./glass-helpers.ts";
import { pageErrors } from "./helpers.ts";

const place = (id: string, inner: string, between = ""): string => `
  <section style="position: relative; width: 600px; height: 300px; margin: 0 20px 500px">
    <img class="src" data-backdrop-source alt="" style="position: absolute; inset: 0; width: 600px; height: 300px">
    ${between}
    <div id="${id}" data-style="glass" style="position: absolute; left: 40px; top: 90px">${inner}</div>
  </section>`;
const button = (id: string): string => `<button type="button" class="btn btn-xl" id="${id}">Glass</button>`;
const COVER = '<div id="cover" style="position: absolute; inset: 0; background: rgb(0 90 0)"></div>';

const PAGE = [
  place("one", button("a")),
  place("two", button("b")),
  place("three", `<div id="group" data-glass-group>${button("c")}${button("d")}</div>`),
  place("four", button("e"), COVER),
  place("five", button("f")),
  '<div style="height: 1500px"></div>',
].join("");

interface Seen {
  frames: number;
  plain: number;
  off: number;
}

async function start(page: Page, room = 0): Promise<void> {
  await glassPage(
    page,
    `<style>[data-glass-group] { display: flex; gap: 12px }</style><div style="height: ${String(room)}px"></div>${PAGE}`,
  );
  await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { startGlass } = await import("@abgin/glass");
    const picture = await h.image("red", "blue");
    for (const image of document.querySelectorAll<HTMLImageElement>(".src")) image.src = picture;
    const { descriptor, state } = await h.webgl();
    const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
    Object.assign(window, { glass: { controller, state } });
    await h.waitFor(() => controller.inspect(document.getElementById("a")!)?.path === "layer", 8000);
    await h.quiet(state);
  });
}

/** Looks after every painted frame which glass is on the screen, whether it is drawn, and how far it is from its buttons. */
async function watch(page: Page): Promise<() => Promise<Record<string, Seen>>> {
  await page.evaluate(() => {
    const seen: Record<string, Seen> = {};
    const channel = new MessageChannel();
    let on = true;
    channel.port1.onmessage = () => {
      for (const id of ["a", "b", "group", "e", "f"]) {
        const element = document.getElementById(id)!;
        const box = element.getBoundingClientRect();
        if (box.bottom <= 0 || box.top >= innerHeight) continue;
        const layer = element.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
        const drawn = layer !== null && layer.style.visibility !== "hidden";
        const entry = (seen[id] ??= { frames: 0, plain: 0, off: 0 });
        entry.frames++;
        if (!drawn) entry.plain++;
        else {
          const l = layer.getBoundingClientRect();
          entry.off = Math.max(entry.off, Math.abs((l.top + l.bottom - box.top - box.bottom) / 2));
        }
      }
    };
    const tick = () => {
      if (!on) return;
      channel.port2.postMessage(0);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    Object.assign(window, {
      stopWatching: () => {
        on = false;
        return seen;
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { stopWatching: () => Record<string, Seen> }).stopWatching());
}

/** One long scroll. It settles at its end only, as under a finger; a wheel step of a test settles after every step. */
async function glide(page: Page, distance: number): Promise<void> {
  await page.evaluate(async (distance) => {
    const top = window.scrollY + distance;
    window.scrollTo({ top, behavior: "smooth" });
    const h = await import("glass-harness");
    await h.waitFor(() => Math.abs(window.scrollY - top) < 1, 6000);
  }, distance);
}

test("glass is there when it scrolls onto the screen, and still there on the way back", async ({ page }) => {
  const errors = pageErrors(page);
  // Room above the first glass, and two glides each way, both longer than the screen: a slow machine draws only a few
  // frames of a scroll, and each glass has to be seen in more of them than the two that may be plain.
  await start(page, 300);
  const down = await watch(page);
  await glide(page, 1650);
  await glide(page, 1650);
  const first = await down();
  await page.waitForTimeout(400);
  const up = await watch(page);
  await glide(page, -1650);
  await glide(page, -1650);
  const back = await up();
  test.info().annotations.push({ type: "scroll", description: JSON.stringify({ first, back }) });
  for (const seen of [first, back])
    for (const id of ["a", "b", "group", "f"]) {
      expect(seen[id]?.frames, id).toBeGreaterThan(3);
      // The frame in which its edge appears, and the one that draws the source again.
      expect(seen[id]!.plain, id).toBeLessThanOrEqual(2);
      expect(seen[id]!.off, id).toBeLessThanOrEqual(1);
    }
  // Something else covers the picture: what was prepared is never shown.
  expect(first["e"]?.frames).toBeGreaterThan(3);
  expect(first["e"]!.plain).toBe(first["e"]!.frames);
  expect(back["e"]!.plain).toBe(back["e"]!.frames);
  expect(errors).toEqual([]);
});

test("a short scroll away and back draws nothing again", async ({ page }) => {
  await start(page);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = (
      window as unknown as {
        glass: { controller: import("@abgin/glass").GlassController; state: import("glass-harness").WebGLState };
      }
    ).glass;
    const a = document.getElementById("a")!;
    const canvas = a.querySelector(":scope > canvas");
    window.scrollTo(0, 500);
    await new Promise((resolve) => setTimeout(resolve, 400));
    await h.quiet(state);
    const before = state.backend!.renders;
    const away = { path: controller.inspect(a)?.path, top: a.getBoundingClientRect().bottom };
    window.scrollTo(0, 0);
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { away, renders: state.backend!.renders - before, same: a.querySelector(":scope > canvas") === canvas };
  });
  expect(result.away.top).toBeLessThan(0);
  expect(result).toMatchObject({ away: { path: "layer" }, renders: 0, same: true });
});

test("the shared glass of a group stays on its buttons when something is drawn during the scroll", async ({ page }) => {
  await start(page);
  await page.evaluate(async () => {
    document.getElementById("group")!.scrollIntoView({ block: "center" });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const { controller } = (window as unknown as { glass: { controller: import("@abgin/glass").GlassController } })
      .glass;
    const f = document.getElementById("f")!;
    // Another surface is measured in every frame, so the engine has a pass in every frame of the scroll.
    const busy = () => {
      controller.refresh(f);
      requestAnimationFrame(busy);
    };
    busy();
  });
  const stop = await watch(page);
  await glide(page, 240);
  const seen = await stop();
  expect(seen["group"]!.frames).toBeGreaterThan(3);
  expect(seen["group"]).toMatchObject({ plain: 0 });
  expect(seen["group"]!.off).toBeLessThanOrEqual(1);
});

for (const reduced of [false, true]) {
  test(`glass that people waited for ${reduced ? "is there at once with reduced motion" : "fades in over the plain look"}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await glassPage(page, PAGE);
    const fades = await page.evaluate(async () => {
      const h = await import("glass-harness");
      const { startGlass } = await import("@abgin/glass");
      const animated: string[] = [];
      const animate = Object.getOwnPropertyDescriptor(Element.prototype, "animate")!;
      Object.defineProperty(Element.prototype, "animate", {
        ...animate,
        value(this: Element, ...args: Parameters<Element["animate"]>): Animation {
          if (this.hasAttribute("data-abgin-layer")) animated.push(this.parentElement!.id);
          return (animate.value as Element["animate"]).apply(this, args);
        },
      });
      const { descriptor } = await h.webgl();
      const controller = await startGlass({ surfaces: await h.manifest(), backend: descriptor });
      const picture = await h.image("red", "blue");
      for (const image of document.querySelectorAll<HTMLImageElement>(".src")) image.src = picture;
      await h.waitFor(() => controller.inspect(document.getElementById("a")!)?.path === "layer", 8000);
      await new Promise((resolve) => setTimeout(resolve, 500));
      return animated;
    });
    // What is not on the screen yet is simply ready.
    expect(fades).toEqual(reduced ? [] : ["a"]);
  });
}

test("glass that a script moves in every frame stays drawn, also when the script runs after the engine", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await start(page);
  const { frames, plain } = await page.evaluate(async () => {
    const glass = document.getElementById("a")!;
    // Only the glass moves, not the picture behind it.
    const box = glass.parentElement!;
    // Runs after the callbacks of a frame and before its paint, so it sees what people see.
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.cssText = "position: fixed; inset: 0 auto auto 0; block-size: 1px; inline-size: 1px";
    const seen = { frames: 0, plain: 0 };
    const paint = new ResizeObserver(() => {
      const layer = glass.querySelector<HTMLCanvasElement>(":scope > canvas[data-abgin-layer]");
      seen.frames++;
      if (!layer || layer.style.visibility === "hidden") seen.plain++;
    });
    // The first move makes the engine ask for its frame, and the script asks for its own after that.
    box.style.translate = "80px 0";
    await Promise.resolve();
    await new Promise<void>((resolve) => {
      let count = 0;
      const step = (): void => {
        count++;
        box.style.translate = `${String(count % 60)}px 0`;
        probe.style.inlineSize = `${String(1 + (count % 2))}px`;
        if (count === 1) paint.observe(probe);
        if (count < 60) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    paint.disconnect();
    return seen;
  });
  expect(frames).toBeGreaterThan(40);
  expect(plain).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});
