// App dock (docs/components/dock.md): one wave under the pointer and the keyboard, smaller icons where there is little
// room, an event that opens an app, and the optional link to the windows of @abgin/move.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";
import { object, WINDOW_SHEETS } from "./move.ts";

const SHEETS = [CSS.all, "/packages/css/dist/components/dock.css"];
const APPS = ["mail", "notes", "photos", "music", "chat", "trash"];
const icon = (app: string): string =>
  `<button type="button" class="btn btn-primary dock-item" value="${app}"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z"/></svg><span class="dock-label">${app}</span></button>`;
const DOCK = `<div class="toolbar dock" id="apps" role="toolbar" aria-label="Apps" style="margin-inline: auto">${APPS.map(icon).join("")}</div>`;

async function show(page: Page, { width = 700, dir = "ltr" } = {}): Promise<void> {
  await open(page, SHEETS, `<div dir="${dir}" style="width: ${String(width)}px; padding-block: 100px">${DOCK}</div>`);
  await mount(page);
}
const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { dock } = await import("@abgin/ui/dock");
    const { toolbar } = await import("@abgin/ui/toolbar");
    const apps = document.getElementById("apps") as HTMLElement;
    toolbar.mount(apps);
    dock.mount(apps);
  });
const item = (page: Page, app: string) => page.locator(`.dock-item[value="${app}"]`);
const widths = (page: Page): Promise<number[]> =>
  page.locator(".dock-item").evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().width)));

for (const dir of ["ltr", "rtl"])
  test(`the icon under the pointer grows the most and stays under it (${dir})`, async ({ page }) => {
    const errors = pageErrors(page);
    await show(page, { dir });
    const bar = await page.locator("#apps").boundingBox();
    const box = await item(page, "notes").boundingBox();
    if (!bar || !box) throw new Error("no dock");
    const [x, y] = [box.x + box.width / 2, box.y + box.height - 8];
    await page.mouse.move(x, y, { steps: 4 });
    await expect.poll(async () => (await widths(page))[1]).toBeGreaterThan(70);
    const [mail = 0, notes = 0, photos = 0, music = 0, , trash = 0] = await widths(page);
    expect(notes).toBeGreaterThan(mail);
    expect(notes).toBeGreaterThan(photos);
    expect(photos).toBeGreaterThan(music);
    expect(trash).toBe(48);
    const after = await item(page, "notes").boundingBox();
    expect(x).toBeGreaterThan(after?.x ?? Infinity);
    expect(x).toBeLessThan((after?.x ?? 0) + (after?.width ?? 0));
    // The bar gets wider and stays as high as it was.
    const wide = await page.locator("#apps").boundingBox();
    expect(wide?.width).toBeGreaterThan(bar.width + 20);
    expect(Math.abs((wide?.height ?? 0) - bar.height)).toBeLessThan(0.6);
    await page.mouse.move(2, 2);
    await expect.poll(() => widths(page)).toEqual([48, 48, 48, 48, 48, 48]);
    expect(errors).toEqual([]);
  });

test("the arrow keys take the wave along, and Enter opens an app that shows it is starting", async ({ page }) => {
  await show(page);
  await page.evaluate(() => {
    document.getElementById("apps")?.addEventListener("abgin:dock", (event) => {
      const { app, running, waitUntil } = (event as CustomEvent).detail as {
        app: string;
        running: boolean;
        waitUntil: (work: Promise<unknown>) => void;
      };
      document.title = `${app} ${String(running)}`;
      waitUntil(new Promise((done) => ((window as unknown as { started: () => void }).started = done as () => void)));
    });
  });
  await page.keyboard.press("Tab");
  // WebKit passes buttons by unless the system says otherwise, so the focus goes there by script.
  if (!(await item(page, "mail").evaluate((el) => el === document.activeElement))) await item(page, "mail").focus();
  await page.keyboard.press("ArrowRight");
  await expect(item(page, "notes")).toBeFocused();
  await expect.poll(async () => (await widths(page))[1]).toBeGreaterThan(70);
  await page.keyboard.press("Enter");
  await expect(item(page, "notes")).toHaveAttribute("aria-busy", "true");
  expect(await page.title()).toBe("notes false");
  await page.evaluate(() => {
    (window as unknown as { started: () => void }).started();
  });
  await expect(item(page, "notes")).not.toHaveAttribute("aria-busy");
});

test("icons get smaller where they don't fit, and nothing grows with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await show(page, { width: 300 });
  const bar = await page.locator("#apps").boundingBox();
  expect(bar?.width).toBeLessThanOrEqual(300);
  const [size = 0] = await widths(page);
  expect(size).toBeLessThan(48);
  expect(size).toBeGreaterThanOrEqual(32);
  await expect(item(page, "mail").locator(".dock-label")).toHaveCSS("opacity", "0");
  await expect(page.getByRole("button", { name: "mail" })).toBeVisible();
  await item(page, "photos").hover();
  await page.waitForTimeout(200);
  expect(new Set(await widths(page))).toEqual(new Set([size]));
});

test("windows of Move use the page's dock: marks, forward, minimize, back, and an icon for a window that has none", async ({
  page,
}) => {
  const win = (name: string, x: number): string => `
    <section class="card move-window" data-move="${name}" data-move-window tabindex="-1"
             style="inline-size: 260px; block-size: 180px; --ab-move-x: ${String(x)}px; --ab-move-y: 20px">
      <header class="move-window-bar" data-move-handle><h2 class="move-window-title">${name}</h2></header>
      <div class="move-window-body">${name}</div></section>`;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(
    page,
    [...WINDOW_SHEETS, "/packages/css/dist/components/dock.css"],
    `<div class="move-area" id="desk" data-move-dock="apps" style="inline-size: 900px; block-size: 600px">
       ${win("mail", 20)}${win("notes", 320)}${win("maps", 600)}${DOCK}</div>`,
  );
  await mount(page);
  await page.evaluate(async () => {
    const { moveWindows } = await import("@abgin/move/window");
    moveWindows.mount(document.getElementById("desk") as HTMLElement);
  });
  await expect(page.locator(".move-dock")).toBeHidden();
  await expect(item(page, "mail")).toHaveAttribute("data-running");
  await expect(item(page, "photos")).not.toHaveAttribute("data-running");
  await expect(item(page, "maps").locator(".dock-label")).toHaveText("maps");

  await item(page, "mail").click();
  await expect(item(page, "mail")).toHaveAttribute("aria-current", "true");
  await item(page, "notes").click();
  await expect(item(page, "notes")).toHaveAttribute("aria-current", "true");
  await expect(item(page, "mail")).not.toHaveAttribute("aria-current");
  await item(page, "notes").click();
  await expect(object(page, "notes")).toHaveAttribute("data-move-minimized");
  await expect(item(page, "notes")).toHaveAttribute("data-running");
  await item(page, "notes").click();
  await expect(object(page, "notes")).toBeVisible();

  await object(page, "maps").evaluate((el) => {
    el.remove();
  });
  await expect(item(page, "maps")).toHaveCount(0);
  await object(page, "mail").evaluate((el) => {
    el.remove();
  });
  await expect(item(page, "mail")).not.toHaveAttribute("data-running");
});
