// A select you can search, for `@abgin/ui/combobox`: `<div class="combobox"><select class="select">…</select></div>`. The
// select stays in the form, hidden, and sends what it always sends. In its place stands a field that shows the choice,
// or chips for a `<select multiple>`, and opens the options in a panel with a search box: groups with their headers, a
// picture (`data-image`, `data-avatar`) and a second line (`data-detail`) for an option, and the part that matches the
// search marked. On a narrow screen the panel is a sheet at the bottom. `data-max` on the select limits how many.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { asker, fold, marked, newId, quiet, wordsOf } from "./combobox-parts.ts";
import { chipFor, dropChip, fieldFor, pictureOf } from "./combobox-chip.ts";
import { anchorTo } from "./position.ts";
import { revealIn } from "./reveal.ts";

interface Row {
  readonly option: HTMLOptionElement;
  readonly row: HTMLElement;
}

/** Whether a key is a letter or another character to search for. */
const printable = (event: KeyboardEvent): boolean =>
  event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey;

export function selectBox(element: HTMLElement, select: HTMLSelectElement, scope: Scope): void {
  const doc = element.ownerDocument;
  const prefix = readPrefix(doc.documentElement);
  const say = wordsOf(element);
  const many = select.multiple;
  const server = element.dataset["options"] === "server";
  const max = Number(select.dataset["max"] ?? element.dataset["max"]) || Number.POSITIVE_INFINITY;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string): HTMLElementTagNameMap[K] => {
    const made = doc.createElement(tag);
    made.className = `${prefix}combobox-${part}`;
    return made;
  };

  // The field, in the look of the select.
  const field = fieldFor(select, prefix);
  const panel = make("div", "list");
  panel.classList.add(`${prefix}combobox-panel`);
  panel.id = newId();
  panel.popover = "manual";
  const listbox = make("div", "options");
  listbox.id = newId();
  listbox.setAttribute("role", "listbox");
  if (many) listbox.setAttribute("aria-multiselectable", "true");
  const label = select.labels[0];
  if (label) {
    label.id ||= newId();
    field.setAttribute("aria-labelledby", label.id);
    listbox.setAttribute("aria-labelledby", label.id);
  } else {
    const name = select.getAttribute("aria-label") ?? "";
    field.setAttribute("aria-label", name);
    listbox.setAttribute("aria-label", name);
  }
  field.setAttribute("role", "combobox");
  field.setAttribute("aria-haspopup", "listbox");
  field.setAttribute("aria-expanded", "false");
  field.setAttribute("aria-controls", panel.id);
  for (const name of ["aria-describedby", "aria-required"] as const) {
    const value = select.getAttribute(name);
    if (value !== null) field.setAttribute(name, value);
  }
  if (select.required) field.setAttribute("aria-required", "true");

  const search = doc.createElement("input");
  search.className = `${prefix}input ${prefix}input-sm ${prefix}combobox-search`;
  search.type = "text";
  search.spellcheck = false;
  search.enterKeyHint = "search";
  search.placeholder = say("search", "Search");
  search.setAttribute("aria-label", search.placeholder);
  search.setAttribute("role", "combobox");
  search.setAttribute("aria-autocomplete", "list");
  search.setAttribute("aria-expanded", "true");
  search.setAttribute("aria-controls", listbox.id);
  quiet(search, scope);
  const head = make("div", "head");
  head.append(search);
  const empty = make("p", "empty");
  empty.setAttribute("role", "status");
  const loading = make("p", "loading");
  loading.textContent = say("loading", "Loading…");
  const more = make("button", "load");
  more.classList.add(`${prefix}btn`, `${prefix}btn-ghost`, `${prefix}btn-block`);
  more.type = "button";
  more.textContent = say("load", "Load more");
  const scroll = make("div", "scroll");
  scroll.append(listbox, empty, loading, more);
  panel.append(head, scroll);
  const foot = make("div", "foot");
  const count = make("span", "count");
  const action = (words: string): HTMLButtonElement => {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = `${prefix}btn ${prefix}btn-ghost ${prefix}btn-xs`;
    button.textContent = words;
    return button;
  };
  const all = action(say("all", "Select all"));
  const none = action(say("none", "Clear"));
  if (many) {
    foot.append(count, all, none);
    panel.append(foot);
  }
  const overflow = make("span", "more");

  const before = [select.getAttribute("tabindex"), select.getAttribute("aria-hidden")] as const;
  select.classList.add(`${prefix}combobox-native`);
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  select.after(field, panel);
  scope.onDispose(() => {
    field.remove();
    panel.remove();
    select.classList.remove(`${prefix}combobox-native`);
    if (before[0] === null) select.removeAttribute("tabindex");
    else select.setAttribute("tabindex", before[0]);
    if (before[1] === null) select.removeAttribute("aria-hidden");
    else select.setAttribute("aria-hidden", before[1]);
  });

  let rows: Row[] = [];
  let active = -1;
  let placed: Scope | null = null;
  let busy = false;
  const chips = new WeakMap<HTMLOptionElement, HTMLElement>();

  const isOpen = (): boolean => panel.matches(":popover-open");
  const off = (): boolean => select.matches(":disabled");
  const chosen = (): HTMLOptionElement[] => [...select.selectedOptions].filter((option) => many || option.value !== "");
  const full = (): boolean => chosen().length >= max;
  /** What a select of one shows with nothing chosen: its option with an empty value. */
  const hint = (): string =>
    (many ? select.dataset["placeholder"] : [...select.options].find((option) => !option.value)?.label) ??
    say("placeholder", "Choose");

  const mark = (index: number): void => {
    rows[active]?.row.removeAttribute("data-active");
    active = index;
    const found = rows[index];
    if (!found) {
      search.removeAttribute("aria-activedescendant");
      return;
    }
    found.row.setAttribute("data-active", "");
    search.setAttribute("aria-activedescendant", found.row.id);
    revealIn(scroll, found.row);
  };
  const usable = (index: number): boolean => rows[index]?.row.getAttribute("aria-disabled") !== "true";
  /** The next row that can be chosen, `by` rows on, round the ends. */
  const step = (from: number, by: number): number => {
    const total = rows.length;
    for (let i = 1; i <= total; i++) {
      const at = (((from + by * i) % total) + total) % total;
      if (usable(at)) return at;
    }
    return -1;
  };

  /** The options that match the search, in their groups. */
  const render = (): void => {
    const query = fold(search.value.trim());
    const pictures = [...select.options].some((option) => "image" in option.dataset || "avatar" in option.dataset);
    const keep = rows[active]?.option;
    const out: HTMLElement[] = [];
    let group: HTMLElement | null = null;
    let groupOf: HTMLOptGroupElement | null = null;
    rows = [];
    for (const option of select.options) {
      if ((!many && !option.value) || option.hidden) continue;
      const { label } = option;
      const detail = option.dataset["detail"] ?? "";
      if (query && !server && !fold(`${label} ${detail}`).includes(query)) continue;
      const parent = option.parentElement instanceof HTMLOptGroupElement ? option.parentElement : null;
      if (parent !== groupOf) {
        groupOf = parent;
        group = null;
        if (parent) {
          group = make("div", "group");
          group.setAttribute("role", "group");
          const header = make("div", "header");
          header.id = newId();
          header.textContent = parent.label;
          group.setAttribute("aria-labelledby", header.id);
          group.append(header);
          out.push(group);
        }
      }
      const row = make("div", "option");
      row.id = `${listbox.id}-${String(rows.length)}`;
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(option.selected));
      if (option.disabled || parent?.disabled || (!option.selected && many && full()))
        row.setAttribute("aria-disabled", "true");
      // Every name starts on one edge: a row without a picture keeps its place.
      if (pictures) row.append(pictureOf(option, label, prefix) ?? make("span", "picture"));
      const text = make("span", "text");
      const name = doc.createElement("span");
      name.append(...marked(doc, prefix, label, query));
      text.append(name);
      if (detail) {
        const small = doc.createElement("small");
        small.append(...marked(doc, prefix, detail, query));
        text.append(small);
      }
      row.append(text);
      if (group) group.append(row);
      else out.push(row);
      rows.push({ option, row });
    }
    listbox.replaceChildren(...out);
    listbox.hidden = !rows.length;
    empty.textContent = rows.length || busy ? "" : say("empty", "No matches");
    empty.hidden = !!rows.length || busy;
    loading.hidden = !busy;
    more.hidden = busy || !server || !element.hasAttribute("data-more");
    panel.setAttribute("aria-busy", String(busy));
    const again = rows.findIndex(({ option }) => option === keep);
    const first = rows.findIndex(({ option }) => option.selected);
    active = -1;
    mark(again >= 0 ? again : query ? step(-1, 1) : first >= 0 ? first : -1);
    // The foot: how many, and the actions for all.
    const total = chosen().length;
    count.textContent = Number.isFinite(max)
      ? say("count", "{count} of {max}", { count: total, max })
      : say("chosen", "{count} chosen", { count: total });
    all.disabled =
      full() || rows.every(({ option, row }) => option.selected || row.getAttribute("aria-disabled") === "true");
    none.disabled = !total;
  };

  /** Hides the chips that don't fit on one line, and counts them instead. */
  const fit = (): void => {
    const shown = [...field.querySelectorAll<HTMLElement>(`.${prefix}combobox-chip`)];
    for (const chip of shown) chip.hidden = false;
    overflow.hidden = true;
    const [first] = shown;
    if (!first) return;
    const line = (one: HTMLElement): boolean => one.offsetTop > first.offsetTop + first.offsetHeight / 2;
    let kept = shown.findIndex(line);
    if (kept < 0) return;
    for (const chip of shown.slice(kept)) chip.hidden = true;
    overflow.hidden = false;
    const tell = (): void => {
      overflow.textContent = say("overflow", "+{count}", { count: shown.length - kept });
    };
    tell();
    while (kept > 1 && line(overflow)) {
      (shown[--kept] as HTMLElement).hidden = true;
      tell();
    }
  };

  /** The field: the choice, or a chip for each. */
  const show = (): void => {
    const picked = chosen();
    if (!many) {
      const [option] = picked;
      const value = make("span", "value");
      if (option) {
        const picture = pictureOf(option, option.label, prefix);
        if (picture) value.append(picture);
        value.append(option.label);
      } else {
        value.classList.add(`${prefix}combobox-placeholder`);
        value.textContent = hint();
      }
      field.replaceChildren(value);
    } else {
      const items = picked.map((option) => {
        let chip = chips.get(option);
        if (!chip) {
          chip = chipFor(
            field,
            prefix,
            option.label,
            pictureOf(option, option.label, prefix),
            say("remove", "Remove {item}", { item: option.label }),
          );
          chip.dataset["value"] = option.value;
          chips.set(option, chip);
        }
        return chip;
      });
      if (!items.length) {
        const placeholder = make("span", "placeholder");
        placeholder.textContent = hint();
        field.replaceChildren(placeholder);
      } else {
        // Only what changed moves: a chip put back in the page would pop in again.
        const want: Element[] = [...items, overflow];
        for (const child of [...field.children]) if (!want.includes(child)) child.remove();
        let at = field.firstElementChild;
        for (const node of want)
          if (node === at) at = node.nextElementSibling;
          else field.insertBefore(node, at);
      }
      fit();
    }
    const disabled = off();
    field.tabIndex = disabled ? -1 : 0;
    if (disabled) field.setAttribute("aria-disabled", "true");
    else field.removeAttribute("aria-disabled");
    if (field.hasAttribute("aria-invalid") && select.checkValidity()) field.removeAttribute("aria-invalid");
  };

  /** Whether the events are its own: the field is drawn already, and a chip may still be shrinking away. */
  let telling = false;
  const tell = (): void => {
    telling = true;
    select.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    telling = false;
  };
  const close = (focus = true): void => {
    if (!isOpen()) return;
    mark(-1);
    panel.hidePopover();
    placed?.dispose();
    placed = null;
    field.setAttribute("aria-expanded", "false");
    if (focus) field.focus({ preventScroll: true });
  };
  const ask = asker(element, scope, (on) => {
    busy = on;
    if (isOpen()) render();
  });
  const open = (seed = ""): void => {
    if (off()) return;
    search.value = seed;
    if (!isOpen()) {
      const sheet = doc.defaultView?.matchMedia("(max-width: 40rem)").matches ?? false;
      panel.toggleAttribute("data-sheet", sheet);
      panel.style.minInlineSize = sheet ? "" : `${String(field.offsetWidth)}px`;
      panel.showPopover();
      field.setAttribute("aria-expanded", "true");
      if (!sheet) {
        placed = scope.child();
        anchorTo(panel, field, placed, { fallback: { side: "block-end", align: "start" } });
      }
    }
    render();
    search.focus({ preventScroll: true });
    if (server && (seed || !rows.length)) ask(seed);
  };
  const choose = (index: number): void => {
    const found = rows[index];
    if (!found || !usable(index)) return;
    const { option } = found;
    if (!many) {
      option.selected = true;
      tell();
      show();
      close();
      return;
    }
    const was = option.selected;
    option.selected = !was;
    tell();
    if (was) {
      const chip = chips.get(option);
      if (chip?.isConnected) dropChip(chip, show);
      else show();
    } else show();
    render();
  };
  const drop = (option: HTMLOptionElement): void => {
    if (option.disabled) return;
    option.selected = false;
    tell();
    const chip = chips.get(option);
    if (chip?.isConnected) dropChip(chip, show);
    else show();
    if (isOpen()) render();
  };

  scope.listen(field, "click", (event) => {
    const remove = (event.target as Element).closest(`.${prefix}chip-remove`);
    const chip = remove?.closest<HTMLElement>(`.${prefix}combobox-chip`);
    const option = chip && [...select.options].find((one) => chips.get(one) === chip);
    if (option) drop(option);
    else if (isOpen()) close();
    else open();
  });
  scope.listen(field, "keydown", (e) => {
    const event = e as KeyboardEvent;
    if (event.defaultPrevented || off()) return;
    const { key } = event;
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key) || printable(event)) {
      event.preventDefault();
      open(printable(event) ? key : "");
    } else if (key === "Backspace" && many) {
      // Safari goes back a page on Backspace when no text field has the focus.
      event.preventDefault();
      const last = chosen()
        .filter((option) => !option.disabled)
        .at(-1);
      if (last) drop(last);
    }
  });
  scope.listen(search, "input", () => {
    if (server) ask(search.value.trim());
    render();
  });
  scope.listen(search, "keydown", (e) => {
    const event = e as KeyboardEvent;
    if (event.isComposing) return;
    const { key } = event;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (event.altKey && key === "ArrowUp") close();
      else mark(step(active, key === "ArrowDown" ? 1 : -1));
    } else if ((key === "Home" || key === "End") && !event.shiftKey && rows.length) {
      event.preventDefault();
      mark(key === "Home" ? step(-1, 1) : step(0, -1));
    } else if (key === "Enter") {
      event.preventDefault();
      if (active >= 0) choose(active);
    } else if (key === "Escape") {
      event.preventDefault();
      close();
    } else if (key === "Backspace" && many && !search.value) {
      const last = chosen()
        .filter((option) => !option.disabled)
        .at(-1);
      if (last) drop(last);
    }
  });
  // A press in the list keeps the focus in the search box.
  scope.listen(listbox, "mousedown", (event) => {
    event.preventDefault();
  });
  scope.listen(listbox, "click", (event) => {
    const row = (event.target as Element).closest<HTMLElement>("[role=option]");
    const index = rows.findIndex((one) => one.row === row);
    if (index >= 0) choose(index);
  });
  scope.listen(listbox, "pointermove", (event) => {
    const row = (event.target as Element).closest<HTMLElement>("[role=option]");
    const index = rows.findIndex((one) => one.row === row);
    if (index >= 0 && index !== active && usable(index)) mark(index);
  });
  scope.listen(more, "click", () => {
    ask(search.value.trim(), true);
    search.focus({ preventScroll: true });
  });
  scope.listen(all, "click", () => {
    for (const { option, row } of rows)
      if (!full() && !option.selected && row.getAttribute("aria-disabled") !== "true") option.selected = true;
    tell();
    show();
    render();
    search.focus({ preventScroll: true });
  });
  scope.listen(none, "click", () => {
    for (const option of chosen()) if (!option.disabled) option.selected = false;
    tell();
    show();
    render();
    search.focus({ preventScroll: true });
  });
  // Away from the combobox, or a press outside the sheet: it closes.
  scope.listen(element, "focusout", (event) => {
    const next = (event as FocusEvent).relatedTarget as Node | null;
    if (isOpen() && next && !element.contains(next)) close(false);
  });
  scope.listen(doc, "pointerdown", (event) => {
    if (!isOpen()) return;
    const { target, clientX, clientY } = event as PointerEvent;
    const box = panel.getBoundingClientRect();
    const outside = clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
    if (!element.contains(target as Node) || (target === panel && outside)) close(false);
  });
  // The label points at the select, which only hands the focus on.
  scope.listen(select, "focus", () => {
    field.focus();
  });
  scope.listen(select, "invalid", () => {
    field.setAttribute("aria-invalid", "true");
  });
  scope.listen(select, "change", () => {
    if (!telling) show();
  });
  if (select.form) {
    const { form } = select;
    scope.listen(form, "reset", () => {
      setTimeout(() => {
        if (!scope.disposed) show();
      });
    });
  }
  const changed = (): void => {
    busy = false;
    show();
    if (isOpen()) render();
  };
  scope.track(new MutationObserver(changed)).observe(select, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["disabled", "label", "selected", "hidden", "data-detail", "data-image", "data-avatar"],
  });
  scope.track(new ResizeObserver(fit)).observe(field);
  if (server)
    scope.track(new MutationObserver(changed)).observe(element, { attributes: true, attributeFilter: ["data-more"] });
  scope.onDispose(() => {
    placed?.dispose();
  });
  show();
}
