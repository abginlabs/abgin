import { expect, test } from "@playwright/test";
import { button, inspectBackground, openBackground, scene, startBackground } from "./glass-background-fixtures.ts";

test("a descendant attribute changes Background tint without moving the scene or control", async ({ page }, info) => {
  await openBackground(
    page,
    `<style>
      #dynamic-paint:has(#paint-trigger[data-active="true"]) { --ab-background-tint: rgb(158 58 95 / 48%); }
    </style>${scene("dynamic-paint", {
      content: `<button id="dynamic-control" type="button" class="btn test-control">
        <span id="paint-trigger" data-active="false">Glass</span>
      </button>`,
    })}`,
  );
  await startBackground(page);
  const control = page.locator("#dynamic-control");
  const trigger = control.locator("#paint-trigger");
  const layer = control.locator("canvas[data-abgin-layer]");
  const path = () => inspectBackground(page, "dynamic-control");
  const paintAndGeometry = () =>
    page.locator("#dynamic-paint").evaluate((scene) => ({
      tint: getComputedStyle(scene, "::before").backgroundColor,
      boxes: [scene, scene.querySelector(".background-media")!, scene.querySelector("#dynamic-control")!].map(
        (node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return { x, y, width, height };
        },
      ),
    }));

  await expect.poll(path).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  await expect(layer).toBeVisible();
  const before = await paintAndGeometry();
  await trigger.evaluate((element) => {
    element.setAttribute("data-active", "true");
  });
  const tinted = await paintAndGeometry();
  await info.attach("paint and geometry after descendant mutation", {
    body: JSON.stringify({ before, tinted }, null, 2),
    contentType: "application/json",
  });
  expect(tinted.tint).toBe("rgba(158, 58, 95, 0.48)");
  expect(tinted.tint).not.toBe(before.tint);
  expect(tinted.boxes).toEqual(before.boxes);

  await expect.poll(path).toMatchObject({
    path: "css",
    classification: { reason: "background-composition" },
    materialActive: true,
  });
  await expect(layer).toHaveCount(0);
  await expect(control).not.toHaveCSS("backdrop-filter", "none");

  await trigger.evaluate((element) => {
    element.setAttribute("data-active", "false");
  });
  expect(await paintAndGeometry()).toEqual(before);
  await expect.poll(path).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  await expect(layer).toBeVisible();
});

test("a pointer-transparent foreground animation keeps CSS material until its paint settles", async ({ page }) => {
  await openBackground(
    page,
    `<style>
      #moving-paint { position:absolute; left:0; top:82px; width:30px; height:38px;
        z-index:-1; pointer-events:none; background:#a420a4; }
      #moving-paint.pass { animation:cross-control 1.2s linear; }
      @keyframes cross-control { 50% { transform:translateX(115px); } }
    </style>${scene("motion", { content: `${button("paint-control")}<span id="moving-paint"></span>` })}`,
  );
  await startBackground(page);
  const path = () => inspectBackground(page, "paint-control");
  await expect.poll(path).toMatchObject({ path: "layer" });
  const paint = page.locator("#moving-paint");
  await paint.evaluate((el) => {
    el.classList.add("pass");
  });
  await expect.poll(path).toMatchObject({ path: "css", classification: { reason: "background-intervening-paint" } });
  await expect(page.locator("#paint-control canvas[data-abgin-layer]")).toHaveCount(0);
  await expect.poll(path).toMatchObject({ path: "layer" });
});

test("hover and focus tint changes reclassify a scene without moving its control", async ({ page }) => {
  await page.mouse.move(2, 2);
  await openBackground(
    page,
    `<style>#tinted:hover, #tinted:focus-within { --ab-background-tint: rgb(158 58 95 / 48%); }</style>
      ${scene("tinted")}`,
  );
  await startBackground(page);
  const control = page.locator("#tinted-control");
  const path = () => inspectBackground(page, "tinted-control");
  await expect.poll(path).toMatchObject({ path: "layer" });
  const box = await control.boundingBox();
  await control.hover();
  await expect.poll(path).toMatchObject({ path: "css", classification: { reason: "background-composition" } });
  await page.mouse.move(2, 2);
  await expect.poll(path).toMatchObject({ path: "layer" });
  await page.keyboard.press("Tab");
  await expect(control).toBeFocused();
  await expect.poll(path).toMatchObject({ path: "css", classification: { reason: "background-composition" } });
  expect(await control.boundingBox()).toEqual(box);
  await control.blur();
  await expect.poll(path).toMatchObject({ path: "layer" });
});

test("group members sample the same Background on separate verified footprints", async ({ page }) => {
  await openBackground(
    page,
    scene("group-scene", {
      layout: "width:400px",
      content: `<div id="group" data-glass-group="controls" style="display:flex;gap:36px">
        ${button("left-control")}${button("right-control")}
      </div>`,
    }),
  );
  await startBackground(page);
  const left = () => inspectBackground(page, "left-control");
  const right = () => inspectBackground(page, "right-control");
  await expect.poll(left).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  await expect.poll(right).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  expect((await left())?.classification?.sourceId).toBe((await right())?.classification?.sourceId);
  await expect(page.locator("#group > canvas[data-abgin-layer]")).toHaveCount(0);
  await expect(page.locator("#group button > canvas[data-abgin-layer]")).toHaveCount(2);
});

