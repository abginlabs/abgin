// Sortable (docs/components/sortable.md): where an item lands, by hand and by keys, from list to list, and with an app
// that draws the new order itself.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/list.css", "/packages/css/dist/components/sortable.css"];
const row = (id: string): string =>
  `<li class="list-row" data-sort-id="${id}"><button type="button" class="sortable-handle"></button><span class="list-title">${id}</span></li>`;
const list = (id: string, items: string, more = ""): string =>
  `<ul class="list sortable" id="${id}" aria-label="${id}" ${more} style="inline-size: 260px; min-block-size: 80px">${items.split("").map(row).join("")}</ul>`;

async function show(page: Page, body: string): Promise<void> {
  await open(page, SHEETS, `<div style="display: flex; gap: 40px; padding: 30px">${body}</div>`);
  await page.evaluate(async () => {
    const { sortable } = await import("@abgin/ui/sortable");
    const told: unknown[] = [];
    Object.assign(window, { told });
    document.addEventListener("abgin:sort", (event) => {
      const { id, from, to, oldIndex, index } = (event as CustomEvent).detail as Record<string, HTMLElement>;
      told.push([id, from?.id, oldIndex, to?.id, index]);
    });
    for (const each of document.querySelectorAll<HTMLElement>(".sortable")) sortable.mount(each);
  });
}
const order = async (page: Page, id: string): Promise<string> =>
  (await page.locator(`#${id} > li .list-title`).allTextContents()).join("");
const handle = (page: Page, id: string) => page.locator(`[data-sort-id="${id}"] .sortable-handle`).first();
const told = (page: Page): Promise<unknown> => page.evaluate(() => (window as unknown as { told: unknown }).told);

/** Drags the handle of one item to the place of another. */
async function drag(page: Page, from: string, to: string): Promise<void> {
  const [a, b] = [await handle(page, from).boundingBox(), await handle(page, to).boundingBox()];
  if (!a || !b) throw new Error("Nothing to drag.");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await expect(page.locator(".sortable-lift")).toBeVisible();
  // The page itself has not changed yet.
  await page.mouse.up();
}
const landed = (page: Page) => expect(page.locator(".sortable-layer, [data-sort-lifted]")).toHaveCount(0);

test("a drag and the keys put an item in its place, and Escape puts it back", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page, list("one", "abcd"));
  await expect(handle(page, "a")).toHaveAccessibleName("Move a");
  await drag(page, "a", "c");
  await landed(page);
  expect(await order(page, "one")).toBe("bcad");

  await handle(page, "d").focus();
  await page.keyboard.press("Space");
  await expect(page.locator("[aria-live=assertive]")).toContainText("d picked up, 4 of 4");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  expect(await order(page, "one"), "the page waits for the end").toBe("bcad");
  await page.keyboard.press("Space");
  await landed(page);
  expect(await order(page, "one")).toBe("bdca");
  await expect(handle(page, "d")).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await landed(page);
  expect(await order(page, "one")).toBe("bdca");
  expect(await told(page)).toEqual([
    ["a", "one", 0, "one", 2],
    ["d", "one", 3, "one", 1],
  ]);
  expect(await page.locator("#one > li[style]").count(), "nothing is left on the items").toBe(0);
  expect(errors).toEqual([]);
});

test("an item goes to another list of its group, but not to a full one", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show(
    page,
    list("one", "ab", 'data-sort-group="g"') +
      list("two", "cd", 'data-sort-group="g" data-sort-limit="3"') +
      list("three", "e", 'wire:sort="move"'),
  );
  await drag(page, "a", "c");
  await landed(page);
  expect([await order(page, "one"), await order(page, "two")]).toEqual(["b", "acd"]);
  await handle(page, "b").focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("[aria-live=assertive]").filter({ hasText: "two is full" })).toHaveCount(1);
  await page.keyboard.press("Space");
  await landed(page);
  expect([await order(page, "one"), await order(page, "two")]).toEqual(["b", "acd"]);
  // Livewire sorts this one itself.
  await expect(page.locator("#three")).not.toHaveAttribute("data-abgin-sortable");
});

test("an app that cancels the event draws the new order itself, and without one the item goes back", async ({
  page,
}) => {
  await show(page, list("one", "abc"));
  await page.evaluate(() => {
    const one = document.querySelector("#one") as HTMLElement;
    one.addEventListener("abgin:sort", (event) => {
      event.preventDefault();
      if (one.dataset["refuse"]) return;
      // As React does: later, and with elements of its own.
      setTimeout(() => {
        const items = [...one.children].map((item) => item.cloneNode(true));
        const { oldIndex, index } = (event as CustomEvent<{ oldIndex: number; index: number }>).detail;
        items.splice(index, 0, ...items.splice(oldIndex, 1));
        one.replaceChildren(...items);
      }, 80);
    });
  });
  await drag(page, "c", "a");
  await landed(page);
  expect(await order(page, "one")).toBe("cab");
  await page.locator("#one").evaluate((el) => (el.dataset["refuse"] = "yes"));
  await drag(page, "c", "b");
  await landed(page);
  expect(await order(page, "one")).toBe("cab");
});
