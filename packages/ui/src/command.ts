// Command palette: `<dialog class="command">` with a `.command-input`, a `.command-list` of `.command-item` links and
// buttons, in `.command-group`s with a heading if you like, and a `.command-empty` line. Without a script it is a dialog
// of links and buttons. This makes it a palette: the field shows, and typing keeps the rows that have every word typed
// (ignoring case and accents), with the best match marked; Up and Down move the mark, Enter runs the marked row, and
// Escape clears the field before it closes the palette. The list takes the roles of a list box while the keyboard stays in
// the field. A row runs as a click would, after the palette closes, so a row may open another dialog. ⌘K on Apple devices
// and Ctrl+K elsewhere open and close it from anywhere on the page; `aria-keyshortcuts` on the dialog names others, and
// `data-shortcut="none"` turns the shortcut off.
// Change the rows at any time, for example with results you fetch as someone types: the list follows.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { dialogs } from "./dialog.ts";
import { queueLiveText } from "./live-region.ts";
import { revealIn } from "./reveal.ts";

/** Set on each mounted palette: `"empty"` while nothing matches. */
export const COMMAND_ATTRIBUTE = "data-abgin-command";

/** A key with the modifiers it needs, read from `aria-keyshortcuts`. */
export interface Shortcut {
  readonly key: string;
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
}

/** Text to compare: lowercase, without accents, one space between words. */
const fold = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/\s+/g, " ").trim();

/**
 * How well the text of a row matches what was typed: 0 when a word of it is missing, else the better the match the
 * higher: 3 when the text starts with it, 2 when a word of the text does, 1 when it is only somewhere inside. Nothing
 * typed matches everything, at 1.
 */
export function commandScore(text: string, typed: string): number {
  const query = fold(typed);
  if (!query) return 1;
  const words = fold(text);
  if (!query.split(" ").every((word) => words.includes(word))) return 0;
  if (words.startsWith(query)) return 3;
  return ` ${words.replace(/[-_/.:]+/g, " ")}`.includes(` ${query}`) ? 2 : 1;
}

/** The shortcuts of an `aria-keyshortcuts` value, such as `"Control+K Meta+K /"`. */
export function parseShortcuts(value: string): Shortcut[] {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((combination) => {
      const names = combination.split("+");
      // "Shift++" is Shift and the plus key.
      const key = combination.endsWith("++") ? "+" : (names.pop() ?? "");
      const has = (name: string): boolean => names.includes(name);
      return {
        key: key.toLocaleLowerCase(),
        ctrl: has("Control"),
        meta: has("Meta"),
        alt: has("Alt"),
        shift: has("Shift"),
      };
    })
    .filter((shortcut) => shortcut.key !== "");
}

/**
 * Whether a key press is the shortcut. A letter is also found by its place on the keyboard, so Ctrl+K works with a
 * Persian or a Russian layout too. Shift counts for letters only, since many keyboards need it for a sign such as `/`.
 */
export function matchesShortcut(
  event: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
  shortcut: Shortcut,
): boolean {
  if (event.ctrlKey !== shortcut.ctrl || event.metaKey !== shortcut.meta || event.altKey !== shortcut.alt) return false;
  const letter = /^[a-z]$/.test(shortcut.key);
  if (letter && event.shiftKey !== shortcut.shift) return false;
  if (!letter && shortcut.shift && !event.shiftKey) return false;
  return (
    event.key.toLocaleLowerCase() === shortcut.key || (letter && event.code === `Key${shortcut.key.toUpperCase()}`)
  );
}

let made = 0;

