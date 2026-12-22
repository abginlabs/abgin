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
import { anchorTo } from "./position.ts";

const DAY = 864e5;
let ids = 0;
const newId = (): string => `ab-date-field-${String(++ids)}`;
/** A day as the browser writes it, from milliseconds at midnight UTC. */
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const parse = (value: string): number | null => (/^\d{4}-\d\d-\d\d$/.test(value) ? Date.parse(value) : null);
/** Today, at midnight UTC, as the calendar counts days. */
const today = (): number => {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
};

/** The quick choices and the days they set: one day, or the start and end of a range. */
const PRESETS: Readonly<Record<string, readonly [english: string, days: (now: number) => [number, number?]]>> = {
  today: ["Today", (now) => [now]],
  tomorrow: ["Tomorrow", (now) => [now + DAY]],
  yesterday: ["Yesterday", (now) => [now - DAY]],
  "next-week": ["In a week", (now) => [now + 7 * DAY]],
  "last-7": ["Last 7 days", (now) => [now - 6 * DAY, now]],
  "last-30": ["Last 30 days", (now) => [now - 29 * DAY, now]],
  "this-week": [
    "This week",
    (now) => {
      const start = now - ((new Date(now).getUTCDay() + 6) % 7) * DAY;
      return [start, start + 6 * DAY];
    },
  ],
  "this-month": [
    "This month",
    (now) => {
      const date = new Date(now);
      return [
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1),
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
      ];
    },
  ],
  "last-month": [
    "Last month",
    (now) => {
      const date = new Date(now);
      return [
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1),
        Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0),
      ];
    },
  ],
};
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

