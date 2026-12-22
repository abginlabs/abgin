import { expect, test, type Page } from "@playwright/test";

const playground = "/apps/playground/dist/background.html";
const wide = "/apps/playground/dist/background-assets/wide.svg";

async function render(page: Page, markup: string): Promise<void> {
  await page.route("**/background-contract.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en" data-theme="light"><head><title>Background contract</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <link rel="stylesheet" href="/tests/browser/.generated/abgin.css">
        <link rel="stylesheet" href="/packages/css/dist/background.css">
      </head><body style="background: white">${markup}</body></html>`,
    }),
  );
  await page.goto("/background-contract.html", { waitUntil: "domcontentloaded" });
}

async function pixel(page: Page, clip: { x: number; y: number }): Promise<number[]> {
  const image = await page.screenshot({ clip: { ...clip, width: 1, height: 1 } });
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Cannot read the screenshot pixel.");
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }, image.toString("base64"));
}

test("Background uses native picture selection, fit and physical focal coordinates in both directions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1150, height: 800 });
  await page.goto(playground);
  const picture = page.locator("#responsive-scene img");
  const image = page.locator("#image-scene img");
  await expect(picture).toHaveJSProperty("naturalWidth", 480);
  await expect(picture).toHaveCSS("object-fit", "contain");
  await expect(image).toHaveCSS("object-fit", "cover");

  await page.getByLabel("Image fit").selectOption("contain");
  await page.getByLabel("Image focal point").selectOption("72% 35%");
  await expect(image).toHaveCSS("object-fit", "contain");
  await expect(image).toHaveCSS("object-position", "72% 35%");
  await page.getByLabel("Direction").selectOption("rtl");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(image).toHaveCSS("object-position", "72% 35%");

  await page.setViewportSize({ width: 420, height: 790 });
  await expect(picture).toHaveJSProperty("naturalWidth", 180);
  expect(await picture.evaluate((node: HTMLImageElement) => node.currentSrc)).toContain("portrait.svg");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
    document.body.style.zoom = "1.2";
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(420);
  await expect(page.getByRole("heading", { name: "Responsive picture" })).toBeVisible();
});

test("CSS artwork, theme fallback, and nested scenes are independent", async ({ page }) => {
  await page.goto(playground);
  for (const [id, kind] of [
    ["linear-scene", "linear-gradient"],
    ["radial-scene", "radial-gradient"],
    ["pattern-scene", "repeating-linear-gradient"],
    ["url-scene", "url("],
    ["nested-scene", "conic-gradient"],
  ] as const) {
    await expect(page.locator(`#${id}`)).toHaveCSS("background-image", new RegExp(kind.replace("(", "\\(")));
  }
  await expect(page.locator("#url-scene")).toHaveCSS("background-repeat", "repeat");
  const outer = page.locator("#theme-scene");
  const inner = page.locator("#inner-scene");
  const initial = await outer.evaluate((node) => getComputedStyle(node).backgroundColor);
  const scoped = await inner.evaluate((node) => getComputedStyle(node).backgroundColor);
  await page.getByLabel("Theme").selectOption("dark");
  await expect(outer).not.toHaveCSS("background-color", initial);
  await expect(inner).toHaveCSS("background-color", scoped);
  await expect(inner).toHaveCSS("background-image", "none");
  await expect(page.locator("#failed-scene img")).toHaveJSProperty("naturalWidth", 0);
});

