// @abgin/move, resizing and snapping: each of the eight grips pulls its own side, Shift keeps the shape, Alt grows from
// the middle, Escape puts it back, the keyboard and buttons resize without a pointer, a neighbor stops a side in Block,
// and snapping lines objects up with steps or edges, which Ctrl turns off.

import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";
import { desk, drag, heard, middle, object, place, restsAt, sent, still } from "./move.ts";

const DESK = (objects: string, attributes = 'data-move-overlap="overlap"'): string => `
  <style>
    .t { inline-size: 100px; block-size: 60px; padding: 0; }
  </style>
  <div class="move-area" id="desk" ${attributes} data-move-gap="8px" style="inline-size: 600px; block-size: 400px">${objects}</div>
  <button type="button" data-move-size="wider" data-move-for="desk">Wider</button>`;
const AT = (name: string, label: string, x: number, y: number, extra = "data-move-resize"): string =>
  `<div class="card t" data-move="${name}" aria-label="${label}" tabindex="0" style="--ab-move-x: ${String(x)}px; --ab-move-y: ${String(y)}px" ${extra}></div>`;

const box = async (page: Page, name: string): Promise<number[]> => {
  const p = await place(page, name);
  return [p.x, p.y, p.width, p.height];
};
/** Pulls a grip of an object by an offset, holding the keys given. */
async function pull(
  page: Page,
  name: string,
  grip: string,
  dx: number,
  dy: number,
  keys: string[] = [],
): Promise<void> {
  await still(page, name);
  await drag(page, await middle(object(page, name).locator(`[data-move-grip="${grip}"]`)), dx, dy, { keys });
}

test("each of the eight grips pulls its own side, and the opposite side stays", async ({ page }) => {
  const errors = pageErrors(page);
  await desk(page, DESK(AT("n", "Note", 200, 150)), { parts: ["resize"] });
  await expect(object(page, "n").locator("[data-move-grip]")).toHaveCount(8);
  const grips: [string, number, number][] = [
    ["end", 1, 0],
    ["bottom", 0, 1],
    ["start", -1, 0],
    ["top", 0, -1],
    ["bottom-end", 1, 1],
    ["top-start", -1, -1],
    ["top-end", 1, -1],
    ["bottom-start", -1, 1],
  ];
  let [x, y, w, h] = [200, 150, 100, 60];
  for (const [grip, gx, gy] of grips) {
    await pull(page, "n", grip, 10 * gx, 10 * gy);
    if (gx === -1) x -= 10;
    if (gy === -1) y -= 10;
    w += 10 * Math.abs(gx);
    h += 10 * Math.abs(gy);
    await expect.poll(() => box(page, "n"), grip).toEqual([x, y, w, h]);
  }
  const resized = await sent(page, "abgin:resize");
  expect(resized).toHaveLength(8);
  expect(resized.at(-1)).toEqual({ by: "pointer", resized: [{ name: "n", x, y, width: w, height: h }] });
  expect(errors).toEqual([]);
});

test("Shift keeps the shape, Alt grows from the middle, and Escape puts it back", async ({ page }) => {
  await desk(page, DESK(AT("n", "Note", 200, 150)), { parts: ["resize"] });
  await pull(page, "n", "bottom-end", 100, 0, ["Shift"]);
  await expect.poll(() => box(page, "n")).toEqual([200, 150, 200, 120]);
  await pull(page, "n", "end", 20, 0, ["Alt"]);
  await expect.poll(() => box(page, "n")).toEqual([180, 150, 240, 120]);
  // Escape in the middle of a pull: the size and the place go back.
  await drag(page, await middle(object(page, "n").locator('[data-move-grip="bottom"]')), 0, 50, { release: false });
  await expect(page.locator("#desk")).toHaveAttribute("data-move-resizing", "");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect.poll(() => box(page, "n")).toEqual([180, 150, 240, 120]);
});

test("the keyboard and buttons resize without a pointer, and say the size", async ({ page }) => {
  await desk(page, DESK(AT("n", "Note", 200, 150) + AT("f", "Fixed", 0, 0, "")), { parts: ["resize"] });
  await object(page, "n").focus();
  await page.keyboard.press("Alt+ArrowRight");
  await expect.poll(() => box(page, "n")).toEqual([200, 150, 108, 60]);
  await page.keyboard.press("Alt+Shift+ArrowDown");
  await expect.poll(() => box(page, "n")).toEqual([200, 150, 108, 100]);
  await heard(page, "Note is now 108 by 100.");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Wider" }).click();
  await expect.poll(() => box(page, "n")).toEqual([200, 150, 148, 100]);
  expect((await sent(page, "abgin:resize")).map((r) => r["by"])).toEqual(["keyboard", "keyboard", "button"]);
  await object(page, "f").focus();
  await page.keyboard.press("Alt+ArrowRight");
  await heard(page, "Fixed can't be resized.");
});

test("in Block a side stops at a neighbor, a gap away", async ({ page }) => {
  await desk(page, DESK(AT("a", "Alpha", 0, 0) + AT("b", "Beta", 200, 0)), { parts: ["resize"] });
  await page.locator("#desk").evaluate((el) => {
    el.dataset["moveOverlap"] = "block";
  });
  await pull(page, "a", "end", 200, 0);
  await expect.poll(() => box(page, "a")).toEqual([0, 0, 192, 60]);
  await restsAt(page, "b", 200, 0);
});

test.describe("snapping", () => {
  test("to steps, which Ctrl turns off for one drag", async ({ page }) => {
    await desk(page, DESK(AT("n", "Note", 96, 96), 'data-move-snap="16"'), { parts: ["snap"] });
    await still(page, "n");
    await drag(page, await middle(object(page, "n")), 49, 31);
    await restsAt(page, "n", 144, 128);
    await still(page, "n");
    await drag(page, await middle(object(page, "n")), 3, 3, { keys: ["Control"] });
    await restsAt(page, "n", 147, 131);
  });

  test("to the edges of the neighbors, with a line that shows it", async ({ page }) => {
    await desk(page, DESK(AT("a", "Alpha", 0, 0) + AT("b", "Beta", 200, 150), 'data-move-snap="edges"'), {
      parts: ["snap", "resize"],
    });
    await still(page, "b");
    await drag(page, await middle(object(page, "b")), 0, -147, { release: false });
    await expect(page.locator(".move-guide").first()).toBeVisible();
    await page.mouse.up();
    await restsAt(page, "b", 200, 0);
    await expect(page.locator(".move-guide:visible")).toHaveCount(0);
    // A pulled side snaps too: Beta's bottom to Alpha's.
    await pull(page, "b", "bottom", 0, 3);
    await expect.poll(() => box(page, "b")).toEqual([200, 0, 100, 60]);
    await pull(page, "b", "bottom", 0, 40);
    await pull(page, "b", "bottom", 0, -37);
    await expect.poll(() => box(page, "b")).toEqual([200, 0, 100, 60]);
  });
});