/** Mount it on each palette, or let `@abgin/ui/auto` do it. */
export const command: Behavior = /* @__PURE__ */ defineBehavior({
  name: "command",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    const prefix = readPrefix(doc.documentElement);
    if (!view || !(element instanceof view.HTMLDialogElement) || !element.classList.contains(`${prefix}command`))
      return;
    const dialog = element;
    const input = dialog.querySelector<HTMLInputElement>(`.${prefix}command-input`);
    const list = dialog.querySelector<HTMLElement>(`.${prefix}command-list`);
    if (!input || !list) return;
    const empty = dialog.querySelector<HTMLElement>(`.${prefix}command-empty`);
    const emptyText = empty?.textContent.trim() ?? "";
    const ITEM = `.${prefix}command-item`;
    const GROUP = `.${prefix}command-group`;

    // Every attribute this changes, with the value to put back.
    const saved = new Map<Element, Map<string, string | null>>();
    const set = (target: Element, name: string, value: string | null): void => {
      let own = saved.get(target);
      if (!own) saved.set(target, (own = new Map<string, string | null>()));
      if (!own.has(name)) own.set(name, target.getAttribute(name));
      if (value === null) target.removeAttribute(name);
      else if (target.getAttribute(name) !== value) target.setAttribute(name, value);
    };
    scope.onDispose(() => {
      for (const [target, own] of saved)
        for (const [name, value] of own) {
          if (value === null) target.removeAttribute(name);
          else target.setAttribute(name, value);
        }
      saved.clear();
    });
    const idOf = (target: Element): string => {
      if (!target.id) set(target, "id", `ab-command-${String(++made)}`);
      return target.id;
    };

    set(dialog, COMMAND_ATTRIBUTE, "");
    set(input, "role", "combobox");
    set(input, "aria-expanded", "true");
    set(input, "aria-controls", idOf(list));
    set(input, "aria-autocomplete", "list");
    set(input, "autocomplete", "off");
    set(list, "role", "listbox");
    if (!list.hasAttribute("aria-label") && !list.hasAttribute("aria-labelledby")) {
      const name = input.labels?.[0]?.textContent ?? input.getAttribute("aria-label") ?? input.placeholder;
      if (name.trim()) set(list, "aria-label", name.trim());
    }
    if (empty && !empty.hasAttribute("role")) set(empty, "role", "status");

    let items: HTMLElement[] = [];
    let active: HTMLElement | null = null;
    const enabled = (item: HTMLElement): boolean =>
      !item.matches(":disabled") && item.getAttribute("aria-disabled") !== "true";
    /** What hides with a row: the list item around it, if it holds nothing else. */
    const rowOf = (item: HTMLElement): HTMLElement => {
      const around = item.parentElement;
      return around && around !== list && around.localName === "li" && around.children.length === 1 ? around : item;
    };
    const showing = (item: HTMLElement): boolean => !rowOf(item).hidden;
    /** The words of a row: its text without shortcuts, then its `data-keywords`. */
    const wordsOf = (item: HTMLElement): string => {
      let text = "";
      const walk = (node: Node): void => {
        for (const child of node.childNodes) {
          if (child.nodeType === child.TEXT_NODE) text += ` ${child.textContent ?? ""}`;
          else if (child instanceof view.Element && child.localName !== "kbd") walk(child);
        }
      };
      walk(item);
      return `${text} ${item.getAttribute("data-keywords") ?? ""}`;
    };

    // The rows take the roles of a list box, and the lists around them step aside.
    const prepare = (): void => {
      items = [...list.querySelectorAll<HTMLElement>(ITEM)];
      for (const around of list.querySelectorAll(":is(ul, ol, li)"))
        if (!around.matches(ITEM)) set(around, "role", "none");
      for (const group of list.querySelectorAll<HTMLElement>(GROUP)) {
        set(group, "role", "group");
        // The heading names the group, which says it when the mark comes in; a list box holds no headings of its own.
        const heading = group.querySelector(":scope > :is(h1, h2, h3, h4, h5, h6, p):first-child");
        if (!heading) continue;
        set(heading, "role", "none");
        if (!group.hasAttribute("aria-label") && !group.hasAttribute("aria-labelledby"))
          set(group, "aria-labelledby", idOf(heading));
      }
      for (const item of items) {
        set(item, "role", "option");
        set(item, "tabindex", "-1");
        idOf(item);
      }
      if (active && !items.includes(active)) active = null;
    };

    const mark = (item: HTMLElement | null): void => {
      if (active && active !== item) set(active, "aria-selected", null);
      active = item;
      if (!item) {
        set(input, "aria-activedescendant", null);
        return;
      }
      set(item, "aria-selected", "true");
      set(input, "aria-activedescendant", item.id);
      // A closed palette has nothing to scroll, and it marks its row again when it opens.
      if (dialog.open) revealIn(list, item);
    };

    let wasEmpty = false;
    const filter = (): void => {
      const typed = input.value;
      let best: HTMLElement | null = null;
      let top = 0;
      for (const item of items) {
        const score = commandScore(wordsOf(item), typed);
        set(rowOf(item), "hidden", score ? null : "");
        if (score > top && enabled(item)) {
          best = item;
          top = score;
        }
      }
      for (const group of list.querySelectorAll<HTMLElement>(GROUP))
        set(group, "hidden", items.some((item) => group.contains(item) && showing(item)) ? null : "");
      const none = !items.some(showing);
      set(dialog, COMMAND_ATTRIBUTE, none ? "empty" : "");
      if (none && !wasEmpty && empty && emptyText) queueLiveText(scope, empty, emptyText);
      wasEmpty = none;
      mark(best);
    };

    /** Runs a row: the palette closes first, so what the row opens keeps the focus. */
    const run = (item: HTMLElement): void => {
      if (!enabled(item)) return;
      if (dialog.open) dialog.close();
      item.click();
    };

    prepare();
    filter();
    scope
      .track(
        new view.MutationObserver(() => {
          prepare();
          filter();
        }),
      )
      .observe(list, { childList: true, subtree: true, characterData: true });

    // Each time it opens: an empty field and every row, from the top. Text the page put in the field as it opened stays.
    let wasOpen = dialog.open;
    let leftWith = input.value;
    scope
      .track(
        new view.MutationObserver(() => {
          if (dialog.open && !wasOpen) {
            if (input.value === leftWith) input.value = "";
            filter();
            list.scrollTop = 0;
            if (doc.activeElement !== input) input.focus();
          } else if (!dialog.open && wasOpen) leftWith = input.value;
          wasOpen = dialog.open;
        }),
      )
      .observe(dialog, { attributes: true, attributeFilter: ["open"] });

    scope.listen(input, "input", filter);
    scope.listen(input, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        const rows = items.filter((item) => showing(item) && enabled(item));
        if (!rows.length) return;
        const at = active ? rows.indexOf(active) : -1;
        const down = e.key === "ArrowDown";
        mark(rows[at < 0 ? (down ? 0 : rows.length - 1) : (at + (down ? 1 : rows.length - 1)) % rows.length] ?? null);
      } else if (e.key === "Enter") {
        if (!active) return;
        e.preventDefault();
        run(active);
      } else if (e.key === "Escape" && input.value) {
        // The first Escape clears the field; the next one closes the palette.
        e.preventDefault();
        input.value = "";
        filter();
      }
    });

    const itemOf = (event: Event): HTMLElement | null => {
      const target = event.target instanceof view.Element ? event.target.closest<HTMLElement>(ITEM) : null;
      return target && items.includes(target) ? target : null;
    };
    // A press on a row keeps the keyboard in the field.
    scope.listen(list, "mousedown", (event) => {
      if (itemOf(event)) event.preventDefault();
    });
    // The pointer marks the row it moves over. A list that scrolls under a still pointer marks nothing.
    let pointer = "";
    scope.listen(list, "pointermove", (event) => {
      const { clientX, clientY } = event as PointerEvent;
      const at = `${String(clientX)} ${String(clientY)}`;
      if (at === pointer) return;
      pointer = at;
      const item = itemOf(event);
      if (item && item !== active && enabled(item)) mark(item);
    });
    // A click on a row closes the palette before the row's own click handlers run.
    scope.listen(
      list,
      "click",
      (event) => {
        const item = itemOf(event);
        if (item && enabled(item) && dialog.open) dialog.close();
      },
      { capture: true },
    );

    // The shortcut, from anywhere on the page. A shortcut without Control, Meta, or Alt is left to text fields.
    // data-shortcut="none" leaves the keys alone: a page with several palettes gives the shortcut to one.
    const apple = /Mac|iPhone|iPad|iPod/.test(view.navigator.userAgent);
    const shortcuts =
      dialog.getAttribute("data-shortcut") === "none"
        ? []
        : parseShortcuts(dialog.getAttribute("aria-keyshortcuts") ?? (apple ? "Meta+K" : "Control+K"));
    scope.listen(doc, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (e.defaultPrevented || e.isComposing || e.repeat || !shortcuts.some((key) => matchesShortcut(e, key))) return;
      const target = e.target;
      const typing =
        target instanceof view.HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
      if (typing && !e.ctrlKey && !e.metaKey && !e.altKey) return;
      e.preventDefault();
      if (dialog.open) dialog.close();
      else if (dialog.isConnected) dialog.showModal();
    });

    // Invoker commands, light dismiss, and the page's scrollbar, where the browser lacks them, as for a modal.
    if (dialog.id) dialogs(doc, scope, `#${CSS.escape(dialog.id)}`);
  },
});