/** Words a language has for the days around today: "today", "tomorrow". */
const RELATIVE: Readonly<Record<string, number>> = { today: 0, tomorrow: 1, yesterday: -1 };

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
      field.value = value;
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

    /** What fills the panel: built when it opens, so a page with many fields pays only for the one in use. */
    let fill: (() => void) | null = null;
    let focusIn: () => void = () => undefined;
    const foot = (summary?: HTMLElement): HTMLElement => {
      const row = make("div", "foot");
      if (summary) row.append(summary);
      else row.append(make("span", "summary"));
      if (!timed && element.dataset["today"] !== "false" && !range) {
        const now = doc.createElement("button");
        now.type = "button";
        now.className = `${prefix}btn ${prefix}btn-ghost ${prefix}btn-sm`;
        now.textContent = word("today", relative("today") ?? "Today");
        scope.listen(now, "click", () => {
          put(input, iso(today()));
          close();
        });
        row.append(now);
      }
      if (element.dataset["clear"] !== "false") {
        const clear = doc.createElement("button");
        clear.type = "button";
        clear.className = `${prefix}btn ${prefix}btn-ghost ${prefix}btn-sm`;
        clear.textContent = word("clear", "Clear");
        scope.listen(clear, "click", () => {
          if (range) put(range, "");
          put(input, "");
          close();
        });
        row.append(clear);
      }
      return row;
    };
    /** The words of the language for today, tomorrow and yesterday, with a capital where it has capitals. */
    function relative(name: string): string | null {
      const by = RELATIVE[name];
      if (by === undefined) return null;
      const text = new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(by, "day");
      return text.charAt(0).toLocaleUpperCase(lang) + text.slice(1);
    }

    const dateParts = async (): Promise<void> => {
      const { calendar } = await import("./calendar.ts");
      if (scope.disposed) return;
      const presets = (element.dataset["presets"] ?? "").split(/[\s,]+/).filter((name) => name in PRESETS);
      if (presets.length) {
        const row = make("div", "presets");
        for (const name of presets) {
          const [english, days] = PRESETS[name] as (typeof PRESETS)[string];
          const choice = doc.createElement("button");
          choice.type = "button";
          choice.className = `${prefix}btn ${prefix}btn-sm ${prefix}btn-soft`;
          choice.textContent = word(name, relative(name) ?? english);
          scope.listen(choice, "click", () => {
            const [from, to] = days(today());
            put(input, iso(from));
            if (range) put(range, to === undefined ? "" : iso(to));
            close();
          });
          row.append(choice);
        }
        panel.append(row);
      }
      const month = doc.createElement("div");
      month.className = `${prefix}calendar`;
      for (const name of ["disabledDates", "disabledDays"] as const) {
        const value = element.dataset[name];
        if (value !== undefined) month.dataset[name] = value;
      }
      if (lang) month.lang = lang;
      const twins = fields.map((field) => {
        const twin = doc.createElement("input");
        twin.type = "date";
        twin.tabIndex = -1;
        for (const name of ["min", "max"]) {
          const value = field.getAttribute(name) ?? input.getAttribute(name);
          if (value !== null) twin.setAttribute(name, value);
        }
        twin.setAttribute(
          "aria-label",
          field.labels?.[0]?.textContent.trim() ?? field.getAttribute("aria-label") ?? label,
        );
        month.append(twin);
        return twin;
      });
      panel.append(month);
      const summary = make("span", "summary");
      summary.setAttribute("aria-live", "polite");
      panel.append(foot(summary));
      const text = new Intl.DateTimeFormat(lang, { timeZone: "UTC", month: "short", day: "numeric" });
      const tell = (): void => {
        const [from, to] = twins.map((twin) => parse(twin.value));
        summary.textContent =
          range && from != null
            ? to != null
              ? `${text.format(from)} – ${text.format(to)} · ${word("days", "{count} days").replace("{count}", (Math.round((to - from) / DAY) + 1).toLocaleString(lang))}`
              : word("pick-end", "Now pick the end")
            : "";
      };
      const [start, stop] = twins as [HTMLInputElement, HTMLInputElement | undefined];
      /** While the panel opens, the calendar is told the values; that is no choice. */
      let filling = false;
      scope.listen(start, "change", () => {
        if (filling) return;
        put(input, start.value);
        if (range) put(range, stop?.value ?? "");
        tell();
        if (!range) close();
      });
      if (range && stop)
        scope.listen(stop, "change", () => {
          if (filling) return;
          put(range, stop.value);
          tell();
          if (stop.value) close();
        });
      fill = () => {
        // The months first, so the calendar shows the start and the end together.
        if (range) month.dataset["months"] = panel.hasAttribute("data-sheet") ? "1" : "2";
        filling = true;
        twins.forEach((twin, i) => {
          const value = read(fields[i] as HTMLInputElement);
          twin.value = /^\d{4}-\d\d-\d\d$/.test(value) ? value : "";
        });
        for (const twin of twins) twin.dispatchEvent(new Event("change"));
        filling = false;
        tell();
      };
      focusIn = () => {
        const day =
          month.querySelector<HTMLElement>("[aria-selected=true] > [data-date]") ??
          month.querySelector<HTMLElement>("[data-date][tabindex='0']");
        day?.focus({ preventScroll: true });
      };
      calendar.mount(month);
      scope.onDispose(() => {
        calendar.unmount(month);
      });
    };

    const timeParts = (): void => {
      const list = make("div", "times");
      list.setAttribute("role", "listbox");
      list.id = newId();
      if (label) list.setAttribute("aria-label", label);
      panel.append(list, foot());
      const step = Math.max(60, Number(input.step) >= 60 ? Number(input.step) : 1800);
      const format = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
      const [min = "00:00", max = "23:59"] = [input.min || undefined, input.max || undefined];
      for (let s = 0; s < 86_400; s += step) {
        const value = `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
        const row = make("div", "time");
        row.id = `${list.id}-${String(s)}`;
        row.setAttribute("role", "option");
        row.tabIndex = -1;
        row.dataset["value"] = value;
        row.textContent = format.format(s * 1000);
        if (value < min || value > max) row.setAttribute("aria-disabled", "true");
        list.append(row);
      }
      const rows = (): HTMLElement[] => [
        ...list.querySelectorAll<HTMLElement>("[data-value]:not([aria-disabled=true])"),
      ];
      const pick = (row: HTMLElement | null): void => {
        if (!row || row.getAttribute("aria-disabled") === "true") return;
        put(input, row.dataset["value"] ?? "");
        close();
      };
      scope.listen(list, "click", (event) => {
        pick((event.target as Element).closest<HTMLElement>("[data-value]"));
      });
      scope.listen(list, "keydown", (e) => {
        const event = e as KeyboardEvent;
        const all = rows();
        const at = all.indexOf(doc.activeElement as HTMLElement);
        const to = {
          ArrowDown: at + 1,
          ArrowUp: at - 1,
          Home: 0,
          End: all.length - 1,
          PageDown: at + 6,
          PageUp: at - 6,
        }[event.key];
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          pick(all[at] ?? null);
        } else if (to !== undefined) {
          event.preventDefault();
          all[Math.max(0, Math.min(all.length - 1, to))]?.focus();
        }
      });
      fill = () => {
        const value = read(input).slice(0, 5);
        let near: HTMLElement | null = null;
        for (const row of list.children as HTMLCollectionOf<HTMLElement>) {
          const chosen = row.dataset["value"] === value;
          row.setAttribute("aria-selected", String(chosen));
          if (chosen || (!near && (row.dataset["value"] ?? "") >= (value || nowTime()))) near = row;
        }
        const target = near ?? list.lastElementChild;
        if (target instanceof HTMLElement)
          list.scrollTop = target.offsetTop - list.clientHeight / 2 + target.offsetHeight / 2;
      };
      focusIn = () => {
        const chosen = list.querySelector<HTMLElement>("[aria-selected=true]");
        const value = nowTime();
        (chosen ?? rows().find((row) => (row.dataset["value"] ?? "") >= value) ?? rows().at(-1))?.focus({
          preventScroll: true,
        });
      };
    };
    const nowTime = (): string => {
      const now = new Date();
      return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    };

    let built: Promise<void> | null = null;
    const open = (): void => {
      if (off() || isOpen()) return;
      if (!built)
        if (timed) {
          timeParts();
          built = Promise.resolve();
        } else built = dateParts();
      void scope.settle(built).then(() => {
        if (scope.disposed || isOpen()) return;
        const sheet = doc.defaultView?.matchMedia("(max-width: 40rem)").matches ?? false;
        panel.toggleAttribute("data-sheet", sheet);
        panel.showPopover();
        button.setAttribute("aria-expanded", "true");
        fill?.();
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
