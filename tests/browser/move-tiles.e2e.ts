// @abgin/move, a grid of tiles: tidy() of @abgin/move/arrange stretches them over the columns, and the area tells the
// page their new order after a drag, a step with a key or an undo.

import { expect, test, type Page } from "@playwright/test";
import { desk, drag, heard, middle, object, place, restsAt, sent, still } from "./move.ts";

/** Four tiles in an area 616 px wide with columns of at least 140 px: four of 148 px, 8 px apart. */
const TILES = `
  <style>.t { block-size: auto; min-block-size: 60px; padding: 0; }</style>
  <div class="move-area" id="desk" data-move-overlap="swap" data-move-gap="8px" data-move-columns="140px"
       style="inline-size: 616px; padding: 0; border: 0">
    <div class="card t" data-move="a" aria-label="Alpha" tabindex="0"></div>
    <div class="card t" data-move="b" aria-label="Beta" tabindex="0" data-move-span="2"></div>
    <div class="card t" data-move="c" aria-label="Gamma" tabindex="0"></div>
    <div class="card t" data-move="d" aria-label="Delta" tabindex="0" data-move-span="1 2"></div>
  </div>`;

const orders = async (page: Page): Promise<string[]> =>
  (await sent(page, "abgin:order")).map((detail) => (detail["order"] as string[]).join(""));
const boxes = async (page: Page): Promise<Record<string, number[]>> => {
  const found: Record<string, number[]> = {};
  for (const name of ["a", "b", "c", "d"]) {
    const { x, y, width, height } = await place(page, name);
    found[name] = [x, y, width, height];
  }
  return found;
};
const tidy = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { tidy } = await import("@abgin/move/arrange");
    const area = document.getElementById("desk");
    if (area) tidy(area, { animate: false });
  });

test("tiles fill the columns, and stay so when they swap and when the area gets narrower", async ({ page }) => {
  await desk(page, TILES, { history: true });
  await tidy(page);
  const start = {
    a: [0, 0, 148, 60],
    b: [156, 0, 304, 60],
    c: [468, 0, 148, 60],
    d: [0, 68, 148, 128],
  };
  expect(await boxes(page)).toEqual(start);
  expect(await orders(page)).toEqual([]);

  // A small tile let go over a wide one: they change places, and the wide one starts where the small one was.
  await still(page, "a");
  await drag(page, await middle(object(page, "a")), 230, 0);
  await restsAt(page, "a", 312, 0);
  await restsAt(page, "b", 0, 0);
  expect(await orders(page)).toEqual(["bacd"]);

  await page.evaluate(() => window.moveHistory?.undo());
  await expect.poll(() => boxes(page)).toEqual(start);
  expect(await orders(page)).toEqual(["bacd", "abcd"]);

  // A key moves a tile by a whole tile.
  await object(page, "c").focus();
  await page.keyboard.press("ArrowLeft");
  await restsAt(page, "c", 156, 0);
  await heard(page, /Gamma.*Beta/);
  expect((await orders(page)).at(-1)).toBe("acbd");

  // Two columns, and back to four: the tiles are where they were.
  const area = page.locator("#desk");
  const wide = await boxes(page);
  await area.evaluate((el) => (el.style.inlineSize = "300px"));
  await expect.poll(async () => (await boxes(page))["b"]).toEqual([0, 68, 300, 60]);
  expect(await area.evaluate((el) => el.clientHeight)).toBeGreaterThanOrEqual(264);
  await area.evaluate((el) => (el.style.inlineSize = "616px"));
  await expect.poll(() => boxes(page)).toEqual(wide);
});
