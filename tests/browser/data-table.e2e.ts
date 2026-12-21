// Data table (docs/components/data-table.md): a plain table in a section, and what @abgin/ui/data-table adds to it: sorting,
// choosing rows, search, filters and pages, rows that open or lead somewhere, columns that stay, and what shows without rows.
// Everything works on the rows in the page; with data-rows="server" it only asks, with one event.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CSS, open, pageErrors } from "./helpers.ts";

const sheet = (name: string): string => `/packages/css/dist/components/${name}.css`;
const SHEETS = [CSS.standard, ...["data-table", "search", "empty-state", "skeleton"].map(sheet)];

const NAMES = ["Mina Rahimi", "Contoso", "Fabrikam", "Omid Karimi", "Émile Zola", "Sara Lind", "علي كريمي"];
const STATUS = ["Paid", "Late", "Waiting"];
/** Order `i`: numbers go up, totals don't, and every third order is late. */
const total = (i: number): number => ((i * 37) % 23) * 10 + 5;

interface Has {
  readonly rows?: number;
  /** Rows on a page. */
  readonly size?: number;
  readonly classes?: string;
  readonly attributes?: string;
  /** More columns than fit. */
  readonly wide?: boolean;
  readonly foot?: boolean;
}

function markup(has: Has = {}): string {
  const { rows = 12, size = 5, classes = "", attributes = "", wide = false, foot = false } = has;
  const extra = wide ? Array.from({ length: 9 }, (_, i) => `Extra column ${String(i)}`) : [];
  const row = (i: number): string => `<tr id="r${String(i)}">
    <td class="data-table-select"><input class="checkbox" type="checkbox" aria-label="Order ${String(i)}"></td>
    <td class="data-table-open"><button type="button" class="data-table-toggle" aria-expanded="false" aria-controls="d${String(i)}" aria-label="What is in order ${String(i)}"></button></td>
    <th scope="row"><a class="data-table-row-link" href="#order-${String(i)}">${String(i)}</a></th>
    <td>${NAMES[i % NAMES.length] ?? ""}</td>
    <td><time datetime="2026-12-${String(28 - i).padStart(2, "0")}">Dec ${String(28 - i)}</time></td>
    <td>${STATUS[i % 3] ?? ""}</td>
    ${extra.map((name) => `<td>${name}</td>`).join("")}
    <td class="data-table-end">$${total(i).toLocaleString("en")}.00</td>
    <td class="data-table-fit"><div class="dropdown"><button type="button" class="btn btn-ghost btn-sm" popovertarget="m${String(i)}" aria-label="Actions for order ${String(i)}">…</button>
      <div popover id="m${String(i)}" class="dropdown-menu"><ul class="menu"><li><a class="menu-item" href="#edit">Edit</a></li></ul></div></div></td></tr>
    <tr class="data-table-details" id="d${String(i)}" hidden><td colspan="${String(8 + extra.length)}"><div>Two chairs</div></td></tr>`;
  const sort = (name: string, more = ""): string =>
    `<th scope="col" ${more}><button type="button" class="data-table-sort">${name}</button></th>`;
  return `<style>body { margin: 0; padding: 16px }</style>
  <section class="data-table ${classes}" id="t" aria-labelledby="orders" ${attributes}>
    <header class="data-table-bar"><h2 class="data-table-title" id="orders">Orders</h2>
      <div class="data-table-actions"><button type="button" class="btn btn-sm">New order</button></div></header>
    <div class="data-table-bar data-table-selection" role="group" aria-label="Selected orders" hidden>
      <p class="data-table-count"><span>0</span> selected</p>
      <button type="button" class="btn btn-ghost btn-sm data-table-clear">Clear</button></div>
    <div class="data-table-tools" hidden>
      <form class="search search-sm" role="search"><input class="search-input" type="search" aria-label="Search orders">
        <button class="search-clear" type="reset" aria-label="Clear search">×</button></form>
      <select class="select select-sm" data-column="status" aria-label="Status"><option value="">Any status</option>${STATUS.map((s) => `<option>${s}</option>`).join("")}</select></div>
    <div class="table-scroll" role="group" aria-labelledby="orders" tabindex="0"><table class="table">
      <thead><tr><th scope="col" class="data-table-select"><input class="checkbox" type="checkbox" aria-label="All orders"></th>
        <td class="data-table-open"></td>${sort("Order", 'data-sort="number"')}${sort("Customer")}
        ${sort("Date", 'data-sort="date" data-from="sm"')}${sort("Status", 'data-column="status"')}
        ${extra.map((name) => `<th scope="col">${name}</th>`).join("")}${sort("Total", 'data-sort="number" class="data-table-end"')}
        <th scope="col" class="data-table-fit"><span class="visually-hidden">Actions</span></th></tr></thead>
      <tbody>${Array.from({ length: rows }, (_, i) => row(i)).join("")}</tbody>
      ${foot ? `<tfoot><tr><td></td><td></td><th scope="row">All</th><td></td><td></td><td></td>${extra.map(() => "<td></td>").join("")}<td class="data-table-end">$999.00</td><td></td></tr></tfoot>` : ""}
    </table></div>
    <div class="empty-state data-table-none" hidden><h3 class="empty-state-title">No orders found</h3>
      <button type="button" class="btn btn-sm data-table-reset">Show all orders</button></div>
    <div class="empty-state data-table-empty" hidden><h3 class="empty-state-title">No orders yet</h3></div>
    <div class="data-table-foot" hidden><p class="data-table-range"><span></span> of <span></span></p>
      <label>Rows <select class="select select-sm data-table-size"><option>${String(size)}</option><option>50</option></select></label>
      <nav class="pagination pagination-sm" aria-label="Pages of orders"><ul>
        <li><button type="button" data-page="previous" aria-label="Previous page">‹</button></li>
        <li><button type="button" data-page="next" aria-label="Next page">›</button></li></ul></nav></div>
  </section>`;
}

