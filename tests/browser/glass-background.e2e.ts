import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { prefixCss } from "../../packages/css/scripts/prefix.ts";
import {
  button,
  inspectBackground,
  openBackground,
  playground,
  portrait,
  scene,
  startBackground,
  styles,
  wide,
} from "./glass-background-fixtures.ts";
import { glassPage } from "./glass-helpers.ts";
import { CSS } from "./helpers.ts";

test.describe.configure({ mode: "default" });

for (const dpr of [1, 2]) {
  test.describe(`Background optics at DPR ${dpr}`, () => {
    test.use({ deviceScaleFactor: dpr });

    test("WebGL uses native cover and contain crops at noncentral focal points", async ({ page }) => {
      const fits = ["cover", "contain", "portrait"] as const;
      await openBackground(
        page,
        scene("cover") +
          scene("contain", { fit: "contain", layout: "width: 300px; height: 220px" }) +
          scene("portrait", {
            media: `<picture class="background-media" data-backdrop-source><img src="${portrait}" alt=""></picture>`,
            layout: "width: 270px; height: 230px",
          }),
      );
      await startBackground(page, "backdrop");
      const result = await page.evaluate(async (ids) => {
        const h = await import("glass-harness");
        const { readOptics, readRadii } = await import("glass-internal/optics");
        const { controller, state } = window.backgroundOptics;
        const results = [];
        for (const id of ids) {
          const scene = document.getElementById(id)!;
          const img = scene.querySelector("img")!;
          const surface = document.getElementById(`${id}-control`)!;
          await h.waitFor(() => h.lastRegion(state, surface), 8000);
          const actual = h.lastRegion(state, surface)!;
          const box = img.getBoundingClientRect();
          const target = surface.getBoundingClientRect();
          const natural = [img.naturalWidth, img.naturalHeight] as const;
          const pointer = document.elementsFromPoint(target.x + target.width / 2, target.y + target.height / 2);
          // Source coordinates from the physical focal percentages and the browser's actual image box.
          const k = (id === "contain" ? Math.min : Math.max)(box.width / natural[0], box.height / natural[1]);
          const width = natural[0] * k;
          const height = natural[1] * k;
          const x = (box.width - width) * 0.72;
          const y = (box.height - height) * 0.35;
          const expected = h.expectedRegion(img, surface, [x, y, width, height], ...natural);
          const visible = {
            x: Math.max(0, -x) / k,
            y: Math.max(0, -y) / k,
            width: (Math.min(box.width, x + width) - Math.max(0, x)) / k,
            height: (Math.min(box.height, y + height) - Math.max(0, y)) / k,
          };
          const style = getComputedStyle(surface);
          const optical = await h.opticalError(surface, img, {
            mode: "backdrop",
            dpr: devicePixelRatio,
            radii: readRadii(style, target.width, target.height),
            optics: readOptics(style),
            region: expected,
            visible,
          });
          results.push({
            id,
            info: controller.inspect(surface),
            expected,
            actual,
            regionAligned: h.sameRegion(actual, expected),
            optical,
            hitSurface: pointer[0] === surface,
            hitImage: pointer.includes(img),
          });
        }
        const contexts = state.backend?.stats().contexts;
        return { results, contexts };
      }, fits);
      await test.info().attach("Background source coordinates and WebGL reference", {
        body: JSON.stringify(result, null, 2),
        contentType: "application/json",
      });
      expect(result.contexts).toBe(1);
      for (const row of result.results) {
        expect(row.info, row.id).toMatchObject({
          path: "layer",
          scroll: "together",
          classification: { class: "B1", reason: "background-source" },
        });
        expect(row.regionAligned, row.id).toBe(true);
        expect(row.hitSurface, row.id).toBe(true);
        expect(row.hitImage, row.id).toBe(false);
        expect(row.optical.pixels, row.id).toBeGreaterThan(4000);
        expect(row.optical.meanError, row.id).toBeLessThanOrEqual(2);
        expect(row.optical.maxDisplacement, row.id).toBeGreaterThan(3);
        expect(row.optical.outsideNotTransparent, row.id).toBe(0);
      }
    });
  });
}

