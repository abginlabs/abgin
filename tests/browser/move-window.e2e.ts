// @abgin/move, windows: the window bar with its buttons named for the window; maximize, halves and restore
// by a button, a double click, the keys and a drag to an edge; minimize to the dock and back; a close the page refuses;
// and undo, which names each of these steps.

import { expect, test, type Page } from "@playwright/test";
import { open, pageErrors } from "./helpers.ts";
import { desk, drag, heard, middle, object, place, restsAt, sent, still, WINDOW_SHEETS } from "./move.ts";

const WINDOW = (name: string, title: string, x: number, y: number, extra = ""): string => `
  <section class="card move-window w" data-move="${name}" data-move-window data-move-resize tabindex="-1" ${extra}
           style="--ab-move-x: ${String(x)}px; --ab-move-y: ${String(y)}px">
    <header class="window-bar" data-move-handle><h2 class="window-bar-title">${title}</h2></header>
    <div class="move-window-body"><p>${title} text</p></div>
  </section>`;
const DESK = (windows: string): string => `
  <style>.w { inline-size: 300px; block-size: 200px; }</style>
  <div class="move-area" id="desk" data-move-gap="8px" style="inline-size: 800px; block-size: 500px; padding: 0">${windows}</div>`;
const OPTIONS = { parts: ["window", "resize"], sheets: WINDOW_SHEETS, history: true } as const;

const win = (page: Page, name = "notes") => object(page, name);
const zoneOf = (page: Page, name = "notes"): Promise<string | null> => win(page, name).getAttribute("data-move-zone");

test("the role descriptions of an object and a window are words the page can give", async ({ page }) => {
  await open(
    page,
    WINDOW_SHEETS,
    DESK(`${WINDOW("notes", "Notes", 100, 60)}
      <article class="card" data-move="file" aria-label="File" style="--ab-move-x: 500px; --ab-move-y: 60px">File</article>`),
  );
  const roles = await page.evaluate(async () => {
    const { setMoveWords } = await import("@abgin/move");
    const { moveWindows } = await import("@abgin/move/window");
    setMoveWords(document, { movable: "movible", windowRole: "ventana" });
    const area = document.getElementById("desk");
    if (area) moveWindows.mount(area);
    const role = (name: string) =>
      document.querySelector(`[data-move="${name}"]`)?.getAttribute("aria-roledescription") ?? null;
    return [role("notes"), role("file")];
  });
  expect(roles).toEqual(["ventana", "movible"]);
});