/** Opens the table, mounts it, and waits for the part that is loaded later. */
async function start(page: Page, has: Has = {}, sheets = SHEETS): Promise<void> {
  await open(page, sheets, markup(has));
  await page.evaluate(async () => {
    const log: { type: string; detail: Record<string, unknown> }[] = [];
    (window as unknown as { log: typeof log }).log = log;
    for (const type of ["abgin:rows", "abgin:select", "abgin:expand"])
      document.addEventListener(type, (event) => {
        const { rows, ...detail } = (event as CustomEvent<Record<string, unknown>>).detail;
        // Elements don't leave the page.
        for (const key of ["row", "details"]) Reflect.deleteProperty(detail, key);
        log.push({ type, detail: rows ? { count: (rows as unknown[]).length } : detail });
      });
    const { dataTable } = await import("@abgin/ui/data-table");
    dataTable.mount(document.getElementById("t")!);
  });
  // Not `toBeVisible`: where that has to look more than once, Playwright's Firefox crashes when axe runs afterwards, also on
  // a page of plain HTML without Abgin.
  await page.waitForFunction(() => document.querySelector(".data-table-tools")?.checkVisibility());
}
const log = (page: Page, type: string): Promise<Record<string, unknown>[]> =>
  page.evaluate(
    (type) =>
      (window as unknown as { log: { type: string; detail: Record<string, unknown> }[] }).log
        .filter((each) => each.type === type)
        .map((each) => each.detail),
    type,
  );
/** The numbers of the orders that show, in order. */
const shown = (page: Page): Promise<number[]> =>
  page
    .locator("#t tbody > tr:not([hidden], .data-table-details, .data-table-waiting) > th")
    .allTextContents()
    .then((all) => all.map(Number));
const range = (page: Page): Promise<string | null> => page.locator(".data-table-range").textContent();
const box = async (page: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }> => {
  const found = await page.locator(selector).first().boundingBox();
  if (!found) throw new Error(`${selector} does not show`);
  return found;
};

