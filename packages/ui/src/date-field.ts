// Date field: `<div class="date-field">` around an `<input type="date">`, two of them for a range, or an `<input
// type="time">`. Without the script each is the browser's own field and sends what it always sends. With it:
// - People type the date or the time in the order and the calendar of their language (`@abgin/ui/input-format`), and
//   the form still gets `2026-12-21` or `09:30`.
// - A button at the end opens a panel: the calendar for a date, two months for a range, or the times of a day, a step
//   apart, for a time. Alt+ArrowDown opens it too, and Escape closes it. On a narrow screen it is a sheet at the bottom.
// - `data-presets` adds quick choices: `today`, `tomorrow`, `yesterday`, `next-week` for a date, and `last-7`, `last-30`,
//   `this-week`, `this-month`, `last-month` for a range. Each name's words can be set with `data-<name>`.
// - `data-disabled-dates` and `data-disabled-days` ("weekend", or weekday numbers) are days that cannot be chosen, also
//   when typed. `min` and `max` work as on the input.
// - `data-clear="false"` and `data-today="false"` leave out the buttons of the foot.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import type { Parts } from "./date-field-panel.ts";
import { enter } from "./enter.ts";
import { anchorTo } from "./position.ts";

let ids = 0;
const newId = (): string => `ab-date-field-${String(++ids)}`;
const parse = (value: string): number | null => (/^\d{4}-\d\d-\d\d$/.test(value) ? Date.parse(value) : null);

/** The weekdays of the weekend where the language is spoken, 0 for Sunday, as the calendar counts them. */
function restDays(lang: string | undefined): number[] {
  try {
    const locale = new Intl.Locale(lang ?? navigator.language) as Intl.Locale & {
      getWeekInfo?: () => { weekend: number[] };
      weekInfo?: { weekend: number[] };
    };
    const info = locale.getWeekInfo?.() ?? locale.weekInfo;
    if (info) return info.weekend.map((day) => day % 7);
    return locale.language === "fa" ? [5] : [6, 0];
  } catch {
    return [6, 0];
  }
}

