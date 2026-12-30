// Fog (docs/components/fog.md): the pointer wipes the glass clear, a finger writes the words, another photo comes, and
// without WebGL the photo has a plain mist of the stylesheet.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

/** Stripes, so a clear place has much more contrast than a fogged one. */
const photo = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${a}"/>${Array.from({ length: 30 }, (_, i) => `<rect x="${String(i * 20)}" width="10" height="300" fill="${b}"/>`).join("")}</svg>`)}`;
const FIRST = photo("oklch(20% 0.02 40)", "oklch(85% 0.05 80)");

const show = (page: Page) =>
  open(
    page,
    [CSS.all, "/packages/css/dist/components/fog.css"],
    `<div class="fog" id="pane" style="inline-size: 600px; block-size: 300px; --ab-fog-amount: 1; --ab-fog-drops: 0">
      <img id="photo" src="${FIRST}" alt="Stripes" />
      <p class="fog-words" id="words" style="position: absolute; inset: 10px 320px 180px 10px">Hi</p></div>`,
  );
const start = (page: Page) =>
  page.evaluate(async () => {
    const { fog } = await import("@abgin/ui/fog");
    fog.mount(document.getElementById("pane")!);
  });
/** The difference between light and dark in a place of the picture people see. */
async function contrast(page: Page, x: number, y: number): Promise<number> {
  const box = (await page.locator("#pane").boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + x, y: box.y + y, width: 40, height: 16 } });
  return page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = Object.assign(document.createElement("canvas"), { width: picture.width, height: picture.height });
    const pen = canvas.getContext("2d")!;
    pen.drawImage(picture, 0, 0);
    const { data: all } = pen.getImageData(0, 0, picture.width, picture.height);
    const light = Array.from({ length: all.length / 4 }, (_, i) => all[i * 4 + 1]!);
    return Math.max(...light) - Math.min(...light);
  }, shot.toString("base64"));
}

test("the pointer wipes it clear, and another photo comes with its fog", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page);
  await start(page);
  const pane = page.locator("#pane");
  await expect(pane).toHaveAttribute("data-abgin-fog", /.+/);
  await expect.poll(() => contrast(page, 400, 200)).toBeLessThan(90);
  const box = (await pane.boundingBox())!;
  await page.mouse.move(box.x + 340, box.y + 208);
  await page.mouse.move(box.x + 500, box.y + 208, { steps: 12 });
  await expect.poll(() => contrast(page, 400, 200)).toBeGreaterThan(120);
  // The words stay in the page for those who hear it.
  await expect(page.locator("#words")).toHaveText("Hi");
  await page.locator("#photo").evaluate(
    (img: HTMLImageElement, src) => {
      img.src = src;
    },
    photo("oklch(30% 0.1 250)", "oklch(90% 0.05 200)"),
  );
  await expect.poll(() => contrast(page, 400, 200), { timeout: 15_000 }).toBeLessThan(90);
  expect(errors).toEqual([]);
});

test("without WebGL the photo has a plain mist, and the words can be read", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await show(page);
  await start(page);
  await expect(page.locator("#pane")).not.toHaveAttribute("data-abgin-fog");
  expect(await page.locator("#words").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(await page.locator("#pane").evaluate((el) => getComputedStyle(el, "::before").display)).toBe("block");
});
