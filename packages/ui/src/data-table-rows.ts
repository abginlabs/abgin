// The rows of a data table that has many: search and filters above it, pages below it, what it says when nothing is left,
// and rows of skeletons while it loads (.skeleton, with a stylesheet of its own). data-table.ts loads this for a table that has one of them.
// It works on the rows that are in the page. With `data-rows="server"` it changes none of them: it sends `abgin:rows`, and
// the application puts in the rows it got and says in `data-total` how many there are in all.

import type { Scope } from "@abgin/core/lifecycle";
import type { Announcer } from "./announce.ts";
import {
  ask,
  classOf,
  filtersOf,
  isServer,
  itemsOf,
  nameOf,
  prefixOf,
  pageOf,
  pageSize,
  searchOf,
  showDetails,
  type RowsDetail,
} from "./data-table-parts.ts";
import { written } from "./number.ts";

/** An application that asks a server gets a search when the typing pauses, not one for each letter. */
const PAUSE = 250;

/** Narrower than this, in CSS pixels, fewer page numbers show. */
const NARROW = 640;

/** Skeletons for more rows than this are more than anybody sees. */
const MOST = 30;

/** The cells at the start of a row that hold no value. */
const CONTROLS = ["-select", "-open"];

/** How a word is compared: without case and accents, with the Persian and Arabic forms of a letter and of a digit as one. */
const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ي|ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .toLocaleLowerCase();

const valueOf = (cell: HTMLElement | undefined): string =>
  fold((cell?.dataset["value"] ?? cell?.textContent ?? "").trim());

/** The page numbers to show: always the first and the last, those around the current one, and 0 for a gap. */
export function pageList(page: number, pages: number, slots: number): number[] {
  if (pages <= slots) return Array.from({ length: pages }, (_, i) => i + 1);
  const middle = slots - 4;
  const from = Math.min(Math.max(page - (middle >> 1), 3), pages - middle - 1);
  const around = Array.from({ length: middle }, (_, i) => from + i);
  return [1, from > 3 ? 0 : 2, ...around, from + middle < pages - 1 ? 0 : pages - 1, pages];
}