test("without the script it is a plain table that reads and scrolls", async ({ page }) => {
  await open(page, SHEETS, markup({ rows: 3 }));
  expect(await shown(page)).toEqual([0, 1, 2]);
  // What needs the script does not show.
  for (const part of [".data-table-tools", ".data-table-foot", ".data-table-selection", ".data-table-none"])
    await expect(page.locator(part)).toBeHidden();
});

test("a title sorts its column by number, date or word, and says how", async ({ page }) => {
  await start(page, { size: 50 });
  const by = page.locator("thead th", { has: page.locator(".data-table-sort") });
  await by.filter({ hasText: "Total" }).click();
  const up = Array.from({ length: 12 }, (_, i) => i).sort((a, b) => total(a) - total(b));
  expect(await shown(page)).toEqual(up);
  await expect(by.filter({ hasText: "Total" })).toHaveAttribute("aria-sort", "ascending");
  // Safari does not focus a button that is clicked.
  await by.filter({ hasText: "Total" }).getByRole("button").focus();
  await page.keyboard.press("Enter");
  expect(await shown(page)).toEqual(up.toReversed());
  await expect(by.filter({ hasText: "Total" })).toHaveAttribute("aria-sort", "descending");
  await by.filter({ hasText: "Date" }).click();
  expect(await shown(page)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  expect(await page.locator("[aria-sort]").count()).toBe(1);
  await by.filter({ hasText: "Customer" }).click();
  // Contoso, Émile, Fabrikam: an accent does not move a name to the end. Rows of one name keep the order they had.
  expect((await shown(page)).slice(0, 5)).toEqual([8, 1, 11, 4, 9]);
  // The details of a row went with it.
  expect(await page.evaluate(() => document.getElementById("r4")?.nextElementSibling?.id)).toBe("d4");
});

test("the head checks every row on show, Shift checks the ones between, and the bar counts them", async ({ page }) => {
  await start(page);
  const head = page.locator("thead .checkbox");
  const bar = page.locator(".data-table-selection");
  const mixed = (): Promise<boolean> => head.evaluate((box) => (box as HTMLInputElement).indeterminate);
  await page.getByLabel("Order 1", { exact: true }).click();
  await expect(bar).toBeVisible();
  await expect(page.locator(".data-table-count")).toHaveText("1 selected");
  await expect(page.locator("#r1")).toHaveAttribute("aria-selected", "true");
  expect(await mixed()).toBe(true);
  await page.getByLabel("Order 3", { exact: true }).click({ modifiers: ["Shift"] });
  await expect(page.locator(".data-table-count")).toHaveText("3 selected");
  await expect(page.locator("#r2")).toHaveAttribute("aria-selected", "true");
  await head.click();
  await expect(page.locator(".data-table-count")).toHaveText("5 selected");
  expect(await mixed()).toBe(false);
  await expect(head).toBeChecked();
  await page.locator(".data-table-clear").click();
  await expect(bar).toBeHidden();
  await expect(head).not.toBeChecked();
  expect((await log(page, "abgin:select")).map((each) => each["count"])).toEqual([1, 3, 5, 0]);
});

test("the bar of chosen rows takes the place of the title without moving the rows", async ({ page }) => {
  await start(page);
  const before = await box(page, "#r0");
  await page.getByLabel("Order 0", { exact: true }).click();
  await expect(page.locator(".data-table-title")).toBeHidden();
  expect((await box(page, "#r0")).y).toBeCloseTo(before.y, 0);
});

test("pages: numbers, previous and next, the size of a page, and the keyboard keeps its place", async ({ page }) => {
  await start(page);
  const nav = page.locator(".pagination");
  const previous = page.getByLabel("Previous page");
  const next = page.getByLabel("Next page");
  expect(await range(page)).toBe("1–5 of 12");
  await expect(previous).toHaveAttribute("aria-disabled", "true");
  await next.click();
  expect(await shown(page)).toEqual([5, 6, 7, 8, 9]);
  await expect(nav.locator("[aria-current]")).toHaveText("2");
  await nav.getByRole("button", { name: "3", exact: true }).focus();
  await page.keyboard.press("Enter");
  expect(await range(page)).toBe("11–12 of 12");
  await expect(nav.locator("[aria-current]")).toBeFocused();
  await expect(next).toHaveAttribute("aria-disabled", "true");
  await next.click({ force: true });
  expect(await range(page)).toBe("11–12 of 12");
  await page.locator(".data-table-size").selectOption("50");
  expect((await shown(page)).length).toBe(12);
  expect(await range(page)).toBe("1–12 of 12");
});

test("search and filters work together, forgive accents and letter forms, and start at the first page", async ({
  page,
}) => {
  await start(page);
  const field = page.getByLabel("Search orders");
  await page.getByLabel("Next page").click();
  await field.fill("emile");
  expect(await shown(page)).toEqual([4, 11]);
  await field.fill("علی کریمی");
  expect(await shown(page)).toEqual([6]);
  // Every word has to be somewhere in the row.
  await field.fill("karimi late");
  expect(await shown(page)).toEqual([10]);
  await field.fill("");
  await page.getByLabel("Status", { exact: true }).selectOption("Late");
  expect(await shown(page)).toEqual([1, 4, 7, 10]);
  await expect(page.locator(".data-table-none")).toBeHidden();
  await field.fill("nobody");
  await expect(page.getByText("No orders found")).toBeVisible();
  await expect(page.locator(".data-table-foot")).toBeHidden();
  await page.getByRole("button", { name: "Show all orders" }).click();
  expect(await range(page)).toBe("1–5 of 12");
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await field.fill("sara");
  await page.getByLabel("Clear search").click();
  await expect.poll(() => range(page)).toBe("1–5 of 12");
});

test("a row opens its details from the keyboard, and they come and go with their row", async ({ page }) => {
  await start(page);
  const toggle = page.getByLabel("What is in order 1", { exact: true });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#d1")).toBeVisible();
  await page.getByLabel("Next page").click();
  await expect(page.locator("#d1")).toBeHidden();
  await page.getByLabel("Previous page").click();
  await expect(page.locator("#d1")).toBeVisible();
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#d1")).toBeHidden();
  expect((await log(page, "abgin:expand")).map((each) => each["expanded"])).toEqual([true, false]);
  // Opening details is not following the row.
  expect(new URL(page.url()).hash).toBe("");
});

test("a click anywhere on a row follows its link, and its buttons and checkbox keep their own", async ({ page }) => {
  await start(page);
  await page.getByLabel("Order 2", { exact: true }).click();
  await page.getByLabel("Actions for order 2").click();
  expect(new URL(page.url()).hash).toBe("");
  await page.keyboard.press("Escape");
  await page.locator("#r2 > td").nth(2).click();
  await expect.poll(() => new URL(page.url()).hash).toBe("#order-2");
  // One link in each row for the keyboard, not a row that pretends to be one.
  expect(await page.locator("#t tr[tabindex], #t tr[role=link]").count()).toBe(0);
});

test("a menu in a cell shows whole over the table that scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 600 });
  await start(page, { wide: true, classes: "data-table-pin-end", rows: 3 });
  await expect(page.locator("#t")).toHaveAttribute("data-abgin-data-table", "scrolls");
  await page.getByLabel("Actions for order 2").click();
  await page.waitForTimeout(400);
  expect(
    await page.locator("#m2").evaluate((menu) => {
      const { left, right, top, bottom } = menu.getBoundingClientRect();
      const inset = 4;
      const [x, y] = [(left + right) / 2, (top + bottom) / 2];
      // The middle of each edge: a corner is round.
      return [
        [left + inset, y],
        [right - inset, y],
        [x, top + inset],
        [x, bottom - inset],
      ].every(([x, y]) => menu.contains(document.elementFromPoint(x ?? 0, y ?? 0)));
    }),
  ).toBe(true);
});

