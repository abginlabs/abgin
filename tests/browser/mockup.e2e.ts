// Mockup (docs/components/mockup.md): the screen is laid out at the size of the real device and drawn as wide as its
// place, with CSS alone. So a page inside sees the width of the device, and nothing sticks out of the frame.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/mockup.css"];
const SHOP = `<iframe class="mockup-screen" title="The shop" srcdoc="<!doctype html><meta name=viewport content='width=device-width'><p>Tea</p>"></iframe>`;

/** The screen of the mockup: its own size, how much smaller it is drawn, and the room to each edge of the mockup. */
const look = (page: Page, id = "m") =>
  page.locator(`#${id}`).evaluate((mockup) => {
    const screen = mockup.querySelector<HTMLElement>(".mockup-screen") as HTMLElement;
    const [out, box] = [mockup.getBoundingClientRect(), screen.getBoundingClientRect()];
    return {
      own: [screen.offsetWidth, screen.offsetHeight],
      width: out.width,
      scale: box.width / screen.offsetWidth,
      sides: [box.left - out.left, out.right - box.right],
      ends: [box.top - out.top, out.bottom - box.bottom],
    };
  });

for (const dir of ["ltr", "rtl"])
  test(`a phone keeps its real size inside, at any width (${dir})`, async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}" id="place"><div class="mockup mockup-phone" id="m">${SHOP}</div></div>`,
    );
    for (const place of [150, 300, 900]) {
      await page.locator("#place").evaluate((el, width) => (el.style.width = `${width}px`), place);
      const { own, width, scale, sides, ends } = await look(page);
      expect(own).toEqual([402, 874]);
      // 14 pixels of frame on each side; never larger than the real phone.
      expect(width).toBeCloseTo(Math.min(place, 430), 0);
      expect(scale).toBeCloseTo(width / 430, 2);
      for (const room of [...sides, ...ends]) expect(Math.abs(room - 14 * scale)).toBeLessThan(0.6);
    }
    const inside = await page.locator("iframe").evaluate((el) => (el as HTMLIFrameElement).contentWindow?.innerWidth);
    expect(inside).toBe(402);
  });

test("every device and setting has the size its document says", async ({ page }) => {
  const sizes: [string, number, number][] = [
    ["mockup-phone mockup-hole", 412, 915],
    ["mockup-phone mockup-landscape", 874, 402],
    ["mockup-phone mockup-bare", 402, 874],
    ["mockup-tablet", 820, 1180],
    ["mockup-tablet mockup-long mockup-landscape", 1280, 800],
    ["mockup-laptop", 1280, 800],
    ["mockup-browser mockup-desktop", 1280, 800],
  ];
  await open(
    page,
    SHEETS,
    `<div style="display: grid; width: 320px">${sizes
      .map(([names], index) => `<div class="mockup ${names}" id="m${index}"><div class="mockup-screen">Tea</div></div>`)
      .join("")}</div>`,
  );
  for (const [index, [names, width, height]] of sizes.entries()) {
    const seen = await look(page, `m${index}`);
    expect(seen.own, names).toEqual([width, height]);
    expect(seen.width, names).toBeCloseTo(320, 0);
    expect(Math.abs((seen.sides[0] ?? 0) - (seen.sides[1] ?? 0)), names).toBeLessThan(0.6);
    expect(Math.min(...seen.sides, ...seen.ends), names).toBeGreaterThan(-0.6);
  }
});

test("a window is as tall as what is in it, and its bar keeps its size over a page drawn smaller", async ({ page }) => {
  const bar = `<div class="mockup-bar"><span class="mockup-title">Tea</span></div>`;
  await open(
    page,
    SHEETS,
    `<div style="width: 400px"><div class="mockup mockup-window" id="a">${bar}<div class="mockup-screen"><p style="margin: 0; height: 90px">Tea</p></div></div>
     <div class="mockup mockup-window mockup-desktop" id="b">${bar}${SHOP}</div></div>`,
  );
  const height = (selector: string): Promise<number> =>
    page.locator(selector).evaluate((el) => el.getBoundingClientRect().height);
  expect((await look(page, "a")).scale).toBe(1);
  expect(await height("#a .mockup-screen")).toBeCloseTo(90, 0);
  expect(await height("#b .mockup-bar")).toBeCloseTo(await height("#a .mockup-bar"), 0);
  const { own, scale } = await look(page, "b");
  expect(own).toEqual([1280, 800]);
  expect(scale).toBeCloseTo(398 / 1280, 2);
});

test("the ring of the keyboard goes around the device, and the status bar takes no presses", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="mockup mockup-phone" id="m"><div class="mockup-screen" tabindex="0" role="region" aria-label="Orders"><button type="button" style="display: block; height: 60px">Tea</button></div>
     <div class="mockup-status" aria-hidden="true">9:41</div></div>`,
  );
  await page.keyboard.press("Tab");
  const ring = await page.locator("#m").evaluate((el) => getComputedStyle(el, "::before").outlineStyle);
  expect(ring).toBe("solid");
  let pressed = false;
  await page.exposeFunction("told", () => (pressed = true));
  await page.locator("button").evaluate((el) => {
    el.addEventListener("click", () => {
      (window as unknown as { told: () => void }).told();
    });
  });
  await page.locator("button").click();
  await expect.poll(() => pressed).toBe(true);
});
