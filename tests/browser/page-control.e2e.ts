// Page control (docs/components/page-control.md): a row of dots, one link for each page of a row that scrolls sideways.
// Without a script a dot scrolls the row to its page. @abgin/ui/page-control lights the dot of the page on show as the
// row scrolls, glides to a page without changing the address, and makes the dots one Tab stop with the arrow keys.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/page-control.css"];

const markup = (count = 5, dir = "ltr", attributes = ""): string => {
  const pages = Array.from(
    { length: count },
    (_, i) =>
      `<div id="p${String(i + 1)}" role="group" aria-label="${String(i + 1)} of ${String(count)}" style="flex: 0 0 100%; scroll-snap-align: center; block-size: 6rem">Page ${String(i + 1)}</div>`,
  ).join("");
  const dots = Array.from(
    { length: count },
    (_, i) =>
      `<a class="page-control-dot" href="#p${String(i + 1)}" aria-label="Page ${String(i + 1)} of ${String(count)}"${i === 0 ? ' aria-current="true"' : ""}></a>`,
  ).join("");
  return `<div dir="${dir}" style="inline-size: 320px; padding: 16px">
    <div id="row" style="display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none">${pages}</div>
    <nav class="page-control" id="dots" aria-label="Screenshots" ${attributes}>${dots}</nav></div>`;
};
const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { pageControl } = await import("@abgin/ui/page-control");
    pageControl.mount(document.getElementById("dots")!);
  });
const lit = (page: Page): Promise<string[]> =>
  page.locator("#dots [aria-current='true']").evaluateAll((dots) => dots.map((dot) => dot.getAttribute("href") ?? ""));
/** The page that fills the row. */
const onShow = (page: Page): Promise<number> =>
  page.locator("#row").evaluate((row) => Math.round(Math.abs(row.scrollLeft) / row.clientWidth) + 1);

test.describe("without a script", () => {
  test("the dot of the page on show is bright, every dot is easy to hit, and a dot scrolls to its page", async ({
    page,
  }) => {
    await open(page, SHEETS, markup());
    const look = await page.locator("#dots a").evaluateAll((dots) =>
      dots.map((dot) => ({
        opacity: getComputedStyle(dot, "::before").opacity,
        height: dot.getBoundingClientRect().height,
        width: dot.getBoundingClientRect().width,
      })),
    );
    expect(look[0]?.opacity).toBe("1");
    expect(look[1]?.opacity).toBe("0.3");
    // A target at least 24 px tall and 16 px wide, though the dot itself is 8 px.
    for (const dot of look) {
      expect(dot.height).toBeGreaterThanOrEqual(24);
      expect(dot.width).toBeGreaterThanOrEqual(16);
    }
    await page.locator("#dots a").nth(2).click();
    await expect.poll(() => onShow(page)).toBe(3);
  });
});

