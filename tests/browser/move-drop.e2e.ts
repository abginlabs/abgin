// @abgin/move, menus, dropping and history: a right click, Shift+F10 and the empty area open the page's menus; a file
// goes into a folder, into an open folder's area and out again, by dragging and without; a target that doesn't take
// it, or a page that cancels, sends it back; undo and redo; and a layout saved and loaded, also a damaged one.

import { expect, test, type Page } from "@playwright/test";
import type { SavedLayout } from "@abgin/move/layout";
import { pageErrors } from "./helpers.ts";
import { desk, drag, heard, middle, object, place, restsAt, sent, still } from "./move.ts";

const MENU = (id: string, items: [string, string][]): string => `
  <div class="context-menu" popover id="${id}" role="menu" aria-label="${id}">
    <ul class="menu" role="none">${items
      .map(
        ([action, words]) =>
          `<li role="none"><button class="menu-item" role="menuitem" data-move-action="${action}">${words}</button></li>`,
      )
      .join("")}</ul>
  </div>`;
const TILE = (name: string, label: string, x: number, y: number, extra = ""): string =>
  `<div class="card t" data-move="${name}" aria-label="${label}" tabindex="0" style="--ab-move-x: ${String(x)}px; --ab-move-y: ${String(y)}px" ${extra}></div>`;
const STYLE = `<style>.t { inline-size: 100px; block-size: 60px; padding: 0; } .room { inline-size: 260px; block-size: 160px; padding: 0; }</style>`;

/** A desk with a folder that takes files, a file, a picture, and an open folder whose area takes anything. */
const DESK = `${STYLE}
  <div class="move-area" id="desk" data-move-accepts="*" data-move-gap="8px" style="inline-size: 640px; block-size: 420px"
       data-move-menu-object="one" data-move-menu-group="many" data-move-menu-area="empty">
    ${TILE("folder", "Projects", 0, 0, 'data-move-kind="folder" data-move-accepts="file"')}
    ${TILE("file", "Report", 160, 0, 'data-move-kind="file"')}
    ${TILE("picture", "Photo", 320, 0, 'data-move-kind="picture"')}
    <div class="card room" data-move="open" aria-label="Open folder" tabindex="0" style="--ab-move-x: 320px; --ab-move-y: 200px">
      <div class="move-area" id="inner" data-move-accepts="*" data-move-gap="8px" style="inline-size: 100%; block-size: 100%"></div>
    </div>
  </div>
  ${MENU("one", [
    ["front", "Bring to front"],
    ["lock", "Lock"],
  ])}
  ${MENU("many", [["align-left", "Align left"]])}
  ${MENU("empty", [["tidy", "Tidy up"]])}`;

const parentOf = (page: Page, name: string): Promise<string> =>
  object(page, name).evaluate((el) => el.parentElement?.id ?? "");

async function dragOnto(page: Page, name: string, target: string): Promise<void> {
  await still(page, name);
  const from = await middle(object(page, name));
  const to = await middle(page.locator(target));
  await drag(page, from, to.x - from.x, to.y - from.y, { steps: 12 });
}

test.describe("menus", () => {
  test("a right click opens the object's menu, and a choice tells the page", async ({ page }) => {
    const errors = pageErrors(page);
    await desk(page, DESK, { parts: ["menu"] });
    await object(page, "file").click({ button: "right" });
    await expect(page.locator("#one")).toBeVisible();
    await expect(object(page, "file")).toHaveAttribute("data-move-picked", "");
    await page.getByRole("menuitem", { name: "Lock" }).click();
    await expect(page.locator("#one")).toBeHidden();
    expect(await sent(page, "abgin:move-menu")).toEqual([
      { action: "lock", kind: "object", objects: ["file"], from: "file" },
    ]);
    expect(errors).toEqual([]);
  });

  test("Shift+F10 opens it from the keyboard; several picked open the group's, the empty area its own", async ({
    page,
  }) => {
    await desk(page, DESK, { parts: ["menu"] });
    await object(page, "file").focus();
    await page.keyboard.press("Shift+F10");
    await expect(page.locator("#one")).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Bring to front" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#one")).toBeHidden();
    await object(page, "file").click();
    await object(page, "picture").click({ modifiers: ["Shift"] });
    await object(page, "picture").click({ button: "right" });
    await expect(page.locator("#many")).toBeVisible();
    await page.keyboard.press("Escape");
    const area = await page.locator("#desk").boundingBox();
    if (!area) throw new Error("no area");
    await page.mouse.click(area.x + 100, area.y + 300, { button: "right" });
    await expect(page.locator("#empty")).toBeVisible();
  });
});

