// Combobox: `<div class="combobox">` around what people choose from. Each kind works without the script, as the browser's
// own control, and gets a list in the look of the page with it:
// - A text `<input list>` and its `<datalist>`: suggestions. The list keeps the ones that contain what you typed
//   (ignoring case and accents), the arrow keys move through them, and Enter or a click puts one in the field. What you
//   type is the value, unless the input has `data-strict`: then it must be one of the list, or the field is wrong.
// - A `<select>`: a field that opens the options with a search box, and chips for a `<select multiple>`. The select stays
//   in the form, so it sends what it always sends (`./combobox-select.ts`, loaded where one is used).
// - An `<input data-tags>`: what you type turns into chips on Enter, a comma or a paste (`./combobox-tags.ts`).
// With `data-options="server"` on the combobox the options come from your application: each search fires
// `abgin:options` with the query, the list shows that it is loading until you change the options, and `data-more` adds a
// row that asks for more.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { anchorTo } from "./position.ts";
import { revealIn } from "./reveal.ts";

let lists = 0;
/** A new id for a part the script makes. */
export const newId = (): string => `ab-combobox-${String(++lists)}`;

/** Fires on the combobox when it needs options of the application: `detail.query`, and `detail.more` for the next ones. */
export const OPTIONS_EVENT = "abgin:options";
export interface OptionsDetail {
  readonly query: string;
  readonly more: boolean;
}

/** Text to compare: lowercase, without accents. */
export const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** The words of a combobox: its `data-` attribute, or English. `{name}` takes a value. */
export const wordsOf =
  (element: HTMLElement) =>
  (name: string, english: string, values: Readonly<Record<string, string | number>> = {}): string =>
    (element.dataset[name] ?? english).replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/** `text` with the part that matches `query` (folded) in a `<mark>`. */
export function marked(doc: Document, prefix: string, text: string, query: string): (string | Node)[] {
  if (!query) return [text];
  let folded = "";
  /** For each folded character, the place in the text where its character starts. */
  const from: number[] = [];
  let place = 0;
  for (const char of text) {
    const part = fold(char);
    folded += part;
    for (let i = 0; i < part.length; i++) from.push(place);
    place += char.length;
  }
  from.push(text.length);
  const found = folded.indexOf(query);
  if (found < 0) return [text];
  const [start = 0, end = text.length] = [from[found], from[found + query.length]];
  const mark = doc.createElement("mark");
  mark.className = `${prefix}combobox-match`;
  mark.textContent = text.slice(start, end);
  return [text.slice(0, start), mark, text.slice(end)];
}

/** Asks the application for options, a moment after the last key: it shows the list loading until the options change. */
export function asker(
  element: HTMLElement,
  scope: Scope,
  busy: (on: boolean) => void,
): (query: string, more?: boolean) => void {
  let timer = 0;
  scope.onDispose(() => {
    clearTimeout(timer);
  });
  return (query, more = false) => {
    clearTimeout(timer);
    busy(true);
    timer = window.setTimeout(
      () => {
        element.dispatchEvent(
          new CustomEvent<OptionsDetail>(OPTIONS_EVENT, { bubbles: true, detail: { query, more } }),
        );
      },
      more ? 0 : 250,
    );
  };
}

/**
 * What the browser offers in a field of its own: Chrome and Firefox show saved addresses and names over a field they
 * take for a city or a name even with `autocomplete="off"`, which they keep only for what was typed before. A token
 * they don't know stops both, so only the list of the page shows. A value of the author's own, other than "off", stays.
 */
export const AUTOFILL_OFF = "abgin-off";
export function quiet(input: HTMLInputElement, scope: Scope): void {
  const own = input.getAttribute("autocomplete");
  if (own !== null && own !== "off") return;
  input.setAttribute("autocomplete", AUTOFILL_OFF);
  scope.onDispose(() => {
    if (own === null) input.removeAttribute("autocomplete");
    else input.setAttribute("autocomplete", own);
  });
}

export interface Suggest {
  /** Instead of putting the value in the field. */
  readonly pick?: (value: string) => void;
  /** Values to leave out, such as tags that are there already. */
  readonly skip?: (value: string) => boolean;
  /** What the list stands under, if not the input. */
  readonly under?: HTMLElement;
}

