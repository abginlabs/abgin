// Handwriting (docs/components/handwriting.md): the words write themselves and stay text, new words are written too, and a
// script the hand doesn't know keeps its font.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

// Slow enough to be seen at work, also on a busy machine.
const line = (words: string) => `<p class="handwriting" id="line" style="--ab-handwriting-speed: 3">${words}</p>`;
const start = async (page: Page, words: string) => {
  await open(page, [CSS.all, "/packages/css/dist/components/handwriting.css"], line(words));
  await page.evaluate(async () => {
    const { handwriting } = await import("@abgin/ui/handwriting");
    handwriting.mount(document.getElementById("line")!);
  });
};
/** How many strokes there are, and if all of them are on the paper. */
const ink = (page: Page) =>
  page.locator("#line").evaluate((element) => {
    const strokes = Array.from(element.shadowRoot?.querySelectorAll("path") ?? []);
    return { strokes: strokes.length, done: strokes.every((path) => path.getAnimations().length === 0) };
  });

test("words write themselves, stay text, and new ones are written too", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page, "Olá Zoë");
  const first = await ink(page);
  expect(first.strokes).toBeGreaterThan(5);
  // It begins once the browser has seen that the line is on the screen.
  await expect.poll(async () => (await ink(page)).done).toBe(false);
  // Printed in the middle of it, all the words are on the paper.
  const hidden = await page.locator("#line").evaluate((element) => {
    dispatchEvent(new Event("beforeprint"));
    const strokes = Array.from(element.shadowRoot!.querySelectorAll("path"));
    return strokes.filter((path) => getComputedStyle(path).visibility === "hidden").length;
  });
  expect(hidden).toBe(0);
  await expect(page.locator("#line")).toHaveText("Olá Zoë");
  await expect(page.getByText("Olá Zoë")).toHaveCount(1);
  await expect.poll(async () => (await ink(page)).done, { timeout: 15_000 }).toBe(true);
  await page.evaluate(async () => {
    const { writeAgain } = await import("@abgin/ui/handwriting");
    document.getElementById("line")!.textContent = "Hi";
    await writeAgain(document.getElementById("line")!);
  });
  const next = await ink(page);
  expect(next.strokes).toBeLessThan(first.strokes);
  expect(errors).toEqual([]);
});

test("with less motion it is there at once, and another script keeps its font", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page, "Good morning");
  const all = await ink(page);
  expect(all.strokes).toBeGreaterThan(5);
  expect(all.done).toBe(true);
  await page.evaluate(() => {
    document.getElementById("line")!.textContent = "東京";
  });
  await expect.poll(async () => (await ink(page)).strokes).toBe(0);
  await expect(page.locator("#line")).toBeVisible();
});