for (const dir of ["ltr", "rtl"] as const)
  test(`the first and last columns and the totals stay while the rest scrolls, ${dir}`, async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 420 });
    await start(page, {
      wide: true,
      foot: true,
      rows: 30,
      size: 50,
      classes: "data-table-pin-start data-table-pin-end data-table-pin-foot",
      attributes: `dir="${dir}" style="--ab-data-table-height: 260px"`,
    });
    const places = async (): Promise<number[]> =>
      Promise.all(
        ["#r0 > td.data-table-select", "#r0 > th", "#r0 > .data-table-fit"].map(async (s) => (await box(page, s)).x),
      );
    const before = await places();
    const middle = (await box(page, "#r0 > td:nth-child(4)")).x;
    const head = await box(page, "#t thead");
    const foot = await box(page, "#t tfoot");
    await page.locator(".table-scroll").evaluate(
      (scroller, sign) => {
        scroller.scrollTo(180 * sign, 120);
      },
      dir === "rtl" ? -1 : 1,
    );
    await page.waitForTimeout(100);
    const after = await places();
    for (const [i, x] of after.entries()) expect(Math.abs(x - (before[i] ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((await box(page, "#r0 > td:nth-child(4)")).x - middle)).toBeGreaterThan(150);
    expect((await box(page, "#t thead")).y).toBeCloseTo(head.y, 0);
    expect((await box(page, "#t tfoot")).y).toBeCloseTo(foot.y, 0);
    // The columns pass under the ones that stay: nothing of them shows through.
    expect(
      await page.locator("#r6 > th").evaluate((cell) => {
        const { left, right, top, height } = cell.getBoundingClientRect();
        return cell.contains(document.elementFromPoint((left + right) / 2, top + height / 2));
      }),
    ).toBe(true);
  });