test.describe("dropping", () => {
  test("a file goes into a folder that takes files; the page moves the element", async ({ page }) => {
    await desk(page, DESK, { parts: ["drop"] });
    await page.evaluate(() => {
      document.addEventListener("abgin:dropped", (event) => {
        for (const el of (event as CustomEvent<{ objects: HTMLElement[] }>).detail.objects) el.remove();
      });
    });
    await dragOnto(page, "file", '[data-move="folder"]');
    await expect(object(page, "file")).toHaveCount(0);
    expect(await sent(page, "abgin:dropped")).toEqual([
      expect.objectContaining({ objects: ["file"], target: "folder", into: "object", mode: "move", from: "desk" }),
    ]);
    await heard(page, "Report moved into Projects.");
  });

  test("a folder that doesn't take pictures, and a page that cancels, send it back", async ({ page }) => {
    await desk(page, DESK, { parts: ["drop"] });
    await dragOnto(page, "picture", '[data-move="folder"]');
    await heard(page, "Projects doesn't take Photo; it went back.");
    await restsAt(page, "picture", 320, 0);
    await page.evaluate(() => {
      document.addEventListener("abgin:drop", (event) => {
        event.preventDefault();
      });
    });
    await dragOnto(page, "file", '[data-move="folder"]');
    await restsAt(page, "file", 160, 0);
    expect(await sent(page, "abgin:dropped")).toEqual([]);
    expect(await parentOf(page, "file")).toBe("desk");
  });

  test("into an open folder's area and out again, by dragging and without", async ({ page }) => {
    await desk(page, DESK, { parts: ["drop"] });
    await dragOnto(page, "file", "#inner");
    await expect.poll(() => parentOf(page, "file")).toBe("inner");
    await still(page, "file");
    // Out by dragging, onto the desk's empty part.
    const from = await middle(object(page, "file"));
    const area = await page.locator("#desk").boundingBox();
    if (!area) throw new Error("no area");
    await drag(page, from, area.x + 60 - from.x, area.y + 150 - from.y, { steps: 12 });
    await expect.poll(() => parentOf(page, "file")).toBe("desk");
    // Without dragging: into the open folder and out of it, each to a free place.
    await page.evaluate(async () => {
      const { dropInto } = await import("@abgin/move/drop");
      const file = document.querySelector<HTMLElement>('[data-move="file"]');
      const inner = document.getElementById("inner");
      if (file && inner) dropInto([file], inner);
    });
    expect(await parentOf(page, "file")).toBe("inner");
    await restsAt(page, "file", 0, 0);
    await heard(page, "Report moved into Open folder.");
    await page.evaluate(async () => {
      const { moveOut } = await import("@abgin/move/drop");
      const file = document.querySelector<HTMLElement>('[data-move="file"]');
      if (file) moveOut([file]);
    });
    expect(await parentOf(page, "file")).toBe("desk");
    const p = await place(page, "file");
    for (const other of ["folder", "picture", "open"]) {
      const o = await place(page, other);
      const apart = p.x + p.width <= o.x || o.x + o.width <= p.x || p.y + p.height <= o.y || o.y + o.height <= p.y;
      expect(apart, `${other}: ${JSON.stringify([p, o])}`).toBe(true);
    }
  });

  test("let go before the next frame, it still goes into another area and out of it", async ({ page }) => {
    await desk(page, DESK, { parts: ["drop"] });
    // A slow device: the whole drag passes with no frame, and they all come after it.
    await page.evaluate(() => {
      const frame = window.requestAnimationFrame.bind(window);
      let waiting: FrameRequestCallback[] | null = null;
      window.requestAnimationFrame = (run) => (waiting ? waiting.push(run) : frame(run));
      document.addEventListener("pointerdown", () => (waiting = []), { capture: true });
      document.addEventListener("pointerup", () => {
        const held = waiting ?? [];
        waiting = null;
        for (const run of held) frame(run);
      });
    });
    await dragOnto(page, "file", "#inner");
    await heard(page, "Report moved into Open folder.");
    expect(await parentOf(page, "file")).toBe("inner");
    await still(page, "file");
    const from = await middle(object(page, "file"));
    const area = await page.locator("#desk").boundingBox();
    if (!area) throw new Error("no area");
    await drag(page, from, area.x + 60 - from.x, area.y + 150 - from.y, { steps: 12 });
    await heard(page, "Report moved out of Open folder.");
    expect(await parentOf(page, "file")).toBe("desk");
    await restsAt(page, "file", 10, 120);
    expect((await sent(page, "abgin:dropped")).map((d) => d["into"])).toEqual(["area", "area"]);
    // Nothing is left over: the next drag starts as usual.
    await expect(page.locator("[data-move-dragging], [data-move-lifted], [data-move-over]")).toHaveCount(0);
  });
});

