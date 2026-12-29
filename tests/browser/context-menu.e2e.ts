// The context menu (docs/components/context-menu.md): @abgin/ui/context-menu opens the menu an item names with
// data-context-menu, on a right click where the pointer is, on the menu key or Shift+F10 under the item, and on a long
// press under the item, also where the phone sends no event of its own. It stays inside the window, grows out of where
// it was opened, takes the keys of a menu, and closes on Escape, a press outside, an item, or a scroll of the page.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [
  CSS.all,
  `${DIST}/components/list.css`,
  `${DIST}/components/context-menu.css`,
  `/packages/styles/dist/glass/context-menu.css`,
];

const MENU = `
  <div class="context-menu" popover id="m" role="menu" aria-label="Photo">
    <ul class="menu" role="none">
      <li role="none"><button type="button" class="menu-item" role="menuitem" id="copy">Copy</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" id="share">Share</button></li>
      <li role="none"><button type="button" class="menu-item" role="menuitem" id="delete">Delete</button></li>
    </ul>
  </div>`;
const markup = (dir = "ltr", style = "inline-size: 320px; margin: 40px"): string => `
  <div dir="${dir}">
    <ul class="list" style="${style}">
      <li><a class="list-row" href="#beach" id="t1" data-context-menu="m">Beach</a></li>
      <li><a class="list-row" href="#hills" id="t2" data-context-menu="m">Hills</a></li>
      <li><a class="list-row" href="#none" id="t3" data-context-menu="nothing">No menu</a></li>
    </ul>
  </div>${MENU}<div style="block-size: 2000px"></div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { contextMenu } = await import("@abgin/ui/context-menu");
    contextMenu.mount(document);
  });
const isOpen = (page: Page): Promise<boolean> => page.locator("#m").evaluate((m) => m.matches(":popover-open"));
const box = (page: Page, selector: string): Promise<{ left: number; top: number; right: number; bottom: number }> =>
  page.locator(selector).evaluate((el) => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left, top, right, bottom };
  });
/** The menu's box once it has grown to its full size. */
const settled = async (page: Page): Promise<{ left: number; top: number; right: number; bottom: number }> => {
  await expect.poll(() => page.locator("#m").evaluate((m) => getComputedStyle(m).scale)).toMatch(/^(none|1)$/);
  return box(page, "#m");
};
const touch = (page: Page, type: string, id: string, dx = 0): Promise<void> =>
  page.evaluate(
    ([type, id, dx]) => {
      const el = document.getElementById(id)!;
      const r = el.getBoundingClientRect();
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 9,
          pointerType: "touch",
          isPrimary: true,
          bubbles: true,
          cancelable: true,
          clientX: r.left + 20 + dx,
          clientY: r.top + r.height / 2,
        }),
      );
    },
    [type, id, dx] as const,
  );

test("a right click opens it where the pointer is, and it grows out of that point", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, markup());
  await mount(page);
  const item = await box(page, "#t1");
  await page.mouse.click(item.left + 60, item.top + 10, { button: "right" });
  await expect.poll(() => isOpen(page)).toBe(true);
  const menu = await settled(page);
  expect(menu.left).toBeCloseTo(item.left + 60, 0);
  expect(menu.top).toBeCloseTo(item.top + 10, 0);
  expect(await page.locator("#m").evaluate((m) => getComputedStyle(m).transformOrigin)).toBe("0px 0px");
  // The keys of a menu: focus starts on the first item, and the arrows move it.
  await expect(page.locator("#copy")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#share")).toBeFocused();
  await page.keyboard.press("Escape");
  expect(await isOpen(page)).toBe(false);
  expect(errors).toEqual([]);
});

test("near the corner of the window it opens up and back, inside the window", async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 400 });
  await open(page, SHEETS, markup("ltr", "position: fixed; inset: auto 0 0 auto; inline-size: 200px"));
  await mount(page);
  // The second item sits near the bottom right corner; there is no room below or after the pointer. The click is 40 px
  // in from the edge: in a Firefox window a scroll bar floats over the last pixels of the page and takes the click.
  const item = await box(page, "#t2");
  const edge = await page.evaluate(() => document.documentElement.clientWidth);
  const y = Math.round(item.bottom - 5);
  await page.mouse.click(edge - 40, y, { button: "right" });
  const menu = await settled(page);
  expect(menu.right).toBeLessThanOrEqual(edge - 8 + 1);
  expect(menu.bottom).toBeLessThanOrEqual(y + 1);
  expect(menu.top).toBeGreaterThanOrEqual(8);
});

test("in right-to-left text it opens toward the left of the pointer", async ({ page }) => {
  await open(page, SHEETS, markup("rtl", "inline-size: 320px; margin: 40px 400px"));
  await mount(page);
  const item = await box(page, "#t1");
  await page.mouse.click(item.right - 30, item.top + 10, { button: "right" });
  const menu = await settled(page);
  expect(menu.right).toBeCloseTo(item.right - 30, 0);
});

test("using an item does its work and closes the menu; a scroll of the page closes it too", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  await page.evaluate(() => {
    document.getElementById("copy")!.addEventListener("click", () => {
      document.body.dataset["copied"] = "yes";
    });
  });
  const item = await box(page, "#t1");
  await page.mouse.click(item.left + 20, item.top + 10, { button: "right" });
  await expect(page.locator("#copy")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-copied", "yes");
  expect(await isOpen(page)).toBe(false);
  // The click went to the menu, not to the link under it.
  expect(await page.evaluate(() => location.hash)).toBe("");

  await page.mouse.click(item.left + 20, item.top + 10, { button: "right" });
  await expect.poll(() => isOpen(page)).toBe(true);
  await page.evaluate(() => {
    window.scrollBy(0, 50);
  });
  await expect.poll(() => isOpen(page)).toBe(false);
});

test("the menu key opens it under the focused item", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  await page.locator("#t2").focus();
  // What the browser does for the menu key: the key, then a `contextmenu` event on the focused element.
  await page.keyboard.press("ContextMenu");
  if (!(await isOpen(page)))
    await page.locator("#t2").dispatchEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 0, clientY: 0 });
  const [item, menu] = [await box(page, "#t2"), await settled(page)];
  expect(menu.left).toBeCloseTo(item.left, 0);
  expect(menu.top).toBeGreaterThanOrEqual(item.bottom);
  expect(menu.top - item.bottom).toBeLessThan(12);
  await expect(page.locator("#copy")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#t2")).toBeFocused();
});

test("a long press opens it under the item; the tap that ends it follows no link, and a short tap opens nothing", async ({
  page,
}) => {
  await open(page, SHEETS, markup());
  await mount(page);
  // A short tap.
  await touch(page, "pointerdown", "t1");
  await page.waitForTimeout(100);
  await touch(page, "pointerup", "t1");
  await page.waitForTimeout(600);
  expect(await isOpen(page)).toBe(false);
  // A press that moves is a scroll.
  await touch(page, "pointerdown", "t1");
  await touch(page, "pointermove", "t1", 30);
  await page.waitForTimeout(700);
  expect(await isOpen(page)).toBe(false);
  await touch(page, "pointercancel", "t1", 30);

  await touch(page, "pointerdown", "t1");
  await expect(page.locator("#t1")).toHaveAttribute("data-abgin-context-menu", "pressing");
  await page.waitForTimeout(250);
  // The item sinks while it is held.
  expect(Number(await page.locator("#t1").evaluate((el) => getComputedStyle(el).scale))).toBeLessThan(1);
  await expect.poll(() => isOpen(page)).toBe(true);
  await expect(page.locator("#t1")).not.toHaveAttribute("data-abgin-context-menu");
  // Placed by the item at its full size, while the item springs back.
  await expect.poll(() => page.locator("#t1").evaluate((el) => getComputedStyle(el).scale)).toMatch(/^(none|1)$/);
  const [item, menu] = [await box(page, "#t1"), await settled(page)];
  expect(menu.top).toBeGreaterThanOrEqual(item.bottom);
  expect(menu.left).toBeCloseTo(item.left, 0);
  await touch(page, "pointerup", "t1");
  await page.locator("#t1").dispatchEvent("click");
  expect(await page.evaluate(() => location.hash)).toBe("");
});

test("on a real touch screen the menu stays open when the finger lifts", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test hold a real finger down.");
  const context = await browser.newContext({ hasTouch: true, reducedMotion: "reduce" });
  const page = await context.newPage();
  await open(page, SHEETS, markup());
  await page.evaluate(async () => {
    const { contextMenu } = await import("@abgin/ui/context-menu");
    contextMenu.mount(document);
  });
  const { left, top } = await box(page, "#t1");
  const finger = await context.newCDPSession(page);
  const send = (type: "touchStart" | "touchEnd", points: { x: number; y: number }[]): Promise<unknown> =>
    finger.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  await send("touchStart", [{ x: left + 30, y: top + 20 }]);
  await expect(page.locator("#m")).toBeVisible();
  await send("touchEnd", []);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(page.locator("#m")).toBeVisible();
  await page.touchscreen.tap(left + 30, top + 400);
  await expect(page.locator("#m")).toBeHidden();
  await context.close();
});

test("an item without a menu keeps the browser's own; reduced motion opens it at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, markup());
  await mount(page);
  const prevented = await page.locator("#t3").evaluate((el) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
    el.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(prevented).toBe(false);
  const item = await box(page, "#t1");
  await page.mouse.click(item.left + 20, item.top + 10, { button: "right" });
  await expect.poll(() => isOpen(page)).toBe(true);
  expect(await page.locator("#m").evaluate((m) => getComputedStyle(m).scale)).toMatch(/^(none|1)$/);
});

test("in glass the menu is glass, and with less transparency it is solid", async ({ page }) => {
  await open(page, SHEETS, markup());
  await mount(page);
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-style", "glass");
  });
  const item = await box(page, "#t1");
  await page.mouse.click(item.left + 20, item.top + 10, { button: "right" });
  await expect.poll(() => isOpen(page)).toBe(true);
  const filter = (): Promise<string> =>
    page.locator("#m").evaluate((m) => {
      const style = getComputedStyle(m);
      return style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter");
    });
  expect(await filter()).not.toBe("none");
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-transparency", "reduced");
  });
  expect(await filter()).toBe("none");
});
