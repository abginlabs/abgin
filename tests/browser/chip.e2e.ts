// Chip (docs/components/chip.md): a capsule for a filter, a choice, or a value you can remove. A checkbox or radio
// button inside the label does the work without a script; off is a soft gray, on fills with the color.

import { expect, test } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/chip.css", "/packages/css/dist/components/avatar.css"];
const fill = (page: import("@playwright/test").Page, id: string): Promise<string> =>
  page.locator(id).evaluate((element) => getComputedStyle(element).backgroundColor);

test("a filter chip turns on and off with a click, and a form sends it", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<form id="form"><fieldset class="chip-group"><legend>Show</legend>
      <label class="chip" id="unread"><input type="checkbox" name="show" value="unread"> Unread</label>
    </fieldset></form>`,
  );
  const off = await fill(page, "#unread");
  await page.locator("#unread").click();
  await expect(page.getByRole("checkbox", { name: "Unread" })).toBeChecked();
  await expect.poll(() => fill(page, "#unread")).not.toBe(off);
  const sent = await page.locator("#form").evaluate((form) => [...new FormData(form as HTMLFormElement).entries()]);
  expect(sent).toEqual([["show", "unread"]]);
  expect(errors).toEqual([]);
});

test("off is a see-through gray; on is the color, primary by default", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<label class="chip" id="off"><input type="checkbox"> Off</label>
     <label class="chip" id="on"><input type="checkbox" checked> On</label>
     <label class="chip chip-primary" id="primary"><input type="checkbox" checked> On</label>
     <button type="button" class="chip chip-success" aria-pressed="true" id="pressed">Paid</button>
     <span class="btn btn-primary" id="reference">x</span>`,
  );
  await page.addStyleTag({ content: "* { transition: none !important }" });
  expect(await fill(page, "#off")).toMatch(/\/ 0\.0\d|, 0\.0\d\)/);
  expect(await fill(page, "#on")).toBe(await fill(page, "#primary"));
  expect(await fill(page, "#on")).toBe(await fill(page, "#reference"));
  expect(await fill(page, "#pressed")).not.toBe(await fill(page, "#on"));
});