test("classification keeps unsupported decorations and uncovered regions on CSS", async ({ page }) => {
  await openBackground(
    page,
    scene("positive", { layout: "--ab-background-image: linear-gradient(90deg, blue, white)" }) +
      scene("undeclared", { media: `<img class="background-media" src="${wide}" alt="">` }) +
      scene("gutter", {
        fit: "contain",
        content: `<div style="margin-top:-61px">${button("gutter-control")}</div>`,
      }) +
      scene("boundary", {
        content: `<div style="margin-left:180px;width:118px">${button("boundary-control")}</div>`,
      }) +
      scene("clipped", { layout: "clip-path: inset(10px round 20px)" }) +
      scene("blocker", {
        content: `<span style="position:absolute;top:89px;left:105px;width:18px;height:24px;background:white;pointer-events:none"></span>${button("blocker-control")}`,
      }) +
      scene("tint", { layout: "--ab-background-tint: rgb(255 20 2 / 30%)" }) +
      scene("scrim", { layout: "--ab-background-scrim: linear-gradient(transparent, white)" }) +
      scene("viewport", {
        fit: "viewport",
        media: `<picture class="background-media" data-backdrop-source><img src="${wide}" alt=""></picture>`,
      }),
  );
  await startBackground(page);
  await expect.poll(async () => (await inspectBackground(page, "positive-control"))?.path).toBe("layer");
  const sceneRight = await page.locator("#boundary").evaluate((element) => element.getBoundingClientRect().right);
  expect(
    await page.locator("#boundary-control").evaluate((element) => element.getBoundingClientRect().right),
  ).toBeGreaterThan(sceneRight);
  for (const [id, reason] of [
    ["undeclared", "background-source-undeclared"],
    ["gutter", "partial-overlap"],
    ["boundary", "partial-overlap"],
    ["clipped", "background-geometry"],
    ["blocker", "background-intervening-paint"],
    ["tint", "background-composition"],
    ["scrim", "background-composition"],
    ["viewport", "background-viewport"],
  ] as const) {
    await expect
      .poll(() => inspectBackground(page, `${id}-control`), { message: id })
      .toMatchObject({
        path: "css",
        classification: { class: "B0", reason },
      });
    await expect(page.locator(`#${id}-control > [data-abgin-layer]`)).toHaveCount(0);
  }
});

test("adjacent and nested scenes own their image, including after a control moves", async ({ page }) => {
  await openBackground(
    page,
    scene("outer", {
      layout: "height: 470px; width: 390px",
      content:
        button("outer-control") +
        scene("inner", {
          layout: "width: 270px; height: 210px; margin-top: 42px",
          media: `<img class="background-media" data-backdrop-source src="${portrait}" alt="">`,
        }),
    }) + scene("neighbor"),
  );
  await startBackground(page);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = window.backgroundOptics;
    const outer = document.getElementById("outer-control")!;
    const inner = document.getElementById("inner-control")!;
    const neighbor = document.getElementById("neighbor-control")!;
    const settled = async (surfaces: readonly Element[]) => {
      try {
        await h.settled(controller, state, surfaces, 8000);
      } catch (error) {
        const paths = surfaces.map((surface) => ({ id: surface.id, info: controller.inspect(surface) }));
        throw new Error(JSON.stringify({ paths, sources: controller.sources() }), { cause: error });
      }
    };
    await settled([outer, inner, neighbor]);
    const read = () => [outer, inner, neighbor].map((element) => controller.inspect(element)?.classification);
    const first = read();
    const innerSource = document.querySelector("#inner img")!;
    innerSource.removeAttribute("data-backdrop-source");
    await h.waitFor(() => controller.inspect(inner)?.classification?.reason === "background-source-undeclared");
    const undeclared = controller.inspect(inner);
    document.querySelector("#neighbor .background-content")!.replaceChildren(inner);
    await settled([outer, inner]);
    const moved = read();
    return { first, undeclared, moved };
  });
  expect(result.first.map((value) => value?.reason)).toEqual(Array(3).fill("background-source"));
  expect(new Set(result.first.map((value) => value?.sourceId)).size).toBe(3);
  expect(result.undeclared).toMatchObject({
    path: "css",
    classification: { class: "B0", reason: "background-source-undeclared" },
  });
  expect(result.moved[1]).toEqual(result.first[2]);
});