test("its bar gets the three buttons, named for the window, and keeps the buttons of the page", async ({ page }) => {
  const errors = pageErrors(page);
  const only = WINDOW("mail", "Mail", 420, 60).replace(
    "</h2>",
    '</h2><div class="window-bar-buttons"><button type="button" class="btn btn-circle window-bar-close" aria-label="Put the mail away"></button></div>',
  );
  await desk(page, DESK(WINDOW("notes", "Notes", 100, 60) + only), OPTIONS);
  const bar = win(page).locator(".window-bar");
  for (const name of ["Minimize Notes", "Maximize Notes", "Close Notes"])
    await expect(bar.getByRole("button", { name, exact: true })).toHaveClass(/\bbtn\b/);
  // The window in front has a strong title, the others a lighter one.
  await win(page).focus();
  await expect(win(page, "mail")).toHaveAttribute("data-inactive");
  await expect(win(page)).not.toHaveAttribute("data-inactive");
  await expect(win(page, "mail").getByRole("button")).toHaveCount(1);
  await win(page, "mail").getByRole("button", { name: "Put the mail away" }).click();
  await expect(win(page, "mail")).toHaveCount(0);
  const dock = page.getByRole("toolbar", { name: "Windows" });
  await expect(dock.getByRole("button", { name: "Notes" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a window with data-move-dock none has no icon in the dock", async ({ page }) => {
  const second = WINDOW("mail", "Mail", 420, 60).replace("data-move=", 'data-move-dock="none" data-move=');
  await desk(page, DESK(WINDOW("notes", "Notes", 100, 60) + second), OPTIONS);
  const dock = page.getByRole("toolbar", { name: "Windows" });
  await expect(dock.getByRole("button", { name: "Notes" })).toBeVisible();
  await expect(dock.getByRole("button")).toHaveCount(1);
});

test("maximize and restore by the button, a double click and the keys, and undo names each step", async ({ page }) => {
  await desk(page, DESK(WINDOW("notes", "Notes", 100, 60)), OPTIONS);
  await win(page).getByRole("button", { name: "Maximize Notes" }).click();
  await expect.poll(() => zoneOf(page)).toBe("max");
  await heard(page, "Notes maximized.");
  await expect(win(page).getByRole("button", { name: "Restore Notes" })).toBeVisible();
  await expect.poll(async () => (await place(page, "notes")).width).toBe(800);
  // The step was a window's, not a layer's.
  await page.keyboard.press("ControlOrMeta+z");
  await heard(page, "Undone: maximize.");
  await expect.poll(() => zoneOf(page)).toBeNull();
  await restsAt(page, "notes", 100, 60);
  await expect.poll(async () => (await place(page, "notes")).width).toBe(300);

  await win(page).locator(".window-bar-title").dblclick();
  await expect.poll(() => zoneOf(page)).toBe("max");
  await win(page).locator(".window-bar-title").dblclick();
  await expect.poll(() => zoneOf(page)).toBeNull();

  await win(page).focus();
  await page.keyboard.press("ControlOrMeta+Shift+ArrowLeft");
  await expect.poll(() => zoneOf(page)).toBe("start");
  await heard(page, "Notes in the left half.");
  await expect.poll(async () => (await place(page, "notes")).width).toBe(396);
  await page.keyboard.press("ControlOrMeta+z");
  await heard(page, "Undone: move to the left half.");
  await expect.poll(() => zoneOf(page)).toBeNull();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await heard(page, "Redone: move to the left half.");
  await expect.poll(() => zoneOf(page)).toBe("start");
  await page.keyboard.press("ControlOrMeta+Shift+ArrowDown");
  await expect.poll(() => zoneOf(page)).toBeNull();
  await restsAt(page, "notes", 100, 60);
  expect((await sent(page, "abgin:window")).map((w) => w["state"])).toContain("start");
});

test("a size in the style attribute is where a window starts, and what it comes back to", async ({ page }) => {
  const own = WINDOW("notes", "Notes", 100, 60).replace('style="', 'style="inline-size: 320px; block-size: 240px; ');
  await desk(page, DESK(own), OPTIONS);
  const size = async (): Promise<number[]> => {
    const { width, height } = await place(page, "notes");
    return [width, height];
  };
  await win(page).getByRole("button", { name: "Maximize Notes" }).click();
  // As wide as the area, and as tall as the dock leaves it.
  await expect.poll(async () => (await size())[0]).toBe(800);
  await win(page).getByRole("button", { name: "Restore Notes" }).click();
  await expect.poll(size).toEqual([320, 240]);
  // A pull measures the window, and undo gives it back what the page wrote.
  await still(page, "notes");
  await drag(page, await middle(win(page).locator('[data-move-grip="end"]')), 40, 0);
  await expect.poll(size).toEqual([360, 240]);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(size).toEqual([320, 240]);
});

test("a drag to an edge offers a half, and a drag away gives the size back", async ({ page }) => {
  await desk(page, DESK(WINDOW("notes", "Notes", 300, 100)), OPTIONS);
  const area = await page.locator("#desk").boundingBox();
  if (!area) throw new Error("no area");
  const title = await middle(win(page).locator(".window-bar-title"));
  await drag(page, title, area.x + 4 - title.x, 0, { steps: 12, release: false });
  await expect(page.locator(".move-zone")).toBeVisible();
  await page.mouse.up();
  await expect.poll(() => zoneOf(page)).toBe("start");
  await expect(page.locator(".move-zone")).toHaveCount(0);
  // Its size glides into the half: the bar is where it ends.
  await expect(win(page)).not.toHaveAttribute("data-move-zoning");
  await still(page, "notes");
  const now = await middle(win(page).locator(".window-bar-title"));
  await drag(page, now, 300, 100, { steps: 12 });
  await expect.poll(() => zoneOf(page)).toBeNull();
  await expect.poll(async () => (await place(page, "notes")).width).toBe(300);
});

test("two halves share their edge: the other follows a pull to the end", async ({ page }) => {
  await desk(page, DESK(WINDOW("notes", "Notes", 100, 60) + WINDOW("mail", "Mail", 400, 100)), OPTIONS);
  await page.evaluate(async () => {
    const { setZone } = await import("@abgin/move/window");
    const at = (name: string): HTMLElement =>
      document.querySelector<HTMLElement>(`[data-move="${name}"]`) ?? document.body;
    setZone(at("notes"), "start");
    setZone(at("mail"), "end");
  });
  await expect(win(page)).not.toHaveAttribute("data-move-zoning");
  await expect(win(page, "mail")).not.toHaveAttribute("data-move-zoning");
  await still(page, "notes");
  await still(page, "mail");
  // Two halves of the 800 pixels, with the gap of 8 between them.
  await expect.poll(async () => (await place(page, "notes")).width).toBe(396);
  // The pull ends at once, with no frame to spare: WebKit may not have told the other half a thing yet.
  await drag(page, await middle(win(page, "mail").locator('[data-move-grip="start"]')), 80, 0, { steps: 4 });
  await expect.poll(async () => (await place(page, "mail")).width).toBe(316);
  await expect.poll(async () => (await place(page, "notes")).width).toBe(476);
  // Each keeps its share in a larger room, and undo gives the halves back.
  expect((await zoneOf(page))?.split(" ")[2]).toBe((await zoneOf(page, "mail"))?.split(" ")[0]);
  await page.locator("#desk").evaluate((el) => {
    el.style.inlineSize = "1608px";
  });
  await expect.poll(async () => (await place(page, "notes")).width).toBe(960);
  await expect.poll(async () => (await place(page, "mail")).width).toBe(640);
  await win(page).focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(win(page)).toHaveAttribute("data-move-zone", "start");
  await expect(win(page, "mail")).toHaveAttribute("data-move-zone", "end");
});

test("the maximize button offers layouts, and the next part asks which window goes there", async ({ page }) => {
  const three = WINDOW("notes", "Notes", 100, 60) + WINDOW("mail", "Mail", 400, 100) + WINDOW("map", "Map", 200, 200);
  await desk(page, DESK(three.replace("Mail text", "<input aria-label='Search'>")), {
    ...OPTIONS,
    parts: ["window", "resize", "snap-layouts"],
  });
  const choice = page.getByRole("toolbar", { name: "Snap layouts" });
  // With the mouse: rest on the button, and go away again.
  await win(page).getByRole("button", { name: "Maximize Notes" }).hover();
  await expect(choice).toBeVisible();
  await page.mouse.move(790, 700);
  await expect(choice).toHaveCount(0);
  // With the keyboard.
  await win(page, "mail").getByRole("textbox").focus();
  await win(page).getByRole("button", { name: "Maximize Notes" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(choice.getByRole("button").first()).toBeFocused();
  await choice.getByRole("button", { name: "left two thirds" }).click();
  await expect(win(page)).toHaveAttribute("data-move-zone", "start-two-thirds");
  const beside = page.getByRole("group", { name: "Choose a window for the right third" });
  await expect(beside.getByRole("button")).toHaveCount(2);
  await beside.getByRole("button", { name: "Mail" }).click();
  await expect(win(page, "mail")).toHaveAttribute("data-move-zone", "end-third");
  await expect(beside).toHaveCount(0);
  // The window has the focus where people were in it.
  await expect(win(page, "mail").getByRole("textbox")).toBeFocused();
});

test("minimize goes to the dock and back, and undo says what it undid", async ({ page }) => {
  await desk(page, DESK(WINDOW("notes", "Notes", 100, 60) + WINDOW("mail", "Mail", 400, 100)), OPTIONS);
  await win(page).getByRole("button", { name: "Minimize Notes" }).click();
  await expect(win(page)).toHaveAttribute("data-move-minimized", "");
  await heard(page, "Notes minimized.");
  const button = page.getByRole("toolbar", { name: "Windows" }).getByRole("button", { name: "Notes" });
  await expect(button).toHaveAttribute("aria-description", "Minimized");
  await expect(button).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await heard(page, "Undone: minimize.");
  await expect(win(page)).not.toHaveAttribute("data-move-minimized", "");
  await win(page).getByRole("button", { name: "Minimize Notes" }).click();
  await expect(win(page)).toHaveAttribute("data-move-minimized", "");
  await button.click();
  await expect(win(page)).not.toHaveAttribute("data-move-minimized", "");
  await heard(page, "Notes shown.");
  await expect(button).toHaveAttribute("aria-pressed", "true");
});

test("a close the page refuses keeps the window; otherwise it goes, and opens again where it was", async ({ page }) => {
  await desk(page, DESK(WINDOW("notes", "Notes", 120, 80)), OPTIONS);
  await page.evaluate(() => {
    document.addEventListener("abgin:close", (event) => {
      if (!document.body.dataset["letClose"]) event.preventDefault();
    });
  });
  await win(page).getByRole("button", { name: "Close Notes" }).click();
  await expect(win(page)).toBeVisible();
  expect(await sent(page, "abgin:close")).toHaveLength(1);
  expect(await sent(page, "abgin:closed")).toEqual([]);
  await page.evaluate(() => {
    document.body.dataset["letClose"] = "yes";
  });
  await win(page).getByRole("button", { name: "Close Notes" }).click();
  await expect(win(page)).toHaveCount(0);
  await heard(page, "Notes closed.");
  expect(await sent(page, "abgin:closed")).toEqual([{ window: "notes" }]);
  await page.evaluate(async () => {
    const { openWindow } = await import("@abgin/move/window");
    const made = document.createElement("template");
    made.innerHTML = `<section class="card move-window w" data-move="notes" data-move-window tabindex="-1">
      <header class="window-bar" data-move-handle><h2 class="window-bar-title">Notes</h2></header></section>`;
    const area = document.getElementById("desk");
    const el = made.content.firstElementChild;
    if (area && el instanceof HTMLElement) openWindow(area, el);
  });
  await restsAt(page, "notes", 120, 80);
  await expect(win(page)).toBeFocused();
});

test("a list in a window can still be sorted by dragging", async ({ page }) => {
  await desk(page, DESK(WINDOW("mail", "Mail", 0, 0)), OPTIONS);
  await page.locator(".move-window-body").evaluate((body) => {
    body.innerHTML = `<p draggable="true" id="one">One</p><p id="two">Two</p>`;
    const [one, two] = body.children;
    two?.addEventListener("dragover", (event) => {
      event.preventDefault();
    });
    two?.addEventListener("drop", (event) => {
      event.preventDefault();
      if (one) two.after(one);
    });
  });
  const before = await place(page, "mail");
  await page.locator("#one").dragTo(page.locator("#two"));
  await expect(page.locator(".move-window-body p")).toHaveText(["Two", "One"]);
  expect(await place(page, "mail")).toEqual(before);
});

test("the dock and the buttons follow a new title, and a window the page keeps comes back after it closed", async ({
  page,
}) => {
  await desk(page, DESK(WINDOW("notes", "Notes", 100, 60, "data-move-keep")), OPTIONS);
  await win(page)
    .locator("h2")
    .evaluate((title) => ((title.firstChild as Text).data = "Plans"));
  const dock = page.getByRole("toolbar", { name: "Windows" });
  await expect(dock.getByRole("button", { name: "Plans" })).toBeVisible();
  await win(page).getByRole("button", { name: "Close Plans" }).click();
  await expect(win(page)).toBeHidden();
  await expect(win(page)).toBeAttached();
  await expect(dock.getByRole("button", { name: "Plans" })).toHaveCount(0);
  await page.evaluate(async () => {
    const { openWindow } = await import("@abgin/move/window");
    openWindow(
      document.querySelector("#desk") as HTMLElement,
      document.querySelector('[data-move="notes"]') as HTMLElement,
    );
  });
  await expect(win(page)).toBeVisible();
  await expect(dock.getByRole("button", { name: "Plans" })).toBeVisible();
});
