// Knob (docs/components/knob.md): a range input that @abgin/ui/knob turns into a dial. Without the script it is a plain
// slider; with it the needle follows the value through 270 degrees, a drag up or right turns it up, the wheel turns it
// only while it has the focus, and the keyboard and what a screen reader hears stay the range input's own.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/knob.css"];
const KNOB = (attributes = "", dir = "ltr"): string =>
  `<div dir="${dir}" style="padding:40px"><div class="knob" id="k">
     <input class="knob-input" type="range" min="0" max="100" value="40" aria-label="Gain" id="i" ${attributes}>
     <span class="knob-value" id="v">40</span><span class="knob-label">Gain</span></div></div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { knob } = await import("@abgin/ui/knob");
    knob.mount(document.getElementById("k") as HTMLElement);
  });

/** Where the needle points, from 0 to 1, as the script hands it to the stylesheet. */
const needle = (page: Page): Promise<number> =>
  page.locator("#k").evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--ab-knob-value")));
const value = (page: Page): Promise<string> => page.locator("#i").inputValue();

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("without the script it is a plain slider; with it, a dial whose needle shows the value", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, KNOB());
  const plain = await page.locator("#i").evaluate((el) => getComputedStyle(el).appearance);
  expect(plain).not.toBe("none");
  await mount(page);
  await expect(page.locator("#k")).toHaveAttribute("data-abgin-knob", "dial");
  expect(await page.locator("#i").evaluate((el) => getComputedStyle(el).appearance)).toBe("none");
  expect(await needle(page)).toBeCloseTo(0.4, 3);
  // The cap is round and the arc is drawn around it.
  const cap = await page.locator("#i").boundingBox();
  expect(cap && Math.abs(cap.width - cap.height)).toBeLessThan(1);
  expect(await page.locator("#k").evaluate((el) => getComputedStyle(el, "::before").backgroundImage)).toContain(
    "conic-gradient",
  );
  expect(errors).toEqual([]);
});

test("the keyboard is the range input's: arrows step, Home and End go to the ends", async ({ page }) => {
  await open(page, SHEETS, KNOB());
  await mount(page);
  await page.locator("#i").focus();
  await page.keyboard.press("ArrowUp");
  expect(await value(page)).toBe("41");
  await expect.poll(() => needle(page)).toBeCloseTo(0.41, 3);
  await expect(page.locator("#v")).toHaveText("41");
  await page.keyboard.press("End");
  await expect.poll(() => needle(page)).toBe(1);
  await page.keyboard.press("Home");
  await expect.poll(() => needle(page)).toBe(0);
  await expect(page.getByRole("slider", { name: "Gain" })).toHaveValue("0");
});

for (const dir of ["ltr", "rtl"])
  test(`a drag up turns it up, and fires input as it goes and one change at the end, ${dir}`, async ({ page }) => {
    await open(page, SHEETS, KNOB("", dir));
    await mount(page);
    await page.evaluate(() => {
      const w = window as unknown as { events: string[] };
      w.events = [];
      for (const type of ["input", "change"])
        document.getElementById("i")?.addEventListener(type, () => w.events.push(type));
    });
    const box = await page.locator("#k").boundingBox();
    if (!box) throw new Error("no knob");
    const x = box.x + box.width / 2;
    const y = box.y + 30;
    await page.mouse.move(x, y);
    await page.mouse.down();
    // 200 px of travel is the whole range: 40 px up is a fifth of it.
    for (let step = 1; step <= 8; step++) await page.mouse.move(x, y - step * 5);
    await expect(page.locator("#k")).toHaveAttribute("data-abgin-knob", "dial dragging");
    await page.mouse.up();
    expect(Number(await value(page))).toBe(60);
    await expect(page.locator("#k")).toHaveAttribute("data-abgin-knob", "dial");
    const events = await page.evaluate(() => (window as unknown as { events: string[] }).events);
    expect(events.filter((e) => e === "change")).toEqual(["change"]);
    expect(events.at(-1)).toBe("change");
    expect(events.filter((e) => e === "input").length).toBeGreaterThan(1);
    expect(await page.locator("#i").evaluate((el) => el === document.activeElement)).toBe(true);
  });

test("the wheel turns it only while it has the focus, so scrolling past it never does", async ({ page }) => {
  await open(page, SHEETS, KNOB());
  await mount(page);
  await page.locator("#k").hover();
  await page.mouse.wheel(0, -100);
  expect(await value(page)).toBe("40");
  await page.locator("#i").focus();
  await page.mouse.wheel(0, -100);
  expect(await value(page)).toBe("41");
  await page.mouse.wheel(0, 100);
  expect(await value(page)).toBe("40");
});

test("disabled, a drag changes nothing; unmounted, it is a plain slider again", async ({ page }) => {
  await open(page, SHEETS, KNOB("disabled"));
  await mount(page);
  const box = await page.locator("#k").boundingBox();
  if (!box) throw new Error("no knob");
  await page.mouse.move(box.x + box.width / 2, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 30, { steps: 6 });
  await page.mouse.up();
  expect(await value(page)).toBe("40");
  await page.evaluate(async () => {
    const { knob } = await import("@abgin/ui/knob");
    knob.unmount(document.getElementById("k") as HTMLElement);
  });
  await expect(page.locator("#k")).not.toHaveAttribute("data-abgin-knob");
  expect(await page.locator("#k").getAttribute("style")).toBeNull();
});
