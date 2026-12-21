// Data table: a `.data-table` around a `.table` in its `.table-scroll`. The markup is a plain table that reads and scrolls
// without a script. This adds what a table can't do alone:
// - a `.data-table-sort` button in a column title sorts the rows, and `aria-sort` on the title says how;
// - the checkbox in the head checks every row, a checked row gets `aria-selected`, Shift checks all rows in between, and the
//   `.data-table-selection` bar takes the place of the title's bar while something is checked;
// - it looks whether the columns fit. Where they do, the head stays at the top of the page as you scroll. Where they don't,
//   the table scrolls in its own box, and on a phone each row becomes a small block with the column titles as labels;
// - a `.data-table-toggle` opens the details under its row, and a click on a row follows its `.data-table-row-link`;
// - search, filters, pages, and what shows without rows are in data-table-rows.ts, loaded where a table has them.
// It works on the rows in the page. An application that owns its rows sets `data-rows="server"` and answers `abgin:rows`.

import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { ask, classOf, detailsOf, itemsOf, showDetails, toggleOf, type SortDirection } from "./data-table-parts.ts";
import { together } from "./together.ts";

/** Set on each mounted data table: "fits", "scrolls" or "stacked". */
export const DATA_TABLE_ATTRIBUTE = "data-abgin-data-table";
/** Sent on the data table when the checked rows changed. */
export const SELECT_EVENT = "abgin:select";
/** Sent on the data table when a row opened or closed its details. Fill them in then, if they come from a server. */
export const EXPAND_EVENT = "abgin:expand";
export { ROWS_EVENT, type RowsDetail, type SortDirection } from "./data-table-parts.ts";

export interface SelectDetail {
  readonly rows: readonly HTMLTableRowElement[];
}

export interface ExpandDetail {
  readonly row: HTMLTableRowElement;
  readonly details: HTMLTableRowElement;
  readonly expanded: boolean;
}

/** Narrower than this, in CSS pixels, a table that doesn't fit shows its rows as blocks. Wider, it scrolls sideways. */
const PHONE = 640;

type Key = string | number;

const tableOf = (element: Element): HTMLTableElement | null => element.querySelector("table");
/** What does something of its own in a row, so a click on it isn't a click on the row. */
const ACTIVE = "a, button, input, select, textarea, label, summary, [popover], [contenteditable], [role='button']";
/** The checkbox that chooses a row, or all rows in the head. */
const checkOf = (row: Element): HTMLInputElement | null =>
  row.querySelector<HTMLInputElement>(`${classOf(row, "-select")} input[type="checkbox"]`);

/** What a cell sorts by: its `data-value`, the date of a `<time>`, or its text. Nothing to sort by is `undefined`. */
function keyOf(cell: HTMLElement | undefined, kind: string | undefined): Key | undefined {
  if (!cell) return undefined;
  const given = cell.dataset["value"];
  const text = (given ?? cell.textContent).trim();
  if (!text) return undefined;
  if (kind === "number") {
    // "$2,310.00" is 2310. Where a comma parts the decimals, or the digits aren't 0 to 9, give `data-value`.
    const value = Number(given ?? text.replace(/[^\d.+-]/g, ""));
    return Number.isNaN(value) ? undefined : value;
  }
  if (kind === "date") {
    const value = Date.parse(given ?? cell.querySelector("time")?.dateTime ?? text);
    return Number.isNaN(value) ? undefined : value;
  }
  return text;
}

/**
 * Sorts the rows by the column of `header` and marks it. `data-sort` on the title says what the column holds: `text` (the
 * default, in the order of the page's language, with 9 before 10), `number` or `date`. Rows that are equal keep their order,
 * and rows with nothing in the column come last in both directions. The details of a row go with it.
 */
