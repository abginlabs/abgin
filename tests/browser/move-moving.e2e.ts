// @abgin/move, moving: with a mouse, a finger and the keyboard, and without dragging at all; the five ways objects
// meet (overlap, block, settle, push, swap); no free place, an object bigger than its area, picking several, and a
// drag put back. The finger is emulated, as pointer events of the type touch made in the page: a real touch screen
// stays a check by hand.

import { expect, test, type Page } from "@playwright/test";
import { pageErrors } from "./helpers.ts";
import { desk, drag, finger, heard, middle, object, place, restsAt, sent, still } from "./move.ts";

type Rule = "overlap" | "block" | "settle" | "push" | "swap";

/** Objects of 100 by 60 px, 8 px apart at least, in an area of 600 by 400 px. */
const DESK = (rule: Rule, objects: string, size = "inline-size: 600px; block-size: 400px"): string => `
  <style>
    .t { inline-size: 100px; block-size: 60px; padding: 0; }
  </style>
  <div class="move-area" id="desk" data-move-overlap="${rule}" data-move-gap="8px" style="${size}">${objects}</div>
  <button type="button" data-move-by="right" data-move-for="desk">Right</button>`;
const AT = (name: string, label: string, x: number, y: number, extra = ""): string =>
  `<div class="card t" data-move="${name}" aria-label="${label}" tabindex="0" style="--ab-move-x: ${String(x)}px; --ab-move-y: ${String(y)}px" ${extra}></div>`;
const THREE = AT("a", "Alpha", 0, 0) + AT("b", "Beta", 200, 0) + AT("c", "Gamma", 400, 0);

/** Drags an object by its middle, and waits until it rests where it went. */
async function dragBy(page: Page, name: string, dx: number, dy: number): Promise<void> {
  await still(page, name);
  await drag(page, await middle(object(page, name)), dx, dy);
  await still(page, name);
}

test("a mouse drags an object, and the area tells the page where it went", async ({ page }) => {
  const errors = pageErrors(page);
  await desk(page, DESK("overlap", THREE));
  await dragBy(page, "a", 150, 100);
  await restsAt(page, "a", 150, 100);
  const moves = await sent(page, "abgin:move");
  expect(moves.at(-1)).toEqual({ by: "pointer", moved: [{ name: "a", x: 150, y: 100 }] });
  // A press that doesn't move far is a click: it picks.
  await object(page, "b").click();
  await expect(object(page, "b")).toHaveAttribute("data-move-picked", "");
  await restsAt(page, "b", 200, 0);
  expect(errors).toEqual([]);
});

test("the keyboard moves and picks without dragging, and a screen reader hears where", async ({ page }) => {
  await desk(page, DESK("overlap", THREE));
  await object(page, "a").focus();
  await page.keyboard.press("ArrowRight");
  await restsAt(page, "a", 8, 0);
  await page.keyboard.press("Shift+ArrowDown");
  await restsAt(page, "a", 8, 40);
  await heard(page, "Alpha moved to 8, 40.");
  await page.keyboard.press("Space");
  await expect(object(page, "a")).toHaveAttribute("data-move-picked", "");
  await heard(page, "Alpha picked.");
  // A button moves the picked objects with single clicks, for people who can't drag.
  await page.getByRole("button", { name: "Right" }).click();
  await restsAt(page, "a", 48, 40);
  expect((await sent(page, "abgin:move")).map((m) => m["by"])).toEqual(["keyboard", "keyboard", "button"]);
  // At the edge it says so, and nothing moves.
  await object(page, "a").focus();
  await page.keyboard.press("Shift+ArrowUp");
  await page.keyboard.press("Shift+ArrowUp");
  await heard(page, "Alpha can't move further that way.");
});

test("a finger rests before it drags, so a quick swipe still scrolls the page", async ({ page }) => {
  await desk(page, DESK("overlap", THREE));
  const a = object(page, "a");
  const from = await middle(a);
  // A swipe at once: no drag.
  await finger(page, "pointerdown", from.x, from.y);
  await finger(page, "pointermove", from.x + 60, from.y + 60);
  await finger(page, "pointerup", from.x + 60, from.y + 60);
  await restsAt(page, "a", 0, 0);
  // A rest first, until the object lifts, then a drag.
  await finger(page, "pointerdown", from.x, from.y);
  await expect(a).toHaveAttribute("data-move-lifted", "");
  for (const step of [20, 40, 60]) await finger(page, "pointermove", from.x + step, from.y + step);
  await finger(page, "pointerup", from.x + 60, from.y + 60);
  await restsAt(page, "a", 60, 60);
  expect((await sent(page, "abgin:move")).at(-1)?.["by"]).toBe("pointer");
});

