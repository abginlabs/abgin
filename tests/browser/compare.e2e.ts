// Compare (docs/components/compare.md): two versions on each other, cut at a line. The range input holds the value; the
// line follows a drag, a press on a picture and the keyboard, and what a finger may still do is scroll the page.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/compare.css"];
const picture = (color: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"><path fill="${color}" d="M0 0h4v2H0z"/></svg>`)}`;
const PICTURES = `<img class="compare-item" src="${picture("oklch(60% 0.1 30)")}" alt="Red"><img class="compare-item" src="${picture("oklch(60% 0.1 250)")}" alt="Blue">`;
const LIVE = `<div class="compare-item"><button type="button" class="btn" id="one">One</button></div>
  <div class="compare-item" style="text-align: end"><button type="button" class="btn" id="two">Two</button></div>`;

interface Options {
  readonly items?: string;
  readonly vertical?: boolean;
  readonly dir?: "ltr" | "rtl";
}
async function show(page: Page, { items = PICTURES, vertical = false, dir = "ltr" }: Options = {}): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(
    page,
    SHEETS,
    `<div dir="${dir}" style="width: 400px; margin: 40px"><div class="compare ${vertical ? "compare-vertical" : ""}" id="c">${items}
       <input class="compare-range" type="range" aria-label="Show more of the first" id="r"></div></div>`,
  );
  await page.evaluate(async () => {
    const { compare } = await import("@abgin/ui/compare");
    const w = window as unknown as { events: string[] };
    w.events = [];
    for (const type of ["input", "change"])
      document.getElementById("r")?.addEventListener(type, () => w.events.push(type));
    compare.mount(document.getElementById("c") as HTMLElement);
  });
}
const value = async (page: Page): Promise<number> => Number(await page.locator("#r").inputValue());
const line = (page: Page): Promise<number> =>
  page.locator("#c").evaluate((el) => Number(getComputedStyle(el).getPropertyValue("--ab-compare-at")));
const changes = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { events: string[] }).events.filter((type) => type === "change").length);
/** A point of the compare, in shares of its width and height. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = await page.locator("#c").boundingBox();
  if (!box) throw new Error("no compare");
  return [box.x + box.width * x, box.y + box.height * y];
}

for (const { name, options, from, to, more } of [
  { name: "from left to right", options: {}, from: [0.5, 0.5], to: [0.8, 0.5], more: true },
  { name: "from right to left", options: { dir: "rtl" }, from: [0.5, 0.5], to: [0.8, 0.5], more: false },
  { name: "up and down", options: { vertical: true }, from: [0.5, 0.5], to: [0.5, 0.75], more: true },
] as const)
  test(`the handle drags the line ${name}: input as it goes, one change at the end`, async ({ page }) => {
    const errors = pageErrors(page);
    await show(page, options);
    await expect(page.locator("#c > .compare-handle")).toHaveAttribute("aria-hidden", "true");
    await page.mouse.move(...(await at(page, from[0], from[1])));
    await page.mouse.down();
    await page.mouse.move(...(await at(page, to[0], to[1])), { steps: 5 });
    await expect(page.locator("#c")).toHaveAttribute("data-abgin-compare", "dragging");
    expect(await changes(page)).toBe(0);
    await page.mouse.up();
    await expect(page.locator("#c")).toHaveAttribute("data-abgin-compare", "");
    expect(await changes(page)).toBe(1);
    expect((await value(page)) > 70).toBe(more);
    expect((await value(page)) < 30).toBe(!more);
    expect(await line(page)).toBeCloseTo((await value(page)) / 100, 1);
    // The handle is where the pointer let go.
    const handle = await page.locator(".compare-handle").boundingBox();
    const [x, y] = await at(page, to[0], to[1]);
    expect(Math.abs((handle?.x ?? 0) + (handle?.width ?? 0) / 2 - x)).toBeLessThan(2);
    expect(Math.abs((handle?.y ?? 0) + (handle?.height ?? 0) / 2 - y)).toBeLessThan(2);
    expect(errors).toEqual([]);
  });

test("a press on a picture brings the line, and the keyboard is the slider's own", async ({ page }) => {
  await show(page);
  await page.mouse.click(...(await at(page, 0.25, 0.2)));
  expect(await value(page)).toBeLessThan(30);
  expect(await changes(page)).toBe(1);
  await page.getByRole("slider", { name: "Show more of the first" }).focus();
  await page.keyboard.press("End");
  await expect.poll(() => line(page)).toBe(1);
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => line(page)).toBeCloseTo(0.99, 3);
  await page.keyboard.press("Home");
  await expect.poll(() => line(page)).toBe(0);
  // At an end one version shows from edge to edge.
  const [first, second] = await page
    .locator(".compare-item")
    .evaluateAll((items) => items.map((item) => getComputedStyle(item).clipPath));
  expect(first).toMatch(/inset\(0px (100%|calc\(100% - 0px\)|400px)/);
  expect(second).toMatch(/^inset\(0(px|%)( 0(px|%)){0,3}\)$/);
});

test("live versions keep their presses, and the line makes room for what the Tab key reaches", async ({ page }) => {
  await show(page, { items: LIVE });
  await page.evaluate(() => {
    for (const id of ["one", "two"])
      document
        .getElementById(id)
        ?.addEventListener("click", (e) => ((e.target as HTMLElement).textContent = "Pressed"));
  });
  await page.locator("#one").click();
  await page.locator("#two").click();
  await expect(page.locator("#one")).toHaveText("Pressed");
  await expect(page.locator("#two")).toHaveText("Pressed");
  expect(await value(page)).toBe(50);
  await page.locator("#r").focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  // WebKit passes buttons by unless the system says otherwise, so the focus goes there by script.
  await page.locator("#one").focus();
  await expect.poll(() => value(page)).toBeGreaterThan(15);
});

test("a finger drags the line along a picture, and up or down it scrolls the page", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium lets a test send real touches");
  await show(page);
  await page.addStyleTag({ content: "body { min-height: 3000px }" });
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (from: [number, number], to: [number, number]): Promise<void> => {
    const send = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0): Promise<unknown> =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await send("touchStart", ...from);
    for (let i = 1; i <= 8; i++)
      await send("touchMove", from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
    await send("touchEnd");
  };
  await swipe(await at(page, 0.9, 0.2), await at(page, 0.3, 0.25));
  await expect.poll(() => value(page)).toBeLessThan(35);
  const before = await value(page);
  await swipe(await at(page, 0.8, 0.9), await at(page, 0.81, 0.1));
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
  expect(await value(page)).toBe(before);
});

test("what it added goes with it, and a slider that is off holds the line", async ({ page }) => {
  await show(page);
  await page.locator("#r").evaluate((el: HTMLInputElement) => (el.disabled = true));
  await page.mouse.click(...(await at(page, 0.2, 0.2)));
  expect(await value(page)).toBe(50);
  await page.evaluate(async () => {
    const { compare } = await import("@abgin/ui/compare");
    const element = document.getElementById("c") as HTMLElement;
    compare.unmount(element);
  });
  await expect(page.locator(".compare-handle")).toHaveCount(0);
  await expect(page.locator("#c")).not.toHaveAttribute("data-abgin-compare");
});
