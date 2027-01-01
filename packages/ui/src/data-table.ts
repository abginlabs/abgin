// Data table: a `.data-table` around a `.table` in its `.table-scroll`. The markup is a plain table that reads and scrolls
// without a script. This adds what a table can't do alone:
// - a `.data-table-sort` button in a column title sorts the rows, and `aria-sort` on the title says how. With Shift it sorts
//   by several columns;
// - the checkbox in the head checks every row, a checked row gets `aria-selected`, Shift checks all rows in between, and the
//   `.data-table-selection` bar takes the place of the title's bar while something is checked;
// - it looks whether the columns fit. Where they do, the head stays at the top of the page as you scroll. Where they don't,
//   the table scrolls in its own box, and on a phone each row becomes a small block with the column titles as labels;
// - a `.data-table-toggle` opens the details under its row, and a click on a row follows its `.data-table-row-link`;
// - search, filters, pages, and what shows without rows are in data-table-rows.ts, and the menu and the widths of the columns
//   in data-table-columns.ts, each loaded where a table has them.
// It works on the rows in the page. An application that owns its rows sets `data-rows="server"` and answers `abgin:rows`.

import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import {
  ask,
  classOf,
  COLUMNS_EVENT,
  detailsOf,
  itemsOf,
  showDetails,
  sortedBy,
  spreadColumns,
  toggleOf,
  type SortDirection,
} from "./data-table-parts.ts";
import { written } from "./number.ts";
import { together } from "./together.ts";

/** Set on each mounted data table: "fits", "scrolls" or "stacked". */
export const DATA_TABLE_ATTRIBUTE = "data-abgin-data-table";
/** Sent on the data table when the checked rows changed. */
export const SELECT_EVENT = "abgin:select";
/** Sent on the data table when a row opened or closed its details. Fill them in then, if they come from a server. */
export const EXPAND_EVENT = "abgin:expand";
export {
  COLUMNS_EVENT,
  ROWS_EVENT,
  type ColumnsDetail,
  type RowsDetail,
  type SortDirection,
} from "./data-table-parts.ts";

