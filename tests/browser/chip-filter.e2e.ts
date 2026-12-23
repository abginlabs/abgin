// Filter chips (docs/components/chip.md, "A row of filters"): a chip-filter row of radio button chips where you pick
// one. It keeps to one line and scrolls sideways, the chosen chip shows a check besides its color, and a reset chip at
// the end shows once the choice has changed and takes the row back. No script: the form resets it.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const CHIP = "/packages/css/dist/components/chip.css";
const KINDS = ["All", "Photos", "Videos", "Files", "Links", "Places"];
const ROW = (attributes = ""): string => `<form><fieldset class="chip-filter" id="row" ${attributes}>
  <legend class="visually-hidden">Show</legend>
  ${KINDS.map(
    (kind, i) =>
      `<label class="chip"><input type="radio" name="kind" value="${kind.toLowerCase()}"${i === 0 ? " checked" : ""} /> <span>${kind}</span></label>`,
  ).join("")}
  <button type="reset" class="chip chip-reset"><span>Clear</span></button>
</fieldset></form>`;

/** The check of a chip: its size and where it sits, or null where there is none. */
const check = (page: Page, name: string) =>
  page
    .locator(".chip", { hasText: name })
    .first()
    .evaluate((chip) => {
      const after = getComputedStyle(chip, "::after");
      if (after.content === "none") return null;
      const words = chip.querySelector("span")!.getBoundingClientRect();
      return { size: parseFloat(after.inlineSize), before: after.order === "-1", words: words.left };
    });
const reset = (page: Page) => page.locator(".chip-reset");
/** Starts the script that keeps the chosen chip in view (@abgin/ui/chip-filter), as autoInit does. */
const follow = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { chipFilter } = await import("@abgin/ui/chip-filter");
    for (const row of document.querySelectorAll<HTMLElement>(".chip-filter")) chipFilter.mount(row);
  });
/** Whether the whole chip lies inside the row, to a pixel. */
const inView = (page: Page, name: string): Promise<boolean> =>
  page.locator(".chip", { hasText: name }).evaluate((chip) => {
    const row = chip.parentElement!.getBoundingClientRect();
    const box = chip.getBoundingClientRect();
    return box.left >= row.left - 1 && box.right <= row.right + 1;
  });

