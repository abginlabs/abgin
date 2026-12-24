// Command palette (docs/components/command.md): a dialog with a search field over rows of links and buttons.
// @abgin/ui/command makes the field search, marks the best row, moves the mark with the arrow keys, runs a row on Enter,
// and opens the palette with ⌘K or Ctrl+K.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [
  CSS.all,
  "/packages/css/dist/components/kbd.css",
  "/packages/css/dist/components/command.css",
  "/packages/styles/dist/glass/command.css",
];

/** A palette of three pages and three actions, one of them disabled, with a button that opens it. */
const PALETTE = (attributes = ""): string =>
  `<style>body { margin: 0; padding: 20px; min-block-size: 200vh }</style>
   <button type="button" class="btn" id="opener" command="show-modal" commandfor="p">Search</button>
   <input class="input" id="elsewhere" aria-label="Elsewhere">
   <dialog class="command" id="p" aria-label="Commands" closedby="any" ${attributes}>
     <input class="command-input" id="field" type="search" placeholder="Search" aria-label="Search commands">
     <div class="command-list" id="list">
       <section class="command-group" id="pages">
         <h2>Pages</h2>
         <ul>
           <li><a class="command-item" id="orders" href="#orders-page">Orders <small>12 waiting</small></a></li>
           <li><a class="command-item" id="customers" href="#customers-page">Customers</a></li>
           <li><a class="command-item" id="cafe" href="#cafe-page">Café menu</a></li>
         </ul>
       </section>
       <section class="command-group" id="actions">
         <h2>Actions</h2>
         <ul>
           <li><button type="button" class="command-item" id="new-order">New order <kbd class="kbd command-kbd">N</kbd></button></li>
           <li><button type="button" class="command-item" id="dark" data-keywords="theme night">Switch to dark mode</button></li>
           <li><button type="button" class="command-item" id="export" disabled>Export to PDF</button></li>
         </ul>
       </section>
     </div>
     <p class="command-empty" id="empty">No results</p>
   </dialog>
   <dialog id="other" aria-label="Other"><button type="button" class="btn" id="inside">Inside</button></dialog>`;

const mount = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { command } = await import("@abgin/ui/command");
    command.mount(document.getElementById("p")!);
  });
const showModal = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (document.getElementById("p") as HTMLDialogElement).showModal();
  });
const isOpen = (page: Page, id = "p"): Promise<boolean> =>
  page.locator(`#${id}`).evaluate((dialog) => (dialog as HTMLDialogElement).open);
const marked = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const id = document.getElementById("field")!.getAttribute("aria-activedescendant");
    const rows = document.querySelectorAll('[aria-selected="true"]');
    return rows.length === 1 && rows[0]?.id === id
      ? id
      : `${String(rows.length)} rows marked, field says ${String(id)}`;
  });
const showing = (page: Page): Promise<string[]> =>
  page.locator(".command-item").evaluateAll((rows) => rows.filter((row) => row.checkVisibility()).map((row) => row.id));
/** The shortcut the palette listens to by default in this browser. */
const shortcut = (page: Page): Promise<string> =>
  page.evaluate(() => (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "Meta+k" : "Control+k"));

test("without the script it is a dialog of links and buttons, and the field stays hidden", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await showModal(page);
  await expect(page.locator("#field")).toBeHidden();
  await expect(page.locator("#empty")).toBeHidden();
  expect(await showing(page)).toEqual(["orders", "customers", "cafe", "new-order", "dark", "export"]);
  // It sits near the top, so a shorter list leaves the field where it is.
  const top = await page.locator("#p").evaluate((dialog) => dialog.getBoundingClientRect().top);
  expect(top).toBeLessThan(120);
});

