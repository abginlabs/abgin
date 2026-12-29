// Knob (docs/components/knob.md): a range input drawn as a dial from the first paint, and a plain slider where scripts are
// off. With @abgin/ui/knob the needle follows the value through 270 degrees, a drag up or right turns it up, the wheel turns it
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

test("it is a dial of the same size before its script, and the needle shows the value then or once it runs", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, KNOB());
  const knob = page.locator("#k");
  const look = (): Promise<string> =>
    knob.evaluate((el) => {
      const { width, height } = el.getBoundingClientRect();
      return [width, height, getComputedStyle(el.querySelector("input")!).appearance].join(" ");
    });
  const before = await look();
  expect(before).toContain("none");
  // The page says the value itself, so nothing waits for the script.
  await knob.evaluate((el) => {
    el.style.setProperty("--ab-knob-value", "0.4");
  });
  const arc = (): Promise<string> => knob.evaluate((el) => getComputedStyle(el, "::before").backgroundImage);
  const drawn = await arc();
  expect(drawn).toContain("conic-gradient");
  await mount(page);
  await expect(knob).toHaveAttribute("data-abgin-knob", "dial");
  expect(await look()).toBe(before);
  expect(await arc()).toBe(drawn);
  expect(await needle(page)).toBeCloseTo(0.4, 3);
  expect(errors).toEqual([]);
});

test.describe("where scripts are off", () => {
  test.use({ javaScriptEnabled: false });
  test("it is a plain slider", async ({ page }) => {
    await page.goto("/tests/browser/fixtures/blank.html");
    await page.setContent(SHEETS.map((href) => `<link rel="stylesheet" href="${href}">`).join("") + KNOB());
    expect(await page.locator("#i").evaluate((el) => getComputedStyle(el).appearance)).not.toBe("none");
  });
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

test("disabled, a drag changes nothing; unmounted, the page is as it was", async ({ page }) => {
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

for (const dir of ["ltr", "rtl"])
  test(`a menu: the names stand round the knob, and turning it presses the one it points at, ${dir}`, async ({
    page,
  }) => {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}"><nav class="knob knob-menu knob-lg" id="k" aria-label="Main">
         <a class="knob-stop" href="#plan">Plan</a><a class="knob-stop" href="#today" aria-current="page">Today</a>
         <a class="knob-stop" href="#body">Body</a>
         <input class="knob-input" type="range" min="0" max="1" step="any" value="0.5" id="i" inert></nav></div>`,
    );
    await page.evaluate(async () => {
      const { knob } = await import("@abgin/ui/knob");
      const { knobMenu } = await import("@abgin/ui/knob-menu");
      const menu = document.getElementById("k") as HTMLElement;
      // As a router does: the pressed link becomes the current one.
      menu.addEventListener("click", (event) => {
        const pressed = (event.target as Element).closest("a");
        if (!pressed) return;
        for (const link of menu.querySelectorAll("a")) link.removeAttribute("aria-current");
        pressed.setAttribute("aria-current", "page");
      });
      knob.mount(menu);
      knobMenu.mount(menu);
    });
    const names = page.locator(".knob-stop");
    const dial = (await page.locator("#k").boundingBox())!;
    const [plan, today, body] = await Promise.all([0, 1, 2].map(async (i) => (await names.nth(i).boundingBox())!));
    const [left, right] = dir === "ltr" ? [plan!, body!] : [body!, plan!];
    expect(left.x + left.width).toBeLessThanOrEqual(dial.x + 1);
    expect(right.x).toBeGreaterThanOrEqual(dial.x + dial.width - 1);
    expect(today!.y + today!.height).toBeLessThanOrEqual(dial.y + 1);
    expect(await needle(page)).toBeCloseTo(0.5, 2);

    // A drag to the right turns it clockwise, to the name at the right.
    const [x, y] = [dial.x + dial.width / 2, dial.y + dial.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 30, y, { steps: 3 });
    await page.mouse.move(x + 60, y, { steps: 3 });
    const at = dir === "ltr" ? 2 : 0;
    await expect(names.nth(at)).toHaveAttribute("data-abgin-knob-stop", "");
    await page.mouse.up();
    await expect(names.nth(at)).toHaveAttribute("aria-current", "page");
    expect(await needle(page)).toBeCloseTo(0.8333, 2);
    // Pressing a name turns it there.
    await names.nth(1).click();
    await expect.poll(() => needle(page)).toBeCloseTo(0.5, 2);
  });
