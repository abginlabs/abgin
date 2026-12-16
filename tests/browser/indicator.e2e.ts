// Indicator (docs/components/indicator.md): a count or a dot on the corner of something. The middle of the item sits on
// the corner, a count is a capsule that grows toward the start, an empty item is a dot, and indicator-circle moves it
// onto the edge of a round thing.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/indicator.css", "/packages/css/dist/components/avatar.css"];
const HOST = `<span id="host" style="display: inline-block; inline-size: 40px; block-size: 40px; background: gray"></span>`;

/** Ends the pop-in, so the item is measured at its full size. */
const settle = (page: Page) => page.addStyleTag({ content: "* { transition: none !important }" });

const boxes = (page: Page) =>
  page.evaluate(() => {
    const box = (id: string) => document.getElementById(id)!.getBoundingClientRect();
    const host = box("host");
    const item = box("item");
    return {
      host: { left: host.left, right: host.right, top: host.top, bottom: host.bottom, width: host.width },
      item: {
        left: item.left,
        right: item.right,
        top: item.top,
        bottom: item.bottom,
        width: item.width,
        height: item.height,
      },
    };
  });

test("a count sits with its middle on the top end corner, red, with a ring", async ({ page }) => {
  const errors = pageErrors(page);
  await open(
    page,
    SHEETS,
    `<span class="indicator" style="margin: 40px">${HOST}<span class="indicator-item" id="item">3</span></span>`,
  );
  await settle(page);
  const { host, item } = await boxes(page);
  expect(item.height).toBeCloseTo(20, 1);
  expect(item.width).toBeCloseTo(20, 1);
  expect((item.top + item.bottom) / 2).toBeCloseTo(host.top, 0);
  expect((item.left + item.right) / 2).toBeCloseTo(host.right, 0);
  const red = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--ab-color-error)";
    document.body.append(probe);
    return getComputedStyle(probe).color;
  });
  await expect(page.locator("#item")).toHaveCSS("background-color", red);
  await expect(page.locator("#item")).toHaveCSS("box-shadow", /px/);
  await expect(page.locator("#item")).toHaveCSS("pointer-events", "none");
  expect(errors).toEqual([]);
});

test("a longer count grows toward the start, so its end stays put", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<span class="indicator" style="margin: 40px">${HOST}<span class="indicator-item" id="item">3</span></span>`,
  );
  await settle(page);
  const short = await boxes(page);
  await page.locator("#item").evaluate((item) => (item.textContent = "99+"));
  const long = await boxes(page);
  expect(long.item.width).toBeGreaterThan(short.item.width);
  expect(long.item.right).toBeCloseTo(short.item.right, 0);
  await expect(page.locator("#item")).toHaveCSS("unicode-bidi", "plaintext");
});

test("an empty item is a dot half the size", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<span class="indicator" style="margin: 40px">${HOST}<span class="indicator-item" id="item"></span></span>`,
  );
  await settle(page);
  const { item } = await boxes(page);
  expect(item.width).toBeCloseTo(10, 1);
  expect(item.height).toBeCloseTo(10, 1);
});

for (const dir of ["ltr", "rtl"])
  test(`bottom, start, and circle move it to another corner (${dir})`, async ({ page }) => {
    await open(
      page,
      SHEETS,
      `<div dir="${dir}" style="padding: 40px"><span class="indicator indicator-bottom indicator-start" id="wrap">${HOST}<span class="indicator-item" id="item"></span></span></div>`,
    );
    await settle(page);
    let { host, item } = await boxes(page);
    const start = dir === "ltr" ? host.left : host.right;
    expect((item.top + item.bottom) / 2).toBeCloseTo(host.bottom, 0);
    expect((item.left + item.right) / 2).toBeCloseTo(start, 0);
    await page.locator("#wrap").evaluate((wrap) => {
      wrap.classList.add("indicator-circle");
    });
    ({ host, item } = await boxes(page));
    // On a circle it moves in by 14.6% of the size, onto the edge.
    const inset = host.width * 0.146;
    expect((item.top + item.bottom) / 2).toBeCloseTo(host.bottom - inset, 0);
    expect((item.left + item.right) / 2).toBeCloseTo(dir === "ltr" ? host.left + inset : host.right - inset, 0);
  });

test("sizes grow from xs to xl, and a color class changes the fill", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `${["xs", "sm", "md", "lg", "xl"].map((size) => `<span class="indicator indicator-${size}" style="margin: 30px"><span style="display: inline-block; inline-size: 20px; block-size: 20px"></span><span class="indicator-item" data-size>1</span></span>`).join("")}
     <span class="indicator indicator-success"><span>x</span><span class="indicator-item" id="green">1</span></span>
     <span class="indicator"><span>x</span><span class="indicator-item" id="plain">1</span></span>`,
  );
  await settle(page);
  const heights = await page
    .locator("[data-size]")
    .evaluateAll((items) => items.map((i) => i.getBoundingClientRect().height));
  for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1] ?? 0);
  const fill = (id: string) => page.locator(id).evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await fill("#green")).not.toBe(await fill("#plain"));
});

test("it pops in when it appears, and appears at once with reduced motion", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<span class="indicator" style="margin: 40px">${HOST}<span class="indicator-item" id="item" hidden>3</span></span>`,
  );
  await page.locator("#item").evaluate((item) => {
    item.removeAttribute("hidden");
  });
  const early = await page.locator("#item").evaluate((item) => getComputedStyle(item).scale);
  expect(early).not.toBe("1");
  await expect.poll(() => page.locator("#item").evaluate((item) => getComputedStyle(item).scale)).toMatch(/^(1|none)$/);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(
    page,
    SHEETS,
    `<span class="indicator" style="margin: 40px">${HOST}<span class="indicator-item" id="item" hidden>3</span></span>`,
  );
  await page.locator("#item").evaluate((item) => {
    item.removeAttribute("hidden");
  });
  await expect(page.locator("#item")).toHaveCSS("transition-duration", "0s");
});
