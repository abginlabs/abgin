// Pull to refresh (docs/components/refresh.md): aria-busy="true" makes room above the content and turns the spinner;
// @abgin/ui/refresh follows a finger that pulls the top of the content down and starts the update.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

test.use({ hasTouch: true });

const SHEETS = [CSS.all, "/packages/css/dist/components/refresh.css", "/packages/css/dist/components/list.css"];
const AREA = `<style>body { margin: 0 } #filler { block-size: 150vh }</style>
  <div class="refresh" id="r">
    <div class="refresh-indicator" id="spinner" aria-hidden="true"></div>
    <ul class="list" aria-label="Inbox">
      <li><div class="list-item" id="row"><span class="list-content"><span class="list-title">Lee Park</span></span></div></li>
      <li><div class="list-item"><span class="list-content"><span class="list-title">Robin Shah</span></span></div></li>
    </ul>
  </div>
  <div id="filler"></div>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { refresh } = await import("@abgin/ui/refresh");
    const area = document.getElementById("r")!;
    refresh.mount(area);
    (window as unknown as { refreshes: number }).refreshes = 0;
    area.addEventListener("abgin:refresh", () => {
      (window as unknown as { refreshes: number }).refreshes += 1;
    });
  });

/**
 * A finger on the first row: it comes down (unless `held`, when it is down already), moves through `ys`, and lifts
 * unless `lift` is false. `id` tells fingers apart.
 */
const pull = (
  page: Page,
  ys: readonly number[],
  { x = 100, lift = true, dx = 0, held = false, id = 1 } = {},
): Promise<void> =>
  page.evaluate(
    ([ys, x, lift, dx, held, id]) => {
      const row = document.getElementById("row")!;
      const at = (y: number, i: number): Touch =>
        new Touch({ identifier: id, target: row, clientX: x + (dx * i) / ys.length, clientY: y });
      const fire = (type: string, touch: Touch): void => {
        row.dispatchEvent(
          new TouchEvent(type, {
            touches: type === "touchend" ? [] : [touch],
            changedTouches: [touch],
            bubbles: true,
            cancelable: true,
          }),
        );
      };
      ys.forEach((y, i) => {
        fire(i === 0 && !held ? "touchstart" : "touchmove", at(y, i));
      });
      if (lift) fire("touchend", at(ys.at(-1) ?? 0, ys.length));
    },
    [ys, x, lift, dx, held, id] as const,
  );

const moved = (page: Page): Promise<number> =>
  page.locator("#r").evaluate((area) => {
    const translate = getComputedStyle(area).translate;
    return translate === "none" ? 0 : Math.round(Number.parseFloat(translate.split(" ")[1] ?? "0"));
  });
const refreshes = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { refreshes: number }).refreshes);

/** Desktop Safari can't make touch events, so the finger tests run where the browser can. */
const fingers = async (page: Page): Promise<void> => {
  // Playwright's WebKit has the names, but making a touch throws.
  const can = await page.evaluate(() => {
    try {
      return (
        new TouchEvent("touchstart", { touches: [new Touch({ identifier: 0, target: document.body })] }).touches
          .length === 1
      );
    } catch {
      return false;
    }
  });
  test.skip(!can, "This browser has no touch events");
};

test("aria-busy makes room above the content and turns the spinner, without the script", async ({ page }) => {
  await open(page, SHEETS, AREA);
  expect(await moved(page)).toBe(0);
  expect(await page.locator("#spinner").evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await page.locator("#r").evaluate((area) => {
    area.setAttribute("aria-busy", "true");
  });
  // The spinner's room: 3.5rem.
  await expect.poll(() => moved(page)).toBe(56);
  await expect.poll(() => page.locator("#spinner").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(await page.locator("#spinner").evaluate((el) => getComputedStyle(el, "::before").animationName)).toBe(
    "ab-spin",
  );
  // The spinner sits in the middle of the room it got.
  const spinner = (await page.locator("#spinner").boundingBox())!;
  expect(spinner.y).toBeCloseTo(0, 0);
  await page.locator("#r").evaluate((area) => {
    area.setAttribute("aria-busy", "false");
  });
  await expect.poll(() => moved(page)).toBe(0);
  expect(await page.locator("#spinner").evaluate((el) => getComputedStyle(el, "::before").animationName)).toBe("none");
});

test("the content follows a finger at the top, and a short pull springs back", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, AREA);
  await fingers(page);
  await mount(page);
  await pull(page, [20, 30, 50, 70], { lift: false });
  const r = page.locator("#r");
  await expect(r).toHaveAttribute("data-abgin-refresh", "pulling");
  const offset = await moved(page);
  // Moved by less than the finger did, but moved.
  expect(offset).toBeGreaterThan(10);
  expect(offset).toBeLessThan(50);
  const progress = Number(await r.evaluate((area) => area.style.getPropertyValue("--ab-refresh-progress")));
  expect(progress).toBeGreaterThan(0);
  expect(progress).toBeLessThan(1);
  await page.evaluate(() => {
    const row = document.getElementById("row")!;
    const touch = new Touch({ identifier: 1, target: row, clientX: 100, clientY: 70 });
    row.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [touch], bubbles: true }));
  });
  await expect(r).not.toHaveAttribute("data-abgin-refresh");
  await expect.poll(() => moved(page)).toBe(0);
  expect(await refreshes(page)).toBe(0);
  expect(await r.getAttribute("aria-busy")).toBeNull();
  expect(errors).toEqual([]);
});

test("a second finger doesn't take the pull from the first", async ({ page }) => {
  await open(page, SHEETS, AREA);
  await fingers(page);
  await mount(page);
  await pull(page, [20, 40, 60], { lift: false });
  await page.evaluate(() => {
    const row = document.getElementById("row")!;
    const first = new Touch({ identifier: 1, target: row, clientX: 100, clientY: 60 });
    const second = new Touch({ identifier: 2, target: row, clientX: 200, clientY: 300 });
    row.dispatchEvent(
      new TouchEvent("touchstart", { touches: [first, second], changedTouches: [second], bubbles: true }),
    );
  });
  await pull(page, [60, 70], { held: true, lift: false });
  const r = page.locator("#r");
  await expect(r).toHaveAttribute("data-abgin-refresh", "pulling");
  expect(await refreshes(page)).toBe(0);
  await page.evaluate(() => {
    const row = document.getElementById("row")!;
    const touch = new Touch({ identifier: 1, target: row, clientX: 100, clientY: 70 });
    row.dispatchEvent(new TouchEvent("touchend", { touches: [], changedTouches: [touch], bubbles: true }));
  });
  await expect(r).not.toHaveAttribute("data-abgin-refresh");
  await expect.poll(() => moved(page)).toBe(0);
});

test("a pull far enough starts the update with the finger still down, once", async ({ page }) => {
  await open(page, SHEETS, AREA);
  await fingers(page);
  await mount(page);
  await pull(page, [20, 60, 120, 180, 240], { lift: false });
  await expect(page.locator("#r")).toHaveAttribute("aria-busy", "true");
  expect(await refreshes(page)).toBe(1);
  await pull(page, [240, 260], { held: true });
  expect(await refreshes(page)).toBe(1);
  // Let go, the content settles with room for the spinner.
  await expect.poll(() => moved(page)).toBe(56);
  // Another pull while it updates does nothing.
  await pull(page, [20, 120, 240]);
  expect(await refreshes(page)).toBe(1);
});

test("waitUntil keeps the spinner turning until the work is done", async ({ page }) => {
  await open(page, SHEETS, AREA);
  await fingers(page);
  await mount(page);
  await page.evaluate(() => {
    const area = document.getElementById("r")!;
    area.addEventListener("abgin:refresh", (event) => {
      (event as CustomEvent<{ waitUntil(work: Promise<unknown>): void }>).detail.waitUntil(
        new Promise((resolve) => setTimeout(resolve, 300)),
      );
    });
  });
  const started = Date.now();
  await pull(page, [20, 100, 200, 260]);
  await expect(page.locator("#r")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#r")).toHaveAttribute("aria-busy", "false", { timeout: 3000 });
  // It turns for at least 600 ms, so a quick update doesn't flash.
  expect(Date.now() - started).toBeGreaterThanOrEqual(550);
  await expect.poll(() => moved(page)).toBe(0);
});

test("a Refresh button starts the same update with startRefresh", async ({ page }) => {
  await open(page, SHEETS, `<button id="check">Check now</button>${AREA}`);
  await mount(page);
  await page.evaluate(async () => {
    const { startRefresh } = await import("@abgin/ui/refresh");
    document.getElementById("check")!.addEventListener("click", () => {
      startRefresh(document.getElementById("r")!);
    });
  });
  await page.locator("#check").click();
  await expect(page.locator("#r")).toHaveAttribute("aria-busy", "true");
  await page.locator("#check").click();
  expect(await refreshes(page)).toBe(1);
  // Without waitUntil, the page says when it is done.
  await page.locator("#r").evaluate((area) => {
    area.setAttribute("aria-busy", "false");
  });
  await expect.poll(() => moved(page)).toBe(0);
});

test("only a pull down from the very top counts", async ({ page }) => {
  await open(page, SHEETS, AREA);
  await fingers(page);
  await mount(page);
  // Up, as when scrolling the list.
  await pull(page, [200, 150, 100]);
  // Mostly sideways.
  await pull(page, [100, 110, 120, 130], { dx: 200 });
  expect(await page.locator("#r").getAttribute("data-abgin-refresh")).toBeNull();
  // Scrolled down a little: the finger scrolls back up instead.
  await page.evaluate(() => {
    window.scrollTo(0, 40);
  });
  await pull(page, [20, 100, 200, 260]);
  expect(await refreshes(page)).toBe(0);
  expect(await moved(page)).toBe(0);
});

test("reduced motion moves the content without a spring, and the spinner fades instead of turning", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, AREA);
  await page.locator("#r").evaluate((area) => {
    area.setAttribute("aria-busy", "true");
  });
  expect(await moved(page)).toBe(56);
  expect(await page.locator("#spinner").evaluate((el) => getComputedStyle(el, "::before").rotate)).toMatch(
    /^(none|0deg)$/,
  );
});

test("unmounting leaves the area as it was", async ({ page }) => {
  await open(page, SHEETS, AREA);
  await fingers(page);
  await mount(page);
  await pull(page, [20, 40, 60], { lift: false });
  await page.evaluate(async () => {
    const { refresh } = await import("@abgin/ui/refresh");
    refresh.unmount(document.getElementById("r")!);
  });
  await expect(page.locator("#r")).not.toHaveAttribute("data-abgin-refresh");
  expect(await page.locator("#r").getAttribute("style")).toBeFalsy();
});

test("the Trips example checks for new trips", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/tests/browser/.generated/screens.html");
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.locator("#refresh")).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("status").filter({ hasText: "Updated just now" })).toBeVisible({ timeout: 5000 });
  await expect(page.locator("#refresh")).toHaveAttribute("aria-busy", "false");
  expect(errors).toEqual([]);
});

test("forced colors draw the spinner in the text color", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright emulates forced colors in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, AREA);
  expect(await page.locator("#spinner").evaluate((el) => getComputedStyle(el, "::before").forcedColorAdjust)).toBe(
    "none",
  );
});

for (const appearance of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`pull to refresh meets automated accessibility checks (${appearance}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([appearance, theme]) => {
          Object.assign(document.documentElement.dataset, { appearance, theme });
        },
        [appearance, theme] as const,
      );
      await page.evaluate(
        (html) => {
          document.body.innerHTML = `<main>${html}</main>`;
        },
        AREA.replace('class="refresh" id="r"', 'class="refresh" id="r" aria-busy="true"'),
      );
      const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
      expect(results.violations).toEqual([]);
    });
