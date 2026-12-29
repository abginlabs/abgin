// App icon (docs/components/app-icon.md): a folder opens and tips its flap, a folder of apps opens over its own icon, the
// drawing reads on any color, the shape and the look of a part reach its icons, and the dock takes the same icon.

import { expect, test } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const parts = (...names: string[]) => names.map((name) => `/packages/css/dist/components/${name}.css`);
const SHEETS = [CSS.standard, ...parts("app-icon", "dock")];
const app = (more = "", classes = "", label = "app-icon-label") =>
  `<button type="button" class="app-icon ${classes}" ${more}><span class="app-icon-face">M</span><span class="${label}">Mail</span></button>`;

test("a folder tips its flap forward and lifts its papers while it is open", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<button type="button" class="app-icon app-icon-folder" id="f" aria-expanded="false"><span class="app-icon-face">
      <span class="app-icon-sheet"></span><span class="app-icon-flap"></span></span><span class="app-icon-label">Trips</span></button>`,
  );
  const top = (part: string) =>
    page.locator(part).evaluate((el) => {
      for (const motion of document.getAnimations()) motion.finish();
      return el.getBoundingClientRect().top;
    });
  const before = [await top(".app-icon-sheet"), await top(".app-icon-flap")] as const;
  await page.locator("#f").evaluate((el) => {
    el.setAttribute("aria-expanded", "true");
  });
  expect(await top(".app-icon-sheet")).toBeLessThan(before[0] - 3);
  expect(await top(".app-icon-flap")).toBeGreaterThan(before[1] + 3);
});

test("a folder of apps opens over the middle of its icon, and stays in the window", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "elsewhere the script or the browser may put it below its icon");
  await open(
    page,
    SHEETS,
    `<div style="padding: 260px 0 400px 400px"><button type="button" class="app-icon app-icon-group" popovertarget="p">
      <span class="app-icon-face"><span class="app-icon-mini"></span></span><span class="app-icon-label">Travel</span></button></div>
    <div class="popover app-icon-panel" popover id="p"><h2 class="app-icon-title">Travel</h2>${app()}${app()}${app()}</div>`,
  );
  await page.getByRole("button", { name: "Travel" }).click();
  await page.evaluate(() => {
    for (const motion of document.getAnimations()) motion.finish();
  });
  const middle = async (part: string) => {
    const box = (await page.locator(part).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const [icon, panel] = [await middle(".app-icon-group"), await middle("#p")];
  expect(Math.abs(icon[0] - panel[0])).toBeLessThan(2);
  expect(Math.abs(icon[1] - panel[1])).toBeLessThan(12);
  // Three in a row.
  const tops = await page.locator("#p .app-icon").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.locator("#p")).toBeHidden();
});

test("what is drawn on a face reads on any color, in both themes", async ({ page }) => {
  const colors = [
    "oklch(30% 0.1 260)",
    "oklch(56% 0.19 256)",
    "oklch(66% 0.2 30)",
    "oklch(66% 0.18 145)",
    "oklch(68% 0.1 200)",
    "oklch(85% 0.17 90)",
    "oklch(98% 0 0)",
  ];
  await open(page, SHEETS, colors.map((color) => app(`style="--ab-app-icon-color: ${color}"`)).join(""));
  for (const theme of ["light", "dark"]) {
    const ratios = await page.evaluate((theme) => {
      document.documentElement.dataset["theme"] = theme;
      const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
      const light = (color: string) => {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return [...document.querySelectorAll(".app-icon-face")].map((face) => {
        const style = getComputedStyle(face);
        const [a, b] = [light(style.color), light(style.backgroundColor)];
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
    }, theme);
    for (const [i, ratio] of ratios.entries()) expect(ratio, `${colors[i] ?? ""} ${theme}`).toBeGreaterThanOrEqual(3);
  }
});

test("a part of the page gives its icons a shape and a look, and a class on one wins", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div data-icon-shape="circle" data-icon-look="dark">${app()}${app("", "app-icon-square app-icon-tinted")}</div>${app()}`,
  );
  const faces = await page.locator(".app-icon-face").evaluateAll((all) =>
    all.map((el) => ({
      round: parseFloat(getComputedStyle(el).borderTopLeftRadius) / el.clientWidth,
      fill: getComputedStyle(el).backgroundColor,
    })),
  );
  expect(faces[0]?.round).toBeCloseTo(0.5, 2);
  expect(faces[1]?.round).toBeCloseTo(0.1, 2);
  expect(faces[2]?.round).toBeLessThan(0.5);
  expect(new Set(faces.map((face) => face.fill)).size).toBe(3);
});

test("a dock takes the icon as it is, in its own size, and grows it", async ({ page }) => {
  await open(
    page,
    SHEETS,
    `<div class="toolbar dock" role="toolbar" aria-label="Apps" style="margin: 80px">
      <button type="button" class="btn dock-item">N<span class="dock-label">Notes</span></button>
      ${app('id="far"', "dock-item", "dock-label")}${app("", "dock-item", "dock-label")}${app('id="near" data-running', "dock-item", "dock-label")}</div>`,
  );
  const size = (part: string) =>
    page.locator(part).evaluate((el) => {
      for (const motion of document.getAnimations()) motion.finish();
      const box = el.getBoundingClientRect();
      return [Math.round(box.width), Math.round(box.height)];
    });
  expect(await size("#near > .app-icon-face")).toEqual(await size(".btn"));
  expect(await size("#near > .app-icon-face")).toEqual([48, 48]);
  await page.locator("#near").hover();
  expect((await size("#near > .app-icon-face"))[0]).toBeGreaterThan(70);
  expect(await size("#far > .app-icon-face")).toEqual([48, 48]);
});