test.describe("the five ways of meeting", () => {
  test("overlap: objects may cover each other", async ({ page }) => {
    await desk(page, DESK("overlap", THREE));
    await dragBy(page, "a", 200, 0);
    await restsAt(page, "a", 200, 0);
    await restsAt(page, "b", 200, 0);
  });

  test("block: an object stops at its neighbor, a gap away, and slides along it", async ({ page }) => {
    await desk(page, DESK("block", THREE));
    await dragBy(page, "a", 250, 0);
    await restsAt(page, "a", 92, 0);
    // Pushed on into it and down at once, it goes down along its edge.
    await dragBy(page, "a", 60, 30);
    await restsAt(page, "a", 92, 30);
    await restsAt(page, "b", 200, 0);
  });

  test("settle: it lands on the nearest free place", async ({ page }) => {
    await desk(page, DESK("settle", THREE));
    await dragBy(page, "a", 190, 10);
    const a = await place(page, "a");
    // Beside or below Beta, never on it, and the gap kept.
    const clear = a.x + 100 + 8 <= 200 || a.x >= 308 || a.y >= 68;
    expect(clear, JSON.stringify(a)).toBe(true);
    await restsAt(page, "b", 200, 0);
  });

  test("push: it pushes what is ahead, only as far as the gap needs", async ({ page }) => {
    await desk(page, DESK("push", THREE));
    await dragBy(page, "a", 150, 0);
    await restsAt(page, "a", 150, 0);
    await restsAt(page, "b", 258, 0);
    await restsAt(page, "c", 400, 0);
  });

  test("swap: over an object of its size, the two change places", async ({ page }) => {
    await desk(page, DESK("swap", THREE));
    await dragBy(page, "a", 200, 0);
    await restsAt(page, "a", 200, 0);
    await restsAt(page, "b", 0, 0);
    await heard(page, "Alpha and Beta changed places.");
  });

  test("a locked object stays, and is a wall for the others", async ({ page }) => {
    await desk(page, DESK("block", AT("a", "Alpha", 0, 0) + AT("b", "Beta", 200, 0, "data-move-locked")));
    await dragBy(page, "b", -100, 0);
    await restsAt(page, "b", 200, 0);
    await object(page, "b").focus();
    await page.keyboard.press("ArrowLeft");
    await heard(page, "Beta is locked.");
    await dragBy(page, "a", 300, 0);
    await restsAt(page, "a", 92, 0);
  });
});

test("with no other free place, an object let go over another goes back where it was", async ({ page }) => {
  // Room for the two side by side, a gap apart, and no more.
  await desk(
    page,
    DESK("settle", AT("a", "Alpha", 0, 0) + AT("b", "Beta", 108, 0), "inline-size: 208px; block-size: 60px"),
  );
  await drag(page, await middle(object(page, "a")), 108, 0, { release: false });
  // While it is held, the faint outline shows where it will land: where it came from.
  await expect(page.locator(".move-ghost")).toHaveAttribute("style", /--ab-move-x: 0px; --ab-move-y: 0px/);
  await page.mouse.up();
  await still(page, "a");
  await restsAt(page, "a", 0, 0);
  await restsAt(page, "b", 108, 0);
  expect(await sent(page, "abgin:move")).toEqual([]);
  // The keyboard can't take it anywhere either, and says so.
  await object(page, "a").focus();
  await page.keyboard.press("ArrowRight");
  await heard(page, "Alpha can't move further that way.");
});

test("an object wider than its area keeps to its start, and still moves down", async ({ page }) => {
  await desk(
    page,
    DESK(
      "block",
      `<div class="card" data-move="wide" aria-label="Wide" tabindex="0" style="inline-size: 400px; block-size: 60px"></div>`,
      "inline-size: 300px; block-size: 200px",
    ),
  );
  await dragBy(page, "wide", 80, 50);
  await restsAt(page, "wide", 0, 50);
  await object(page, "wide").focus();
  await page.keyboard.press("ArrowRight");
  await heard(page, "Wide can't move further that way.");
});

test("picked objects move together, a box picks several, and Escape puts a drag back", async ({ page }) => {
  await desk(page, DESK("overlap", THREE));
  await object(page, "a").click();
  await object(page, "b").click({ modifiers: ["Shift"] });
  await expect(page.locator("[data-move-picked]")).toHaveCount(2);
  await dragBy(page, "a", 0, 100);
  await restsAt(page, "a", 0, 100);
  await restsAt(page, "b", 200, 100);
  // A box drawn from the empty area picks what it touches.
  const area = await page.locator("#desk").boundingBox();
  if (!area) throw new Error("no area");
  await drag(page, { x: area.x + 350, y: area.y + 300 }, 120, -280);
  await expect(page.locator("[data-move-picked]")).toHaveCount(1);
  await expect(object(page, "c")).toHaveAttribute("data-move-picked", "");
  // Escape in the middle of a drag: everything goes back.
  await still(page, "c");
  await drag(page, await middle(object(page, "c")), -100, 200, { release: false });
  await expect(page.locator("#desk")).toHaveAttribute("data-move-dragging", "");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await restsAt(page, "c", 400, 0);
  // Ctrl+A picks all of them.
  await object(page, "a").focus();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator("[data-move-picked]")).toHaveCount(3);
  await heard(page, "All 3 objects picked.");
});