test("an optical Playground control labels the real path and keeps its CSS fallback", async ({ page }) => {
  await page.goto(`${playground}?software`);
  const appearance = page.getByLabel("Appearance");
  const coverage = page.locator('[data-rendering-for="glass-cover-control"]');
  const tint = page.locator('[data-rendering-for="glass-tint-control"]');
  const opticalButton = page.getByRole("button", { name: "Explore the image" });
  await expect(coverage).toHaveText("Standard appearance");
  await appearance.selectOption("glass");
  await expect(coverage).toHaveText("CSS Glass");
  await expect(page.locator("[data-backdrop-source], [data-abgin-layer]")).toHaveCount(0);
  await appearance.selectOption("optical");
  await opticalButton.scrollIntoViewIfNeeded();
  await expect(coverage).toHaveText("WebGL · Sampling the visible image");
  await expect(opticalButton.locator("canvas[data-abgin-layer]")).toBeVisible();
  await tint.scrollIntoViewIfNeeded();
  await expect(tint).toHaveText("CSS Glass · the image has additional paint");
  await page.getByLabel("Optical quality").selectOption("lite");
  await expect(page.locator("[data-abgin-layer]")).toHaveCount(0);
  await expect(coverage).toHaveText("CSS Glass · CSS-only quality is selected");
});

test("a local source stays aligned as a zoomed, scaled scene scrolls and settles", async ({ page }) => {
  await page.bringToFront();
  await openBackground(
    page,
    `<div id="scroller" style="width:390px;height:271px;overflow:auto">
      <div style="height:74px"></div>
      ${scene("moving", {
        layout: "zoom:1.1;transform:scale(0.95);transform-origin:0 0",
        content: `<div style="display:flex;gap:12px">${button("first")}${button("second")}</div>`,
      })}
      <div style="height:400px"></div>
    </div>${scene("independent")}`,
  );
  await startBackground(page, "backdrop");
  const evidence = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = window.backgroundOptics;
    const scroller = document.getElementById("scroller")!;
    const media = document.querySelector<HTMLImageElement>("#moving img")!;
    const first = document.getElementById("first")!;
    const second = document.getElementById("second")!;
    const independent = document.getElementById("independent-control")!;
    const surfaces = [first, second, independent];
    await h.settled(controller, state, surfaces, 8000);
    const initial = controller.stats();
    const backend = state.backend!;
    const firstBackend = backend.stats();
    const sources = surfaces.map((element) => controller.inspect(element)?.classification?.sourceId);
    const measure = () => {
      const img = media.getBoundingClientRect();
      const sx = img.width / media.clientWidth;
      const sy = img.height / media.clientHeight;
      const k = Math.max(media.clientWidth / media.naturalWidth, media.clientHeight / media.naturalHeight);
      const w = media.naturalWidth * k;
      const height = media.naturalHeight * k;
      const drawn = [
        0.72 * (media.clientWidth - w) * sx,
        0.35 * (media.clientHeight - height) * sy,
        w * sx,
        height * sy,
      ] as const;
      const expected = h.expectedRegion(media, first, drawn, media.naturalWidth, media.naturalHeight);
      const region = h.lastRegion(state, first);
      return { expected, region, aligned: h.sameRegion(region, expected) };
    };
    const before = measure();
    const startY = first.getBoundingClientRect().y;
    scroller.scrollTop = 76;
    await h.waitFor(() => Math.abs((controller.inspect(first)?.rect.y ?? startY) - startY) > 50);
    await h.settled(controller, state, surfaces, 8000);
    const after = measure();
    const settled = controller.stats();
    const stableBackend = backend.stats();
    const counts = h.counts();
    await h.frames(12);
    const idle = {
      renders: backend.stats().renders - stableBackend.renders,
      frames: controller.stats().framesRequested - settled.framesRequested,
    };
    await h.waitFor(() => controller.stats().dirty === 0);
    const markup = document.getElementById("independent")!;
    for (let i = 0; i < 2; i++) {
      markup.remove();
      await h.waitFor(() => controller.stats().sources === 1 && backend.stats().textures === 1);
      scroller.after(markup);
      await h.settled(controller, state, surfaces, 8000);
    }
    const afterCycles = { stats: controller.stats(), backend: backend.stats(), counts: h.counts() };
    controller.stop();
    const released = { stats: controller.stats(), backend: backend.stats(), counts: h.counts() };
    return {
      initial,
      firstBackend,
      sources,
      before,
      after,
      settled,
      stableBackend,
      counts,
      idle,
      afterCycles,
      released,
    };
  });
  await test.info().attach("Background rendering resources and scrolling alignment", {
    body: JSON.stringify(evidence, null, 2),
    contentType: "application/json",
  });
  expect(evidence.sources[0]).toBe(evidence.sources[1]);
  expect(evidence.sources[0]).not.toBe(evidence.sources[2]);
  expect(evidence.before.aligned).toBe(true);
  expect(evidence.after.aligned).toBe(true);
  expect(evidence.after.expected.y).toBeCloseTo(evidence.before.expected.y, 3);
  expect(evidence.initial).toMatchObject({ sources: 2, layers: 3 });
  expect(evidence.firstBackend).toMatchObject({ contexts: 1, textures: 2, uploads: 2 });
  expect(evidence.stableBackend.uploads).toBe(2);
  expect(evidence.idle).toEqual({ renders: 0, frames: 0 });
  expect(evidence.afterCycles.stats).toMatchObject({ sources: 2, layers: 3 });
  expect(evidence.afterCycles.backend).toMatchObject({ contexts: 1, textures: 2, uploads: 4 });
  expect(evidence.afterCycles.counts.observers).toEqual(evidence.counts.observers);
  expect(evidence.released.stats).toMatchObject({ sources: 0, layers: 0 });
  expect(evidence.released.backend).toMatchObject({ contexts: 0, textures: 0 });
});

