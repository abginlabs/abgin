// @abgin/move wherever it is used: right to left, a zoomed page, reduced motion, an area that gets smaller and larger,
// no axe violations in any of the six styles, and unmounting, which leaves no listener, observer or part behind.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { COUNT } from "./overlay-helpers.ts";
import { STYLES } from "./readable.ts";
import { desk, drag, heard, middle, object, place, restsAt, sent, still, WINDOW_SHEETS } from "./move.ts";

const TILE = (name: string, label: string, x: number, y: number, extra = ""): string =>
  `<div class="card t" data-move="${name}" aria-label="${label}" tabindex="0" style="--ab-move-x: ${String(x)}px; --ab-move-y: ${String(y)}px" ${extra}></div>`;
const DESK = (objects: string, attributes = "", size = "inline-size: 600px; block-size: 400px"): string => `
  <style>.t { inline-size: 100px; block-size: 60px; padding: 0; }</style>
  <div class="move-area" id="desk" data-move-gap="8px" ${attributes} style="${size}">${objects}</div>`;

test("right to left, places count from the right, and the arrows move the way they point", async ({ page }) => {
  await desk(page, DESK(TILE("a", "Alpha", 100, 0), 'dir="rtl"'));
  const box = async (): Promise<number> => (await object(page, "a").boundingBox())?.x ?? Number.NaN;
  const area = await page.locator("#desk").boundingBox();
  if (!area) throw new Error("no area");
  // 100 px from the right edge of the area to the right edge of Alpha.
  expect(Math.round(area.x + area.width - ((await box()) + 100))).toBe(100);
  const before = await box();
  await object(page, "a").focus();
  await page.keyboard.press("ArrowRight");
  await restsAt(page, "a", 92, 0);
  await still(page, "a");
  await expect.poll(async () => Math.round((await box()) - before)).toBe(8);
  await drag(page, await middle(object(page, "a")), -50, 0);
  await restsAt(page, "a", 142, 0);
});

test("on a zoomed page an object follows the pointer", async ({ page }) => {
  await desk(page, DESK(TILE("a", "Alpha", 0, 0)));
  await page.evaluate(() => {
    document.documentElement.style.setProperty("zoom", "1.5");
  });
  await still(page, "a");
  const from = await middle(object(page, "a"));
  // 150 pixels of the screen are 100 CSS pixels here.
  await drag(page, from, 150, 75);
  await restsAt(page, "a", 100, 50);
  await still(page, "a");
  const now = await middle(object(page, "a"));
  expect([Math.round(now.x - from.x), Math.round(now.y - from.y)]).toEqual([150, 75]);
});

test("with reduced motion an object is at its place at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await desk(page, DESK(TILE("a", "Alpha", 0, 0)));
  await object(page, "a").focus();
  const moved = await object(page, "a").evaluate((el) => {
    const before = el.getBoundingClientRect().x;
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true, cancelable: true }),
    );
    return Math.round(el.getBoundingClientRect().x - before);
  });
  expect(moved).toBe(40);
  await heard(page, "Alpha moved to 40, 0.");
});

/**
 * Gives the area a width, and asks for a frame, as anything on a real page does: WebKit on Windows can leave a change of
 * style alone, with no frame and so no ResizeObserver, until something asks for one.
 */
async function sizeArea(page: Page, width: string): Promise<void> {
  await page.locator("#desk").evaluate(
    (el, to) =>
      new Promise((done) => {
        el.style.inlineSize = to;
        requestAnimationFrame(() => {
          done(null);
        });
      }),
    width,
  );
}

test("an area that gets smaller brings its objects inside, and gives them their places back", async ({ page }) => {
  await desk(page, DESK(TILE("a", "Alpha", 0, 0) + TILE("b", "Beta", 450, 100), 'data-move-overlap="settle"'));
  await sizeArea(page, "300px");
  await restsAt(page, "b", 200, 100);
  expect((await sent(page, "abgin:move")).at(-1)).toEqual({ by: "area", moved: [{ name: "b", x: 200, y: 100 }] });
  // Narrower than an object: it keeps to the start, and nothing is lost.
  await sizeArea(page, "80px");
  await restsAt(page, "b", 0, 100);
  await sizeArea(page, "600px");
  await restsAt(page, "b", 450, 100);
  await restsAt(page, "a", 0, 0);
});

