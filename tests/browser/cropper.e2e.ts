// The cropper (docs/components/cropper.md): what the frame shows is what comes out, by hand and by keys. A file input with
// `data-crop` opens it in a dialog, and the page hears of the file only when it is cropped.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/cropper.css", "/packages/css/dist/components/file-input.css"];

/** A picture of 400 by 300 with a color in each quarter, as a data URL: red, green, and blue, yellow under them. */
const quarters = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [400, 300];
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    for (const [i, color] of ["red", "lime", "blue", "yellow"].entries()) {
      pen.fillStyle = color;
      pen.fillRect((i % 2) * 200, i > 1 ? 150 : 0, 200, 150);
    }
    return canvas.toDataURL("image/png");
  });
const upload = (url: string, name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(url.split(",")[1] ?? "", "base64"),
});

/** The size of a picture, and the colors near its four corners, each as R, G, B or Y. */
const READ = `async (blob) => {
  const picture = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(picture.width, picture.height);
  const pen = canvas.getContext("2d");
  pen.drawImage(picture, 0, 0);
  const at = (x, y) => {
    const [r, g, b] = pen.getImageData(Math.round(x * picture.width), Math.round(y * picture.height), 1, 1).data;
    return r > 127 ? (g > 127 ? "Y" : "R") : g > 127 ? "G" : b > 127 ? "B" : "?";
  };
  return [picture.width, picture.height, at(0.1, 0.1) + at(0.9, 0.1) + at(0.1, 0.9) + at(0.9, 0.9)].join(" ");
}`;