test("a radio chip makes one choice among the group", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<fieldset class="chip-group"><legend>Kind</legend>
      <label class="chip"><input type="radio" name="kind" checked> All</label>
      <label class="chip"><input type="radio" name="kind"> Photos</label></fieldset>`,
  );
  await page.getByText("Photos").click();
  await expect(page.getByRole("radio", { name: "Photos" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "All" })).not.toBeChecked();
});

test("the keyboard reaches the checkbox, and the ring goes around the capsule", async ({ page }) => {
  await open(page, SHEETS, `<label class="chip" id="chip"><input type="checkbox"> Unread</label>`);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: "Unread" })).toBeFocused();
  await expect(page.locator("#chip")).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "Unread" })).toBeChecked();
});

test("an empty remove button draws a cross, sits inside the capsule, and has a target the height of the chip", async ({
  page,
}) => {
  await open(
    page,
    SHEETS,
    `<span class="chip" id="chip">Mina Rahimi<button type="button" class="chip-remove" aria-label="Remove Mina Rahimi"></button></span>`,
  );
  const remove = page.getByRole("button", { name: "Remove Mina Rahimi" });
  const cross = await remove.evaluate((element) => getComputedStyle(element, "::after").maskImage);
  expect(cross).toContain("svg");
  const chip = await page.locator("#chip").boundingBox();
  const button = await remove.boundingBox();
  if (!chip || !button) throw new Error("not drawn");
  expect(button.height).toBeCloseTo(chip.height, 0);
  expect(button.x + button.width).toBeLessThanOrEqual(chip.x + chip.width + 1);
});

test("a finger gets a 44 px target, though the capsule stays 32 px", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 600 } });
  const page = await context.newPage();
  await open(
    page,
    SHEETS,
    `<div style="padding: 40px"><label class="chip" id="chip"><input type="checkbox"> Unread</label></div>`,
  );
  const box = await page.locator("#chip").boundingBox();
  expect(box?.height).toBeCloseTo(32, 2);
  const reach = await page
    .locator("#chip")
    .evaluate((element) => Number.parseFloat(getComputedStyle(element, "::before").height));
  expect(reach).toBeCloseTo(44, 2);
  await context.close();
});

test("a finger gets a 44 px target on the remove button, which never reaches the next chip", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 600 } });
  const page = await context.newPage();
  await open(
    page,
    SHEETS,
    `<div class="chip-group" style="padding: 40px">
       <span class="chip">Mina Rahimi<button type="button" class="chip-remove" aria-label="Remove Mina Rahimi"></button></span>
       <span class="chip">Arash<button type="button" class="chip-remove" aria-label="Remove Arash"></button></span></div>`,
  );
  const remove = page.getByRole("button", { name: "Remove Mina Rahimi" });
  const box = await remove.boundingBox();
  if (!box) throw new Error("not drawn");
  expect(box.height).toBeCloseTo(32, 0);
  // A finger anywhere in the 44 px square that ends at the button's end lands on the button.
  const missed = await remove.evaluate((button) => {
    const r = button.getBoundingClientRect();
    const cy = r.y + r.height / 2;
    const misses: string[] = [];
    for (let x = r.right - 43.5; x < r.right; x += 2)
      for (let y = cy - 21.5; y <= cy + 21.5; y += 2) {
        const hit = document.elementFromPoint(x, y);
        if (hit !== button) misses.push(`${Math.round(x - r.right)},${Math.round(y - cy)}`);
      }
    return misses;
  });
  expect(missed).toEqual([]);
  // Past its chip's end the next chip begins: the target stops there.
  const beyond = await remove.evaluate((button) => {
    const r = button.getBoundingClientRect();
    return document.elementFromPoint(r.right + 1, r.y + r.height / 2) === button;
  });
  expect(beyond).toBe(false);
  await context.close();
});

test("with a mouse, the remove button's target is the button itself", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<span class="chip" style="margin: 40px">Mina Rahimi<button type="button" class="chip-remove" aria-label="Remove Mina Rahimi"></button></span>`,
  );
  const reach = await page
    .getByRole("button", { name: "Remove Mina Rahimi" })
    .evaluate((element) => getComputedStyle(element, "::before").inset);
  expect(reach).toBe("0px");
});

test("sizes grow from xs to xl, and an avatar at the start fits inside", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `${["xs", "sm", "md", "lg", "xl"].map((size) => `<span class="chip chip-${size}" data-size>${size}</span>`).join("")}
     <span class="chip" id="person"><span class="avatar" aria-hidden="true">MR</span>Mina</span>`,
  );
  const heights = await page
    .locator("[data-size]")
    .evaluateAll((chips) => chips.map((c) => c.getBoundingClientRect().height));
  for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1] ?? 0);
  const chip = await page.locator("#person").boundingBox();
  const avatar = await page.locator("#person .avatar").boundingBox();
  if (!chip || !avatar) throw new Error("not drawn");
  expect(avatar.height).toBeLessThan(chip.height);
  expect(avatar.x).toBeGreaterThan(chip.x);
  expect(avatar.x - chip.x).toBeLessThan(6);
});

for (const dir of ["ltr", "rtl"])
  test(`a group wraps its chips onto more lines (${dir})`, async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}" style="inline-size: 200px"><div class="chip-group" id="group">
        ${["Spelling", "Broken links", "Color contrast", "Alt text"].map((t) => `<span class="chip">${t}</span>`).join("")}
      </div></div>`,
    );
    const boxes = await page.locator("#group .chip").evaluateAll((chips) =>
      chips.map((c) => ({
        top: c.getBoundingClientRect().top,
        left: c.getBoundingClientRect().left,
        right: c.getBoundingClientRect().right,
      })),
    );
    expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBeGreaterThan(1);
    // The first chip starts at the reading edge.
    const group = await page.locator("#group").boundingBox();
    if (!group || !boxes[0]) throw new Error("not drawn");
    if (dir === "ltr") expect(boxes[0].left).toBeCloseTo(group.x, 0);
    else expect(boxes[0].right).toBeCloseTo(group.x + group.width, 0);
  });