test.describe("no axe violations", () => {
  for (const look of STYLES) {
    test(look, async ({ page }) => {
      const html = DESK(
        TILE("a", "Alpha", 0, 0, "data-move-resize") +
          TILE("b", "Beta", 120, 0, "data-move-locked") +
          `<section class="card move-window" data-move="notes" data-move-window data-move-resize tabindex="-1"
                   style="--ab-move-x: 200px; --ab-move-y: 100px; inline-size: 300px">
             <header class="move-window-bar" data-move-handle><h2 class="move-window-title">Notes</h2></header>
             <div class="move-window-body"><p>Notes text</p></div>
           </section>`,
        'aria-label="Desk"',
      );
      await desk(page, html, { parts: ["resize", "window"], sheets: WINDOW_SHEETS, look });
      await object(page, "a").focus();
      await page.keyboard.press("Space");
      await expect(page.getByRole("toolbar", { name: "Windows" })).toBeVisible();
      const results = await new AxeBuilder({ page }).include("#desk").analyze();
      expect(
        results.violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(" ")).join(", ")}`),
      ).toEqual([]);
    });
  }
});

test("unmounting leaves no listener, observer or part behind", async ({ page }) => {
  // Counts what is added and taken away from the start of the page, before any part mounts.
  await page.addInitScript(COUNT);
  const counts = (): Promise<number[]> =>
    page.evaluate(() => {
      const { listeners, observers } = window.live();
      return [listeners, observers];
    });
  const html = `${DESK(
    TILE("a", "Alpha", 0, 0, 'data-move-resize data-move-kind="file"') +
      TILE("f", "Folder", 200, 0, 'data-move-accepts="file"') +
      `<section class="card move-window" data-move="notes" data-move-window tabindex="-1" style="--ab-move-y: 150px">
         <header class="move-window-bar" data-move-handle><h2 class="move-window-title">Notes</h2></header>
       </section>`,
    'data-move-snap="edges" data-move-menu-object="m"',
  )}
    <div class="context-menu" popover id="m" role="menu" aria-label="Menu"><ul class="menu" role="none">
      <li role="none"><button class="menu-item" role="menuitem" data-move-action="front">Front</button></li></ul></div>`;
  await page.goto("/tests/browser/fixtures/blank.html");
  const before = await counts();
  await desk(page, html, { parts: ["resize", "snap", "menu", "drop", "window"], sheets: WINDOW_SHEETS, history: true });
  // Everything is used once: a move, a resize, a menu, a window maximized.
  await object(page, "a").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Alt+ArrowRight");
  await page.keyboard.press("Shift+F10");
  await expect(page.locator("#m")).toBeVisible();
  await page.keyboard.press("Escape");
  await object(page, "notes").getByRole("button", { name: "Maximize Notes" }).click();
  await expect(object(page, "notes")).toHaveAttribute("data-move-zone", "max");
  const mounted = await counts();
  expect(mounted[0]).toBeGreaterThan(before[0] ?? 0);
  await page.evaluate(async () => {
    window.moveUnmount();
    // The menus are @abgin/ui's context menus, mounted once for the whole document and shared with the page's own.
    const { contextMenu } = await import("@abgin/ui/context-menu");
    contextMenu.unmount(document);
  });
  // What is left is the page's own, as on a page without the package, and the test's log of the 11 events.
  await expect.poll(counts).toEqual([(before[0] ?? 0) + 11, before[1]]);
  await expect(page.locator("[data-move-part], [data-move-grip], .move-dock, .move-zone")).toHaveCount(0);
  await expect(page.locator("[aria-live]")).toHaveCount(0);
  const at = await place(page, "a").catch(() => null);
  expect(at).toBeNull();
  // The objects are ordinary elements again, where they stood, for a list on a small screen or the area coming back.
  const alpha = object(page, "a");
  for (const name of ["aria-roledescription", "role", "data-move-picked"])
    await expect(alpha).not.toHaveAttribute(name, /.*/);
  // Its own tabindex, which the page wrote, stays.
  await expect(alpha).toHaveAttribute("tabindex", "0");
  await expect(alpha).toHaveAttribute("style", /--ab-move-y: 8px/);
});