test("with the script the field shows, the list is a list box, and the first row is marked", async ({ page }) => {
  const errors = pageErrors(page);
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await expect(page.locator("#field")).toBeVisible();
  await expect(page.locator("#field")).toBeFocused();
  await expect(page.locator("#field")).toHaveAttribute("role", "combobox");
  await expect(page.locator("#field")).toHaveAttribute("aria-controls", "list");
  await expect(page.getByRole("listbox", { name: "Search commands" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Pages" })).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(6);
  expect(await page.locator("#list li").evaluateAll((rows) => rows.map((row) => row.getAttribute("role")))).toEqual(
    Array(6).fill("none"),
  );
  expect(await marked(page)).toBe("orders");
  expect(errors).toEqual([]);
});

test("typing keeps the rows with every word, ignoring case and accents, and marks the best", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.type("ORDER");
  expect(await showing(page)).toEqual(["orders", "new-order"]);
  expect(await marked(page)).toBe("orders");
  // A word that starts the name beats one in the middle of it.
  await page.locator("#field").fill("");
  await page.keyboard.type("or");
  expect(await marked(page)).toBe("orders");
  await page.locator("#field").fill("");
  await page.keyboard.type("order new");
  expect(await showing(page)).toEqual(["new-order"]);
  // A group with nothing left goes too.
  await expect(page.locator("#pages")).toBeHidden();
  // Keywords count, and accents don't.
  await page.locator("#field").fill("");
  await page.keyboard.type("night");
  expect(await showing(page)).toEqual(["dark"]);
  await page.locator("#field").fill("");
  await page.keyboard.type("cafe");
  expect(await showing(page)).toEqual(["cafe"]);
  // The shortcut of a row is not part of its name.
  await page.locator("#field").fill("");
  await page.keyboard.type("n");
  expect(await marked(page)).toBe("new-order");
});

test("when nothing matches, the empty line shows and is read out", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.type("zebra");
  await expect(page.locator("#p")).toHaveAttribute("data-abgin-command", "empty");
  await expect(page.locator("#empty")).toBeVisible();
  await expect(page.locator("#empty")).toHaveAttribute("role", "status");
  await expect(page.locator("#empty")).toHaveText("No results");
  await expect(page.locator("#list")).toBeHidden();
  await expect(page.locator("#field")).not.toHaveAttribute("aria-activedescendant", /.*/);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(page.locator("#p")).toHaveAttribute("data-abgin-command", "");
  await expect(page.locator("#empty")).toBeHidden();
});

test("up and down move the mark, round the ends, past a disabled row", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.press("ArrowDown");
  expect(await marked(page)).toBe("customers");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  // From the first row up to the last one that works: Export to PDF is disabled.
  expect(await marked(page)).toBe("dark");
  await page.keyboard.press("ArrowDown");
  expect(await marked(page)).toBe("orders");
  // The keyboard never leaves the field.
  await expect(page.locator("#field")).toBeFocused();
});

test("Enter runs the marked row after the palette closes, so what it opens keeps the focus", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await page.locator("#new-order").evaluate((row) => {
    row.addEventListener("click", () => {
      document.body.dataset["ran"] = String((document.getElementById("p") as HTMLDialogElement).open);
      (document.getElementById("other") as HTMLDialogElement).showModal();
    });
  });
  await page.locator("#opener").click();
  expect(await isOpen(page)).toBe(true);
  await page.keyboard.type("new");
  await page.keyboard.press("Enter");
  // The handler saw the palette already closed.
  await expect(page.locator("body")).toHaveAttribute("data-ran", "false");
  expect(await isOpen(page, "other")).toBe(true);
  await expect(page.locator("#inside")).toBeFocused();
});

test("Enter on a link goes there", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.type("cust");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("#customers-page");
  expect(await isOpen(page)).toBe(false);
});

test("a click on a row runs it and closes the palette; the pointer marks the row it moves over", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await page.locator("#dark").evaluate((row) => {
    row.addEventListener("click", () => {
      document.body.dataset["ran"] = "dark";
    });
  });
  await showModal(page);
  await page.locator("#customers").hover();
  expect(await marked(page)).toBe("customers");
  await page.locator("#dark").click();
  await expect(page.locator("body")).toHaveAttribute("data-ran", "dark");
  expect(await isOpen(page)).toBe(false);
  // The pointer can't run a disabled row.
  await showModal(page);
  await page.locator("#export").click({ force: true });
  expect(await isOpen(page)).toBe(true);
});

test("Escape clears the field first, then closes the palette", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.type("dark");
  await page.keyboard.press("Escape");
  await expect(page.locator("#field")).toHaveValue("");
  expect(await showing(page)).toHaveLength(6);
  expect(await isOpen(page)).toBe(true);
  await page.keyboard.press("Escape");
  expect(await isOpen(page)).toBe(false);
});

test("each time it opens the field is empty and the list starts from the top", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.type("dark");
  await page.keyboard.press("ArrowDown");
  await page.locator("#p").evaluate((dialog) => {
    (dialog as HTMLDialogElement).close();
  });
  await showModal(page);
  await expect(page.locator("#field")).toHaveValue("");
  expect(await marked(page)).toBe("orders");
  // Text the page puts in the field as it opens stays.
  await page.locator("#p").evaluate((dialog) => {
    (dialog as HTMLDialogElement).close();
    (dialog as HTMLDialogElement).showModal();
    const field = document.getElementById("field") as HTMLInputElement;
    field.value = "cust";
    field.dispatchEvent(new Event("input"));
  });
  await expect(page.locator("#field")).toHaveValue("cust");
  expect(await showing(page)).toEqual(["customers"]);
});

