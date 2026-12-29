// Range (docs/components/range.md): `range-vertical` stands the slider up as a fader. Its start is at the bottom in
// both directions of writing, the up arrow raises it, it is 10rem long unless given a height, and its fill runs from the
// bottom to the thumb.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all];
const FADER = (dir = "ltr", attributes = ""): string =>
  `<div dir="${dir}" style="padding:24px; font-size:16px">
     <input class="range range-vertical" type="range" min="0" max="100" value="50" aria-label="Volume" id="r" ${attributes}>
   </div>`;
const value = (page: Page): Promise<string> => page.locator("#r").inputValue();

/** The color of the middle column of `selector` at `share` of its height from the top, as [r, g, b]. */
async function colorAt(page: Page, share: number, selector = "#r"): Promise<number[]> {
  return pixelOf(page, await page.locator(selector).screenshot(), share);
}
/** The same in a picture that is taken already. */
function pixelOf(page: Page, shot: Buffer, share: number): Promise<number[]> {
  return page.evaluate(
    async ([url, at]) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d") as CanvasRenderingContext2D;
      context.drawImage(image, 0, 0);
      const pixel = context.getImageData(Math.floor(image.width / 2), Math.floor(image.height * at), 1, 1).data;
      return [pixel[0] ?? 0, pixel[1] ?? 0, pixel[2] ?? 0];
    },
    [`data:image/png;base64,${shot.toString("base64")}`, share] as const,
  );
}
/** The color in the middle of a lens that is at the left end, at the right end, or at a share of the way between. */
async function colorOfLens(page: Page, share: number): Promise<number[]> {
  const box = await page.locator("#r").boundingBox();
  if (!box) throw new Error("no range");
  const x = box.x + box.height / 2 + share * (box.width - box.height);
  const clip = { x: x - 1, y: box.y + box.height / 2 - 1, width: 2, height: 2 };
  return pixelOf(page, await page.screenshot({ clip }), 0.5);
}
const distance = (a: number[], b: number[]): number => Math.hypot(...a.map((v, i) => v - (b[i] ?? 0)));

for (const dir of ["ltr", "rtl"])
  test(`stands up with its start at the bottom, and the up arrow raises it, ${dir}`, async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, FADER(dir));
    const box = await page.locator("#r").boundingBox();
    if (!box) throw new Error("no range");
    expect(box.height).toBeCloseTo(160, 0);
    expect(box.width).toBeLessThan(box.height / 3);
    await page.locator("#r").focus();
    await page.keyboard.press("ArrowUp");
    expect(await value(page)).toBe("51");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await value(page)).toBe("49");
    // A click near the top is near the top of the range.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.1);
    expect(Number(await value(page))).toBeGreaterThan(80);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.9);
    expect(Number(await value(page))).toBeLessThan(20);
    expect(errors).toEqual([]);
  });

test("a height of its own sets its length, and so does --ab-range-length", async ({ page }) => {
  // Standing up, its height is its length (its inline size).
  for (const style of ["height: 240px", "--ab-range-length: 240px"]) {
    await open(page, SHEETS, FADER("ltr", `style="${style}"`));
    expect((await page.locator("#r").boundingBox())?.height, style).toBeCloseTo(240, 0);
  }
});

for (const style of ["standard", "skeuo"])
  test(`from the middle it is filled only between its zero and the thumb, on both sides, ${style}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const sheets = [
      "/packages/css/dist/standard.css",
      `/packages/styles/dist/${style === "skeuo" ? "skeuo" : "glass"}.css`,
    ];
    const range = (id: string, value: number): string =>
      `<div><input class="range range-vertical range-center" type="range" value="${String(value)}" aria-label="Tone" id="${id}"></div>`;
    await open(
      page,
      sheets,
      `<div data-style="${style}" style="display:flex; gap:24px">${range("up", 90)}${range("down", 10)}</div>`,
    );
    const at = { up: await Promise.all([0.35, 0.65].map((y) => colorAt(page, y, "#up"))), down: [] as number[][] };
    at.down = await Promise.all([0.35, 0.65].map((y) => colorAt(page, y, "#down")));
    const [upFilled, upEmpty] = at.up as [number[], number[]];
    const [downEmpty, downFilled] = at.down as [number[], number[]];
    expect(distance(upFilled, downFilled), `filled: ${upFilled.join(",")} ${downFilled.join(",")}`).toBeLessThan(25);
    expect(distance(upEmpty, downEmpty), `empty: ${upEmpty.join(",")} ${downEmpty.join(",")}`).toBeLessThan(25);
    expect(distance(upFilled, upEmpty)).toBeGreaterThan(90);
  });

test("the fill runs from the bottom up to the thumb, in the color of the range", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(
    page,
    SHEETS,
    `${FADER()}<div id="fill" style="inline-size: 20px; block-size: 20px; background: var(--ab-color-primary)"></div>`,
  );
  const fill = await colorAt(page, 0.5, "#fill");
  const below = await colorAt(page, 0.8);
  const above = await colorAt(page, 0.2);
  expect(distance(below, fill), `below the thumb: ${below.join(",")}`).toBeLessThan(40);
  expect(distance(above, fill), `above the thumb: ${above.join(",")}`).toBeGreaterThan(100);
});

for (const dir of ["ltr", "rtl"])
  test(`the shadow of the thumb is whole all round, and the page gets no wider, ${dir}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(
      page,
      ["/packages/css/dist/standard.css", "/packages/styles/dist/neumorphism.css"],
      `<div dir="${dir}" style="padding-block: 40px"><input class="range range-xl" type="range" value="0" id="r"></div>`,
    );
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-style", "neumorphism");
    });
    const box = await page.locator("#r").boundingBox();
    if (!box) throw new Error("no range");
    const middle = dir === "ltr" ? box.x + 14 : box.x + box.width - 14;
    // Three pixels below the box of the range: under the thumb, and far from it.
    const strip = async (x: number): Promise<Buffer> =>
      page.screenshot({ clip: { x, y: box.y + box.height + 2, width: 1, height: 1 } });
    expect(await strip(middle)).not.toEqual(await strip(box.x + box.width / 2));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(
      0,
    );
  });

for (const dir of ["ltr", "rtl"])
  test(`a lens has the chosen field of its picture in the middle, the first and the last too, ${dir}`, async ({
    page,
  }) => {
    // Red, green and blue, in the order people read them.
    const picture = `linear-gradient(${dir === "ltr" ? 90 : 270}deg, rgb(255 0 0) 33.3%, rgb(0 255 0) 0 66.6%, rgb(0 0 255) 0)`;
    await open(
      page,
      SHEETS,
      `<div dir="${dir}" style="padding: 24px; inline-size: 400px"><input class="range range-lens" type="range" min="1"
         max="3" value="1" aria-label="Color" id="r" style="--ab-range-count: 3; --ab-range-picture: ${picture}"></div>`,
    );
    const range = page.locator("#r");
    await range.evaluate(async (el: HTMLElement) => {
      const { rangeLens } = await import("@abgin/ui/range-lens");
      rangeLens.mount(el);
    });
    await range.focus();
    for (const [i, color] of [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
    ].entries()) {
      if (i) await page.keyboard.press(dir === "ltr" ? "ArrowRight" : "ArrowLeft");
      expect(await value(page)).toBe(String(i + 1));
      const share = dir === "ltr" ? i / 2 : 1 - i / 2;
      await expect.poll(async () => distance(await colorOfLens(page, share), color)).toBeLessThan(40);
    }
  });
