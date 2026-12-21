// The columns of a data table that people arrange: a menu that shows and hides them (.data-table-columns), and titles whose
// end can be dragged to make a column wider (.data-table-resize). data-table.ts loads this for a table that has one of them.
// The state is in the HTML: `data-hidden` and `data-width` on a title. An application that remembers what people chose
// listens for `abgin:columns` and prints the same attributes next time.

import type { Scope } from "@abgin/core/lifecycle";
import { classOf, COLUMNS_EVENT, nameOf, prefixOf, spreadColumns, type ColumnsDetail } from "./data-table-parts.ts";
import { directionOf } from "./direction.ts";

/** No narrower than this, in CSS pixels: something of the title still shows. */
const LEAST = 64;
const MOST = 1200;
/** A column that was hidden when the others were measured. */
const USUAL = 160;
/** One press of an arrow key. */
const STEP = 16;

const WIDTH = "--ab-private-data-table-width";
const TOTAL = "--ab-private-data-table-total";

export function dataTableColumns(element: HTMLElement, table: HTMLTableElement, scope: Scope): void {
  const doc = element.ownerDocument;
  const prefix = prefixOf(element);
  const heads = (): HTMLTableCellElement[] => [...(table.tHead?.rows[0]?.cells ?? [])];
  const control = ["-select", "-open", "-fit"].map((name) => classOf(element, name)).join();
  /** The columns with values. The first one names the row, so it always shows. */
  const values = (): HTMLTableCellElement[] => heads().filter((head) => !head.matches(control));
  const shows = (head: HTMLElement): boolean => getComputedStyle(head).display !== "none";
  const stacked = (): boolean => element.dataset["abginDataTable"] === "stacked";
  const widths = new Map<HTMLTableCellElement, number>();

  const tell = (): void => {
    const detail: ColumnsDetail = {
      hidden: values()
        .filter((head) => head.dataset["hidden"] !== undefined)
        .map(nameOf),
      widths: Object.fromEntries(
        values().flatMap((head) => (head.dataset["width"] ? [[nameOf(head), Number(head.dataset["width"])]] : [])),
      ),
    };
    element.dispatchEvent(new CustomEvent<ColumnsDetail>(COLUMNS_EVENT, { bubbles: true, detail }));
  };

  // ---- Widths ----

  /** Gives every column its width, and what is left over to the last one, so the rows reach the end. */
  const draw = (): void => {
    if (table.dataset["sized"] === undefined || stacked()) return;
    const visible = heads().filter(shows);
    const wide = (head: HTMLTableCellElement): number =>
      widths.get(head) ?? (Number(head.dataset["width"]) || (head.matches(control) ? LEAST : USUAL));
    const sum = visible.reduce((all, head) => all + wide(head), 0);
    const room = table.parentElement?.clientWidth ?? 0;
    const last = visible.findLast((head) => !head.matches(control));
    for (const head of visible)
      head.style.setProperty(WIDTH, `${String(wide(head) + (head === last ? Math.max(0, room - sum) : 0))}px`);
    table.style.setProperty(TOTAL, `${String(Math.max(sum, room))}px`);
  };
  /** From now on the columns have widths of their own: first the ones they have. */
  const fix = (): void => {
    if (table.dataset["sized"] !== undefined || stacked()) return;
    for (const head of heads())
      if (shows(head)) widths.set(head, Number(head.dataset["width"]) || head.getBoundingClientRect().width);
    table.dataset["sized"] = "";
    draw();
  };
  const setWidth = (head: HTMLTableCellElement, to: number): void => {
    const width = Math.round(Math.min(MOST, Math.max(LEAST, to)));
    widths.set(head, width);
    head.dataset["width"] = String(width);
    head.querySelector(classOf(element, "-grip"))?.setAttribute("aria-valuenow", String(width));
    draw();
  };
  /** As wide as the longest thing in it. */
  const fitWidth = (head: HTMLTableCellElement): void => {
    setWidth(head, LEAST);
    // Without this the leftover room would count as its content.
    head.style.setProperty(WIDTH, `${String(LEAST)}px`);
    const parts = [head, ...head.children, ...[...table.rows].map((row) => row.cells[head.cellIndex])];
    setWidth(
      head,
      Math.max(...parts.map((part) => (part && part.getAttribute("role") !== "separator" ? part.scrollWidth : 0))) + 1,
    );
  };

  if (element.matches(classOf(element, "-resize"))) {
    for (const head of values()) {
      const grip = doc.createElement("span");
      grip.className = classOf(element, "-grip").slice(1);
      grip.tabIndex = 0;
      for (const [name, value] of Object.entries({
        role: "separator",
        "aria-orientation": "vertical",
        "aria-label": head.textContent.trim(),
        "aria-valuemin": String(LEAST),
        "aria-valuemax": String(MOST),
        "aria-valuenow": head.dataset["width"] ?? String(USUAL), // the real one comes with the first size
      }))
        grip.setAttribute(name, value);
      head.append(grip);
      scope.onDispose(() => {
        grip.remove();
      });
    }
    const gripOf = (event: Event): HTMLElement | null =>
      (event.target as Element).closest<HTMLElement>(classOf(element, "-grip"));
    const headOf = (grip: Element | null): HTMLTableCellElement | null => grip?.closest("th") ?? null;
    let drag: { head: HTMLTableCellElement; from: number; width: number; id: number; moved: boolean } | undefined;

    // The window can have changed it since.
    scope.listen(element, "focusin", (event) => {
      const [grip, head] = [gripOf(event), headOf(gripOf(event))];
      if (grip && head) grip.setAttribute("aria-valuenow", String(Math.round(head.getBoundingClientRect().width)));
    });
    scope.listen(element, "pointerdown", (event) => {
      const { button, clientX, pointerId } = event as PointerEvent;
      const [grip, head] = [gripOf(event), headOf(gripOf(event))];
      if (!grip || !head || button !== 0) return;
      event.preventDefault();
      fix();
      grip.setPointerCapture(pointerId);
      grip.focus({ preventScroll: true });
      drag = { head, from: clientX, width: head.getBoundingClientRect().width, id: pointerId, moved: false };
      element.dataset["resizing"] = "";
    });
    scope.listen(element, "pointermove", (event) => {
      const { clientX, pointerId } = event as PointerEvent;
      if (!drag || drag.id !== pointerId || clientX === drag.from) return;
      drag.moved = true;
      setWidth(drag.head, drag.width + (clientX - drag.from) * (directionOf(element) === "rtl" ? -1 : 1));
    });
    const drop = (event: Event): void => {
      if (drag?.id !== (event as PointerEvent).pointerId) return;
      const { moved } = drag;
      drag = undefined;
      delete element.dataset["resizing"];
      if (moved) tell();
    };
    scope.listen(element, "pointerup", drop);
    scope.listen(element, "pointercancel", drop);
    scope.listen(element, "dblclick", (event) => {
      const head = headOf(gripOf(event));
      if (!head) return;
      fix();
      fitWidth(head);
      tell();
    });
    scope.listen(element, "keydown", (event) => {
      const { key, ctrlKey, altKey, metaKey } = event as KeyboardEvent;
      const head = headOf(gripOf(event));
      if (!head || ctrlKey || altKey || metaKey) return;
      const wider = directionOf(element) === "rtl" ? "ArrowLeft" : "ArrowRight";
      if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Enter" && key !== "Home") return;
      event.preventDefault();
      fix();
      if (key === "Enter") fitWidth(head);
      else if (key === "Home") setWidth(head, LEAST);
      else setWidth(head, head.getBoundingClientRect().width + (key === wider ? STEP : -STEP));
      tell();
    });
  }

  // ---- Which columns show ----

  const menu = element.querySelector<HTMLElement>(classOf(element, "-columns"));
  if (menu) {
    const items = new Map<HTMLElement, HTMLTableCellElement>();
    const list = doc.createElement("ul");
    list.className = `${prefix}menu`;
    list.setAttribute("role", "none");
    for (const head of values().slice(1)) {
      const entry = doc.createElement("li");
      const item = doc.createElement("button");
      entry.setAttribute("role", "none");
      item.type = "button";
      item.className = `${prefix}menu-item`;
      item.setAttribute("role", "menuitemcheckbox");
      item.textContent = head.textContent.trim();
      item.setAttribute("aria-checked", String(head.dataset["hidden"] === undefined));
      items.set(item, head);
      entry.append(item);
      list.append(entry);
    }
    menu.replaceChildren(list);
    scope.onDispose(() => {
      list.remove();
    });
    const mark = (): void => {
      // On a phone the titles are not what shows: there it is what the attribute says. Look at all of them first, then
      // write: one after the other the browser would work out the page again for each.
      const phone = stacked();
      const now = [...items].map(
        ([item, head]) =>
          [item, head.dataset["hidden"] === undefined && (phone || shows(head) || !head.dataset["from"])] as const,
      );
      for (const [item, on] of now) item.setAttribute("aria-checked", String(on));
    };
    scope.listen(menu, "beforetoggle", mark);
    // Before the menu's own answer, which would close it: people often choose several.
    scope.listen(
      menu,
      "click",
      (event) => {
        const item = (event.target as Element).closest<HTMLElement>("[role=menuitemcheckbox]");
        const head = item && items.get(item);
        if (!item || !head) return;
        event.preventDefault();
        if (item.getAttribute("aria-checked") === "true") head.dataset["hidden"] = "";
        else {
          delete head.dataset["hidden"];
          // It left because the table is narrow. Someone wants it anyway.
          if (!stacked() && !shows(head)) delete head.dataset["from"];
        }
        spreadColumns(element, table);
        mark();
        draw();
        tell();
      },
      true,
    );
  }

  /** At the start and whenever the table changes its size; the observer comes right after the layout, before it shows. */
  const start = (): void => {
    if (heads().some((head) => head.dataset["width"])) fix();
    draw();
    const grips = [...element.querySelectorAll(classOf(element, "-grip"))];
    const now = grips.map((grip) => grip.closest("th")?.getBoundingClientRect().width ?? 0);
    grips.forEach((grip, i) => {
      grip.setAttribute("aria-valuenow", String(Math.round(now[i] ?? 0)));
    });
  };
  scope.track(new ResizeObserver(start)).observe(element);
  scope.onDispose(() => {
    delete table.dataset["sized"];
    delete element.dataset["resizing"];
    table.style.removeProperty(TOTAL);
    for (const head of heads()) head.style.removeProperty(WIDTH);
  });
}
