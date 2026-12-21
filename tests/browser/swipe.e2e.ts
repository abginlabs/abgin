// Swipe actions (docs/components/swipe.md): a row that scrolls sideways and snaps to show its buttons, at its end, its
// start, or both. Without a script a trackpad and the Tab key open it. @abgin/ui/swipe adds a mouse drag, one open row
// at a time, a tap or Escape that closes, and a row with actions at the start that rests in place in every browser.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const DIST = "/packages/css/dist";
const SHEETS = [CSS.all, `${DIST}/components/list.css`, `${DIST}/components/swipe.css`];

const row = (n: number, start = false): string => `
  <li class="swipe" id="r${String(n)}">
    ${start ? `<div class="swipe-actions" id="s${String(n)}"><button class="btn btn-primary" type="button" id="u${String(n)}">Unread</button></div>` : ""}
    <a class="list-item" href="#m${String(n)}" id="a${String(n)}"><span class="list-content"><span class="list-title">Message ${String(n)}</span></span></a>
    <div class="swipe-actions" id="e${String(n)}">
      <button class="btn btn-warning" type="button" id="f${String(n)}">Flag</button>
      <button class="btn btn-error" type="button" id="d${String(n)}">Delete</button>
    </div>
  </li>`;
const markup = (dir = "ltr", start = false): string =>
  `<div dir="${dir}" style="inline-size: 360px; padding: 16px"><ul class="list">${row(1, start)}${row(2, start)}</ul></div>`;

/** How far each row is from where it rests: positive when it moved to the left. */
const shifts = (page: Page): Promise<number[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".swipe")].map((swipe) => {
      const row = swipe.querySelector(":scope > a")!;
      // + 0: a fraction of a pixel to the left rounds to -0.
      return Math.round(swipe.getBoundingClientRect().left - row.getBoundingClientRect().left) + 0;
    }),
  );
/** Each row within a pixel of where it should be: Safari scrolls by whole pixels, and buttons are rarely that wide. */
const near = (actual: number[], expected: number[]): number[] =>
  actual.map((value, i) => (Math.abs(value - (expected[i] ?? NaN)) <= 1 ? (expected[i] ?? value) : value));
/** Expects the rows to arrive at `expected` and stay there. */
const rest = async (page: Page, expected: number[]): Promise<void> => {
  await expect.poll(async () => near(await shifts(page), expected), { timeout: 3000 }).toEqual(expected);
  await page.waitForTimeout(150);
  expect(near(await shifts(page), expected)).toEqual(expected);
};
/** The same for the first row only. */
const first = async (page: Page, expected: number): Promise<void> => {
  await expect.poll(async () => near(await shifts(page), [expected])[0], { timeout: 3000 }).toBe(expected);
  await page.waitForTimeout(150);
  expect(near(await shifts(page), [expected])[0]).toBe(expected);
};
const width = (page: Page, id: string): Promise<number> =>
  page.locator(`#${id}`).evaluate((el) => Math.round(el.getBoundingClientRect().width));
const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { swipe } = await import("@abgin/ui/swipe");
    for (const element of document.querySelectorAll<HTMLElement>(".swipe")) swipe.mount(element);
  });
/** A mouse drag across a row by `dx` CSS pixels, from the middle of the part of it that shows. */
const drag = async (page: Page, dx: number, id = "a1"): Promise<void> => {
  const box = (await page.locator(`#${id}`).boundingBox())!;
  const frame = (await page.locator(`#${id}`).locator("xpath=..").boundingBox())!;
  const x = (Math.max(box.x, frame.x) + Math.min(box.x + box.width, frame.x + frame.width)) / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x + (dx * i) / 8, y);
  await page.mouse.up();
};

