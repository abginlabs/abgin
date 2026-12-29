// Window bar (docs/components/window-bar.md): one markup in three layouts, by a class or by the page; it lies in a dialog
// from edge to edge; and the room of its buttons is never less than people need.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open } from "./helpers.ts";

const SHEETS = [CSS.standard, ...["window-bar", "sheet"].map((name) => `/packages/css/dist/components/${name}.css`)];
const button = (name: string): string =>
  `<button type="button" class="btn btn-circle window-bar-${name.toLowerCase()}" aria-label="${name} Notes"></button>`;
const bar = (classes = "", names = ["Minimize", "Maximize", "Close"]): string =>
  `<header class="window-bar ${classes}"><h2 class="window-bar-title">Notes</h2><div class="window-bar-buttons">${names.map(button).join("")}</div></header>`;
const card = (inner: string, more = ""): string =>
  `<section class="card" style="inline-size: 320px" ${more}>${inner}</section>`;

/** Where the buttons and the letters of the title are, across the bar. */
const layout = (page: Page, part = ".window-bar") =>
  page.locator(part).evaluate((el) => {
    const { left, width } = el.getBoundingClientRect();
    const middle = (box: DOMRect): number => (box.left + box.width / 2 - left) / width;
    const letters = document.createRange();
    letters.selectNodeContents(el.querySelector(".window-bar-title")!);
    return {
      title: middle(letters.getBoundingClientRect()),
      close: middle(el.querySelector(".window-bar-close")!.getBoundingClientRect()),
      minimize: middle(el.querySelector(".window-bar-minimize")!.getBoundingClientRect()),
    };
  });

test("the page chooses the layout of every bar in it, and a class on one wins", async ({ page }) => {
  await open(page, SHEETS, card(bar()));
  const plain = await layout(page);
  expect(plain.title).toBeLessThan(0.2);
  expect(plain.close).toBeGreaterThan(plain.minimize);

  const set = (value: string) =>
    page.evaluate((v) => {
      document.documentElement.dataset["windowBar"] = v;
    }, value);
  await set("dots");
  const dots = await layout(page);
  expect(dots.title).toBeCloseTo(0.5, 2);
  // Close is the first of the three.
  expect(dots.close).toBeLessThan(dots.minimize);
  expect(dots.minimize).toBeLessThan(0.3);

  await set("signs");
  // The last key goes up to the corner.
  const gap = await page.locator(".window-bar").evaluate((el) => {
    const [all, key] = [el, el.querySelector(".window-bar-close")!].map((part) => part.getBoundingClientRect());
    return [all!.right - key!.right, key!.top - all!.top];
  });
  expect(gap.map(Math.round)).toEqual([0, 0]);

  await page.locator(".window-bar").evaluate((el) => {
    el.classList.add("window-bar-plain");
  });
  expect(await layout(page)).toEqual(plain);
});

test("auto takes the layout of the visitor's computer, and leaves nothing behind", async ({ page }) => {
  await open(page, SHEETS, card(bar(), 'data-window-bar="auto"'));
  const found = await page.evaluate(async () => {
    const { windowBar } = await import("@abgin/ui/window-bar");
    const part = document.querySelector<HTMLElement>("[data-window-bar]")!;
    const as = (platform: string): string | null => {
      for (const [key, value] of [
        ["userAgentData", undefined],
        ["platform", platform],
        ["maxTouchPoints", 0],
      ] as const)
        Object.defineProperty(navigator, key, { value, configurable: true });
      windowBar.mount(part);
      const layout = part.getAttribute("data-window-bar-auto");
      windowBar.unmount(part);
      return layout;
    };
    return [as("MacIntel"), as("Win32"), as("Linux x86_64"), part.getAttribute("data-window-bar-auto")];
  });
  expect(found).toEqual(["dots", "signs", null, null]);
});

test("a bead is small, but a press beside it still counts", async ({ page }) => {
  await open(page, SHEETS, card(bar("window-bar-dots")));
  await page.evaluate(() => {
    document.querySelector(".window-bar-close")!.addEventListener("click", (event) => {
      (event.currentTarget as HTMLElement).dataset["pressed"] = "";
    });
  });
  const box = (await page.locator(".window-bar-close").boundingBox())!;
  expect(box.width).toBe(14);
  await page.mouse.click(box.x + box.width / 2, box.y - 4);
  await expect(page.locator(".window-bar-close")).toHaveAttribute("data-pressed");
});

test("in a dialog it goes from edge to edge, and its close button is free over a body that scrolls", async ({
  page,
}) => {
  await open(
    page,
    SHEETS,
    `<dialog class="modal" id="m" aria-label="Notes"><div class="modal-box">${bar("", ["Close"])}
       <div class="modal-body">${"<p>A line of the notes.</p>".repeat(60)}</div></div></dialog>
     <dialog class="sheet" id="s" aria-label="Notes">${bar("", ["Close"])}<div class="sheet-body"><p>Notes</p></div></dialog>`,
  );
  for (const id of ["m", "s"]) {
    await page.locator(`#${id}`).evaluate((el) => {
      (el as HTMLDialogElement).showModal();
      for (const motion of document.getAnimations()) motion.finish();
      el.querySelector(".window-bar-close")!.addEventListener("click", () => {
        (el as HTMLDialogElement).close();
      });
    });
    const [frame, top] = await page.locator(`#${id} .window-bar`).evaluate((el) => {
      const box = el.parentElement!;
      const [a, b] = [box.getBoundingClientRect(), el.getBoundingClientRect()];
      return [Math.round(a.width - b.width), Math.round(b.top - a.top)];
    });
    expect(frame, id).toBeLessThanOrEqual(2);
    expect(top, id).toBeLessThanOrEqual(1);
    await page.locator(`#${id} .window-bar-close`).click();
    await expect(page.locator(`#${id}`)).toBeHidden();
  }
});