test("where the columns fit, the head stays at the top of the page", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 400 });
  await start(page, { rows: 28, size: 50 });
  await expect(page.locator("#t")).toHaveAttribute("data-abgin-data-table", "fits");
  await page.evaluate(() => {
    scrollTo(0, 500);
  });
  await expect.poll(async () => (await box(page, ".data-table-bar")).y).toBe(0);
  const bar = await box(page, ".data-table-bar");
  expect((await box(page, "#t thead")).y).toBeCloseTo(bar.height, 0);
});

test("a narrow table does without its less important columns, and a phone gets blocks with labels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await start(page, { rows: 3 });
  const date = page.locator("#r0 > td", { has: page.locator("time") });
  await expect(date).toBeVisible();
  await page.setViewportSize({ width: 600, height: 700 });
  await expect(date).toBeHidden();
  await page.setViewportSize({ width: 360, height: 700 });
  await expect(page.locator("#t")).toHaveAttribute("data-abgin-data-table", "stacked");
  expect(
    await page.locator("#r0 > td[data-label=Customer]").evaluate((cell) => getComputedStyle(cell, "::before").content),
  ).toContain("Customer");
  // It still reads as a table, and nothing sticks out.
  await expect(page.getByRole("row").nth(1)).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("while it loads, skeletons take the place of the rows, and nothing moves", async ({ page }) => {
  await start(page);
  const before = await box(page, "#t");
  const set = (busy: boolean): Promise<void> =>
    page.locator("#t").evaluate((table, busy) => {
      if (busy) table.setAttribute("aria-busy", "true");
      else table.removeAttribute("aria-busy");
    }, busy);
  await set(true);
  await expect(page.locator(".data-table-waiting .skeleton").first()).toBeVisible();
  expect(await shown(page)).toEqual([]);
  expect(await page.locator(".data-table-waiting:not([aria-hidden=true])").count()).toBe(0);
  expect(Math.abs((await box(page, "#t")).height - before.height)).toBeLessThanOrEqual(1);
  await set(false);
  await expect(page.locator(".data-table-waiting")).toHaveCount(0);
  expect(await shown(page)).toEqual([0, 1, 2, 3, 4]);
});

test("a table with nothing in it says so", async ({ page }) => {
  await start(page, { rows: 0 });
  await expect(page.getByText("No orders yet")).toBeVisible();
  await expect(page.getByText("No orders found")).toBeHidden();
  await expect(page.locator(".data-table-foot")).toBeHidden();
});

test('data-rows="server" asks for rows and leaves the ones there alone', async ({ page }) => {
  await start(page, { rows: 5, attributes: 'data-rows="server" data-total="230"' });
  expect(await range(page)).toBe("1–5 of 230");
  await page.getByLabel("Next page").click();
  await page.locator(".data-table-sort", { hasText: "Total" }).click();
  await page.getByLabel("Status", { exact: true }).selectOption("Paid");
  await page.getByLabel("Search orders").pressSequentially("mina", { delay: 20 });
  await expect.poll(async () => (await log(page, "abgin:rows")).length).toBe(4);
  const sort = { column: "6", direction: "ascending" };
  expect(await log(page, "abgin:rows")).toEqual([
    { reason: "page", sort: null, search: "", filters: {}, page: 2, size: 5 },
    { reason: "sort", sort, search: "", filters: {}, page: 1, size: 5 },
    { reason: "filter", sort, search: "", filters: { status: ["Paid"] }, page: 1, size: 5 },
    // One question when the typing pauses, not one for each letter.
    { reason: "search", sort, search: "mina", filters: { status: ["Paid"] }, page: 1, size: 5 },
  ]);
  expect(await shown(page)).toEqual([0, 1, 2, 3, 4]);
  // The answer: other rows, and how many there are now.
  await page.locator("#t").evaluate((table: HTMLElement) => {
    table.querySelector("tbody")!.innerHTML =
      "<tr><td></td><td></td><th>77</th><td>Mina</td><td></td><td>Paid</td><td>$1</td><td></td></tr>";
    table.dataset["total"] = "1";
  });
  await expect.poll(() => range(page)).toBe("1 of 1");
  expect(await shown(page)).toEqual([77]);
});

test("an application can answer one question itself, with preventDefault", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    document.addEventListener("abgin:rows", (event) => {
      if ((event as CustomEvent<{ reason: string }>).detail.reason === "sort") event.preventDefault();
    });
  });
  await page.locator(".data-table-sort", { hasText: "Date" }).click();
  expect(await shown(page)).toEqual([0, 1, 2, 3, 4]);
  await page.getByLabel("Next page").click();
  expect(await shown(page)).toEqual([5, 6, 7, 8, 9]);
});