export function sortTable(header: HTMLTableCellElement, direction: SortDirection = "ascending"): void {
  const table = header.closest("table");
  if (!table) return;
  const column = header.cellIndex;
  const kind = header.dataset["sort"];
  const element = header.closest<HTMLElement>(classOf(header, "")) ?? table;
  for (const other of table.tHead?.querySelectorAll("[aria-sort]") ?? []) other.removeAttribute("aria-sort");
  header.setAttribute("aria-sort", direction);
  // Another order starts at its first page.
  if (element.dataset["page"]) element.dataset["page"] = "1";
  if (!ask(element, "sort")) return;
  const language = header.closest<HTMLElement>("[lang]")?.lang;
  const words = new Intl.Collator(language ? [language] : undefined, { numeric: true, sensitivity: "base" });
  const sign = direction === "ascending" ? 1 : -1;
  for (const body of table.tBodies) {
    const keyed = itemsOf(table)
      .filter((row) => row.parentElement === body)
      .map((row) => ({ row, more: detailsOf(row), key: keyOf(row.cells[column], kind) }));
    keyed.sort(({ key: a }, { key: b }) => {
      if (a === undefined || b === undefined) return Number(a === undefined) - Number(b === undefined);
      return sign * (typeof a === "number" && typeof b === "number" ? a - b : words.compare(String(a), String(b)));
    });
    body.append(...keyed.flatMap(({ row, more }) => (more ? [row, more] : [row])));
  }
}

/** The rows whose checkbox is checked, in the order they stand. */
export function selectedRows(element: HTMLElement): HTMLTableRowElement[] {
  const table = tableOf(element);
  return table ? itemsOf(table).filter((row) => checkOf(row)?.checked) : [];
}