test("the shortcut opens and closes it from anywhere, but a plain key is left to text fields", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  const keys = await shortcut(page);
  await page.locator("#opener").focus();
  await page.keyboard.press(keys);
  expect(await isOpen(page)).toBe(true);
  await expect(page.locator("#field")).toBeFocused();
  await page.keyboard.press(keys);
  expect(await isOpen(page)).toBe(false);

  // Other keys, named on the dialog.
  await page.locator("#p").evaluate((dialog) => {
    dialog.setAttribute("aria-keyshortcuts", "/");
  });
  await page.evaluate(async () => {
    const { command } = await import("@abgin/ui/command");
    command.unmount(document.getElementById("p")!);
    command.mount(document.getElementById("p")!);
  });
  await page.locator("#elsewhere").focus();
  await page.keyboard.press("/");
  expect(await isOpen(page)).toBe(false);
  await expect(page.locator("#elsewhere")).toHaveValue("/");
  await page.locator("#opener").focus();
  await page.keyboard.press("/");
  expect(await isOpen(page)).toBe(true);
  // In the palette's own field, "/" is typed.
  await page.keyboard.press("/");
  await expect(page.locator("#field")).toHaveValue("/");
});

test("rows added later are searched too", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  await page.keyboard.type("rose");
  await expect(page.locator("#p")).toHaveAttribute("data-abgin-command", "empty");
  await page.locator("#pages ul").evaluate((list) => {
    list.insertAdjacentHTML("beforeend", '<li><a class="command-item" id="roses" href="#roses">Rose Coffee</a></li>');
  });
  await expect(page.locator("#roses")).toHaveAttribute("role", "option");
  await expect(page.locator("#p")).toHaveAttribute("data-abgin-command", "");
  expect(await marked(page)).toBe("roses");
});

test("the page behind doesn't scroll while the palette is open", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("visible");
});

test("unmounting puts every attribute back", async ({ page }) => {
  await open(page, SHEETS, PALETTE());
  const before = await page.locator("#p").evaluate((dialog) => dialog.outerHTML);
  await mount(page);
  await page.evaluate(async () => {
    const { command } = await import("@abgin/ui/command");
    command.unmount(document.getElementById("p")!);
  });
  expect(await page.locator("#p").evaluate((dialog) => dialog.outerHTML)).toBe(before);
});

test("right to left, the magnifying glass and the text start at the right", async ({ page }) => {
  await open(page, SHEETS, PALETTE('dir="rtl"'));
  await mount(page);
  await showModal(page);
  const [start, end] = await page
    .locator("#field")
    .evaluate((field) => [getComputedStyle(field).paddingRight, getComputedStyle(field).paddingLeft]);
  expect(Number.parseFloat(start)).toBeGreaterThan(Number.parseFloat(end));
  const glass = await page.evaluate(() => {
    const dialog = document.getElementById("p")!;
    const box = dialog.getBoundingClientRect();
    return box.right - Number.parseFloat(getComputedStyle(dialog, "::before").right) - box.left;
  });
  expect(glass).toBeGreaterThan(500);
});

test("forced colors give the marked row the highlight", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright emulates forced colors in Chromium");
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, SHEETS, PALETTE());
  await mount(page);
  await showModal(page);
  const [row, highlight] = await page.locator("#orders").evaluate((item) => {
    const probe = document.createElement("i");
    probe.style.backgroundColor = "Highlight";
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [getComputedStyle(item).backgroundColor, color];
  });
  expect(row).toBe(highlight);
});

test("in the overlays example, typing and Enter run an action, and a row can open a drawer", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/tests/browser/.generated/overlays.html");
  await page.getByRole("button", { name: "Search this page" }).click();
  const palette = page.getByRole("dialog", { name: "Search this page" });
  await expect(palette).toBeVisible();
  await page.keyboard.type("night");
  await page.keyboard.press("Enter");
  await expect(page.locator("#command-status")).toHaveText("Dark mode is on");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.keyboard.press(await shortcut(page));
  await expect(palette).toBeVisible();
  await page.keyboard.type("notes");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Review notes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Close review notes" })).toBeFocused();
  expect(errors).toEqual([]);
});

for (const design of ["standard", "glass"] as const)
  for (const theme of ["light", "dark"] as const)
    test(`the palette meets automated accessibility checks (${design}, ${theme})`, async ({ page }) => {
      await open(page, SHEETS);
      await page.evaluate(
        ([design, theme]) => {
          Object.assign(document.documentElement.dataset, { design, theme });
        },
        [design, theme] as const,
      );
      await page.evaluate((html) => {
        document.body.innerHTML = `<main>${html}</main>`;
      }, PALETTE());
      await mount(page);
      await showModal(page);
      await page.keyboard.type("o");
      // The palette fades in; read its colors once it is all there, not halfway.
      await page
        .locator("#p")
        .evaluate((dialog) => Promise.all(dialog.getAnimations({ subtree: true }).map((a) => a.finished)));
      const results = await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze();
      expect(results.violations).toEqual([]);
    });