test("a file input hands over the cropped picture, once, and cancel changes nothing", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<form id="form"><input type="file" class="file-input" id="photo" aria-label="Photo" multiple data-crop="1/1" data-crop-size="150x150"></form>`,
  );
  await page.evaluate(async () => {
    const w = window as unknown as { heard: string[] };
    w.heard = [];
    // A listener that was there first, at the top, as the one of a framework.
    for (const type of ["input", "change"])
      document.addEventListener(type, (event) => w.heard.push(event.type), { capture: true });
    const { cropField } = await import("@abgin/ui/crop-field");
    cropField.mount(document.getElementById("photo") as HTMLElement);
  });
  const heard = (): Promise<string[]> =>
    page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
  const held = (): Promise<string[]> =>
    page.locator("#photo").evaluate(async (input, read) => {
      const size = (0, eval)(read) as (file: Blob) => Promise<string>;
      const files = [...((input as HTMLInputElement).files ?? [])];
      return Promise.all(
        files.map(async (file) => `${file.name} ${file.type.startsWith("image/") ? await size(file) : ""}`.trim()),
      );
    }, READ);
  const url = await quarters(page);
  const dialog = page.locator("dialog.cropper-dialog");
  const notes = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Bring towels") };

  await page.locator("#photo").setInputFiles([upload(url, "one.png"), notes, upload(url, "two.png")]);
  await expect(dialog.locator(".modal-title")).toContainText("1 of 2");
  expect(await heard(), "the page knows nothing yet").toEqual([]);
  await dialog.getByRole("button", { name: "Use picture" }).click();
  await expect(dialog.locator(".modal-title")).toContainText("2 of 2");
  await dialog.getByRole("button", { name: "Use picture" }).click();
  await expect(dialog).toHaveCount(0);
  const both = ["one.png 150 150 RGBY", "notes.txt", "two.png 150 150 RGBY"];
  expect(await held()).toEqual(both);
  expect(await heard()).toEqual(["input", "change"]);

  await page.locator("#photo").setInputFiles([upload(url, "three.png")]);
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(await held(), "what it had before").toEqual(both);
  expect(await heard()).toEqual([]);

  // A page that takes one out tells about the others again, and they don't open again.
  await page.locator("#photo").evaluate((input) => {
    const rest = new DataTransfer();
    for (const file of [...((input as HTMLInputElement).files ?? [])].slice(1)) rest.items.add(file);
    (input as HTMLInputElement).files = rest.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(await heard()).toEqual(["change"]);
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("what the frame shows is what comes out, by hand and by keys", async ({ page }) => {
  const errors = pageErrors(page);
  // Nothing glides, so every place is the last one.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS);
  const url = await quarters(page);
  await page.evaluate(async (src) => {
    document.body.innerHTML = `<form style="inline-size: 30rem"><div class="cropper" id="crop" data-crop="free 1/1"
      data-crop-tools="zoom straighten turn flip reset"><img src="${src}" alt="Four colors"><input type="hidden" name="crop"></div></form>`;
    const { cropper } = await import("@abgin/ui/cropper");
    cropper.mount(document.getElementById("crop") as HTMLElement);
  }, url);
  const crop = page.locator("#crop");
  await expect(crop).toHaveAttribute("data-abgin-cropper", "ready");
  const cut = (): Promise<string> =>
    crop.evaluate(async (element, read) => {
      const { cropPicture } = await import("@abgin/ui/cropper");
      return ((0, eval)(read) as (blob: Blob) => Promise<string>)(await cropPicture(element as HTMLElement));
    }, READ);
  const field = async (): Promise<Record<string, unknown>> =>
    JSON.parse(await crop.locator("input[name=crop]").inputValue()) as Record<string, unknown>;
  expect(await cut()).toBe("400 300 RGBY");

  await page.getByRole("button", { name: "Turn left" }).click();
  expect(await cut()).toBe("300 400 GYRB");
  await page.getByRole("button", { name: "Flip" }).click();
  expect(await cut()).toBe("300 400 YGBR");
  expect(await field()).toMatchObject({ x: 0, y: 0, width: 300, height: 400, rotate: 90, flip: true });

  // A crop that the page brings along is the one it opens with.
  for (const saved of [
    { x: 20, y: 140, width: 180, height: 180, rotate: 90, flip: true },
    { x: 110, y: 90, width: 200, height: 150, rotate: 12.5, flip: false },
  ]) {
    await crop.evaluate(async (element, value) => {
      const { cropper } = await import("@abgin/ui/cropper");
      cropper.unmount(element as HTMLElement);
      const again = element.cloneNode(true) as HTMLElement;
      again.querySelector("input")?.setAttribute("value", value);
      element.replaceWith(again);
      cropper.mount(again);
    }, JSON.stringify(saved));
    await expect(crop).toHaveAttribute("data-abgin-cropper", "ready");
    expect(await field()).toEqual(saved);
  }
  await page.getByRole("button", { name: "Start over" }).click();
  await page.locator("label", { hasText: "1:1" }).click();
  expect((await cut()).split(" ").slice(0, 2)).toEqual(["300", "300"]);
  await page.locator("label", { hasText: "Free" }).click();
  await page.getByRole("button", { name: "Start over" }).click();

  // The corner at the end goes in by a quarter, so a quarter of each side goes.
  const frame = await crop.locator(".cropper-frame").boundingBox();
  if (!frame) throw new Error("no frame");
  const corner = [frame.x + frame.width, frame.y + frame.height] as const;
  await page.mouse.move(...corner);
  await page.mouse.down();
  await page.mouse.move(corner[0] - frame.width / 4, corner[1] - frame.height / 4, { steps: 4 });
  await page.mouse.up();
  const pulled = await field();
  expect([pulled["x"], pulled["y"]]).toEqual([0, 0]);
  expect(Math.abs(Number(pulled["width"]) - 300)).toBeLessThan(4);
  expect(Math.abs(Number(pulled["height"]) - 225)).toBeLessThan(4);

  // The keys do the same as a hand.
  const stage = crop.getByRole("application");
  await expect(stage).toHaveAccessibleName(/^Four colors/);
  await stage.press("ArrowLeft");
  await stage.press("Shift+ArrowLeft");
  await expect.poll(async () => Number((await field())["x"])).toBeGreaterThan(4);
  await expect.poll(async () => Number((await field())["width"])).toBeLessThan(296);
  await stage.press("0");
  await expect.poll(field).toMatchObject({ x: 0, y: 0, width: 400, height: 300 });

  // Tilted, it still has no empty corner.
  await page.getByRole("slider", { name: "Straighten" }).fill("20");
  expect(await cut()).toMatch(/^\d+ \d+ [RGBY]{4}$/);
  expect(Number((await field())["width"])).toBeLessThan(330);
  expect(errors).toEqual([]);
});
