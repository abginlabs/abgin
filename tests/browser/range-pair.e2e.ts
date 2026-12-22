// Range pair (docs/components/range.md#from-and-to): two `<input class="range">` in a `<div class="range-pair">`, a
// lowest and a highest value on one track. Each stays an ordinary range, with its own keys and its own value in the form.
// @abgin/ui/range-pair fills the band between them, stops a handle at the other, moves the nearer handle where the track
// is pressed, and writes the values over the handles in the digits of the page.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const PAIR = (lang = "en-US", dir = "ltr", low = 80, high = 320): string => `
  <form id="f" lang="${lang}" dir="${dir}" style="padding: 2rem; inline-size: 24rem">
    <p id="price">Price</p>
    <div class="range-pair" id="p" role="group" aria-labelledby="price" data-label="{value} €">
      <input class="range" type="range" id="lo" name="from" min="0" max="500" step="10" value="${String(low)}" aria-label="Lowest price" />
      <input class="range" type="range" id="hi" name="to" min="0" max="500" step="10" value="${String(high)}" aria-label="Highest price" />
    </div>
  </form>`;

const start = async (page: Page, body: string): Promise<string[]> => {
  const errors = pageErrors(page);
  await open(page, [CSS.all], body);
  await page.evaluate(async () => {
    const { rangePair } = await import("@abgin/ui/range-pair");
    rangePair.mount(document.getElementById("p")!);
  });
  return errors;
};
const values = (page: Page): Promise<string[]> =>
  page.evaluate(() => ["lo", "hi"].map((id) => (document.getElementById(id) as HTMLInputElement).value));
const bubbles = (page: Page): Promise<string[]> => page.locator(".range-bubble").allTextContents();
/** Presses the track at a share of its length, from the start of the line. */
const press = async (page: Page, share: number): Promise<void> => {
  const box = await page.locator("#lo").boundingBox();
  if (!box) throw new Error("not drawn");
  const room = box.height / 2;
  await page.mouse.click(box.x + room + share * (box.width - room * 2), box.y + box.height / 2);
};

test("each handle has its own keys, and stops at the other one", async ({ page }) => {
  const errors = await start(page, PAIR());
  await page.locator("#lo").focus();
  await page.keyboard.press("ArrowRight");
  await page.locator("#hi").focus();
  await page.keyboard.press("ArrowLeft");
  expect(await values(page)).toEqual(["90", "310"]);
  // End would take the lowest past the highest: it stops there.
  await page.locator("#lo").focus();
  await page.keyboard.press("End");
  expect(await values(page)).toEqual(["310", "310"]);
  await page.locator("#hi").focus();
  await page.keyboard.press("Home");
  expect(await values(page)).toEqual(["310", "310"]);
  expect(errors).toEqual([]);
});

test("the band runs between the handles, and a press on the track moves the nearer handle", async ({ page }) => {
  await start(page, PAIR());
  const band = (): Promise<string[]> =>
    page
      .locator("#p")
      .evaluate((el) => [el.style.getPropertyValue("--ab-range-low"), el.style.getPropertyValue("--ab-range-high")]);
  expect(await band()).toEqual(["0.16", "0.64"]);
  await press(page, 0.9);
  const [low, high] = (await values(page)).map(Number);
  expect(low).toBe(80);
  expect(high).toBeGreaterThan(400);
  await expect(page.locator("#hi")).toBeFocused();
  await press(page, 0.02);
  expect(Number((await values(page))[0])).toBeLessThan(40);
  await expect(page.locator("#lo")).toBeFocused();
});

test("right to left the track starts on the right, and the values take the digits of the page", async ({ page }) => {
  await start(page, PAIR("fa", "rtl"));
  expect(await bubbles(page)).toEqual(["۸۰ €", "۳۲۰ €"]);
  await expect(page.locator("#lo")).toHaveAttribute("aria-valuetext", "۸۰ €");
  // Near the right edge is near the start: the lowest handle moves.
  await press(page, 0.95);
  const [low, high] = (await values(page)).map(Number);
  expect(low).toBeLessThan(80);
  expect(high).toBe(320);
});

test("two values close together share one label, and the form gets both", async ({ page }) => {
  await start(page, PAIR("en-US", "ltr", 200, 240));
  await expect(page.locator("#p")).toHaveAttribute("data-abgin-range-pair", /near/);
  expect((await bubbles(page))[0]).toBe("200 € – 240 €");
  await expect(page.locator(".range-bubble").first()).toHaveAttribute("aria-hidden", "true");
  const sent = await page.evaluate(() => [...new FormData(document.getElementById("f") as HTMLFormElement)]);
  expect(sent).toEqual([
    ["from", "200"],
    ["to", "240"],
  ]);
});

test("unmounting gives the ranges back as they were", async ({ page }) => {
  await start(page, PAIR());
  await page.evaluate(async () => {
    const { rangePair } = await import("@abgin/ui/range-pair");
    rangePair.unmount(document.getElementById("p")!);
  });
  await expect(page.locator(".range-bubble")).toHaveCount(0);
  await expect(page.locator("#lo")).not.toHaveAttribute("aria-valuetext", /./);
  await expect(page.locator("#p")).not.toHaveAttribute("data-abgin-range-pair", /.*/);
});

test("no axe violations", async ({ page }) => {
  await start(page, PAIR());
  const result = await new AxeBuilder({ page })
    .include("#f")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});