test("a descendant material setting adds and removes a scrim without moving the control", async ({ page }) => {
  await openBackground(
    page,
    `<style>
      #scrim-scene:has([data-material="frosted"]) { --ab-background-scrim: linear-gradient(transparent, rgb(34 48 82 / 64%)); }
    </style>${scene("scrim-scene", {
      content: '<button class="btn test-control" id="scrim-control" type="button"><span>Glass</span></button>',
    })}`,
  );
  await startBackground(page);
  const control = page.locator("#scrim-control");
  const layer = control.locator("canvas[data-abgin-layer]");
  const paint = () =>
    page.locator("#scrim-scene").evaluate((element) => getComputedStyle(element, "::after").backgroundImage);
  const path = () => inspectBackground(page, "scrim-control");
  await expect.poll(path).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  const box = await control.boundingBox();
  expect(await paint()).toBe("none");

  const trigger = control.locator("span");
  await trigger.evaluate((element) => {
    element.setAttribute("data-material", "frosted");
  });
  expect(await paint()).toContain("linear-gradient(");
  expect(await control.boundingBox()).toEqual(box);
  await expect.poll(path).toMatchObject({ path: "css", classification: { reason: "background-composition" } });
  await expect(layer).toHaveCount(0);
  await expect(control).not.toHaveCSS("backdrop-filter", "none");

  await trigger.evaluate((element) => {
    element.removeAttribute("data-material");
  });
  expect(await paint()).toBe("none");
  await expect.poll(path).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  await expect(layer).toBeVisible();
  expect(await control.boundingBox()).toEqual(box);
});

test("inserting and removing foreground content updates Background paint", async ({ page }) => {
  await openBackground(
    page,
    `<style>
      #note-scene:has(.foreground-note) { --ab-background-tint: rgb(158 58 95 / 48%); }
    </style>${scene("note-scene")}`,
  );
  await startBackground(page);
  const control = page.locator("#note-scene-control");
  const layer = control.locator("canvas[data-abgin-layer]");
  const path = () => inspectBackground(page, "note-scene-control");
  const paint = () =>
    page.locator("#note-scene").evaluate((element) => getComputedStyle(element, "::before").backgroundColor);
  await expect.poll(path).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  const before = { tint: await paint(), box: await control.boundingBox() };

  await control.evaluate((element) => {
    const note = document.createElement("span");
    note.className = "foreground-note";
    note.textContent = "Notes";
    element.append(note);
  });
  expect(await paint()).toBe("rgba(158, 58, 95, 0.48)");
  expect(await control.boundingBox()).toEqual(before.box);
  await expect.poll(path).toMatchObject({ path: "css", classification: { reason: "background-composition" } });
  await expect(layer).toHaveCount(0);

  await control.locator(".foreground-note").evaluate((note) => {
    note.remove();
  });
  expect(await paint()).toBe(before.tint);
  await expect.poll(path).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  await expect(layer).toBeVisible();
  expect(await control.boundingBox()).toEqual(before.box);
});