test("moving the mark scrolls only the list, never the page, also for a palette shown in the page", async ({
  page,
}) => {
  // Without motion, so the palette doesn't grow in while the rows are measured.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, SHEETS, PALETTE());
  await page.evaluate(() => {
    const list = document.querySelector("#actions ul") as HTMLElement;
    for (let i = 0; i < 30; i++)
      list.insertAdjacentHTML(
        "beforeend",
        `<li><button type="button" class="command-item" id="r${String(i)}">Row ${String(i)}</button></li>`,
      );
    // Shown in place, in the flow of a long page, as a sample in the docs is.
    const dialog = document.getElementById("p") as HTMLDialogElement;
    dialog.style.cssText = "position: static; margin-block: 60vh";
    dialog.show();
    // Its list runs past the bottom of the window, where bringing a row into view used to scroll the page.
    window.scrollTo(0, dialog.getBoundingClientRect().top + window.scrollY - (window.innerHeight - 260));
  });
  await mount(page);
  await page.locator("#field").focus();
  const before = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowDown");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  // The marked row shows whole inside the list, which scrolled to it.
  const where = (): Promise<string> =>
    page.evaluate(() => {
      const list = document.getElementById("list") as HTMLElement;
      const id = document.getElementById("field")?.getAttribute("aria-activedescendant") ?? "";
      const l = list.getBoundingClientRect();
      const r = document.getElementById(id)?.getBoundingClientRect();
      const inside = !!r && r.top >= l.top - 1 && r.bottom <= l.bottom + 1;
      return `${id} ${inside ? "inside" : "outside"}, scrolled ${list.scrollTop > 0 ? "yes" : "no"}`;
    });
  await expect.poll(where).toBe("r15 inside, scrolled yes");
});

test('data-shortcut="none" leaves the shortcut to the page', async ({ page }) => {
  await open(page, SHEETS, PALETTE('data-shortcut="none"'));
  await mount(page);
  await page.evaluate(() => {
    const w = window as unknown as { heard: number };
    w.heard = 0;
    document.addEventListener("keydown", (event) => {
      if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey) && !event.defaultPrevented) w.heard++;
    });
  });
  await page.locator("#opener").focus();
  await page.keyboard.press(await shortcut(page));
  expect(await isOpen(page)).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { heard: number }).heard)).toBe(1);
  // It still opens from its button.
  await page.locator("#opener").click();
  expect(await isOpen(page)).toBe(true);
});

test("a row marked while the palette grows in lands whole in the list", async ({ page }) => {
  // With motion: the palette opens from a little smaller, and rows measured on screen then are smaller too.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, SHEETS, PALETTE());
  await page.evaluate(() => {
    const list = document.querySelector("#actions ul") as HTMLElement;
    for (let i = 0; i < 30; i++)
      list.insertAdjacentHTML(
        "beforeend",
        `<li><button type="button" class="command-item" id="r${String(i)}">Row ${String(i)}</button></li>`,
      );
  });
  await mount(page);
  // Hold the opening at its start, so every key below is pressed while the palette is still small.
  const scale = await page.evaluate(() => {
    const dialog = document.getElementById("p") as HTMLDialogElement;
    dialog.showModal();
    for (const animation of document.getAnimations()) animation.pause();
    return dialog.getBoundingClientRect().width / dialog.offsetWidth;
  });
  expect(scale).toBeLessThan(0.99);
  for (let i = 0; i < 25; i++) await page.keyboard.press("ArrowDown");
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) animation.play();
  });
  await page.waitForFunction(() => document.getAnimations().length === 0);
  const where = await page.evaluate(() => {
    const list = document.getElementById("list") as HTMLElement;
    const id = document.getElementById("field")?.getAttribute("aria-activedescendant") ?? "";
    const l = list.getBoundingClientRect();
    const r = document.getElementById(id)!.getBoundingClientRect();
    // How far the row ends above the bottom of the list: no less than nothing, and no more than its scroll padding.
    const gap = l.bottom - list.clientTop - r.bottom;
    const pad = Number.parseFloat(getComputedStyle(list).scrollPaddingBlockEnd) || 0;
    return `${id} ${gap >= -0.5 && gap <= pad + 0.5 ? "at the bottom, whole" : `${String(Math.round(gap))} px from the bottom`}`;
  });
  // The 25th row that can be marked shows whole, at the bottom of the list, as it would with no motion.
  expect(where).toBe("r20 at the bottom, whole");
});