test.describe("filter chips", () => {
  test("the row keeps to one line and scrolls sideways when it runs out of room", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, CHIP], `<div style="inline-size: 260px">${ROW()}</div>`);
    const tops = await page
      .locator("#row > .chip")
      .evaluateAll((chips) => new Set(chips.map((c) => (c as HTMLElement).offsetTop)).size);
    expect(tops).toBe(1);
    const row = await page.locator("#row").evaluate((el) => ({
      scroll: el.scrollWidth,
      client: el.clientWidth,
      snap: getComputedStyle(el).scrollSnapType,
    }));
    expect(row.scroll).toBeGreaterThan(row.client);
    expect(row.snap).toContain("x");
    expect(errors).toEqual([]);
  });

  test("the chosen chip shows a check before its words, and only it", async ({ page }) => {
    await open(page, [CSS.all, CHIP], ROW());
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await check(page, "All")).toMatchObject({ before: true });
    expect((await check(page, "All"))!.size).toBeGreaterThan(0);
    expect(await check(page, "Photos")).toBeNull();
    await page.getByRole("radio", { name: "Photos" }).check();
    expect(await check(page, "All")).toBeNull();
    expect(await check(page, "Photos")).toMatchObject({ before: true });
  });

  test("the reset chip shows once the choice has changed, and takes the row back", async ({ page }) => {
    await open(page, [CSS.all, CHIP], ROW());
    await expect(reset(page)).toBeHidden();
    await page.getByRole("radio", { name: "Videos" }).check();
    await expect(reset(page)).toBeVisible();
    await reset(page).click();
    await expect(page.getByRole("radio", { name: "All" })).toBeChecked();
    await expect(reset(page)).toBeHidden();
  });

  test("hidden, the reset chip keeps its room, so the row never jumps", async ({ page }) => {
    await open(page, [CSS.all, CHIP], ROW());
    const before = await page.locator("#row").evaluate((el) => el.scrollWidth);
    await page.getByRole("radio", { name: "Files" }).check();
    expect(await page.locator("#row").evaluate((el) => el.scrollWidth)).toBe(before);
  });

  test("a reset chip works in a group of checkboxes too", async ({ page }) => {
    await open(
      page,
      [CSS.all, CHIP],
      `<form><fieldset class="chip-group"><legend class="visually-hidden">Show</legend>
        <label class="chip"><input type="checkbox" name="unread" checked /> Unread</label>
        <label class="chip"><input type="checkbox" name="flagged" /> Flagged</label>
        <button type="reset" class="chip chip-reset">Clear</button></fieldset></form>`,
    );
    await expect(reset(page)).toBeHidden();
    // A chip that was on is turned off: the row differs from how it started.
    await page.getByRole("checkbox", { name: "Unread" }).uncheck();
    await expect(reset(page)).toBeVisible();
    await reset(page).click();
    await expect(page.getByRole("checkbox", { name: "Unread" })).toBeChecked();
    await expect(reset(page)).toBeHidden();
  });

  test("by keyboard: the arrows move the choice and the row follows; Tab reaches the reset chip", async ({ page }) => {
    await open(page, [CSS.all, CHIP], `<div style="inline-size: 260px">${ROW()}</div>`);
    await follow(page);
    await page.getByRole("radio", { name: "All" }).focus();
    for (let i = 0; i < KINDS.length - 1; i++) await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Places" })).toBeChecked();
    // The whole chosen chip is in view, its check grown in.
    await expect.poll(() => inView(page, "Places")).toBe(true);
    // The reset chip has grown in once the choice changed.
    await expect(reset(page)).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Clear" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("radio", { name: "All" })).toBeChecked();
  });

  test("from right to left, and at once with reduced motion, the whole chosen chip comes into view", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all, CHIP], `<div style="inline-size: 260px">${ROW('dir="rtl"')}</div>`);
    await follow(page);
    await page.getByRole("radio", { name: "All" }).focus();
    for (let i = 0; i < KINDS.length - 1; i++) {
      // Down is the next chip in every direction and every browser.
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: KINDS[i + 1]! })).toBeChecked();
      // No smooth scroll to wait for: each chosen chip is whole at once.
      expect(await inView(page, KINDS[i + 1]!)).toBe(true);
    }
  });

  test("a screen reader hears the group by its legend; a hidden reset chip is not there", async ({ page }) => {
    await open(page, [CSS.all, CHIP], ROW());
    await expect(page.getByRole("group", { name: "Show" })).toBeVisible();
    await expect(page.getByRole("radio", { name: "All" })).toBeChecked();
    await expect(page.getByRole("button", { name: "Clear" })).toHaveCount(0);
    await page.getByRole("radio", { name: "Links" }).check();
    await expect(page.getByRole("button", { name: "Clear" })).toHaveCount(1);
  });

  test("from right to left the row starts on the right, and the check sits at the right end", async ({ page }) => {
    await open(page, [CSS.all, CHIP], ROW('dir="rtl"'));
    await page.emulateMedia({ reducedMotion: "reduce" });
    const [first, second] = await page
      .locator("#row > .chip")
      .evaluateAll((chips) => chips.map((c) => c.getBoundingClientRect().left));
    expect(first).toBeGreaterThan(second!);
    const box = await page.locator(".chip", { hasText: "All" }).boundingBox();
    const words = await page.locator(".chip", { hasText: "All" }).locator("span").boundingBox();
    // The check is on the side of the words that reads first: the right.
    expect(box!.x + box!.width - (words!.x + words!.width)).toBeGreaterThan(words!.x - box!.x);
  });

  test("with reduced motion the check and the reset chip only appear", async ({ page }) => {
    await open(page, [CSS.all, CHIP], ROW());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("radio", { name: "Photos" }).check();
    const motion = await page.evaluate(() => {
      const chip = document.querySelector(".chip:has(> input:checked)")!;
      return {
        check: parseFloat(getComputedStyle(chip, "::after").animationDuration),
        grow: getComputedStyle(document.querySelector(".chip-reset")!).transform,
      };
    });
    expect(motion.check).toBe(0);
    expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(motion.grow);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the words stay readable, chosen or not, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, [CHIP], ROW());
        await page.getByRole("radio", { name: "Photos" }).check();
        await page.evaluate(() => {
          for (const animation of document.getAnimations()) animation.finish();
        });
        const contrast = await wordContrast(page, ".chip > span");
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });
});
