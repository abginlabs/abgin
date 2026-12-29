// Beads on a string (docs/components/beads.md): they hang in the same places with and without the script, go with a pull
// and come back, come off when they are loose, and hang still with reduced motion.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const bead = (id: string) =>
  `<li id="${id}"><button type="button" class="btn btn-circle" aria-label="${id}">x</button><span class="beads-label">${id}</span></li>`;
const hang = (page: Page, more = "") =>
  open(
    page,
    [CSS.all, "/packages/css/dist/components/beads.css"],
    `<ul class="beads" id="list" style="margin-inline-start: 300px"${more}>${["one", "two", "three"].map(bead).join("")}</ul>`,
  );
const start = (page: Page) =>
  page.evaluate(async () => {
    const { beads } = await import("@abgin/ui/beads");
    beads.mount(document.getElementById("list")!);
  });
const places = (page: Page) =>
  page.locator("#list button").evaluateAll((all) =>
    all.map((el) => {
      const { x, y } = el.getBoundingClientRect();
      return [Math.round(x), Math.round(y)];
    }),
  );
async function pull(page: Page, id: string, dx: number): Promise<void> {
  const box = (await page.locator(`#${id} button`).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 20 + dx, box.y + 30, { steps: 5 });
}

test("a pulled bead takes the string along and comes back to its place", async ({ page }) => {
  const errors = pageErrors(page);
  await hang(page);
  const before = await places(page);
  await start(page);
  await pull(page, "two", 180);
  await expect.poll(async () => (await places(page))[2]![0]! - before[2]![0]!).toBeGreaterThan(30);
  await page.evaluate(() => {
    document.addEventListener("click", () => Object.assign(window, { pressed: true }));
  });
  await page.mouse.up();
  await page.mouse.move(5, 5);
  // It wasn't loose, and the end of a pull is no press.
  await expect(page.locator("#list > li")).toHaveCount(3);
  expect(await page.evaluate(() => "pressed" in window)).toBe(false);
  await expect
    .poll(
      async () =>
        (await places(page)).every(([x, y], i) => Math.abs(x! - before[i]![0]!) + Math.abs(y! - before[i]![1]!) <= 2),
      {
        timeout: 15_000,
      },
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test("a loose bead comes off, unless the app keeps it, also with less motion and with Delete", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hang(page, " data-beads-loose");
  const before = await places(page);
  await start(page);
  expect(await places(page)).toEqual(before);
  await page.evaluate(() => {
    document.addEventListener("abgin:bead", (event) => {
      if ((event as CustomEvent<{ item: HTMLElement }>).detail.item.id === "one") event.preventDefault();
    });
  });
  await pull(page, "one", 200);
  await expect(page.locator("#one")).toHaveAttribute("data-beads-off", "");
  await page.mouse.up();
  expect(await places(page)).toEqual(before);
  await pull(page, "two", 200);
  await page.mouse.up();
  await expect(page.locator("#list > li")).toHaveCount(2);
  await page.locator("#three button").focus();
  await page.keyboard.press("Delete");
  await expect(page.locator("#list > li")).toHaveCount(1);
  await expect(page.locator("#one button")).toBeFocused();
});
