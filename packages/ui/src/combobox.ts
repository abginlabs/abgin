// Combobox: `<div class="combobox">` around a text `<input list>` and its `<datalist>`. Without a script the browser offers
// the datalist in a popup of its own. This shows the options in a `.combobox-list` under the field instead, in the look of
// the page: it keeps the ones that contain what you typed (ignoring case and accents), the arrow keys move through them,
// Enter or a click puts one in the field, and Escape, Tab, or a click elsewhere closes the list. The field stays a text
// field: what you type is its value, and a suggestion only fills it in, firing `input` and `change` as typing would.
// Change the options of the datalist at any time, for example with results you fetch as someone types: the list follows.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { anchorTo } from "./position.ts";
import { revealIn } from "./reveal.ts";

let lists = 0;

/** Text to compare: lowercase, without accents. */
const fold = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

/** Mount it on each combobox, or let `@abgin/ui/auto` do it. */
export const combobox: Behavior = /* @__PURE__ */ defineBehavior({
  name: "combobox",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const input = element.querySelector<HTMLInputElement>("input[list]");
    const data = input?.list;
    const list = doc.createElement("ul");
    // Without a datalist, or without popovers, the browser's own suggestions stay.
    if (!element.classList.contains(`${prefix}combobox`) || !input || !data || !("showPopover" in list)) return;

    const source = input.getAttribute("list") ?? "";
    const before = ["role", "autocomplete", "aria-autocomplete", "aria-expanded", "aria-controls"].map(
      (name) => [name, input.getAttribute(name)] as const,
    );
    list.id = `ab-combobox-${String(++lists)}`;
    list.className = `${prefix}combobox-list`;
    list.popover = "manual";
    list.setAttribute("role", "listbox");
    const name = input.labels?.[0]?.textContent ?? input.getAttribute("aria-label") ?? input.placeholder;
    if (name.trim()) list.setAttribute("aria-label", name.trim());
    element.append(list);
    input.removeAttribute("list");
    input.setAttribute("role", "combobox");
    input.setAttribute("autocomplete", "off");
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

    /** The options on show, and the values they put in the field. */
    let options: HTMLElement[] = [];
    let values: string[] = [];
    let active = -1;
    let placed: Scope | null = null;
    /** A suggestion is going into the field: its own `input` event must not open the list again. */
    let picking = false;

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
        if (option.disabled || !value || !fold(`${value} ${label}`).includes(query)) continue;
        const item = doc.createElement("li");
        item.id = `${list.id}-${String(options.length)}`;
        item.className = `${prefix}combobox-option`;
        item.setAttribute("role", "option");
        item.append(value);
        if (label && label !== value) {
          const detail = doc.createElement("small");
          detail.textContent = label;
          item.append(detail);
        }
        options.push(item);
        values.push(value);
      }
      list.replaceChildren(...options);
      // Nothing to suggest, or only what is in the field already.
      if (input.disabled || input.readOnly || !values.length || (values.length === 1 && values[0] === input.value)) {
        close();
        return false;
      }
      input.removeAttribute("aria-activedescendant");
      list.style.minInlineSize = `${String(input.offsetWidth)}px`;
      if (!isOpen()) {
        list.showPopover();
        placed = scope.child();
        anchorTo(list, input, placed, { fallback: { side: "block-end", align: "start" } });
        input.setAttribute("aria-expanded", "true");
      }
      return true;
    };
    const pick = (index: number): void => {
      const value = values[index];
      if (value === undefined) return;
      input.value = value;
      picking = true;
      try {
        input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } finally {
        picking = false;
      }
      close();
    };

    scope.listen(input, "input", () => {
      if (!picking && doc.activeElement === input) show();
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
        mark(active < 0 ? (down ? 0 : count - 1) : (active + (down ? 1 : count - 1)) % count);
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
          if (isOpen()) show();
        }),
      )
      .observe(data, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      });
    scope.onDispose(() => {
      placed?.dispose();
    });
  },
});