test("the fallback, CSS artwork, media, tint, scrim, and foreground paint in order", async ({ page }) => {
  const green =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='150' height='120'%3E%3Cpath fill='lime' d='M0 0h150v120H0z'/%3E%3C/svg%3E";
  await render(
    page,
    `<main class="background" style="inline-size: 150px; block-size: 120px; --ab-background-color: white;
        --ab-background-image: linear-gradient(blue, blue); --ab-background-tint: red; --ab-background-scrim: yellow">
      <img class="background-media" src="${green}" alt="">
      <div class="background-content"><span aria-hidden="true"
        style="position: absolute; inset: 0; inline-size: 20px; block-size: 20px; background: magenta"></span></div>
    </main>`,
  );
  const scene = page.getByRole("main");
  await expect(scene.locator("img")).toHaveJSProperty("naturalWidth", 150);
  const middle = { x: 60, y: 60 };
  expect(await pixel(page, { x: 10, y: 10 })).toEqual([255, 0, 255]);
  expect(await pixel(page, middle)).toEqual([255, 255, 0]);
  await scene.evaluate((node) => node.style.removeProperty("--ab-background-scrim"));
  expect(await pixel(page, middle)).toEqual([255, 0, 0]);
  await scene.evaluate((node) => node.style.removeProperty("--ab-background-tint"));
  expect(await pixel(page, middle)).toEqual([0, 255, 0]);
  await scene.locator("img").evaluate((node) => {
    node.remove();
  });
  expect(await pixel(page, middle)).toEqual([0, 0, 255]);
  await scene.evaluate((node) => node.style.removeProperty("--ab-background-image"));
  expect(await pixel(page, middle)).toEqual([255, 255, 255]);
});

test("pending and blocked images retain their fallback and foreground geometry", async ({ page }) => {
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/blocked-background.svg", async (route) => {
    await gate;
    await route.abort("blockedbyclient");
  });
  try {
    await render(
      page,
      `<main class="background" style="--ab-background-color: rgb(41 137 90)">
        <img class="background-media" src="/blocked-background.svg" alt="">
        <div class="background-content"><h1 style="margin: 0">A readable fallback</h1></div>
      </main>`,
    );
    const scene = page.getByRole("main");
    const image = scene.locator("img");
    await expect(image).toHaveJSProperty("complete", false);
    await expect(scene).toHaveCSS("background-color", "rgb(41, 137, 90)");
    const before = await scene.boundingBox();
    release();
    await expect(image).toHaveJSProperty("complete", true);
    await expect(image).toHaveJSProperty("naturalWidth", 0);
    await expect(scene).toHaveCSS("background-color", "rgb(41, 137, 90)");
    expect(await scene.boundingBox()).toEqual(before);
    await expect(page.getByRole("heading", { name: "A readable fallback" })).toBeVisible();
  } finally {
    release();
  }
});

test("a viewport picture stays fixed while its own clip scrolls with the scene", async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 360 });
  await render(
    page,
    `<div style="block-size: 230px"></div>
      <main class="background background-viewport" style="inline-size: 230px; block-size: 135px">
        <picture class="background-media"><img src="${wide}" alt=""></picture>
        <div class="background-content"><h1>Viewport artwork</h1></div>
      </main><div style="block-size: 300px"></div>`,
  );
  const scene = page.getByRole("main");
  const frame = scene.locator("picture");
  const image = frame.locator("img");
  await expect(image).toHaveJSProperty("naturalWidth", 480);
  await expect(scene).toHaveCSS("background-attachment", "fixed");
  await expect(frame).toHaveCSS("clip-path", "inset(0px)");
  await expect(image).toHaveCSS("position", "fixed");
  const first = await image.boundingBox();
  const before = await frame.boundingBox();
  await page.evaluate(() => {
    window.scrollTo(0, 150);
  });
  await expect.poll(async () => (await frame.boundingBox())?.y).toBe((before?.y ?? 0) - 150);
  expect(await image.boundingBox()).toEqual(first);
  const viewport = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));
  expect(first).toEqual({ x: 0, y: 0, ...viewport });
  expect(await pixel(page, { x: 320, y: 177 })).toEqual([255, 255, 255]);
  expect(await pixel(page, { x: 150, y: 177 })).not.toEqual([255, 255, 255]);
});

test("a transform can anchor viewport media to an application containing block", async ({ page }) => {
  await render(
    page,
    `<div id="shell" style="transform: translateX(15px); inline-size: 260px">
      <main class="background background-viewport" style="block-size: 130px">
        <img class="background-media" src="${wide}" alt="">
        <div class="background-content"><h1>Fixed within the shell</h1></div>
      </main>
    </div>`,
  );
  const image = page.locator("main img");
  await expect(image).toHaveCSS("position", "fixed");
  expect(await image.boundingBox()).toEqual(await page.locator("#shell").boundingBox());
});