export interface SelectDetail {
  /** The checked rows in the page. */
  readonly rows: readonly HTMLTableRowElement[];
  /** Someone pressed Clear: rows on other pages are meant too. */
  readonly cleared: boolean;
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
 * and rows with nothing in the column come last in both directions. The details of a row go with it, and rows stay in their
 * `<tbody>`, between its title and its sums. With `also`, the columns it is sorted by already come first, and "none" takes
 * this one out.
 */
export function sortTable(
  header: HTMLTableCellElement,
  direction: SortDirection | "none" = "ascending",
  also = false,
): void {
  const table = header.closest("table");
  if (!table) return;
  const element = header.closest<HTMLElement>(classOf(header, "")) ?? table;
  const before = sortedBy(table);
  const by = also ? before.filter((each) => each !== header || direction !== "none") : [];
  if (direction !== "none") {
    header.setAttribute("aria-sort", direction);
    if (!by.includes(header)) by.push(header);
  }
  for (const each of before) if (!by.includes(each)) each.removeAttribute("aria-sort");
  // Which comes first shows only where there are several.
  for (const each of table.tHead?.querySelectorAll<HTMLElement>("[data-order]") ?? []) delete each.dataset["order"];
  if (by.length > 1)
    for (const [i, each] of by.entries())
      each.querySelector(classOf(header, "-sort"))?.setAttribute("data-order", String(i + 1));
  // Another order starts at its first page.
  if (element.dataset["page"]) element.dataset["page"] = "1";
  if (!ask(element, "sort")) return;
  const language = header.closest<HTMLElement>("[lang]")?.lang;
  const words = new Intl.Collator(language ? [language] : undefined, { numeric: true, sensitivity: "base" });
  const columns = by.map((each) => ({
    column: each.cellIndex,
    kind: each.dataset["sort"],
    sign: each.getAttribute("aria-sort") === "descending" ? -1 : 1,
  }));
  for (const body of table.tBodies) {
    const keyed = itemsOf(table)
      .filter((row) => row.parentElement === body)
      .map((row) => ({
        row,
        more: detailsOf(row),
        keys: columns.map(({ column, kind }) => keyOf(row.cells[column], kind)),
      }));
    keyed.sort((one, other) => {
      for (const [i, { sign }] of columns.entries()) {
        const [a, b] = [one.keys[i], other.keys[i]];
        const order =
          a === undefined || b === undefined
            ? Number(a === undefined) - Number(b === undefined)
            : sign * (typeof a === "number" && typeof b === "number" ? a - b : words.compare(String(a), String(b)));
        if (order) return order;
      }
      return 0;
    });
    const sorted = keyed.flatMap(({ row, more }) => (more ? [row, more] : [row]));
    const sums = body.querySelector(`:scope > ${classOf(element, "-subtotal")}`);
    if (sums) sums.before(...sorted);
    else body.append(...sorted);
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

    /** Shift was held for this click. Firefox doesn't say so for one that comes from Enter or Space, so the keys do. */
    let shift = false;
    let held = false;
    for (const type of ["keydown", "keyup"])
      scope.listen(element, type, (event) => {
        held = (event as KeyboardEvent).shiftKey;
      });
    scope.listen(
      element,
      "click",
      (event) => {
        const { shiftKey, detail } = event as MouseEvent;
        shift = shiftKey || (detail === 0 && held);
      },
      true,
    );

    // ---- Sorting ----

    scope.listen(element, "click", (event) => {
      const target = event.target as Element;
      const header = target.closest(classOf(element, "-sort"))?.closest("th");
      if (header) {
        const now = header.getAttribute("aria-sort");
        // With Shift this column joins the others: up, down, and out again.
        sortTable(header, now === "ascending" ? "descending" : now && shift ? "none" : "ascending", shift);
        return;
      }
      if (target.closest(classOf(element, "-clear"))) {
        const focus = all();
        checkAll(false, true);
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
    /** How many the bar said were chosen. */
    let said: number | undefined;
    const update = (tell: boolean, cleared = false): void => {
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
        // The application knows about rows on other pages.
        const given = element.dataset["chosen"];
        const many = Number(given ?? checked.length);
        // With nothing checked the bar goes away as it is: it shouldn't say "0 selected" on its way out.
        if (number && many) number.textContent = written(element, many);
        bar.hidden = !many;
        if (label && many && many !== said && (tell || (given && said !== undefined)))
          announcer.announce(label.textContent.trim());
        said = many;
      }
      count = checked.length;
      if (tell)
        element.dispatchEvent(
          new CustomEvent<SelectDetail>(SELECT_EVENT, { bubbles: true, detail: { rows: checked, cleared } }),
        );
    };
    /** As a press on each: React hears nothing else, and every other listener gets what it waits for. */
    let pressing = false;
    const press = (checks: readonly HTMLInputElement[], on: boolean): void => {
      pressing = true;
      for (const check of checks) if (check.checked !== on) check.click();
      pressing = false;
    };
    const checkAll = (on: boolean, cleared?: boolean): void => {
      press(
        choices().map(([, check]) => check),
        on,
      );
      update(true, cleared);
    };
    let last: HTMLInputElement | undefined;
    scope.listen(element, "change", (event) => {
      const check = event.target as HTMLInputElement;
      if (pressing || !check.closest(classOf(element, "-select"))) return;
      if (check === all()) {
        checkAll(check.checked);
        return;
      }
      const checks = choices().map(([, each]) => each);
      const [from, to] = [last ? checks.indexOf(last) : -1, checks.indexOf(check)];
      if (shift && from >= 0 && to >= 0) press(checks.slice(Math.min(from, to), Math.max(from, to) + 1), check.checked);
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
    const spread = (): void => {
      spreadColumns(element, table);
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
        const more = row.matches(`${classOf(element, "-details")}, ${classOf(element, "-group")}`);
        let column = 0;
        for (const cell of row.cells) {
          role(cell, cell.tagName === "TD" ? "cell" : cell.scope.startsWith("row") ? "rowheader" : "columnheader");
          const name = more ? "" : names[column];
          column += cell.colSpan;
          if (cell.tagName === "TD" && name && cell.dataset["label"] === undefined) cell.dataset["label"] = name;
        }
      }
    };
    const shape = (next: string): void => {
      if (mode() !== next) {
        element.setAttribute(DATA_TABLE_ATTRIBUTE, next);
        if (next === "stacked") {
          label();
          // The titles take more lines now, so the head is measured again.
          together(place);
        }
      }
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
    /** What was measured last, so that a measure that finds nothing new leaves the page alone. */
    let known = "";
    const place = (): (() => void) | undefined => {
      if (scope.disposed || !element.isConnected) return undefined;
      // Off screen in a page with `content-visibility`, every measure would draw it only for that. The size observer
      // calls again once it comes near.
      if (!element.checkVisibility({ contentVisibilityAuto: true }) || !element.clientWidth) return undefined;
      width = element.clientWidth;
      // Rows that stand as blocks say nothing about the room their columns need.
      const next = mode() === "stacked" ? "stacked" : fitting();
      const [one, two] = next === "stacked" ? [0, 0] : leads();
      const head = table.tHead?.offsetHeight ?? 0;
      const sizes = { bar: barHeight(), head, room: scroller.clientWidth, lead: one, "lead-2": two };
      const found = [next, ...Object.values(sizes)].join();
      if (found === known && mode() === next) return undefined;
      return () => {
        known = found;
        shape(next);
        for (const [name, value] of Object.entries(sizes))
          element.style.setProperty(`--ab-private-data-table-${name}`, `${String(value)}px`);
      };
    };
    /** Measures again, from the columns side by side. */
    const again = (): void => {
      if (mode() === "stacked") element.setAttribute(DATA_TABLE_ATTRIBUTE, "scrolls");
      together(place);
    };
    scope.onDispose(() => {
      element.removeAttribute(DATA_TABLE_ATTRIBUTE);
      for (const name of ["bar", "head", "room", "lead", "lead-2"])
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
    // Whole groups of rows can come and go too.
    rows.observe(table, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    rows.observe(element, { attributeFilter: ["data-chosen"] });
    // Fewer or narrower columns can fit again.
    scope.listen(element, COLUMNS_EVENT, again);

    // ---- Search, filters, pages, nothing to show, loading ----

    const many = ["-tools", "-foot", "-empty", "-none"].map((name) => classOf(element, name)).join();
    const load = (): void => {
      void import("./data-table-rows.ts").then(({ dataTableRows }) => {
        if (!scope.disposed) dataTableRows(element, table, scope, announcer);
      }, reportError);
    };
    if (
      element.matches(classOf(element, "-resize")) ||
      element.querySelector(`${classOf(element, "-columns")}, thead [data-width]`)
    )
      void import("./data-table-columns.ts").then(({ dataTableColumns }) => {
        if (!scope.disposed) dataTableColumns(element, table, scope);
      }, reportError);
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