test.describe("history and saving", () => {
  test("undo and redo a move, a resize and a move into another area", async ({ page }) => {
    await desk(page, DESK.replace('data-move="file"', 'data-move="file" data-move-resize'), {
      parts: ["drop", "resize"],
      history: true,
    });
    await object(page, "file").focus();
    await page.keyboard.press("Shift+ArrowDown");
    await restsAt(page, "file", 160, 40);
    await page.keyboard.press("Alt+ArrowRight");
    await expect.poll(async () => (await place(page, "file")).width).toBe(108);
    await dragOnto(page, "file", "#inner");
    await expect.poll(() => parentOf(page, "file")).toBe("inner");
    await expect.poll(() => page.evaluate(() => window.moveHistory?.top()?.label)).toBe("Move into Open folder");
    await page.locator("#desk").focus();
    await object(page, "folder").focus();
    await page.keyboard.press("ControlOrMeta+z");
    await heard(page, "Undone: move into Open folder.");
    await expect.poll(() => parentOf(page, "file")).toBe("desk");
    await restsAt(page, "file", 160, 40);
    await page.keyboard.press("ControlOrMeta+z");
    await heard(page, "Undone: resize.");
    await expect.poll(async () => (await place(page, "file")).width).toBe(100);
    await page.keyboard.press("ControlOrMeta+z");
    await heard(page, "Undone: move.");
    await restsAt(page, "file", 160, 0);
    await page.keyboard.press("ControlOrMeta+z");
    await heard(page, "Nothing to undo.");
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await heard(page, "Redone: move.");
    await restsAt(page, "file", 160, 40);
    expect((await sent(page, "abgin:history")).at(-1)).toEqual(
      expect.objectContaining({ kind: "redo", canUndo: true, canRedo: true }),
    );
  });

  test("a layout saved puts everything back, and a damaged one puts back what it can", async ({ page }) => {
    await desk(page, DESK, { parts: ["drop"] });
    const saved = await page.evaluate(async () => {
      const { saveLayout } = await import("@abgin/move/layout");
      const root = document.getElementById("desk");
      return root ? (JSON.parse(JSON.stringify(saveLayout(root))) as SavedLayout) : null;
    });
    expect(saved?.areas.map((a) => a.id)).toEqual(["desk", "inner"]);
    await object(page, "file").focus();
    await page.keyboard.press("Shift+ArrowDown");
    await restsAt(page, "file", 160, 40);
    const loaded = await page.evaluate(async (data) => {
      const { loadLayout } = await import("@abgin/move/layout");
      const root = document.getElementById("desk");
      return root ? loadLayout(root, data) : null;
    }, saved);
    expect(loaded).toBe(true);
    await restsAt(page, "file", 160, 0);
    // Not a layout at all: nothing happens. Partly damaged: what can be read is put back, the rest stays.
    const results = await page.evaluate(async () => {
      const { loadLayout } = await import("@abgin/move/layout");
      const root = document.getElementById("desk");
      if (!root) return [];
      return [
        loadLayout(root, "{"),
        loadLayout(root, { version: 9, areas: [] }),
        loadLayout(root, {
          version: 1,
          areas: [
            {
              id: "desk",
              width: "wide",
              height: 420,
              objects: [
                { name: "file", x: 40, y: 300, width: 100, height: 60, sized: false, layer: 1, locked: false },
                { name: "picture", x: Number.NaN, y: 0 },
                { name: "folder", x: 1e9, y: -50, width: -1, height: 60, layer: "top" },
                null,
              ],
            },
            { id: 3 },
          ],
        }),
      ];
    });
    expect(results).toEqual([false, false, true]);
    await restsAt(page, "file", 40, 300);
    await restsAt(page, "picture", 320, 0);
    // Too far to the end and above the top: it stays inside the area.
    await expect.poll(async () => (await place(page, "folder")).y).toBe(0);
    await expect.poll(async () => (await place(page, "folder")).x).toBeLessThanOrEqual(540);
  });
});
