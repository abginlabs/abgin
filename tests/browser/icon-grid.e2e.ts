// Icon grid (docs/components/icon-grid.md): an icon moves by hand and by keys, makes folders and leaves them, stands in a
// cell of a desktop, and an app that draws its own grid does so.

import type { IconGridDetail } from "@abgin/ui/icon-grid";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [
  CSS.all,
  ...["app-icon", "icon-grid", "indicator"].map((name) => `/packages/css/dist/components/${name}.css`),
];
const icon = (id: string, more = "", style = ""): string =>
  `<li data-icon-id="${id}" style="${style}"><button type="button" class="app-icon ${more}"><span class="app-icon-face">${more.includes("folder") ? '<span class="app-icon-flap"></span>' : id}</span><span class="app-icon-label">${id}</span></button>${more ? "" : `<button type="button" class="btn btn-circle icon-grid-remove" aria-label="Remove ${id}"></button>`}</li>`;

async function show(page: Page, body: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, `<div style="inline-size: 420px; padding: 30px">${body}</div>`);
  await page.evaluate(async () => {
    const { iconGrid } = await import("@abgin/ui/icon-grid");
    const told: unknown[] = [];
    Object.assign(window, { told });
    document.addEventListener("abgin:icon-grid", (event) => {
      const { action, ids, from, to, index, cells } = (event as CustomEvent<IconGridDetail>).detail;
      told.push([action, ids.join(""), from.id, to?.id ?? null, index, cells.join(" ")]);
    });
    for (const each of document.querySelectorAll<HTMLElement>("[data-icon-grid]")) iconGrid.mount(each);
  });
}
const order = async (page: Page, id: string): Promise<string> =>
  (await page.locator(`#${id} > li > .app-icon > .app-icon-label`).allTextContents()).join(" ");
const face = (page: Page, id: string) => page.locator(`[data-icon-id="${id}"] > .app-icon > .app-icon-face`);
const told = (page: Page): Promise<unknown> => page.evaluate(() => (window as unknown as { told: unknown }).told);

/** Drags an icon to a part of another one's face, or so many px from it. */
async function drag(page: Page, from: string, to: string, share = 0.5, down = 0): Promise<void> {
  const [a, b] = [await face(page, from).boundingBox(), await face(page, to).boundingBox()];
  if (!a || !b) throw new Error("Nothing to drag.");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * share, b.y + b.height / 2 + down, { steps: 8 });
  await expect(page.locator(".icon-grid-hand")).toBeVisible();
  // The others make room a moment after the hand rests.
  await page.waitForTimeout(300);
  await page.mouse.up();
  await expect(page.locator(".icon-grid-hand, [data-icon-lifted]")).toHaveCount(0);
}

test("an icon moves, makes a folder with another, and comes out of it again", async ({ page }) => {
  const errors = pageErrors(page);
  await show(
    page,
    `<ul class="icon-grid" id="home" data-icon-grid aria-label="Apps">${["a", "b", "c", "d"].map((id) => icon(id)).join("")}</ul>`,
  );
  await drag(page, "a", "c", 1.1);
  expect(await order(page, "home")).toBe("b c a d");
  await drag(page, "d", "b");
  expect(await order(page, "home")).toBe("Folder c a");

  const folder = page.getByRole("button", { name: "Folder", exact: true });
  await expect(folder.locator(".app-icon-mini")).toHaveCount(2);
  await folder.click();
  await expect(page.locator(".app-icon-panel")).toBeVisible();
  await expect(page.locator(".app-icon-panel .app-icon-label")).toHaveText(["b", "d"]);
  await drag(page, "d", "c", 0.5, 330);
  await expect(page.locator(".app-icon-panel")).toBeHidden();
  expect(await order(page, "home")).toBe("Folder c a");
  expect(errors).toEqual([]);
});

test("the keys move an icon, put it into a folder, and Escape puts it back", async ({ page }) => {
  await show(
    page,
    `<ul class="icon-grid" id="home" data-icon-grid aria-label="Apps">${["a", "b", "c"].map((id) => icon(id)).join("")}</ul>`,
  );
  const button = (id: string) => page.locator(`[data-icon-id="${id}"] > .app-icon`);
  await button("a").focus();
  await page.keyboard.press("ArrowRight");
  await expect(button("b")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.locator("[aria-live=assertive]")).toContainText("b picked up");
  await expect(page.locator("#home")).toHaveAttribute("data-arranging", "");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  expect(await order(page, "home")).toBe("a b c");
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  expect(await order(page, "home")).toBe("b a c");
  await expect(button("b")).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("Shift+ArrowRight");
  expect(await order(page, "home")).toBe("Folder c");
  await page.keyboard.press("Escape");
  await expect(page.locator("#home")).not.toHaveAttribute("data-arranging");
  expect(await told(page)).toEqual([
    ["move", "b", "home", "home", 0, ""],
    ["folder", "b", "home", null, 0, ""],
  ]);
});

test("a desktop keeps each icon in its cell, chooses with a press, and files go into a folder", async ({ page }) => {
  const at = (x: number, y: number): string => `--ab-icon-grid-x: ${String(x)}; --ab-icon-grid-y: ${String(y)}`;
  await show(
    page,
    `<div data-grid-group="desk"><div style="block-size: 330px"><ul class="icon-grid icon-grid-columns" id="desk" data-icon-grid="choose" aria-label="Desktop">${icon("trips", "app-icon-folder", at(1, 1))}${icon("one", "app-icon-file", at(2, 1))}${icon("two", "app-icon-file", at(2, 2))}</ul></div>
    <ul class="icon-grid" id="inside" data-icon-grid="choose" aria-label="Trips" style="min-block-size: 90px"></ul></div>`,
  );
  await page.locator('[data-icon-id="trips"] > .app-icon').evaluate((folder) => {
    folder.setAttribute("aria-controls", "inside");
    folder.addEventListener("click", () => {
      folder.setAttribute("aria-expanded", "true");
    });
  });
  await face(page, "trips").click();
  await expect(page.locator('[data-icon-id="trips"] > .app-icon')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-icon-id="trips"] > .app-icon'), "one press only chooses").not.toHaveAttribute(
    "aria-expanded",
  );
  await face(page, "trips").dblclick();
  await expect(page.locator('[data-icon-id="trips"] > .app-icon')).toHaveAttribute("aria-expanded", "true");

  await drag(page, "two", "trips");
  expect(await order(page, "inside")).toBe("two");
  await drag(page, "one", "one", 0.5, 200);
  expect(await told(page)).toEqual([
    ["into", "two", "desk", "inside", 0, ""],
    ["move", "one", "desk", "desk", 1, "2,3"],
  ]);
});

test("an app that cancels the event finds its own order and draws the new one", async ({ page }) => {
  await show(
    page,
    `<ul class="icon-grid" id="home" data-icon-grid="flat" aria-label="Apps">${["a", "b", "c"].map((id) => icon(id)).join("")}</ul>`,
  );
  await page.evaluate(() => {
    const home = document.querySelector("#home");
    home?.addEventListener("abgin:icon-grid", (event) => {
      event.preventDefault();
      const found = [...home.children].map((each) => (each as HTMLElement).dataset["iconId"]).join("");
      (window as unknown as { told: unknown[] }).told.push(found);
    });
  });
  await drag(page, "a", "c", 1.1);
  expect(await order(page, "home"), "nothing is changed without the app").toBe("a b c");
  expect(await told(page)).toEqual(["abc", ["move", "a", "home", "home", 2, ""]]);
});