test("the same cropped image drives material adaptation as focus and presets change", async ({ page }) => {
  await openBackground(
    page,
    scene("adaptive", { media: '<img class="background-media" data-backdrop-source alt="">' }),
  );
  await page.evaluate(() => {
    const picture = Object.assign(document.createElement("canvas"), { width: 640, height: 210 });
    const paint = picture.getContext("2d")!;
    paint.fillStyle = "#16191f";
    paint.fillRect(0, 0, 320, 210);
    paint.fillStyle = "#f4f1e4";
    paint.fillRect(320, 0, 320, 210);
    document.querySelector<HTMLImageElement>("#adaptive img")!.src = picture.toDataURL("image/png");
  });
  await startBackground(page);
  const result = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = window.backgroundOptics;
    const scene = document.getElementById("adaptive")!;
    const surface = document.getElementById("adaptive-control")!;
    const read = () => state.backend?.adaptation(surface);
    const settle = async () => {
      await h.settled(controller, state, [surface], 8000);
      await h.waitFor(read);
      return read()!;
    };
    const mixed = await settle();
    const uploads = state.backend?.stats().uploads;
    scene.style.setProperty("--ab-background-position", "0% 50%");
    await h.waitFor(() => (read()?.mean ?? 1) < 0.1);
    const dark = await settle();
    scene.style.setProperty("--ab-background-position", "100% 50%");
    await h.waitFor(() => (read()?.mean ?? 0) > 0.75);
    const light = await settle();
    scene.setAttribute("data-theme", "dark");
    surface.setAttribute("data-material", "frosted");
    await h.waitFor(() => read()?.designAlpha !== undefined && read()?.designAlpha !== light.designAlpha);
    const frosted = await settle();
    return { mixed, dark, light, frosted, uploads, finalUploads: state.backend?.stats().uploads };
  });
  await test.info().attach("Background material measurements", {
    body: JSON.stringify(result, null, 2),
    contentType: "application/json",
  });
  expect(result.mixed.deviation).toBeGreaterThan(0.15);
  expect(result.dark.mean).toBeLessThan(0.1);
  expect(result.light.mean).toBeGreaterThan(0.75);
  expect(result.frosted.mean).toBeCloseTo(result.light.mean, 2);
  expect(result.frosted.designAlpha).not.toBe(result.light.designAlpha);
  expect(result.finalUploads).toBe(result.uploads);
});

test("prefixed source and classes retain ownership within an observed shadow root", async ({ page }) => {
  const path = "/background.ab.css";
  const css = readFileSync(new URL("../../packages/css/dist/background.css", import.meta.url), "utf8");
  await page.route(
    (url) => url.pathname === path,
    (route) => route.fulfill({ contentType: "text/css", body: prefixCss(css, "ab-") }),
  );
  await glassPage(page, '<div id="host"></div>', [CSS.prefixed, path]);
  const markup = `${styles}
    <main data-ab-appearance="glass" data-ab-quality="ultra">${scene("shadow")
      .replaceAll(/([ "])((?:background|btn)[\w-]*)(?=[ "])/g, "$1ab-$2")
      .replace("data-backdrop-source", "data-ab-backdrop-source")}</main>`;
  await startBackground(page, "material", "ab-");
  const result = await page.evaluate(
    async ({ markup, base, path }) => {
      const h = await import("glass-harness");
      const { controller, state } = window.backgroundOptics;
      const host = document.getElementById("host")!;
      const root = host.attachShadow({ mode: "open" });
      root.innerHTML = `<link rel="stylesheet" href="${base}"><link rel="stylesheet" href="${path}">${markup}`;
      controller.observe(root);
      const surface = root.getElementById("shadow-control")!;
      await h.settled(controller, state, [surface], 8000);
      const info = controller.inspect(surface);
      const registry = controller.sources();
      return {
        path: info?.path,
        reason: info?.classification?.reason,
        id: info?.classification?.sourceId,
        source: registry[0]?.id,
        sourceCount: registry.length,
        pointerEvents: getComputedStyle(root.querySelector("img")!).pointerEvents,
      };
    },
    { markup, base: CSS.prefixed, path },
  );
  expect(result).toMatchObject({ path: "layer", reason: "background-source", sourceCount: 1, pointerEvents: "none" });
  expect(result.id).toBe(result.source);
});