/** Mount it on each data table, or let `@abgin/ui/auto` do it. */
export const dataTable: Behavior = /* @__PURE__ */ defineBehavior({
  name: "data-table",
  setup(element: HTMLElement, scope: Scope) {
    const found = tableOf(element);
    if (!element.matches(classOf(element, "")) || !found) return;
    const table = found;
    const scroller = table.parentElement ?? element;
    const doc = element.ownerDocument;
    const announcer = createAnnouncer(scope, doc.body);
    const all = (): HTMLInputElement | null => (table.tHead ? checkOf(table.tHead) : null);
    const bar = element.querySelector<HTMLElement>(classOf(element, "-selection"));

    // ---- Sorting ----

    scope.listen(element, "click", (event) => {
      const target = event.target as Element;
      const header = target.closest(classOf(element, "-sort"))?.closest("th");
      if (header) {
        sortTable(header, header.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending");
        return;
      }
      if (target.closest(classOf(element, "-clear"))) {
        const focus = all();
        checkAll(false);
        // The bar goes, and the focus with it: it returns to where choosing starts.
        focus?.focus();
        return;
      }
      // The whole cell of a checkbox is its target, not only the small box.
      if (target.matches(classOf(element, "-select"))) target.querySelector("input")?.click();
      if (target.matches(classOf(element, "-open"))) toggleOf(target)?.click();
      const toggle = target.closest<HTMLElement>(classOf(element, "-toggle"));
      if (toggle) expand(toggle);
      else follow(target, event as MouseEvent);
    });

    // ---- Rows that open, and rows that lead somewhere ----

    const expand = (toggle: HTMLElement): void => {
      const row = toggle.closest("tr");
      const details = row && detailsOf(row);
      if (!details) return;
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(expanded));
      showDetails(row);
      element.dispatchEvent(
        new CustomEvent<ExpandDetail>(EXPAND_EVENT, { bubbles: true, detail: { row, details, expanded } }),
      );
    };
    /** A click on a row is a click on its link, with the same keys held, so Ctrl still opens a new tab. */
    const follow = (target: Element, event: MouseEvent): void => {
      if (event.defaultPrevented || target.closest(ACTIVE)) return;
      const link = target.closest("tbody > tr")?.querySelector<HTMLElement>(classOf(element, "-row-link"));
      if (!link || target.closest(`${classOf(element, "-select")}, ${classOf(element, "-open")}`)) return;
      // Marking words to copy ends with a click too.
      if (doc.getSelection()?.toString()) return;
      const { ctrlKey, metaKey, shiftKey } = event;
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey, metaKey, shiftKey }));
    };
    for (const row of itemsOf(table)) showDetails(row);

    // ---- Choosing rows ----

    /** The rows that can be chosen: with a checkbox that is not disabled, and not hidden by a filter. */
    const choices = (): [HTMLTableRowElement, HTMLInputElement][] =>
      itemsOf(table).flatMap((row) => {
        const check = checkOf(row);
        return check && !check.disabled && !row.hidden ? [[row, check]] : [];
      });
    let count = 0;
    const update = (tell: boolean): void => {
      const rows = itemsOf(table);
      const checked = rows.filter((row) => {
        const check = checkOf(row);
        if (check && row.getAttribute("aria-selected") !== String(check.checked))
          row.setAttribute("aria-selected", String(check.checked));
        return check?.checked;
      });
      const head = all();
      if (head) {
        const can = choices();
        const on = can.filter(([, check]) => check.checked).length;
        head.checked = can.length > 0 && on === can.length;
        head.indeterminate = checked.length > 0 && !head.checked;
      }
      if (bar) {
        const label = bar.querySelector(classOf(element, "-count"));
        const number = label?.querySelector("output, b, strong, span");
        const language = element.closest<HTMLElement>("[lang]")?.lang;
        // With nothing checked the bar goes away as it is: it shouldn't say "0 selected" on its way out.
        if (number && checked.length)
          number.textContent = checked.length.toLocaleString(language ? [language] : undefined);
        bar.hidden = checked.length === 0;
        if (tell && label && checked.length && checked.length !== count) announcer.announce(label.textContent.trim());
      }
      count = checked.length;
      if (tell)
        element.dispatchEvent(
          new CustomEvent<SelectDetail>(SELECT_EVENT, { bubbles: true, detail: { rows: checked } }),
        );
    };
    const checkAll = (on: boolean): void => {
      for (const [, check] of choices()) check.checked = on;
      update(true);
    };
    let last: HTMLInputElement | undefined;
    let shift = false;
    scope.listen(
      element,
      "click",
      (event) => {
        shift = (event as MouseEvent).shiftKey;
      },
      true,
    );
    scope.listen(element, "change", (event) => {
      const check = event.target as HTMLInputElement;
      if (!check.closest(classOf(element, "-select"))) return;
      if (check === all()) {
        checkAll(check.checked);
        return;
      }
      const checks = choices().map(([, each]) => each);
      const [from, to] = [last ? checks.indexOf(last) : -1, checks.indexOf(check)];
      if (shift && from >= 0 && to >= 0)
        for (const each of checks.slice(Math.min(from, to), Math.max(from, to) + 1)) each.checked = check.checked;
      last = check;
      update(true);
    });
    // A form that resets puts its checkboxes back after the event.
    scope.listen(doc, "reset", (event) => {
      if ((event.target as Element).contains(element) || element.contains(event.target as Element))
        setTimeout(() => {
          // The cross of the search field resets a form too, and checks nothing.
          if (!scope.disposed) update(selectedRows(element).length !== count);
        });
    });

    // ---- The shape it takes ----

    /** The width at the last measure. */
    let width = 0;
    const mode = (): string | null => element.getAttribute(DATA_TABLE_ATTRIBUTE);
    const heads = (): HTMLTableCellElement[] => [...(table.tHead?.rows[0]?.cells ?? [])];
    /** `data-from` on a title hides its column on a narrow table: here its cells learn it too. */
    const spread = (): void => {
      const from = heads().map((head) => head.dataset["from"]);
      if (!from.some(Boolean)) return;
      for (const row of [...itemsOf(table), ...(table.tFoot?.rows ?? [])]) {
        let column = 0;
        for (const cell of row.cells) {
          const at = cell.colSpan === 1 ? from[column] : undefined;
          column += cell.colSpan;
          if (at && cell.dataset["from"] !== at) cell.dataset["from"] = at;
        }
      }
    };
    /** Labels for the cells of a row that stands as a block, and the roles the browser drops with the table's layout. */
    const label = (): void => {
      const names = heads().map((cell) => cell.textContent.trim());
      const role = (node: Element, value: string): void => {
        if (!node.hasAttribute("role")) node.setAttribute("role", value);
      };
      role(table, "table");
      for (const group of [table.tHead, ...table.tBodies, table.tFoot]) if (group) role(group, "rowgroup");
      for (const row of table.rows) {
        role(row, "row");
        const more = row.matches(classOf(element, "-details"));
        let column = 0;
        for (const cell of row.cells) {
          role(cell, cell.tagName === "TD" ? "cell" : cell.scope === "row" ? "rowheader" : "columnheader");
          const name = more ? "" : names[column];
          column += cell.colSpan;
          if (cell.tagName === "TD" && name && cell.dataset["label"] === undefined) cell.dataset["label"] = name;
        }
      }
    };
    const shape = (next: string): void => {
      if (mode() !== next) element.setAttribute(DATA_TABLE_ATTRIBUTE, next);
      if (next === "stacked") label();
      // Only a box that scrolls needs to be a stop of the Tab key.
      const stop = next === "scrolls" ? 0 : -1;
      if (scroller !== element && scroller.tabIndex !== stop) scroller.tabIndex = stop;
    };
    /** The shape for the room there is. Read while the rows are not stacked. */
    const fitting = (): string => {
      if (table.scrollWidth <= scroller.clientWidth + 1) return "fits";
      return element.clientWidth < PHONE ? "stacked" : "scrolls";
    };
    /** How wide the checkbox and the toggle at the start are: a title that stays while the rest scrolls stands after them. */
    const leads = (): [number, number] => {
      const [first, second] = (table.tHead?.rows[0] ?? table.rows[0])?.cells ?? [];
      const control = `${classOf(element, "-select")}, ${classOf(element, "-open")}`;
      if (!first?.matches(control)) return [0, 0];
      return [first.offsetWidth, first.offsetWidth + (second?.matches(control) ? second.offsetWidth : 0)];
    };
    const bars = [...element.querySelectorAll<HTMLElement>(`:scope > ${classOf(element, "-bar")}`)];
    /** One bar shows at a time; the other has no height. */
    const barHeight = (): number => Math.max(0, ...bars.map((each) => each.offsetHeight));
    const place = (): (() => void) | undefined => {
      if (scope.disposed || !element.isConnected || !element.clientWidth) return undefined;
      width = element.clientWidth;
      // Rows that stand as blocks say nothing about the room their columns need.
      const next = mode() === "stacked" ? "stacked" : fitting();
      const [one, two] = next === "stacked" ? [0, 0] : leads();
      const sizes = { bar: barHeight(), room: scroller.clientWidth, lead: one, "lead-2": two };
      return () => {
        shape(next);
        for (const [name, value] of Object.entries(sizes))
          element.style.setProperty(`--ab-private-data-table-${name}`, `${String(value)}px`);
      };
    };
    /** Measures again, from the columns side by side. */
    const again = (): void => {
      if (mode() === "stacked") element.setAttribute(DATA_TABLE_ATTRIBUTE, "scrolls");
      place()?.();
    };
    scope.onDispose(() => {
      element.removeAttribute(DATA_TABLE_ATTRIBUTE);
      for (const name of ["bar", "room", "lead", "lead-2"])
        element.style.removeProperty(`--ab-private-data-table-${name}`);
    });
    // The titles hide their columns by this attribute, so it is there before the first measure.
    spread();
    element.setAttribute(DATA_TABLE_ATTRIBUTE, "scrolls");

    // The first measure is taken with those of the other components the page starts with.
    together(place);
    update(false);
    const size = scope.track(
      new ResizeObserver(() => {
        if (element.clientWidth !== width) again();
        else place()?.();
      }),
    );
    size.observe(element);
    // A column that comes later, or longer words, can need more room than there is.
    size.observe(table);
    for (const each of bars) size.observe(each);
    // Rows that come and go: what is checked, and how much room the columns need, can change with them.
    const rows = scope.track(
      new MutationObserver((records) => {
        // Sorting only moves rows: the same ones leave and come back.
        const moved = new Set(records.flatMap((record) => [...record.removedNodes]));
        const added = records.flatMap((record) => [...record.addedNodes]);
        if (added.length !== moved.size || !added.every((node) => moved.has(node))) {
          spread();
          again();
        }
        update(selectedRows(element).length !== count);
      }),
    );
    for (const body of table.tBodies)
      rows.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

    // ---- Search, filters, pages, nothing to show, loading ----

    const many = ["-tools", "-foot", "-empty", "-none"].map((name) => classOf(element, name)).join();
    const load = (): void => {
      void import("./data-table-rows.ts").then(({ dataTableRows }) => {
        if (!scope.disposed) dataTableRows(element, table, scope, announcer);
      }, reportError);
    };
    if (element.querySelector(many) || element.hasAttribute("aria-busy")) load();
    else {
      // A plain table needs that part only once it loads its rows anew.
      const busy = scope.track(
        new MutationObserver(() => {
          busy.disconnect();
          load();
        }),
      );
      busy.observe(element, { attributes: true, attributeFilter: ["aria-busy"] });
    }
  },
});