export function dataTableRows(element: HTMLElement, table: HTMLTableElement, scope: Scope, announcer: Announcer): void {
  const doc = element.ownerDocument;
  const part = (name: string): HTMLElement | null => element.querySelector<HTMLElement>(classOf(element, name));
  const [tools, foot, empty, none] = [part("-tools"), part("-foot"), part("-empty"), part("-none")];
  const range = part("-range");
  const pages = foot?.querySelector<HTMLElement>("nav :is(ul, ol)") ?? null;
  const step = (name: string): HTMLElement | null => pages?.querySelector<HTMLElement>(`[data-page="${name}"]`) ?? null;
  /** The rows this took out of view. One that the application hid stays hidden. */
  const out = new WeakSet<HTMLElement>();

  // They do nothing without this, so they can be written with `hidden`.
  if (tools) tools.hidden = false;

  /** The rows that the search and the filters leave. */
  const matching = (rows: HTMLTableRowElement[]): HTMLTableRowElement[] => {
    const words = fold(searchOf(element)?.value ?? "")
      .split(/\s+/)
      .filter(Boolean);
    const heads = [...(table.tHead?.rows[0]?.cells ?? [])];
    const filters = Object.entries(filtersOf(element)).map(
      ([name, values]) => [heads.findIndex((head) => nameOf(head) === name), values.map(fold)] as const,
    );
    if (!words.length && !filters.length) return rows;
    return rows.filter((row) => {
      if (filters.some(([column, values]) => !values.includes(valueOf(row.cells[column])))) return false;
      const text = words.length ? fold(row.textContent) : "";
      return words.every((word) => text.includes(word));
    });
  };

  /** Fewer page numbers fit. The observer at the end says so: asking for the width here would draw a table off screen. */
  let narrow = false;
  const drawPages = (page: number, count: number): void => {
    if (!pages) return;
    const buttons = [
      ...pages.querySelectorAll<HTMLElement>('li > [data-page]:not([data-page="previous"], [data-page="next"])'),
    ];
    const held = buttons.includes(doc.activeElement as HTMLElement);
    for (const [name, off] of [
      ["previous", page <= 1],
      ["next", page >= count],
    ] as const) {
      // Not `disabled`: the focus would be lost at the last page.
      if (off) step(name)?.setAttribute("aria-disabled", "true");
      else step(name)?.removeAttribute("aria-disabled");
    }
    for (const item of [...pages.children])
      if (!item.querySelector('[data-page="previous"], [data-page="next"]')) item.remove();
    const items = pageList(page, count, narrow ? 5 : 7).map((number) => {
      const item = doc.createElement("li");
      const mark = doc.createElement(number ? "button" : "span");
      mark.textContent = number ? written(element, number) : "…";
      if (number) {
        mark.setAttribute("type", "button");
        mark.dataset["page"] = String(number);
        if (number === page) mark.setAttribute("aria-current", "page");
      }
      item.append(mark);
      return item;
    });
    const next = step("next")?.closest("li");
    if (next) next.before(...items);
    else pages.append(...items);
    if (held) pages.querySelector<HTMLElement>("[aria-current]")?.focus();
  };

  /** The title and the sums of a group show with its rows, and the sums only while they are true of all of them. */
  const groups = (visible: ReadonlySet<Element>, left: ReadonlySet<Element>, busy: boolean): void => {
    for (const body of table.tBodies) {
      const [title, sums] = ["-group", "-subtotal"].map((name) =>
        body.querySelector<HTMLElement>(`:scope > ${classOf(element, name)}`),
      );
      if (!title && !sums) continue;
      const rows = itemsOf(table).filter((row) => row.parentElement === body);
      const last = rows.at(-1);
      if (title) title.hidden = busy || !rows.some((row) => visible.has(row));
      // On pages they stand where the group ends.
      if (sums) sums.hidden = busy || !last || !visible.has(last) || !rows.every((row) => left.has(row));
    }
  };

  /** While it loads, rows of skeletons stand in for `shown`, or for a page of rows when there are none yet. */
  const wait = (busy: boolean, shown: readonly HTMLTableRowElement[], size: number): void => {
    const waiting = classOf(element, "-waiting");
    const old = table.querySelectorAll(waiting);
    const body = table.tBodies[0];
    if (!busy || !body) {
      for (const row of old) row.remove();
      return;
    }
    if (old.length) return;
    const heads = [...(table.tHead?.rows[0]?.cells ?? [])];
    const count = Math.min(shown.length || size || 5, MOST);
    const rows = Array.from({ length: count }, (_, i) => {
      const row = doc.createElement("tr");
      row.className = waiting.slice(1);
      row.setAttribute("aria-hidden", "true");
      // As tall as the row it stands in for, so nothing below it moves.
      const height = shown[i]?.getBoundingClientRect().height;
      if (height) row.style.blockSize = `${String(height)}px`;
      let title = true;
      for (const [column, head] of heads.entries()) {
        const cell = row.insertCell();
        const real = shown[i]?.cells[column];
        cell.className = head.className;
        const from = head.dataset["from"];
        if (from) cell.dataset["from"] = from;
        if (cell.matches([...CONTROLS, "-fit"].map((name) => classOf(element, name)).join())) {
          // Nothing shows here, but the column stays as wide as what it holds.
          const room = doc.createElement("span");
          const held = real?.firstElementChild as HTMLElement | null | undefined;
          room.style.display = "inline-block";
          room.style.inlineSize = `${String(held?.offsetWidth ?? 0)}px`;
          cell.append(room);
          continue;
        }
        // The skeleton takes the length of its text: of the real value, or of the title of the column.
        const bar = doc.createElement("span");
        bar.className = `${prefixOf(element)}skeleton`;
        bar.textContent = (real ?? head).textContent.trim();
        if (bar.textContent) cell.append(bar);
        // On a phone the first value is the title of its block, which has no label.
        if (title) cell.dataset["label"] = "";
        title = false;
      }
      return row;
    });
    body.append(...rows);
  };

  const apply = (): void => {
    const rows = itemsOf(table).filter((row) => !row.hidden || out.has(row));
    const busy = element.getAttribute("aria-busy") === "true";
    const size = foot ? pageSize(element) || 10 : 0;
    const left = isServer(element) ? rows : matching(rows);
    const total = isServer(element) ? Number(element.dataset["total"] ?? left.length) : left.length;
    const count = size ? Math.max(1, Math.ceil(total / size)) : 1;
    const page = Math.min(pageOf(element), count);
    const first = size * (page - 1);
    const shown = isServer(element) || !size ? left : left.slice(first, first + size);
    // The titles and the sums of groups take room too.
    const more = ["-group", "-subtotal"].map((name) => `tbody > ${classOf(element, name)}:not([hidden])`).join();
    const inOrder = new Set<HTMLTableRowElement>([...shown, ...table.querySelectorAll<HTMLTableRowElement>(more)]);
    wait(busy, inOrder.size > shown.length ? [...table.rows].filter((row) => inOrder.has(row)) : shown, size);
    const visible = new Set(busy ? [] : shown);
    for (const row of rows) {
      const hide = !visible.has(row);
      if (hide) out.add(row);
      else out.delete(row);
      if (row.hidden !== hide) row.hidden = hide;
      showDetails(row);
    }
    groups(visible, new Set(left), busy);
    if (foot) {
      if (element.dataset["page"] !== String(page) && !(busy && !total)) element.dataset["page"] = String(page);
      foot.hidden = total === 0;
      const [from, all] = range?.querySelectorAll("span") ?? [];
      const last = Math.min(first + size, total);
      const text = (last - first > 1 ? [first + 1, last] : [last]).map((number) => written(element, number)).join("–");
      if (from && from.textContent !== text) from.textContent = text;
      if (all) all.textContent = written(element, total);
      drawPages(page, count);
    }
    // Nothing left of what there was, or nothing there at all. A table that has only one of the two uses it for both.
    const narrowed = Boolean(searchOf(element)?.value.trim()) || Object.keys(filtersOf(element)).length > 0;
    const say = total === 0 && !busy ? (narrowed ? (none ?? empty) : (empty ?? none)) : null;
    for (const each of [empty, none]) if (each) each.hidden = each !== say;
    // Groups of rows can come with the answer of a server.
    for (const body of table.tBodies) mutations.observe(body, { childList: true });
    mutations.takeRecords();
  };
  const tell = (): void => {
    const said = [empty, none].find((each) => each && !each.hidden)?.querySelector("h2, h3, h4, h5, h6, p") ?? range;
    const text = said?.textContent.trim();
    if (text) announcer.announce(text.replace(/\s+/g, " "));
  };
  /** The application was asked for rows, and hasn't answered yet. */
  let asked = false;
  const change = (reason: RowsDetail["reason"], page: number): void => {
    element.dataset["page"] = String(page);
    asked = !ask(element, reason);
    if (asked) return;
    apply();
    tell();
  };

  // Rows that come, go or change places, and what the application says about them.
  const mutations = scope.track(
    new MutationObserver((records) => {
      apply();
      // The answer of the application, which is more than the page number this wrote itself.
      if (
        !asked ||
        element.getAttribute("aria-busy") === "true" ||
        records.every((one) => one.attributeName === "data-page")
      )
        return;
      asked = false;
      tell();
    }),
  );
  mutations.observe(table, { childList: true });
  mutations.observe(element, { attributes: true, attributeFilter: ["aria-busy", "data-page", "data-total"] });

  let typing: ReturnType<typeof setTimeout> | undefined;
  scope.onDispose(() => {
    clearTimeout(typing);
  });
  const search = (): void => {
    clearTimeout(typing);
    if (!isServer(element)) {
      change("search", 1);
      return;
    }
    typing = setTimeout(() => {
      change("search", 1);
    }, PAUSE);
  };
  scope.listen(element, "input", (event) => {
    if (event.target === searchOf(element)) search();
  });
  scope.listen(element, "change", (event) => {
    const field = event.target as HTMLElement;
    if (field.matches(`select${classOf(element, "-size")}`)) change("page", 1);
    else if (tools?.contains(field) && field.dataset["column"]) change("filter", 1);
  });
  // The skeletons breathe together, also in a column that showed up later than the others.
  scope.listen(element, "animationstart", (event) => {
    const bar = event.target as HTMLElement;
    if (bar.closest(classOf(element, "-waiting"))) for (const each of bar.getAnimations()) each.startTime = 0;
  });
  // The cross of a search field resets its form, and the field is empty only after the event.
  scope.listen(element, "reset", () => {
    setTimeout(() => {
      if (!scope.disposed) search();
    });
  });
  scope.listen(element, "submit", (event) => {
    if (tools?.contains(event.target as Node)) event.preventDefault();
  });
  scope.listen(element, "click", (event) => {
    const target = event.target as Element;
    const to = target.closest<HTMLElement>("[data-page]");
    if (to && foot?.contains(to)) {
      if (to.matches('[aria-disabled="true"], [aria-current]')) return;
      const page = pageOf(element);
      const wanted = to.dataset["page"];
      change("page", wanted === "previous" ? page - 1 : wanted === "next" ? page + 1 : Number(wanted));
      // The new page starts at its top, also after a long one.
      table.parentElement?.scrollTo({ top: 0 });
      if (element.getBoundingClientRect().top < 0) element.scrollIntoView();
      return;
    }
    if (!target.closest(classOf(element, "-reset"))) return;
    for (const field of tools?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select") ?? []) {
      if (field.matches('[type="checkbox"], [type="radio"]')) (field as HTMLInputElement).checked = !field.value;
      else field.value = "";
    }
    change("filter", 1);
    // The button goes away with what it cleared.
    searchOf(element)?.focus();
  });
  apply();
  if (pages)
    scope
      .track(
        new ResizeObserver(([entry]) => {
          const now = (entry?.contentRect.width ?? NARROW) < NARROW;
          if (now === narrow) return;
          narrow = now;
          apply();
        }),
      )
      .observe(element);
}