test.describe("without a script", () => {
  test("the row fills the swipe and the actions wait beside it; Tab reaches them and they show", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, markup());
    expect(await width(page, "a1")).toBe(await width(page, "r1"));
    expect(await shifts(page)).toEqual([0, 0]);
    // The actions are buttons, so the keyboard and screen readers reach them in order after the row.
    await page.locator("#a1").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#f1")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("#d1")).toBeFocused();
    await first(page, await width(page, "e1"));
    // The buttons are as tall as the row, minus the space around them, and round.
    const look = await page.locator("#d1").evaluate((b) => ({
      height: b.getBoundingClientRect().height,
      row: b.closest(".swipe")!.getBoundingClientRect().height,
      radius: Number.parseFloat(getComputedStyle(b).borderTopLeftRadius),
    }));
    expect(look.row - look.height).toBeCloseTo(16, 0);
    expect(look.radius).toBeGreaterThanOrEqual(look.height / 2);
    expect(errors).toEqual([]);
  });

  test("a sideways scroll, as from a trackpad, snaps open or back", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "WebKit in Playwright does not scroll sideways with the wheel");
    await open(page, SHEETS, markup());
    const actions = await width(page, "e1");
    const box = (await page.locator("#a1").boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 10);
    await page.mouse.wheel(actions * 0.8, 0);
    await first(page, actions);
    await page.mouse.wheel(-actions * 0.8, 0);
    await first(page, 0);
  });

  test("actions at the start wait beside the row where the browser can start it in place", async ({ page }) => {
    await open(page, SHEETS, markup("ltr", true));
    const placed = await page.evaluate(() => window.CSS.supports("scroll-initial-target", "nearest"));
    expect(await shifts(page)).toEqual([0, 0]);
    expect(await page.locator("#s1").isVisible()).toBe(placed);
  });
});

