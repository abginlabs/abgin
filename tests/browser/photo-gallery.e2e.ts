// Gallery (docs/components/gallery.md): a photo opens from its place and goes back there, people go on with keys, a drag
// and a pull, they zoom, and an app opens photos of its own.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/gallery.css"];
const picture = (hue: number, w = 1200, h = 800): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}"><rect width="100%" height="100%" fill="oklch(70% 0.12 ${String(hue)})"/></svg>`)}`;
const link = (name: string, hue: number, more = ""): string =>
  `<a id="${name}" href="${picture(hue)}" ${more}><img src="${picture(hue)}" alt="Photo ${name}" /></a>`;

async function show(page: Page, body: string): Promise<void> {
  await open(page, SHEETS, `<div style="padding: 30px; inline-size: 700px">${body}</div>`);
  await page.evaluate(async () => {
    const { gallery } = await import("@abgin/ui/gallery");
    const told: number[] = [];
    Object.assign(window, { told });
    document.addEventListener("abgin:gallery", (event) => {
      told.push((event as CustomEvent<{ index: number }>).detail.index);
    });
    for (const each of document.querySelectorAll<HTMLElement>(".gallery")) gallery.mount(each);
  });
}
const view = (page: Page) => page.locator("dialog.gallery-view");
const count = (page: Page) => page.locator(".gallery-count");
/** The photo stands still: nothing flies, and the row rests. */
const calm = (page: Page) =>
  page.waitForFunction(() => {
    const row = document.querySelector(".gallery-track");
    const still = !document.getAnimations().some((each) => each.effect?.getTiming().fill === "both");
    return still && (row as HTMLElement | null)?.style.scrollSnapType === "";
  });
/** With `held` the finger stands still before it lets go, so the end of the drag is no flick. */
async function drag(page: Page, dx: number, dy: number, held = false): Promise<void> {
  const box = await page.locator(".gallery-slide:not([inert]) > .gallery-photo").boundingBox();
  if (!box) throw new Error("There is no photo.");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  if (held) await page.waitForTimeout(150);
  await page.mouse.up();
}

test("a photo opens, the keys go on, and Escape brings the focus to the photo that was open last", async ({ page }) => {
  const errors = pageErrors(page);
  await show(
    page,
    `<div class="gallery gallery-grid">${link("a", 30, 'data-gallery-caption="First light"')}${link("b", 150)}<a id="shop" href="#shop" data-gallery-ignore><img src="${picture(1)}" alt="" /></a>${link("c", 260, "hidden")}</div>`,
  );
  await page.locator("#a").click();
  await expect(view(page)).toBeVisible();
  await expect(count(page)).toHaveText("1 of 3");
  await expect(page.locator(".gallery-caption")).toHaveText("First light");
  await calm(page);
  await page.keyboard.press("ArrowRight");
  await expect(count(page)).toHaveText("2 of 3");
  await expect(page.locator("[aria-live]").filter({ hasText: "2 of 3. Photo b" })).toHaveCount(1);
  await calm(page);
  await page.keyboard.press("End");
  await expect(count(page)).toHaveText("3 of 3");
  await expect(page.locator(".gallery-next")).toBeDisabled();
  await calm(page);
  await page.keyboard.press("ArrowLeft");
  await expect(count(page)).toHaveText("2 of 3");
  await page.keyboard.press("Escape");
  await expect(view(page)).toHaveCount(0);
  await expect(page.locator("#b")).toBeFocused();
  await expect(page.locator("[data-gallery-away]")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { told: number[] }).told)).toEqual([0, 1, 2, 1]);

  await page.locator("#shop").click();
  await expect(view(page)).toHaveCount(0);
  expect(page.url()).toContain("#shop");
  expect(errors).toEqual([]);
});

test("a drag goes to the next photo, a press zooms, and a pull puts it back", async ({ page }) => {
  await show(page, `<div class="gallery gallery-rows gallery-iris">${link("a", 30)}${link("b", 150)}</div>`);
  await page.locator("#a").click();
  await calm(page);
  await drag(page, -400, 5);
  await expect(count(page)).toHaveText("2 of 2");
  await calm(page);

  const photo = page.locator(".gallery-slide:not([inert]) > .gallery-photo");
  const before = await photo.boundingBox();
  await photo.click();
  await expect(view(page)).toHaveAttribute("data-zoomed");
  await expect.poll(async () => (await photo.boundingBox())?.width).toBeGreaterThan((before?.width ?? 0) * 2.4);
  // A zoomed photo moves under the mouse, and stays open.
  await drag(page, 60, 120);
  await expect(count(page)).toHaveText("2 of 2");
  await page.keyboard.press("0");
  await expect(view(page)).not.toHaveAttribute("data-zoomed");
  await expect.poll(async () => (await photo.boundingBox())?.width).toBeCloseTo(before?.width ?? 0, 0);

  await drag(page, 0, 30, true);
  await calm(page);
  await expect(view(page), "a short pull is not enough").toBeVisible();
  await drag(page, 10, 300);
  await expect(view(page)).toHaveCount(0);
  await expect(page.locator("#b")).toBeFocused();
});

test("an app opens photos of its own, with less motion and in its own words", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show(page, `<button type="button" id="own">Open</button>`);
  await page.evaluate(async (src) => {
    const { openGallery } = await import("@abgin/ui/gallery");
    document.querySelector("#own")?.addEventListener("click", () => {
      openGallery([{ src, alt: "One" }], {
        look: "gallery-dark",
        words: (name) => (name === "data-label-close" ? "Done" : null),
      });
    });
  }, picture(90));
  await page.locator("#own").click();
  await expect(view(page)).toHaveClass(/gallery-dark/);
  await expect(page.getByRole("img", { name: "One" })).toBeVisible();
  // One photo needs no count and no arrows.
  await expect(count(page)).toBeHidden();
  await expect(page.locator(".gallery-next")).toBeHidden();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(view(page)).toHaveCount(0);
});