test("foreground interaction survives optical rendering and preference changes", async ({ page }) => {
  await openBackground(
    page,
    scene("interactive", {
      content: `
        <button type="button" class="btn test-control" id="trigger" popovertarget="info">Details</button>
        <div id="info" popover>Image details</div>
        <p style="margin-top:20px">Selectable description</p>
        <dialog id="dialog" aria-label="Image dialog"><button type="button" autofocus>Close</button></dialog>`,
    }),
  );
  await startBackground(page);
  const trigger = page.getByRole("button", { name: "Details" });
  await expect.poll(async () => (await inspectBackground(page, "trigger"))?.path).toBe("layer");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS("outline-style", "solid");
  await trigger.click();
  await expect(page.locator("#info:popover-open")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#info")).toBeHidden();
  await page.locator("#dialog").evaluate((dialog: HTMLDialogElement) => {
    dialog.showModal();
  });
  await expect(page.locator("#dialog:modal")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).toBeHidden();
  const selection = await page.getByText("Selectable description").evaluate((node) => {
    const text = window.getSelection();
    text?.selectAllChildren(node);
    return text?.toString();
  });
  expect(selection).toBe("Selectable description");
  await page.locator("#interactive").evaluate((scene) => {
    scene.setAttribute("data-transparency", "reduced");
    scene.setAttribute("dir", "rtl");
  });
  await expect.poll(() => inspectBackground(page, "trigger")).toMatchObject({ path: "css" });
  await expect(trigger.locator("canvas[data-abgin-layer]")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.locator("#interactive").evaluate((scene) => {
    scene.removeAttribute("data-transparency");
    scene.setAttribute("dir", "ltr");
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(async () => (await inspectBackground(page, "trigger"))?.path).toBe("layer");
  await page.emulateMedia({ forcedColors: "active" });
  await expect.poll(async () => (await inspectBackground(page, "trigger"))?.path).toBe("css");
  await expect(trigger).toBeFocused();
  await expect(page.locator("#interactive .background-media")).toBeHidden();
});

test("fixed media and independently placed foreground stay on CSS while scrolling", async ({ page }) => {
  await openBackground(
    page,
    `<div style="width:100%;height:180px"></div>${scene("fixed", {
      fit: "viewport",
      media: `<picture class="background-media" data-backdrop-source><img src="${wide}" alt=""></picture>`,
    })}${scene("sticky", {
      content: button("sticky-control").replace("type=", 'style="position:sticky;top:16px" type='),
    })}<div style="width:100%;height:1450px"></div>`,
  );
  await startBackground(page);
  const media = page.locator("#fixed img");
  await expect(media).toHaveCSS("position", "fixed");
  const before = await media.boundingBox();
  for (const scrollY of [0, 100, 980, 0]) {
    await page.evaluate((y) => {
      window.scrollTo(0, y);
    }, scrollY);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
    await expect.poll(async () => (await inspectBackground(page, "fixed-control"))?.path).toBe("css");
    await expect.poll(async () => (await inspectBackground(page, "sticky-control"))?.path).toBe("css");
    await expect(page.locator("canvas[data-abgin-layer]")).toHaveCount(0);
    expect(await media.boundingBox()).toEqual(before);
  }
  await expect
    .poll(() => inspectBackground(page, "fixed-control"))
    .toMatchObject({
      classification: { reason: "background-viewport" },
    });
  await expect
    .poll(() => inspectBackground(page, "sticky-control"))
    .toMatchObject({
      classification: { reason: "background-geometry" },
    });
  const contexts = await page.evaluate(async () => (await import("glass-harness")).counts().contexts);
  expect(contexts.filter((type) => type.startsWith("webgl"))).toEqual([]);
});
