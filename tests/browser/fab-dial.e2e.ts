// Speed dial (docs/components/fab.md, "A speed dial"): the floating button opens a fab-dial popover of a few more
// actions in a column above it, lined up on its outer edge, the first one nearest. The browser opens and closes it, also
// with Escape and a tap outside; the actions rise one after another within 320 ms, and the plus turns into a cross. No
// script. The words of the actions stay readable in every style.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { inStyle, STYLES, THEMES, wordContrast } from "./readable.ts";

const FAB = "/packages/css/dist/components/fab.css";
const ACTIONS = ["Photo", "Note", "File", "Link"];
const DIAL = (extra = "", attributes = ""): string => `<main ${attributes}><h1>Notes</h1>
  <button type="button" class="btn btn-primary btn-circle btn-xl fab ${extra}" id="fab" popovertarget="create" aria-label="Create">
    <span class="fab-icon" aria-hidden="true">+</span>
  </button>
  <div class="fab-dial" popover id="create" role="group" aria-label="Create">
    ${ACTIONS.map((a) => `<button type="button" class="btn fab-action"><span>${a}</span></button>`).join("")}
  </div></main>`;

const settle = (page: Page): Promise<void> =>
  page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)).then(() => undefined));
const openDial = async (page: Page): Promise<void> => {
  await page.locator("#fab").click();
  await expect(page.locator("#create")).toBeVisible();
  await page.waitForTimeout(400);
};
const boxes = (page: Page) =>
  page.locator(".fab-action").evaluateAll((actions) =>
    actions.map((a) => {
      const box = a.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, height: box.height };
    }),
  );

test.use({ viewport: { width: 390, height: 700 } });

test.describe("speed dial", () => {
  test("opens a column of actions above the button, on its outer edge, the first one nearest", async ({ page }) => {
    const errors = pageErrors(page);
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    await expect(page.locator("#create")).toBeHidden();
    await openDial(page);
    const fab = (await page.locator("#fab").boundingBox())!;
    const actions = await boxes(page);
    // Above the button, a group's gap apart, and lined up on its right edge.
    expect(actions[0]!.bottom).toBeLessThan(fab.y);
    for (const a of actions) expect(a.right).toBeCloseTo(fab.x + fab.width, 0);
    // The first is nearest the button, the next one above it.
    for (let i = 1; i < actions.length; i++) expect(actions[i]!.bottom).toBeLessThan(actions[i - 1]!.top);
    // Two actions side by side have the same height.
    expect(new Set(actions.map((a) => Math.round(a.height))).size).toBe(1);
    expect(errors).toEqual([]);
  });

  test("Escape and a tap outside close it, and the button gets the focus back", async ({ page, browserName }) => {
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    // Safari doesn't focus a button you click, and gives the focus back only to a button that had it: there it opens
    // from the keyboard.
    if (browserName === "webkit") {
      await page.locator("#fab").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#create")).toBeVisible();
    } else await openDial(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#create")).toBeHidden();
    await expect(page.locator("#fab")).toBeFocused();
    await openDial(page);
    await page.mouse.click(40, 80);
    await expect(page.locator("#create")).toBeHidden();
  });

  test("by keyboard: Enter opens it, and Tab goes from the button into the actions", async ({ page }) => {
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    await page.locator("#fab").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#create")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Photo" })).toBeFocused();
  });

  test("a screen reader hears the button collapsed or expanded, and the actions as a named group", async ({
    page,
    browserName,
  }) => {
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    const button = page.getByRole("button", { name: "Create" });
    // The browser tells collapsed or expanded from popovertarget, which must name the dial.
    expect(await button.evaluate((b) => (b as HTMLButtonElement).popoverTargetElement?.id)).toBe("create");
    /** Expanded, as the browser's accessibility tree has it (Chromium tells it to the test). */
    const expanded = async (): Promise<unknown> => {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
        nodes: {
          name?: { value?: string };
          role?: { value?: string };
          properties?: { name: string; value: { value: unknown } }[];
        }[];
      };
      const node = nodes.find((n) => n.role?.value === "button" && n.name?.value === "Create");
      return node?.properties?.find((p) => p.name === "expanded")?.value.value;
    };
    if (browserName === "chromium") expect(await expanded()).toBe(false);
    await button.click();
    if (browserName === "chromium") expect(await expanded()).toBe(true);
    await expect(page.getByRole("group", { name: "Create" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Create" }).getByRole("button")).toHaveCount(ACTIONS.length);
  });

  test("the plus turns into a cross while it is open, the other way from right to left", async ({ page }) => {
    const turn = async (attributes: string): Promise<number> => {
      await open(page, [CSS.all, FAB], DIAL("", attributes));
      await settle(page);
      await openDial(page);
      return page.locator(".fab-icon").evaluate((icon) => {
        const m = new DOMMatrix(getComputedStyle(icon).transform);
        return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
      });
    };
    expect(await turn("")).toBe(45);
    expect(await turn('dir="rtl"')).toBe(-45);
  });

  test("from right to left, and with fab-start, the dial lines up on the button's outer edge", async ({ page }) => {
    for (const [extra, attributes] of [
      ["", 'dir="rtl"'],
      ["fab-start", ""],
    ] as const) {
      await open(page, [CSS.all, FAB], DIAL(extra, attributes));
      await settle(page);
      await openDial(page);
      const fab = (await page.locator("#fab").boundingBox())!;
      expect(fab.x).toBeCloseTo(20, 0);
      for (const a of await boxes(page)) expect(a.left).toBeCloseTo(fab.x, 0);
    }
  });

  test("the actions come one after another, the nearest first, all within 320 ms", async ({ page }) => {
    await open(page, [CSS.all, FAB], DIAL());
    const timing = await page.locator(".fab-action").evaluateAll((actions) =>
      actions.map((a) => {
        const css = getComputedStyle(a);
        const seconds = (value: string): number[] => value.split(",").map((v) => parseFloat(v) * 1000);
        return { delay: seconds(css.transitionDelay)[0]!, longest: Math.max(...seconds(css.transitionDuration)) };
      }),
    );
    for (let i = 1; i < timing.length; i++) expect(timing[i]!.delay).toBeGreaterThan(timing[i - 1]!.delay);
    const last = timing.at(-1)!;
    expect(last.delay + last.longest).toBeLessThanOrEqual(320);
  });

  test("with reduced motion it opens at once, its icon already turned", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, [CSS.all, FAB], DIAL());
    await settle(page);
    await page.locator("#fab").click();
    const now = await page.evaluate(() => ({
      actions: [...document.querySelectorAll(".fab-action")].map((a) => {
        const css = getComputedStyle(a);
        return [parseFloat(css.transitionDelay), parseFloat(css.transitionDuration), css.opacity];
      }),
      icon: getComputedStyle(document.querySelector(".fab-icon")!).transitionDuration,
    }));
    for (const [delay, duration, opacity] of now.actions) expect([delay, duration, opacity]).toEqual([0, 0, "1"]);
    expect(parseFloat(now.icon)).toBe(0);
  });

  for (const style of STYLES)
    for (const theme of THEMES)
      test(`the words of the actions stay readable, ${style}, ${theme}`, async ({ page }) => {
        await inStyle(page, style, theme, [FAB], DIAL());
        await page.locator("#fab").click();
        await settle(page);
        const contrast = await wordContrast(page, ".fab-action > span");
        for (const [name, ratio] of Object.entries(contrast)) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
      });
});