/** Suggestions from the `<datalist>` of `input`, in a list of the page under it. */
export function suggest(
  element: HTMLElement,
  input: HTMLInputElement,
  data: HTMLDataListElement,
  scope: Scope,
  own: Suggest = {},
): void {
  const doc = element.ownerDocument;
  const prefix = readPrefix(doc.documentElement);
  const say = wordsOf(element);
  const server = element.dataset["options"] === "server";
  const list = doc.createElement("ul");
  const source = input.getAttribute("list") ?? "";
  const before = ["role", "aria-autocomplete", "aria-expanded", "aria-controls"].map(
    (name) => [name, input.getAttribute(name)] as const,
  );
  list.id = newId();
  list.className = `${prefix}combobox-list`;
  list.popover = "manual";
  list.setAttribute("role", "listbox");
  const name = input.labels?.[0]?.textContent ?? input.getAttribute("aria-label") ?? input.placeholder;
  if (name.trim()) list.setAttribute("aria-label", name.trim());
  element.append(list);
  input.removeAttribute("list");
  input.setAttribute("role", "combobox");
  quiet(input, scope);
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", list.id);
  scope.onDispose(() => {
    list.remove();
    input.setAttribute("list", source);
    input.removeAttribute("aria-activedescendant");
    for (const [attribute, value] of before) {
      if (value === null) input.removeAttribute(attribute);
      else input.setAttribute(attribute, value);
    }
  });

  /** The options on show, and the values they put in the field. The last one may ask for more. */
  let options: HTMLElement[] = [];
  let values: string[] = [];
  let active = -1;
  let placed: Scope | null = null;
  /** A suggestion is going into the field: its own `input` event must not open the list again. */
  let picking = false;
  let busy = false;
  const ask = asker(element, scope, (on) => {
    busy = on;
    list.setAttribute("aria-busy", String(on));
    if (on) show();
  });

  const isOpen = (): boolean => list.matches(":popover-open");
  const mark = (index: number): void => {
    options[active]?.removeAttribute("aria-selected");
    active = index;
    const option = options[index];
    if (!option) {
      input.removeAttribute("aria-activedescendant");
      return;
    }
    option.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", option.id);
    revealIn(list, option);
  };
  const close = (): void => {
    mark(-1);
    input.setAttribute("aria-expanded", "false");
    if (isOpen()) list.hidePopover();
    placed?.dispose();
    placed = null;
  };
  /** Shows the options that match the field; false if there are none to show. */
  const show = (): boolean => {
    const query = fold(input.value.trim());
    options = [];
    values = [];
    active = -1;
    for (const option of data.options) {
      const { value, label } = option;
      if (option.disabled || !value || own.skip?.(value) || (!server && !fold(`${value} ${label}`).includes(query)))
        continue;
      const item = doc.createElement("li");
      item.id = `${list.id}-${String(options.length)}`;
      item.className = `${prefix}combobox-option`;
      item.setAttribute("role", "option");
      // One piece, so the part in a mark stays in its line.
      const text = doc.createElement("span");
      text.append(...marked(doc, prefix, value, query));
      item.append(text);
      if (label && label !== value) {
        const detail = doc.createElement("small");
        detail.append(...marked(doc, prefix, label, query));
        item.append(detail);
      }
      options.push(item);
      values.push(value);
    }
    // The application has more: a last row asks for them.
    if (server && !busy && element.hasAttribute("data-more")) {
      const more = doc.createElement("li");
      more.id = `${list.id}-more`;
      more.className = `${prefix}combobox-option ${prefix}combobox-load`;
      more.setAttribute("role", "option");
      more.textContent = say("load", "Load more");
      options.push(more);
    }
    list.replaceChildren(...options);
    // Nothing to suggest, or only what is in the field already.
    const none = !values.length || (values.length === 1 && values[0] === input.value);
    if (input.disabled || input.readOnly || (none && !busy)) {
      close();
      return false;
    }
    input.removeAttribute("aria-activedescendant");
    const under = own.under ?? input;
    list.style.minInlineSize = `${String(under.offsetWidth)}px`;
    if (!isOpen() && doc.activeElement === input) {
      list.showPopover();
      placed = scope.child();
      anchorTo(list, under, placed, { fallback: { side: "block-end", align: "start" } });
      input.setAttribute("aria-expanded", "true");
    }
    return isOpen();
  };
  const pick = (index: number): void => {
    if (options[index]?.id === `${list.id}-more`) {
      ask(input.value.trim(), true);
      return;
    }
    const value = values[index];
    if (value === undefined) return;
    if (own.pick) own.pick(value);
    else {
      input.value = value;
      picking = true;
      try {
        input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } finally {
        picking = false;
      }
    }
    close();
  };

  // Only one of the list: the text must be one of the options, as written there.
  if (input.hasAttribute("data-strict")) {
    const check = (): void => {
      const text = input.value.trim();
      const found = [...data.options].find((option) => !option.disabled && fold(option.value) === fold(text));
      if (found && found.value !== input.value) input.value = found.value;
      const words =
        input.closest<HTMLElement>(`.${prefix}field`)?.dataset["strict"] ?? say("strict", "Pick one from the list.");
      input.setCustomValidity(text && !found ? words : "");
    };
    scope.listen(input, "change", check);
    scope.onDispose(() => {
      input.setCustomValidity("");
    });
    check();
  }

  scope.listen(input, "input", () => {
    if (picking || doc.activeElement !== input) return;
    if (server) ask(input.value.trim());
    else show();
  });
  scope.listen(input, "click", () => {
    if (!isOpen()) show();
  });
  scope.listen(input, "blur", close);
  scope.listen(input, "keydown", (e) => {
    const event = e as KeyboardEvent;
    if (event.defaultPrevented || event.isComposing) return;
    const open = isOpen();
    const { key } = event;
    if (key === "ArrowDown" || key === "ArrowUp") {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const down = key === "ArrowDown";
      // Alt with the arrows opens or closes the list without moving in it.
      if (event.altKey) {
        if (down) show();
        else close();
        return;
      }
      if (!open && !show()) return;
      const count = options.length;
      if (count) mark(active < 0 ? (down ? 0 : count - 1) : (active + (down ? 1 : count - 1)) % count);
    } else if (key === "Enter") {
      if (!open) return;
      if (active >= 0) {
        event.preventDefault();
        pick(active);
      } else close();
    } else if (key === "Escape" && open) {
      // Only the list closes, not a dialog the field is in.
      event.preventDefault();
      close();
    } else if (key === "Tab") close();
  });
  // A press in the list keeps the focus in the field.
  scope.listen(list, "mousedown", (event) => {
    event.preventDefault();
  });
  scope.listen(list, "click", (event) => {
    const item = (event.target as Element).closest<HTMLElement>("[role=option]");
    if (item) pick(options.indexOf(item));
  });
  scope
    .track(
      new MutationObserver(() => {
        if (busy) {
          busy = false;
          list.setAttribute("aria-busy", "false");
        }
        if (isOpen() || (server && doc.activeElement === input)) show();
      }),
    )
    .observe(data, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
  if (server)
    scope
      .track(
        new MutationObserver(() => {
          if (isOpen()) show();
        }),
      )
      .observe(element, { attributes: true, attributeFilter: ["data-more"] });
  scope.onDispose(() => {
    placed?.dispose();
  });
}

/** Mount it on each combobox, or let `@abgin/ui/auto` do it. */
export const combobox: Behavior = /* @__PURE__ */ defineBehavior({
  name: "combobox",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    // Without popovers, the browser's own controls stay.
    if (!element.classList.contains(`${prefix}combobox`) || !("showPopover" in element)) return;
    const select = element.querySelector("select");
    const tags = element.querySelector<HTMLInputElement>("input[data-tags]");
    const later = (part: Promise<void>): void => {
      void scope.settle(part).catch((error: unknown) => {
        if (!scope.disposed) throw error;
      });
    };
    if (select)
      later(
        import("./combobox-select.ts").then(({ selectBox }) => {
          if (!scope.disposed) selectBox(element, select, scope);
        }),
      );
    else if (tags)
      later(
        import("./combobox-tags.ts").then(({ tagBox }) => {
          if (!scope.disposed) tagBox(element, tags, scope);
        }),
      );
    else {
      const input = element.querySelector<HTMLInputElement>("input[list]");
      const data = input?.list;
      if (input && data) suggest(element, input, data, scope);
    }
  },
});