test("unmounting leaves a plain table, with no error", async ({ page }) => {
  const errors = pageErrors(page);
  await start(page);
  await page.evaluate(async () => {
    const { dataTable } = await import("@abgin/ui/data-table");
    dataTable.unmount(document.getElementById("t")!);
  });
  await expect(page.locator("#t")).not.toHaveAttribute("data-abgin-data-table");
  expect(errors).toEqual([]);
});

for (const design of ["standard", "glass", "neumorphism", "clay", "jelly", "skeuo"])
  for (const theme of ["light", "dark"])
    test(`it passes axe in ${design}, ${theme}, with a row open, one chosen, and on a phone`, async ({ page }) => {
      const own = design === "standard" || design === "glass" ? [] : [`/packages/styles/dist/${design}.css`];
      await start(page, { rows: 6 }, [CSS.all, ...SHEETS.slice(1), ...own]);
      await page.evaluate(
        ([design, theme]) => {
          document.documentElement.dataset["design"] = design;
          document.documentElement.dataset["theme"] = theme;
        },
        [design, theme] as const,
      );
      // Pressed inside the page: Playwright's Firefox crashes when axe runs after its own clicks (accessibility.e2e.ts). The
      // tests above press them for real.
      const ready = await page.evaluate(() => {
        document.querySelector<HTMLElement>("#r1 .data-table-toggle")?.click();
        document.querySelector<HTMLElement>("#r2 .checkbox")?.click();
        return document.querySelectorAll("#d1:not([hidden]), #r2[aria-selected=true]").length;
      });
      expect(ready).toBe(2);
      await page.waitForTimeout(400);
      const check = async (): Promise<unknown> =>
        (await new AxeBuilder({ page }).include("#t").analyze()).violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.slice(0, 3).map((n) => `${String(n.target)} ${n.any[0]?.message ?? ""}`),
        }));
      expect(await check()).toEqual([]);
      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForFunction(() => document.getElementById("t")?.dataset["abginDataTable"] === "stacked");
      expect(await check()).toEqual([]);
    });
