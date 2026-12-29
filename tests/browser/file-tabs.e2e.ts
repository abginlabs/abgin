// File tabs (docs/components/file-tabs.md): people close them, sort them and take them to another pane or its edge, and an
// app may do all of it itself.

import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const SHEETS = [
  CSS.standard,
  ...["split", "sortable", "file-tabs"].map((name) => `/packages/css/dist/components/${name}.css`),
];
const pane = (id: string, names: readonly string[]): string =>
  `<div class="split-pane" id="${id}" style="--ab-split-min: 100px"><div class="tabs file-tabs" style="block-size: 100%">
   <div class="tabs-list" role="tablist" aria-label="${id}" data-sort-group="files">${names
     .map(
       (name, k) =>
         `<button type="button" class="tab" role="tab" aria-selected="${String(!k)}" aria-controls="p-${name}" data-sort-id="${name}">file ${name}</button>`,
     )
     .join("")}</div>
   ${names.map((name, k) => `<div class="tabs-panel" role="tabpanel" id="p-${name}"${k ? " hidden" : ""}>in ${name}</div>`).join("")}</div></div>`;

async function show(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(
    page,
    SHEETS,
    `<div class="split" id="split" style="inline-size: 801px; block-size: 300px">${pane("left", ["a", "b", "c"])}${pane("right", ["d"])}</div>`,
  );
  await page.evaluate(async () => {
    const { split } = await import("@abgin/ui/split");
    const { fileTabs } = await import("@abgin/ui/file-tabs");
    split.mount(document.querySelector<HTMLElement>(".split")!);
    for (const each of document.querySelectorAll<HTMLElement>(".file-tabs")) fileTabs.mount(each);
  });
}
/** The tabs of each pane that isn't a split itself, with a star at the chosen one, and what the pane shows. */
const now = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll(".split-pane:not(.split)")]
      .map((each) => {
        const names = [...each.querySelectorAll('[role="tab"]')].map(
          (tab) => (tab.getAttribute("aria-selected") === "true" ? "*" : "") + (tab.textContent.at(-1) ?? ""),
        );
        const shown = [...each.querySelectorAll(".tabs-panel:not([hidden])")].map((panel) => panel.textContent.at(-1));
        return `${names.join("")}:${shown.join("")}`;
      })
      .join(" "),
  );
const tab = (page: Page, name: string) => page.locator(`#split .tab[data-sort-id="${name}"]`);
async function drag(page: Page, name: string, x: number, y: number): Promise<void> {
  const [box, all] = [await tab(page, name).boundingBox(), await page.locator("#split").boundingBox()];
  if (!box || !all) throw new Error("Nothing to drag.");
  await page.mouse.move(box.x + 14, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 24, box.y + box.height / 2 + 4, { steps: 2 });
  await page.mouse.move(all.x + x, all.y + y, { steps: 6 });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.mouse.up();
  await expect(page.locator(".sortable-layer")).toHaveCount(0);
}

test("tabs close, and move to another pane, to the edge of one and back", async ({ page }) => {
  const errors = pageErrors(page);
  await show(page);
  await tab(page, "b").hover();
  await tab(page, "b").locator(".file-tabs-close").click();
  await expect.poll(() => now(page)).toBe("*ac:a *d:d");
  // The middle of a pane is its list, and an edge a new pane.
  await drag(page, "a", 600, 150);
  await expect.poll(() => now(page)).toBe("*c:c d*a:a");
  await drag(page, "a", 600, 290);
  await expect.poll(() => now(page)).toBe("*c:c *d:d *a:a");
  expect(await page.locator("#right").evaluate((el) => el.parentElement!.classList.contains("split-vertical"))).toBe(
    true,
  );
  // The last tab of a pane takes the pane with it.
  await drag(page, "a", 200, 150);
  await expect.poll(() => now(page)).toBe("c*a:a *d:d");

  await tab(page, "a").focus();
  await page.keyboard.press("Control+Shift+ArrowLeft");
  await expect.poll(() => now(page)).toBe("*ac:a *d:d");
  await page.keyboard.press("Delete");
  await expect.poll(() => now(page)).toBe("*c:c *d:d");
  await expect(tab(page, "c")).toBeFocused();
  expect(errors).toEqual([]);
});

test("an app that cancels the events decides itself, and an unsaved tab says so", async ({ page }) => {
  await show(page);
  await page.evaluate(() => {
    const told: string[] = [];
    Object.assign(window, { told });
    for (const name of ["abgin:file-close", "abgin:file-split"])
      document.addEventListener(name, (event) => {
        const { id, side = "" } = (event as CustomEvent<{ id: string; side?: string }>).detail;
        told.push(`${name.slice(11)} ${id} ${side}`.trim());
        event.preventDefault();
      });
    document.querySelector('[data-sort-id="c"]')!.setAttribute("data-unsaved", "");
  });
  await expect(tab(page, "c")).toHaveAttribute("aria-description", "Not saved");
  await tab(page, "c").click({ button: "middle" });
  await drag(page, "a", 790, 200);
  expect(await page.evaluate(() => (window as unknown as { told: string[] }).told)).toEqual(["close c", "split a end"]);
  expect(await now(page)).toBe("*abc:a *d:d");
});
