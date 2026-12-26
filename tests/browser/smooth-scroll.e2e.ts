// Smooth scroll (docs/SMOOTH_SCROLL.md): the steps of a mouse wheel become one movement of the page's own scroll. What the
// browser does well itself, small steps, a box inside the page and less motion, stays with it.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const PARTS = ["intro", "pricing", "team"]
  .map((id) => `<section id="${id}" style="height: 1000px">${id}</section>`)
  .join("");

async function show(page: Page, attributes: Record<string, string>, body = PARTS): Promise<void> {
  await open(page, [CSS.all], `<div style="position: relative">${body}</div>`);
  await page.setViewportSize({ width: 800, height: 600 });
  await page.evaluate(async (attributes) => {
    document.body.style.margin = "0";
    const root = document.documentElement;
    for (const [name, value] of Object.entries(attributes)) root.setAttribute(name, value);
    const { smoothScroll, smoothScrollTo } = await import("@abgin/ui/smooth-scroll");
    smoothScroll.mount(root);
    const w = window as unknown as { ends: number; places: number[]; go: (id: string) => void };
    w.go = smoothScrollTo;
    w.ends = 0;
    w.places = [];
    document.addEventListener("scrollend", () => w.ends++);
    document.addEventListener("scroll", () => w.places.push(scrollY));
  }, attributes);
  await page.mouse.move(400, 300);
}
const place = (page: Page): Promise<number> => page.evaluate(() => Math.round(scrollY));
/** Every place the page was at while it moved. */
const places = (page: Page): Promise<number[]> =>
  page.evaluate(() => (window as unknown as { places: number[] }).places);

test("the steps of the wheel are one movement, as far as the speed says, and it ends once", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page, { "data-smooth-scroll": "glide", "data-scroll-speed": "1.5", "data-scroll-length": "0.5" });
  await page.mouse.wheel(0, 100);
  await page.mouse.wheel(0, 100);
  await expect.poll(() => place(page)).toBe(300);
  const way = await places(page);
  expect(way.length, "it moves in small steps").toBeGreaterThan(8);
  expect(
    way.every((at, i) => i === 0 || at >= (way[i - 1] ?? 0)),
    "and never back",
  ).toBe(true);
  // Long enough for a second one, which some browsers would send for the last frame.
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(() => ("onscrollend" in window ? (window as unknown as { ends: number }).ends : 1)),
    "the end is told once",
  ).toBe(1);
  expect(errors).toEqual([]);
});

test("small steps, less motion and a box inside stay with the browser", async ({ page }) => {
  await show(
    page,
    { "data-smooth-scroll": "glide" },
    `<div id="box" style="height: 300px; overflow: auto"><div style="height: 2000px"></div></div>${PARTS}`,
  );
  const taken = (deltaY: number, target: string): Promise<boolean> =>
    page.evaluate(
      async ({ deltaY, target }) => {
        // A new movement of the hand each time.
        await new Promise((done) => setTimeout(done, 250));
        const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
        document.querySelector(target)?.dispatchEvent(event);
        return event.defaultPrevented;
      },
      { deltaY, target },
    );
  expect(await taken(100, "#intro"), "a mouse wheel").toBe(true);
  expect(await taken(8, "#intro"), "a touchpad").toBe(false);
  expect(await taken(100, "#box"), "a list inside the page").toBe(false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await taken(100, "#intro"), "less motion").toBe(false);
});

test("it stops at the parts the page names: with the magnet, a link and a call", async ({ page }) => {
  await show(page, {
    "data-smooth-scroll": "magnet",
    "data-scroll-rest": "pricing team",
    "data-scroll-length": "0.3",
  });
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(700);
  expect(await place(page), "too far away to be drawn in").toBe(400);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => place(page), "pricing is near").toBe(1000);
  await page.waitForTimeout(250);
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(700);
  expect(await place(page), "and one step leaves it again").toBe(1100);

  await page.evaluate(() => {
    (window as unknown as { go: (id: string) => void }).go("intro");
  });
  await expect.poll(() => place(page)).toBe(0);
  await page.evaluate(() => {
    document.getElementById("intro")?.insertAdjacentHTML("afterbegin", '<a href="#team" id="link">Team</a>');
    // Many pages have this in their stylesheet.
    document.documentElement.style.scrollBehavior = "smooth";
    (window as unknown as { places: number[] }).places = [];
  });
  await page.locator("#link").click();
  // The browser is there for a moment before the page is put back and moves, so the way comes first.
  await expect.poll(async () => (await places(page)).length, "a link moves there too").toBeGreaterThan(5);
  await expect.poll(() => place(page)).toBe(2000);
  expect(new URL(page.url()).hash).toBe("#team");
});