test("decorative layers preserve foreground flow, focus, selection and native overlays", async ({ page }) => {
  await render(
    page,
    `<main class="background" style="--ab-background-tint: rgb(0 0 0 / 15%)">
      <img class="background-media" src="${wide}" alt="">
      <div class="background-content">
        <h1 style="margin: 0">Foreground</h1>
        <button class="btn" type="button" popovertarget="details">Show details</button>
        <div class="popover" popover id="details">Details outside the scene</div>
        <p style="margin: 0">Selectable foreground text.</p>
        <dialog class="modal" id="dialog" aria-label="Scene dialog">
          <div class="modal-box"><button class="btn" type="button" autofocus>Close dialog</button></div>
        </dialog>
      </div>
    </main>`,
  );
  const scene = page.getByRole("main");
  const content = scene.locator(".background-content");
  const trigger = page.getByRole("button", { name: "Show details" });
  await expect(content).toHaveCSS("position", "static");
  await expect(scene).toHaveCSS("overflow", "visible");
  expect((await scene.boundingBox())?.height).toBe((await content.boundingBox())?.height);
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveCSS("outline-style", "solid");
  await trigger.click();
  await expect(page.locator("#details:popover-open")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#details")).toBeHidden();
  expect(
    await page.getByText("Selectable foreground text.").evaluate((node) => {
      const selection = window.getSelection();
      selection?.selectAllChildren(node);
      return selection?.toString();
    }),
  ).toBe("Selectable foreground text.");
  await page.locator("#dialog").evaluate((dialog: HTMLDialogElement) => {
    dialog.showModal();
  });
  await expect(page.locator("#dialog:modal")).toBeVisible();
  await expect(page.getByRole("button", { name: "Close dialog" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#dialog")).toBeHidden();
});

test("forced colors and print suppress media, tint and scrim while leaving text visible", async ({ page }) => {
  await page.goto(playground);
  await page.getByLabel("Theme").selectOption("dark");
  for (const mode of [{ forcedColors: "active" }, { forcedColors: "none", media: "print" }] as const) {
    await page.emulateMedia(mode);
    await expect(page.locator("#linear-scene")).toHaveCSS("background-image", "none");
    await expect(page.locator("#image-scene img")).toBeHidden();
    await expect(page.locator("#scrim-scene img")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Readability scrim" })).toBeVisible();
    const display = await page
      .locator("#scrim-scene")
      .evaluate((element) => [
        getComputedStyle(element, "::before").display,
        getComputedStyle(element, "::after").display,
      ]);
    expect(display).toEqual(["none", "none"]);
  }
});

test("CSS Glass retains its material with WebGL unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext")
      ?.value as typeof HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply(target, receiver, args: unknown[]) {
        if (typeof args[0] === "string" && /^webgl/.test(args[0])) return null;
        return Reflect.apply(target, receiver, args) as ReturnType<typeof getContext>;
      },
    });
  });
  const loadedScripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") loadedScripts.push(new URL(request.url()).pathname);
  });
  await page.goto(playground);
  const trigger = page.getByRole("button", { name: "Show details" });
  await expect(trigger).toHaveCSS("backdrop-filter", "none");
  await page.getByLabel("Design").selectOption("glass");
  await expect(trigger).not.toHaveCSS("backdrop-filter", "none");
  await expect(page.locator("#image-scene img")).toHaveJSProperty("naturalWidth", 480);
  await trigger.click();
  await expect(page.locator("#scene-info:popover-open")).toBeVisible();
  await expect(page.locator("[data-backdrop-source], canvas, [data-abgin-layer]")).toHaveCount(0);
  expect(loadedScripts.filter((path) => /\/(?:glass|engine|webgl|motion)-/.test(path))).toEqual([]);
});