/** Mount it on each date field, or let `@abgin/ui/auto` do it. */
export const dateField: Behavior = /* @__PURE__ */ defineBehavior({
  name: "date-field",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    if (!element.classList.contains(`${prefix}date-field`) || !("showPopover" in element)) return;
    const dates = [...element.querySelectorAll<HTMLInputElement>(":scope > input[type=date]")];
    const time = element.querySelector<HTMLInputElement>(":scope > input[type=time]");
    const [input = time] = dates;
    if (!input) return;
    const range = dates.length > 1 ? (dates[1] as HTMLInputElement) : null;
    const timed = !range && input === time;
    const fields = range ? [input, range] : [input];
    const lang = element.closest("[lang]")?.getAttribute("lang") || undefined;
    const word = (name: string, english: string): string => element.getAttribute(`data-${name}`) ?? english;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string): HTMLElementTagNameMap[K] => {
      const made = doc.createElement(tag);
      made.className = `${prefix}date-field-${part}`;
      return made;
    };

    // Typing in the order of the language; the value helpers come with it.
    let read = (field: HTMLInputElement): string => field.value;
    let write = (field: HTMLInputElement, value: string): void => {
      enter(field, value);
    };
    const kind = timed ? "time" : "date";
    const formatted: HTMLInputElement[] = [];
    for (const field of fields)
      if (!field.classList.contains(`${prefix}input-format`)) {
        field.classList.add(`${prefix}input-format`);
        field.dataset["format"] ??= kind;
        formatted.push(field);
      }
    void scope
      .settle(import("./input-format.ts"))
      .then(({ inputFormat, readValue, writeValue }) => {
        if (scope.disposed) return;
        read = readValue;
        write = writeValue;
        for (const field of fields) inputFormat.mount(field);
        scope.onDispose(() => {
          for (const field of fields) inputFormat.unmount(field);
        });
      })
      .catch((error: unknown) => {
        if (!scope.disposed) throw error;
      });
    scope.onDispose(() => {
      for (const field of formatted) {
        field.classList.remove(`${prefix}input-format`);
        delete field.dataset["format"];
      }
    });

    // The button, and for a range the box both inputs share.
    const button = make("button", "button");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-expanded", "false");
    const label = input.labels?.[0]?.textContent.trim() ?? input.getAttribute("aria-label") ?? "";
    button.setAttribute(
      "aria-label",
      word(timed ? "choose-time" : "choose-date", timed ? "Choose a time" : "Choose a date") +
        (label ? `, ${label}` : ""),
    );
    let box: HTMLElement | null = null;
    const classes = new Map<HTMLInputElement, string>();
    if (range) {
      box = make("div", "box");
      // The box looks like the input: its size, color and look.
      box.classList.add(...[...input.classList].filter((name) => name !== `${prefix}input-format`));
      const dash = make("span", "dash");
      dash.textContent = "–";
      dash.setAttribute("aria-hidden", "true");
      input.before(box);
      for (const field of fields) {
        classes.set(field, field.className);
        field.className = `${prefix}date-field-part ${prefix}input-format`;
        // Each end says which it is, not a date that could be read as chosen.
        const name = field.getAttribute("aria-label");
        if (name && !field.placeholder) {
          field.placeholder = name;
          scope.onDispose(() => {
            field.removeAttribute("placeholder");
          });
        }
      }
      box.append(input, dash, range, button);
      scope.listen(box, "click", (event) => {
        if (event.target === box) input.focus();
      });
    } else element.append(button);
    scope.onDispose(() => {
      button.remove();
      if (box) {
        box.before(...fields);
        box.remove();
        for (const [field, name] of classes) field.className = name;
      }
    });

    // The panel.
    const panel = make("div", "panel");
    panel.id = newId();
    panel.popover = "manual";
    panel.setAttribute("role", "dialog");
    if (label) panel.setAttribute("aria-label", label);
    button.setAttribute("aria-controls", panel.id);
    element.append(panel);
    scope.onDispose(() => {
      panel.remove();
    });
    let placed: Scope | null = null;
    const isOpen = (): boolean => panel.matches(":popover-open");
    const off = (): boolean => input.disabled || input.readOnly;

    /** Puts a value in a field, as typing it and leaving would. */
    const put = (field: HTMLInputElement, value: string): void => {
      if (read(field) === value) return;
      write(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const close = (focus = true): void => {
      if (!isOpen()) return;
      panel.hidePopover();
      placed?.dispose();
      placed = null;
      button.setAttribute("aria-expanded", "false");
      if (focus) input.focus({ preventScroll: true });
    };

    // Days that cannot be chosen are wrong when typed too.
    const blockedWords = word("blocked", "This day can't be chosen.");
    const blocked = (value: string): boolean => {
      const ms = parse(value);
      if (ms === null) return false;
      const listed = (element.dataset["disabledDates"] ?? "").split(/[\s,]+/);
      const days = element.dataset["disabledDays"] ?? "";
      const weekday = new Date(ms).getUTCDay();
      const resting =
        days === "weekend"
          ? restDays(lang)
          : days
              .split(/[\s,]+/)
              .filter(Boolean)
              .map(Number);
      return listed.includes(value) || resting.includes(weekday);
    };
    if (!timed)
      for (const field of fields) {
        const check = (): void => {
          const wrong = blocked(read(field));
          field.setCustomValidity(wrong ? blockedWords : "");
        };
        scope.listen(field, "change", check);
        scope.onDispose(() => {
          field.setCustomValidity("");
        });
      }

    /** The panel's parts: built when it first opens, so a page with many fields pays only for the one in use. */
    let parts: Promise<Parts> | null = null;
    const open = (): void => {
      if (off() || isOpen()) return;
      parts ??= import("./date-field-panel.ts").then(({ buildPanel }) =>
        buildPanel({
          scope,
          doc,
          prefix,
          element,
          panel,
          input,
          range,
          fields,
          timed,
          lang,
          label,
          word,
          make,
          read: (field) => read(field),
          put,
          close,
        }),
      );
      void scope.settle(parts).then(({ fill, focusIn }) => {
        if (scope.disposed || isOpen()) return;
        const sheet = doc.defaultView?.matchMedia("(max-width: 40rem)").matches ?? false;
        panel.toggleAttribute("data-sheet", sheet);
        panel.showPopover();
        button.setAttribute("aria-expanded", "true");
        fill();
        if (!sheet) {
          placed = scope.child();
          anchorTo(panel, box ?? input, placed, { fallback: { side: "block-end", align: "start" } });
        }
        focusIn();
      });
    };

    scope.listen(button, "click", () => {
      if (isOpen()) close();
      else open();
    });
    for (const field of fields)
      scope.listen(field, "keydown", (e) => {
        const event = e as KeyboardEvent;
        if (event.altKey && event.key === "ArrowDown") {
          event.preventDefault();
          open();
        }
      });
    scope.listen(panel, "keydown", (e) => {
      if ((e as KeyboardEvent).key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    });
    // Away from the field, or a press outside the panel or the sheet: it closes.
    scope.listen(element, "focusout", (event) => {
      const next = (event as FocusEvent).relatedTarget as Node | null;
      if (isOpen() && next && !element.contains(next)) close(false);
    });
    scope.listen(doc, "pointerdown", (event) => {
      if (!isOpen()) return;
      const { target, clientX, clientY } = event as PointerEvent;
      const rect = panel.getBoundingClientRect();
      const outside = clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
      if (!element.contains(target as Node) || (target === panel && outside)) close(false);
    });
    const disabled = (): void => {
      button.disabled = input.disabled;
      button.hidden = input.readOnly;
    };
    scope.track(new MutationObserver(disabled)).observe(input, { attributeFilter: ["disabled", "readonly"] });
    disabled();
    scope.onDispose(() => {
      placed?.dispose();
    });
  },
});
