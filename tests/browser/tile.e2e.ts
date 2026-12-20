// Tile (docs/components/tile.md): a square you press, with a picture above a short label. A radio button or checkbox
// inside a label makes it a choice without a script; a chosen tile gets a ring in its color, and the focus ring goes
// around the whole tile.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/tile.css"];
const MEDIA = `<span class="tile-media" aria-hidden="true"><svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg></span>`;
const box = async (page: Page, selector: string): Promise<{ width: number; height: number }> => {
  const b = await page.locator(selector).boundingBox();
  if (!b) throw new Error(`no ${selector}`);
  return b;
};
const shadow = (page: Page, selector: string): Promise<string> =>
  page.locator(selector).evaluate((el) => getComputedStyle(el).boxShadow);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("a square of the size it is given, a long label makes it taller, and the label is its name", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<div style="font-size:16px">
       <a class="tile" href="#music" id="md">${MEDIA}<span class="tile-label">Music</span></a>
       <a class="tile tile-xs" href="#x" id="xs">${MEDIA}<span class="tile-label">X</span></a>
       <a class="tile tile-xl" href="#xl" id="xl">${MEDIA}<span class="tile-label">Space</span></a>
       <a class="tile" href="#long" id="long">${MEDIA}<span class="tile-label">A label long enough to need three lines</span></a>
     </div>
     <nav class="tile-group" aria-label="Subjects" id="group">
       <a class="tile" href="#a">${MEDIA}<span class="tile-label">Art</span></a>
       <a class="tile" href="#b">${MEDIA}<span class="tile-label">A label long enough to need three lines</span></a>
     </nav>`,
  );
  const sides = { md: 7.5 * 16, xs: 4.5 * 16, xl: 11 * 16 };
  for (const [id, side] of Object.entries(sides)) {
    const b = await box(page, `#${id}`);
    expect(b.width, id).toBeCloseTo(side, 0);
    expect(b.height, id).toBeCloseTo(side, 0);
  }
  const long = await box(page, "#long");
  expect(long.width).toBeCloseTo(sides.md, 0);
  expect(long.height).toBeGreaterThan(sides.md);
  // In a group, the tiles of a row are as tall as the tallest.
  const heights = await page
    .locator("#group > .tile")
    .evaluateAll((tiles) => tiles.map((t) => t.getBoundingClientRect().height));
  expect(heights[0]).toBeGreaterThan(sides.md);
  expect(heights[0]).toBe(heights[1]);
  await expect(page.getByRole("link", { name: "Music" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a radio tile is a choice: the input covers it, takes the click, and a form sends it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<form id="form"><fieldset class="tile-group"><legend>Level</legend>
       <label class="tile" id="easy"><input type="radio" name="level" value="easy" checked>${MEDIA}<span class="tile-label">Easy</span></label>
       <label class="tile" id="hard"><input type="radio" name="level" value="hard">${MEDIA}<span class="tile-label">Hard</span></label>
     </fieldset></form>`,
  );
  // It fills the tile inside its border.
  const [tile, input] = await page.locator("#hard").evaluate((el) => {
    const border = Number.parseFloat(getComputedStyle(el).borderTopWidth);
    const t = el.getBoundingClientRect();
    const i = (el.querySelector("input") as HTMLInputElement).getBoundingClientRect();
    return [
      [t.left + border, t.top + border, t.right - border, t.bottom - border],
      [i.left, i.top, i.right, i.bottom],
    ];
  });
  expect(input).toEqual(tile);
  expect(await page.locator("#hard input").evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  // A click on the picture lands on the input, which lies over it.
  const at = await page.locator("#hard .tile-media").boundingBox();
  if (!at) throw new Error("no picture");
  await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await expect(page.getByRole("radio", { name: "Hard" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Easy" })).not.toBeChecked();
  const sent = await page.locator("#form").evaluate((form) => [...new FormData(form as HTMLFormElement).entries()]);
  expect(sent).toEqual([["level", "hard"]]);
});

test("chosen, it gets a ring in its color: a checked input, aria-pressed, or aria-current", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<label class="tile" id="off"><input type="checkbox">${MEDIA}<span class="tile-label">Off</span></label>
     <label class="tile" id="on"><input type="checkbox" checked>${MEDIA}<span class="tile-label">On</span></label>
     <button type="button" class="tile" aria-pressed="true" id="pressed">${MEDIA}<span class="tile-label">Pressed</span></button>
     <a class="tile" href="#here" aria-current="page" id="current">${MEDIA}<span class="tile-label">Here</span></a>
     <a class="tile" href="#not" aria-current="false" id="not">${MEDIA}<span class="tile-label">Not</span></a>
     <label class="tile tile-success" id="success"><input type="checkbox" checked>${MEDIA}<span class="tile-label">Done</span></label>
     <span id="primary" style="background:var(--ab-color-primary)">x</span>
     <span id="green" style="background:var(--ab-color-success)">x</span>`,
  );
  const off = await shadow(page, "#off");
  const on = await shadow(page, "#on");
  expect(on).not.toBe(off);
  expect(await shadow(page, "#pressed")).toBe(on);
  expect(await shadow(page, "#current")).toBe(on);
  expect(await shadow(page, "#not")).toBe(off);
  // The ring is the first shadow: primary by default, the tile's own color when it has one.
  const ring = (s: string): string => s.slice(0, s.indexOf(")") + 1);
  const color = (id: string): Promise<string> =>
    page.locator(id).evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(ring(on)).toBe(await color("#primary"));
  expect(ring(await shadow(page, "#success"))).toBe(await color("#green"));
});

test("the focus ring goes around the whole tile, also when the input inside has the focus", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<button type="button" id="before">Before</button>
     <label class="tile" id="choice"><input type="radio" name="r">${MEDIA}<span class="tile-label">Easy</span></label>
     <a class="tile" href="#x" id="link">${MEDIA}<span class="tile-label">Link</span></a>`,
  );
  const outline = (id: string): Promise<string> => page.locator(id).evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(await outline("#choice")).toBe("none");
  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  await expect(page.locator("#choice input")).toBeFocused();
  expect(await outline("#choice")).toBe("solid");
  await page.keyboard.press("Tab");
  await expect(page.locator("#link")).toBeFocused();
  expect(await outline("#link")).toBe("solid");
  expect(await outline("#choice")).toBe("none");
});

test("in forced colors the chosen tile keeps a ring in the highlight color", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(
    page,
    SHEETS,
    `<label class="tile" id="on"><input type="checkbox" checked>${MEDIA}<span class="tile-label">On</span></label>
     <label class="tile" id="off"><input type="checkbox">${MEDIA}<span class="tile-label">Off</span></label>`,
  );
  expect(await page.locator("#on").evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  expect(await page.locator("#off").evaluate((el) => getComputedStyle(el).borderStyle)).toBe("solid");
});