test("a foreground class updates both grouped controls and leaves the independent scene idle", async ({
  page,
}, info) => {
  await openBackground(
    page,
    `<style>
      #shared-scene:has(.tint-enabled) { --ab-background-tint: rgb(158 58 95 / 48%); }
    </style>${scene("shared-scene", {
      layout: "width:400px",
      content: `<div data-glass-group="controls" style="display:flex;gap:36px">
        <button class="btn test-control" id="class-control" type="button"><span id="class-trigger">Glass</span></button>
        ${button("peer-control")}
      </div>`,
    })}${scene("independent-scene")}`,
  );
  await startBackground(page);
  const evidence = await page.evaluate(async () => {
    const h = await import("glass-harness");
    const { controller, state } = window.backgroundOptics;
    const group = [document.getElementById("class-control")!, document.getElementById("peer-control")!];
    const independent = document.getElementById("independent-scene-control")!;
    const surfaces = [...group, independent];
    const selector = ":scope > canvas[data-abgin-layer]";
    const trigger = document.getElementById("class-trigger")!;
    const scene = document.getElementById("shared-scene")!;
    const read = () =>
      surfaces.map((surface) => {
        const entry = controller.inspect(surface)!;
        return {
          path: entry.path,
          reason: entry.classification?.reason,
          sourceId: entry.classification?.sourceId,
          rect: entry.rect,
          canvas: surface.querySelector(selector) !== null,
        };
      });
    const tint = () => getComputedStyle(scene, "::before").backgroundColor;
    await h.settled(controller, state, surfaces);
    const backend = state.backend!;
    const resources = () => {
      const { uploads, textures, contexts } = backend.stats();
      return { uploads, textures, contexts, instances: state.instances };
    };
    const readIndependentRenders = () => state.regions.filter((region) => region.surface === independent).length;
    const before = {
      surfaces: read(),
      tint: tint(),
      resources: resources(),
      independentRenders: readIndependentRenders(),
    };
    const independentLayer = independent.querySelector(selector)!;
    let independentStyleWrites = 0;
    const layerWatch = new MutationObserver((records) => {
      independentStyleWrites += records.length;
    });
    layerWatch.observe(independentLayer, { attributes: true, attributeFilter: ["style"] });

    trigger.classList.add("tint-enabled");
    try {
      await h.waitFor(() => group.every((surface) => controller.inspect(surface)?.path === "css"));
      const tinted = {
        surfaces: read(),
        tint: tint(),
        sameIndependentLayer: independent.querySelector(selector) === independentLayer,
      };
      trigger.classList.remove("tint-enabled");
      await h.settled(controller, state, surfaces);
      const stats = controller.stats();
      const renders = backend.stats().renders;
      await h.frames(12);
      return {
        before,
        tinted,
        recovered: {
          surfaces: read(),
          tint: tint(),
          resources: resources(),
          independentRenders: readIndependentRenders(),
          sameIndependentLayer: independent.querySelector(selector) === independentLayer,
          independentStyleWrites,
          rendersAfterSettling: backend.stats().renders - renders,
          framesAfterSettling: controller.stats().framesRequested - stats.framesRequested,
        },
      };
    } finally {
      layerWatch.disconnect();
    }
  });
  await info.attach("group and independent Background rendering", {
    body: JSON.stringify(evidence, null, 2),
    contentType: "application/json",
  });
  const { before, tinted, recovered } = evidence;
  expect(before.surfaces[0]?.sourceId).toBe(before.surfaces[1]?.sourceId);
  expect(before.surfaces[0]?.sourceId).not.toBe(before.surfaces[2]?.sourceId);
  expect(tinted.tint).toBe("rgba(158, 58, 95, 0.48)");
  expect(tinted.surfaces).toMatchObject([
    { path: "css", reason: "background-composition", canvas: false, rect: before.surfaces[0]?.rect },
    { path: "css", reason: "background-composition", canvas: false, rect: before.surfaces[1]?.rect },
    before.surfaces[2],
  ]);
  expect(tinted.sameIndependentLayer).toBe(true);
  expect(recovered).toMatchObject({
    ...before,
    sameIndependentLayer: true,
    independentStyleWrites: 0,
    rendersAfterSettling: 0,
    framesAfterSettling: 0,
  });
});

test("a nested control can tint the enclosing Background without changing source ownership", async ({ page }) => {
  await openBackground(
    page,
    `<style>
      #outer-paint:has([data-tint-outer]) { --ab-background-tint: rgb(158 58 95 / 48%); }
    </style>${scene("outer-paint", {
      layout: "width:390px;height:470px",
      content:
        button("outer-paint-control") +
        scene("inner-paint", {
          layout: "width:270px;height:210px;margin-top:42px",
          content:
            '<button class="btn test-control" id="inner-paint-control" type="button"><span>Glass</span></button>',
        }),
    })}`,
  );
  await startBackground(page);
  const outer = () => inspectBackground(page, "outer-paint-control");
  const inner = () => inspectBackground(page, "inner-paint-control");
  await expect.poll(outer).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  await expect.poll(inner).toMatchObject({ path: "layer", classification: { reason: "background-source" } });
  const outerSource = (await outer())?.classification?.sourceId;
  const innerSource = (await inner())?.classification?.sourceId;
  expect(innerSource).not.toBe(outerSource);
  const tints = () =>
    page
      .locator("#outer-paint, #inner-paint")
      .evaluateAll((scenes) => scenes.map((element) => getComputedStyle(element, "::before").backgroundColor));
  const before = await tints();

  const trigger = page.locator("#inner-paint-control span");
  await trigger.evaluate((element) => {
    element.setAttribute("data-tint-outer", "");
  });
  expect(await tints()).toEqual(["rgba(158, 58, 95, 0.48)", before[1]]);
  await expect.poll(outer).toMatchObject({ path: "css", classification: { reason: "background-composition" } });
  await expect(page.locator("#outer-paint-control canvas[data-abgin-layer]")).toHaveCount(0);
  await expect
    .poll(inner)
    .toMatchObject({ path: "layer", classification: { reason: "background-source", sourceId: innerSource } });
  await expect(page.locator("#inner-paint-control canvas[data-abgin-layer]")).toBeVisible();

  await trigger.evaluate((element) => {
    element.removeAttribute("data-tint-outer");
  });
  expect(await tints()).toEqual(before);
  await expect
    .poll(outer)
    .toMatchObject({ path: "layer", classification: { reason: "background-source", sourceId: outerSource } });
  await expect
    .poll(inner)
    .toMatchObject({ path: "layer", classification: { reason: "background-source", sourceId: innerSource } });
});
