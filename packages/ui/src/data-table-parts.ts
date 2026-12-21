// What the two halves of the data table share (data-table.ts and data-table-rows.ts): how its rows are read, and the one
// event with which it asks for rows. The state is read from the page each time, so there is nothing to keep in step.

import { readPrefix } from "@abgin/core/config";

/** Sent on the data table before its rows change. Call `preventDefault()`, or set `data-rows="server"`, to do it yourself. */
export const ROWS_EVENT = "abgin:rows";

export type SortDirection = "ascending" | "descending";

/** Everything someone asked the table for, so one answer is enough for all of it. */
export interface RowsDetail {
  /** What was asked for just now. */
  readonly reason: "sort" | "search" | "filter" | "page";
  readonly sort: { readonly column: string; readonly direction: SortDirection } | null;
  readonly search: string;
  /** The chosen values by column. A column that isn't filtered isn't in it. */
  readonly filters: Readonly<Record<string, readonly string[]>>;
  /** From 1. */
  readonly page: number;
  /** Rows on a page, or 0 where the table has no pages. */
  readonly size: number;
}

export type Filter = HTMLInputElement | HTMLSelectElement;

export const classOf = (node: Element, name: string): string =>
  `.${readPrefix(node.ownerDocument.documentElement)}data-table${name}`;

/** The rows that hold data: not the details of a row, and not the gray ones that stand in while rows load. */
export function itemsOf(table: HTMLTableElement): HTMLTableRowElement[] {
  const other = `${classOf(table, "-details")}, ${classOf(table, "-waiting")}`;
  return [...table.tBodies].flatMap((body) => [...body.rows]).filter((row) => !row.matches(other));
}

/** The row with the details of `row`, right after it. */
export function detailsOf(row: Element): HTMLTableRowElement | null {
  const next = row.nextElementSibling;
  return next?.matches(classOf(row, "-details")) ? (next as HTMLTableRowElement) : null;
}

export const toggleOf = (row: Element): HTMLElement | null => row.querySelector<HTMLElement>(classOf(row, "-toggle"));

/** Details show while their row does and is open. */
export function showDetails(row: HTMLTableRowElement): void {
  const details = detailsOf(row);
  if (details) details.hidden = row.hidden || toggleOf(row)?.getAttribute("aria-expanded") !== "true";
}

/** The name of a column: `data-column` on its title, or its place from 0. */
export const nameOf = (header: HTMLTableCellElement): string => header.dataset["column"] ?? String(header.cellIndex);

/** The field that searches every column. */
export const searchOf = (element: HTMLElement): HTMLInputElement | null =>
  element.querySelector<HTMLInputElement>(`${classOf(element, "-tools")} input[type="search"]:not([data-column])`);

export function filtersOf(element: HTMLElement): Record<string, string[]> {
  const chosen: Record<string, string[]> = {};
  for (const field of element.querySelectorAll<Filter>(
    `${classOf(element, "-tools")} :is(input, select)[data-column]`,
  )) {
    const column = field.dataset["column"] ?? "";
    const box = field.matches('[type="checkbox"], [type="radio"]');
    if (field.value && (!box || (field as HTMLInputElement).checked)) (chosen[column] ??= []).push(field.value);
  }
  return chosen;
}

/** Rows on a page, or 0 where the table has no pages. */
export function pageSize(element: HTMLElement): number {
  const field = element.querySelector<HTMLSelectElement>(`select${classOf(element, "-size")}`);
  return Math.max(0, Number(field?.value ?? element.dataset["pageSize"] ?? 0) || 0);
}

export const pageOf = (element: HTMLElement): number => Math.max(1, Math.trunc(Number(element.dataset["page"])) || 1);

export const isServer = (element: HTMLElement): boolean => element.dataset["rows"] === "server";

/** Tells the application what was asked for. True when the table does it itself, with the rows it has. */
export function ask(element: HTMLElement, reason: RowsDetail["reason"]): boolean {
  const sorted = element.querySelector<HTMLTableCellElement>("thead [aria-sort]");
  const detail: RowsDetail = {
    reason,
    sort: sorted && { column: nameOf(sorted), direction: sorted.getAttribute("aria-sort") as SortDirection },
    search: searchOf(element)?.value.trim() ?? "",
    filters: filtersOf(element),
    page: pageOf(element),
    size: pageSize(element),
  };
  const event = new CustomEvent<RowsDetail>(ROWS_EVENT, { bubbles: true, cancelable: true, detail });
  return element.dispatchEvent(event) && !isServer(element);
}