test.describe("with @abgin/ui/page-control", () => {
  test("scrolling the row lights the dot of the page on show", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, SHEETS, markup());
    await mount(page);
    await expect(page.locator("#dots")).toHaveAttribute("data-abgin-page-control", "");
    expect(await lit(page)).toEqual(["#p1"]);
    await page.locator("#row").evaluate((row) => {
      row.scrollTo({ left: row.clientWidth * 3, behavior: "instant" });
    });
    await expect.poll(() => lit(page)).toEqual(["#p4"]);
    // Only the lit dot is a Tab stop.
    expect(await page.locator("#dots a[tabindex='0']").getAttribute("href")).toBe("#p4");
    await expect(page.locator("#dots a[tabindex='-1']")).toHaveCount(4);
    expect(errors).toEqual([]);
  });

  test("a dot glides to its page, lights at once, and leaves the address alone", async ({ page }) => {
    await open(page, SHEETS, markup());
    await mount(page);
    const url = page.url();
    await page.locator("#dots a").nth(3).click();
    // The dot lights before the row arrives, and no page it passes lights on the way.
    const seen = await page.evaluate(
      () =>
        new Promise<string[]>((done) => {
          const out = new Set<string>();
          const start = performance.now();
          const look = (): void => {
            for (const dot of document.querySelectorAll("#dots [aria-current='true']"))
              out.add(dot.getAttribute("href") ?? "");
            if (performance.now() - start < 600) requestAnimationFrame(look);
            else done([...out]);
          };
          look();
        }),
    );
    expect(seen).toEqual(["#p4"]);
    await expect.poll(() => onShow(page)).toBe(4);
    expect(page.url()).toBe(url);
  });

  test("the arrow keys, Home, and End go from page to page, and right to left the arrows turn around", async ({
    page,
  }) => {
    await open(page, SHEETS, markup());
    await mount(page);
    await page.locator("#dots a[tabindex='0']").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#dots a[href='#p2']")).toBeFocused();
    await expect.poll(() => onShow(page)).toBe(2);
    await page.keyboard.press("End");
    await expect(page.locator("#dots a[href='#p5']")).toBeFocused();
    await expect.poll(() => onShow(page)).toBe(5);
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#dots a[href='#p5']")).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.locator("#dots a[href='#p1']")).toBeFocused();
    await expect.poll(() => onShow(page)).toBe(1);
    // Tab leaves the dots in one step.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest("#dots") ?? null)).toBeNull();

    await open(page, SHEETS, markup(5, "rtl"));
    await mount(page);
    await page.locator("#dots a[tabindex='0']").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#dots a[href='#p2']")).toBeFocused();
    await expect.poll(() => onShow(page)).toBe(2);
  });

  test("with more dots than fit, the lit one stays in view and the dots shrink toward the ends", async ({ page }) => {
    await open(page, SHEETS, markup(20));
    await mount(page);
    // Nine dots show, the most a page control shows on iOS.
    const box = await page.locator("#dots").evaluate((nav) => ({ width: nav.clientWidth, scroll: nav.scrollWidth }));
    expect(box.width).toBeLessThan(box.scroll);
    expect(Math.round(box.width / 16)).toBe(9);
    await page.locator("#row").evaluate((row) => {
      row.scrollTo({ left: row.clientWidth * 14, behavior: "instant" });
    });
    await expect.poll(() => lit(page)).toEqual(["#p15"]);
    // The lit dot comes to the middle of the row of dots.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const nav = document.getElementById("dots")!.getBoundingClientRect();
          const dot = document.querySelector("#dots [aria-current='true']")!.getBoundingClientRect();
          return Math.round(Math.abs(dot.left + dot.width / 2 - (nav.left + nav.width / 2)));
        }),
      )
      .toBeLessThanOrEqual(1);
    const linked = await page.evaluate(() => window.CSS.supports("animation-timeline: view()"));
    if (linked) {
      const sizes = await page.evaluate(() => {
        const nav = document.getElementById("dots")!.getBoundingClientRect();
        return [...document.querySelectorAll("#dots a")]
          .filter((dot) => {
            const own = dot.getBoundingClientRect();
            return own.left >= nav.left - 1 && own.right <= nav.right + 1;
          })
          .map((dot) => new DOMMatrix(getComputedStyle(dot, "::before").transform).a);
      });
      expect(sizes.at(0)).toBeLessThan(0.8);
      expect(sizes.at(4)).toBeCloseTo(1, 2);
    }
  });

  test("with a few dots nothing shrinks; with reduced motion a dot jumps; unmounting puts things back", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, SHEETS, markup(3));
    await mount(page);
    const scales = await page
      .locator("#dots a")
      .evaluateAll((dots) => dots.map((dot) => new DOMMatrix(getComputedStyle(dot, "::before").transform).a));
    expect(scales).toEqual([1, 1, 1]);
    await page.locator("#dots a").nth(2).click();
    expect(await onShow(page)).toBe(3);
    await page.evaluate(async () => {
      const { pageControl } = await import("@abgin/ui/page-control");
      pageControl.unmount(document.getElementById("dots")!);
    });
    await expect(page.locator("#dots")).not.toHaveAttribute("data-abgin-page-control");
    await expect(page.locator("#dots a[tabindex]")).toHaveCount(0);
    expect(await lit(page)).toEqual(["#p1"]);
  });
});
