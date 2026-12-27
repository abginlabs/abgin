// Tour (docs/components/tour.md): where the light is, how people move through it, and what it does when a part is missing.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/tour.css"];
const BODY = `
  <button type="button" class="btn" id="start" data-tour-start="t">Start</button>
  <input class="input" id="one" style="display: block; margin: 40px 0 0 60px; inline-size: 200px">
  <button type="button" class="btn btn-circle" id="two" style="margin: 60px 0 0 300px">+</button>
  <div class="card" id="four" style="margin: 1500px 20px 0; block-size: 160px">Far down</div>
  <div class="tour" popover="manual" id="t">
    <div data-tour-for="#one"><h3>First</h3><p>One</p></div>
    <div data-tour-for="#two" data-tour-next="click"><h3>Second</h3><p>Two</p></div>
    <div data-tour-for="#never" data-tour-wait="100"><h3>Third</h3><p>Three</p></div>
    <div data-tour-for="#four"><h3>Fourth</h3><p>Four</p></div>
  </div>`;

async function show(page: Page, look = ""): Promise<void> {
  await open(page, SHEETS, BODY);
  await page.evaluate(async (look) => {
    const { tour } = await import("@abgin/ui/tour");
    const card = document.querySelector<HTMLElement>("#t") as HTMLElement;
    card.className = `tour ${look}`;
    const told: unknown[] = [];
    Object.assign(window, { told });
    document.addEventListener("abgin:tour", (event) => told.push((event as CustomEvent<unknown>).detail));
    tour.mount(card);
  }, look);
  await page.locator("#start").click();
}
/** How far the ring is from its part, with the 8 px of air between them. */
const off = (page: Page, part: string): Promise<number> =>
  page.evaluate((part) => {
    const [a, b] = [".tour-ring", part].map((s) => (document.querySelector(s) as Element).getBoundingClientRect());
    return a && b ? Math.max(...(["left", "top"] as const).map((side) => Math.abs(b[side] - 8 - a[side]))) : 999;
  }, part);
const at = (page: Page, part: string) => expect.poll(() => off(page, part), { timeout: 8000 }).toBeLessThan(1.5);

test("the light goes from part to part, waits for a press, skips what is missing, and gives the focus back", async ({
  page,
}) => {
  const errors = pageErrors(page);
  await show(page);
  const card = page.locator("#t");
  await expect(card).toHaveAccessibleName("First");
  await at(page, "#one");
  await expect(page.locator(".tour-count:not([aria-hidden])")).toHaveText("1 of 4");
  const next = page.getByRole("button", { name: "Next" });
  await expect(next).toBeFocused();
  // The part is only shown: a press does not reach it.
  expect(await page.evaluate(() => document.elementFromPoint(100, 100)?.closest(".tour-light") !== null)).toBe(true);

  await page.keyboard.press("ArrowRight");
  await expect(card).toHaveAccessibleName("Second");
  await at(page, "#two");
  // It stays on a part that moves.
  await page.locator("#two").evaluate((el) => (el.style.marginInlineStart = "420px"));
  await at(page, "#two");
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    seen.add(
      await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        return el.id || el.dataset["tourGo"] || "";
      }),
    );
  }
  expect([...seen].sort(), "the buttons and the part").toEqual(["back", "end", "next", "two"]);

  await page.locator("#two").click();
  await expect(card).toHaveAccessibleName("Fourth");
  await at(page, "#four");
  await page.keyboard.press("ArrowLeft");
  await expect(card).toHaveAccessibleName("Second");
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(page.locator("#start")).toBeFocused();
  await expect(page.locator(".tour-light")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { told: unknown[] }).told.at(-1))).toEqual({
    step: 2,
    total: 4,
    open: false,
    done: false,
  });
  expect(errors).toEqual([]);
});

test("every light ends on its part, also when people press on while it flies, and with less motion", async ({
  page,
}) => {
  for (const look of ["tour-liquid tour-blur", "tour-iris tour-dots", "tour-comet tour-line", "tour-fade"]) {
    await show(page, look);
    await expect(page.locator("#t")).toHaveAccessibleName("First");
    for (const key of ["ArrowRight", "ArrowLeft", "ArrowRight"]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(90);
    }
    await expect(page.locator("#t"), look).toHaveAccessibleName("Second");
    await at(page, "#two");
    await expect(page.locator("#t")).toHaveCSS("opacity", "1");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show(page);
  await at(page, "#one");
  await page.keyboard.press("ArrowRight");
  await at(page, "#two");
});

test("on a phone the card stands at the edge and leaves the part free", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await show(page);
  for (const [i, part] of ["#one", "#two", "#four"].entries()) {
    if (i) await page.keyboard.press("ArrowRight");
    await at(page, part);
    const gap = await page.evaluate(() => {
      const [card, ring] = ["#t", ".tour-ring"].map((s) =>
        (document.querySelector(s) as Element).getBoundingClientRect(),
      );
      return card && ring ? Math.max(card.top - ring.bottom, ring.top - card.bottom) : -1;
    });
    expect(gap, part).toBeGreaterThanOrEqual(10);
  }
});