test.describe("with @abgin/ui/swipe", () => {
  for (const dir of ["ltr", "rtl"] as const)
    test(`a mouse drags the row open past a third of its actions, and back (${dir})`, async ({ page }) => {
      const errors = pageErrors(page);
      await open(page, SHEETS, markup(dir));
      await mount(page);
      const actions = await width(page, "e1");
      // The end is on the right in left-to-right text and on the left in right-to-left text.
      const toward = dir === "ltr" ? -1 : 1;
      await drag(page, toward * actions * 0.2);
      await first(page, 0);
      await drag(page, toward * actions * 0.5);
      await first(page, -toward * actions);
      await expect(page.locator("#r1")).toHaveAttribute("data-abgin-swipe", "open");
      // The drag did not follow the link.
      expect(await page.evaluate(() => location.hash)).toBe("");
      await drag(page, -toward * actions * 0.5);
      await first(page, 0);
      await expect(page.locator("#r1")).toHaveAttribute("data-abgin-swipe", "");
      expect(errors).toEqual([]);
    });

  test("one row is open at a time, and a tap on the open row or elsewhere only closes it", async ({ page }) => {
    await open(page, SHEETS, `${markup()}<button type="button" id="elsewhere">Elsewhere</button>`);
    await mount(page);
    const actions = await width(page, "e1");
    await drag(page, -actions * 0.6, "a1");
    await rest(page, [actions, 0]);
    await drag(page, -actions * 0.6, "a2");
    await rest(page, [0, actions]);
    // A tap on the open row closes it and does not follow its link. The tap lands on the part of the row that shows.
    await page.locator("#a2").click({ position: { x: actions + 10, y: 10 } });
    await rest(page, [0, 0]);
    expect(await page.evaluate(() => location.hash)).toBe("");
    await page.locator("#a2").click();
    expect(await page.evaluate(() => location.hash)).toBe("#m2");

    await drag(page, -actions * 0.6, "a1");
    await first(page, actions);
    await page.locator("#elsewhere").click();
    await first(page, 0);
  });

  test("an action does its work and the row closes behind it; Escape closes it and returns to the row", async ({
    page,
  }) => {
    // Safari on a Mac, and Playwright's WebKit on Windows, leave links out of the Tab order; WebKit on Linux keeps them.
    await page.setContent(`<button type="button" id="x">x</button><a href="#y" id="y">y</a>`);
    await page.locator("#x").focus();
    await page.keyboard.press("Tab");
    const linksTab = await page.evaluate(() => document.activeElement?.id === "y");
    await open(page, SHEETS, `<button type="button" id="before">Before</button>${markup()}`);
    await mount(page);
    await page.evaluate(() => {
      document.getElementById("f1")!.addEventListener("click", () => {
        document.getElementById("r1")!.dataset["flagged"] = "yes";
      });
    });
    const actions = await width(page, "e1");
    await drag(page, -actions * 0.6);
    await first(page, actions);
    await page.locator("#f1").click();
    await expect(page.locator("#r1")).toHaveAttribute("data-flagged", "yes");
    await first(page, 0);

    await page.locator("#a1").focus();
    await page.keyboard.press("Tab");
    await expect(page.locator("#f1")).toBeFocused();
    await first(page, actions);
    await page.keyboard.press("Escape");
    await expect(page.locator("#a1")).toBeFocused();
    await first(page, 0);

    // Shift+Tab back to the row closes it too. Where links are out of the Tab order, the focus goes on to the button
    // before the list, and the row closes all the same.
    await page.keyboard.press("Tab");
    await first(page, actions);
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator(linksTab ? "#a1" : "#before")).toBeFocused();
    await first(page, 0);

    // Tab past the last action closes the row behind it.
    await page.locator("#d1").focus();
    await first(page, actions);
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.getElementById("r1")!.contains(document.activeElement))).toBe(false);
    await first(page, 0);
  });

  test("a row that glided shut opens again at once when an action takes the focus", async ({ page }) => {
    await open(page, SHEETS, markup());
    await mount(page);
    const actions = await width(page, "e1");
    await drag(page, -actions * 0.6);
    await first(page, actions);
    // Close it, and the moment it arrives, focus an action. The glide that closed it is over, so the row stays open.
    await page.evaluate(async () => {
      const { closeSwipe } = await import("@abgin/ui/swipe");
      const r1 = document.getElementById("r1")!;
      closeSwipe(r1);
      await new Promise<void>((done) => {
        const check = (): void => {
          if (Math.abs(r1.scrollLeft) <= 1) done();
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
      document.getElementById("f1")!.focus();
    });
    await first(page, actions);
    await page.waitForTimeout(1000);
    await first(page, actions);
    // The same while it is still on its way back: the focus wins.
    await page.evaluate(async () => {
      const { closeSwipe } = await import("@abgin/ui/swipe");
      document.getElementById("a1")!.focus({ preventScroll: true });
      closeSwipe(document.getElementById("r1")!);
      await new Promise((done) => requestAnimationFrame(done));
      document.getElementById("d1")!.focus();
    });
    await page.waitForTimeout(1000);
    await first(page, actions);
  });

  test("actions at the start rest beside the row, and a drag the other way shows them", async ({ page }) => {
    await open(page, SHEETS, markup("ltr", true));
    await mount(page);
    expect(await shifts(page)).toEqual([0, 0]);
    await expect(page.locator("#s1")).toBeVisible();
    const start = await width(page, "s1");
    await drag(page, start * 0.6);
    await first(page, -start);
    await drag(page, -start * 0.6);
    await first(page, 0);
  });

  test("with reduced motion it closes at once; unmounting leaves the row as it is", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, SHEETS, markup());
    await mount(page);
    const actions = await width(page, "e1");
    await drag(page, -actions * 0.6);
    await first(page, actions);
    const closed = await page.evaluate(async () => {
      const { closeSwipe } = await import("@abgin/ui/swipe");
      const swipe = document.getElementById("r1")!;
      closeSwipe(swipe);
      const row = swipe.querySelector("a")!;
      return Math.round(swipe.getBoundingClientRect().left - row.getBoundingClientRect().left);
    });
    expect(closed).toBe(0);
    await page.evaluate(async () => {
      const { swipe } = await import("@abgin/ui/swipe");
      for (const element of document.querySelectorAll<HTMLElement>(".swipe")) swipe.unmount(element);
    });
    await expect(page.locator("#r1")).not.toHaveAttribute("data-abgin-swipe");
    await expect(page.locator("#s1")).toHaveCount(0);
  });
});
