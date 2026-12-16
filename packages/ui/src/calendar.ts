// Calendar: `<div class="calendar">` holding an `<input type="date">`. The input keeps the value, goes with its form, and
// is what you see without a script. This draws the month of its value as a grid of days, as the date picker on a phone
// does, in the language and the calendar of the page: Persian on a Persian page, Buddhist on a Thai one, or whatever a
// `-u-ca-` in `lang` asks for, with the week starting on the day the region starts it. A click or Enter on a day sets the
// input and fires `input` and `change`. The arrow keys move a day or a week, Home and End go to the ends of the week,
// Page Up and Page Down go a month, and a year with Shift. Days before `min` or after `max` show, but you cannot choose
// them or move to them.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";

/** Set on each mounted calendar, and on its weeks with `next` or `previous` while a new month slides in. */
export const CALENDAR_ATTRIBUTE = "data-abgin-calendar";

const DAY = 86_400_000;
/** Regions whose week starts on Sunday or on Saturday, after CLDR, for browsers that cannot tell. Others start on Monday,
 * except the Maldives, on Friday. */
const SUNDAY = new Set(
  "AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW".split(
    " ",
  ),
);
const SATURDAY = new Set("AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split(" "));
const WATCHED = ["value", "min", "max", "disabled", "readonly"];

let ids = 0;

/** The day of a `yyyy-mm-dd` value, as milliseconds at midnight UTC, or null when it is not a date. */
function parse(value: string): number | null {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  if (!match) return null;
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const ms = date.getTime();
  return iso(ms) === value ? ms : null;
}
function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function localeOf(element: Element): string {
  const lang = element.closest("[lang]")?.getAttribute("lang") ?? "";
  try {
    return Intl.getCanonicalLocales(lang || navigator.language)[0] ?? "en";
  } catch {
    return navigator.language;
  }
}

/** The weekday a week starts on, 0 for Sunday. */
function firstDay(locale: string): number {
  try {
    const intl = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const info = intl.getWeekInfo?.() ?? intl.weekInfo;
    if (info) return info.firstDay % 7;
    const region = intl.maximize().region ?? "";
    return SUNDAY.has(region) ? 0 : SATURDAY.has(region) ? 6 : region === "MV" ? 5 : 1;
  } catch {
    return 1;
  }
}

/** Months of the calendar a locale uses, where they start and how long they are. */
function months(locale: string): {
  day: (ms: number) => number;
  start: (ms: number) => number;
  next: (start: number) => number;
  shift: (ms: number, by: number) => number;
} {
  const number = new Intl.DateTimeFormat(locale, { timeZone: "UTC", day: "numeric", numberingSystem: "latn" });
  const day = (ms: number): number => Number(number.formatToParts(ms).find((part) => part.type === "day")?.value);
  const start = (ms: number): number => ms - (day(ms) - 1) * DAY;
  const next = (from: number): number => {
    // Most months have 28 days or more; the last one of the Ethiopian year has 5 or 6.
    let probe = day(from + 27 * DAY) === 28 ? from + 28 * DAY : from + DAY;
    for (let i = 0; i < 40 && day(probe) !== 1; i++) probe += DAY;
    return probe;
  };
  /** The same day `by` months on, or the last day of a shorter month. */
  const shift = (ms: number, by: number): number => {
    let from = start(ms);
    for (let i = 0; i < Math.abs(by); i++) from = by > 0 ? next(from) : start(from - DAY);
    return Math.min(from + (day(ms) - 1) * DAY, next(from) - DAY);
  };
  return { day, start, next, shift };
}

/** Mount it on each calendar, or let `@abgin/ui/auto` do it. */
export const calendar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "calendar",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const input = element.querySelector<HTMLInputElement>(":scope > input[type=date]");
    if (!element.classList.contains(`${prefix}calendar`) || !input) return;

    const make = <K extends keyof HTMLElementTagNameMap>(
      tag: K,
      part: string,
      role?: string,
    ): HTMLElementTagNameMap[K] => {
      const node = doc.createElement(tag);
      if (part) node.className = `${prefix}calendar-${part}`;
      if (role) node.setAttribute("role", role);
      return node;
    };
    const header = make("div", "header");
    const title = make("span", "title");
    title.id = `ab-calendar-${String(++ids)}`;
    title.setAttribute("aria-live", "polite");
    const arrows = make("span", "");
    const previous = make("button", "button");
    const next = make("button", "button");
    previous.type = next.type = "button";
    arrows.append(previous, next);
    header.append(title, arrows);
    const grid = make("div", "grid", "grid");
    grid.setAttribute("aria-labelledby", title.id);
    const weekdays = make("div", "week", "row");
    const weeks = make("div", "weeks", "rowgroup");
    grid.append(weekdays, weeks);
    element.append(header, grid);
    element.setAttribute(CALENDAR_ATTRIBUTE, "");

    // The calendar is named by its input, so a screen reader hears what the date is for.
    const named = !element.hasAttribute("role") && !element.hasAttribute("aria-label");
    const name = input.getAttribute("aria-label") ?? input.labels?.[0]?.textContent.trim();
    if (named && name) {
      element.setAttribute("role", "group");
      element.setAttribute("aria-label", name);
    }
    scope.onDispose(() => {
      header.remove();
      grid.remove();
      element.removeAttribute(CALENDAR_ATTRIBUTE);
      if (disabledByInput) element.removeAttribute("aria-disabled");
      if (named && name) {
        element.removeAttribute("role");
        element.removeAttribute("aria-label");
      }
    });

    const today = (): number => {
      const now = new Date();
      const date = new Date(0);
      date.setUTCFullYear(now.getFullYear(), now.getMonth(), now.getDate());
      return date.getTime();
    };
    const bounds = (): [number, number] => [parse(input.min) ?? -Infinity, parse(input.max) ?? Infinity];
    const clamp = (ms: number): number => {
      const [min, max] = bounds();
      return Math.min(max, Math.max(min, ms));
    };

    let locale = localeOf(element);
    let calc = months(locale);
    /** The first day of the month on show, and the day that takes the focus in it. */
    let view = calc.start(clamp(parse(input.value) ?? today()));
    let active = clamp(parse(input.value) ?? today());
    let value = input.value;

    const day = (ms: number): HTMLButtonElement | null =>
      weeks.querySelector<HTMLButtonElement>(`[data-date="${iso(ms)}"]`);

    /** Whether aria-disabled on the calendar comes from its disabled input, and not from the page. */
    let disabledByInput = false;
    /** Marks the chosen day, today, the days out of range, and the one Tab reaches. */
    const paint = (): void => {
      const chosen = parse(input.value);
      const now = today();
      const [min, max] = bounds();
      const off = input.disabled;
      for (const button of weeks.querySelectorAll<HTMLButtonElement>("[data-date]")) {
        const ms = parse(button.dataset["date"] ?? "") ?? 0;
        button.parentElement?.setAttribute("aria-selected", String(ms === chosen));
        if (ms === now) button.setAttribute("aria-current", "date");
        else button.removeAttribute("aria-current");
        if (ms < min || ms > max) button.setAttribute("aria-disabled", "true");
        else button.removeAttribute("aria-disabled");
        button.tabIndex = ms === active ? 0 : -1;
        button.disabled = off;
      }
      // A disabled calendar is disabled as a whole for assistive technology too, month and weekday names included.
      if (off && !element.hasAttribute("aria-disabled")) {
        element.setAttribute("aria-disabled", "true");
        disabledByInput = true;
      } else if (!off && disabledByInput) {
        element.removeAttribute("aria-disabled");
        disabledByInput = false;
      }
      const end = calc.next(view);
      previous.disabled = next.disabled = off;
      if (view <= min) previous.setAttribute("aria-disabled", "true");
      else previous.removeAttribute("aria-disabled");
      if (end > max) next.setAttribute("aria-disabled", "true");
      else next.removeAttribute("aria-disabled");
    };

    /** Draws the month on show; a new month slides in from the side it comes from. */
    const build = (way?: "next" | "previous"): void => {
      const first = firstDay(locale);
      const end = calc.next(view);
      if (active < view || active >= end) {
        const chosen = parse(input.value);
        const now = today();
        active = clamp(
          chosen !== null && chosen >= view && chosen < end ? chosen : now >= view && now < end ? now : view,
        );
      }
      const text = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
        new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
      const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
      title.textContent = text({ month: "long", year: "numeric" }).format(view);
      previous.setAttribute("aria-label", relative.format(-1, "month"));
      next.setAttribute("aria-label", relative.format(1, "month"));

      // Short names of the weekdays, or single letters where short ones are long, as in Persian.
      const sunday = 3 * DAY;
      const order = Array.from({ length: 7 }, (_, i) => sunday + ((first + i) % 7) * DAY);
      const short = order.map((ms) => text({ weekday: "short" }).format(ms));
      const names = short.every((name) => name.length <= 4)
        ? short
        : order.map((ms) => text({ weekday: "narrow" }).format(ms));
      const long = text({ weekday: "long" });
      weekdays.replaceChildren(
        ...order.map((ms, i) => {
          const cell = make("span", "weekday", "columnheader");
          cell.textContent = names[i] ?? "";
          cell.setAttribute("aria-label", long.format(ms));
          return cell;
        }),
      );

      const number = text({ day: "numeric" });
      const full = text({ dateStyle: "full" });
      const lead = (new Date(view).getUTCDay() - first + 7) % 7;
      const count = Math.round((end - view) / DAY);
      const rows: HTMLElement[] = [];
      for (let i = 0; i < Math.ceil((lead + count) / 7) * 7; i++) {
        if (i % 7 === 0) rows.push(make("div", "week", "row"));
        const cell = make("span", "", "gridcell");
        const n = i - lead;
        if (n >= 0 && n < count) {
          const ms = view + n * DAY;
          const button = make("button", "day");
          button.type = "button";
          button.dataset["date"] = iso(ms);
          button.textContent = number.formatToParts(ms).find((part) => part.type === "day")?.value ?? "";
          button.setAttribute("aria-label", full.format(ms));
          cell.append(button);
        }
        rows.at(-1)?.append(cell);
      }
      const focused = weeks.contains(doc.activeElement);
      weeks.replaceChildren(...rows);
      weeks.removeAttribute(CALENDAR_ATTRIBUTE);
      if (way) {
        // Read the layout once, so the animation starts again when the months change quickly.
        weeks.getBoundingClientRect();
        weeks.setAttribute(CALENDAR_ATTRIBUTE, way);
      }
      paint();
      if (focused) day(active)?.focus();
    };
    // The day you focus, by Tab, a click, or a script, is where the keys go on from.
    scope.listen(weeks, "focusin", (event) => {
      const ms = parse((event.target as HTMLElement).dataset["date"] ?? "");
      if (ms === null || ms === active) return;
      active = ms;
      paint();
    });
    scope.listen(weeks, "animationend", () => {
      weeks.removeAttribute(CALENDAR_ATTRIBUTE);
    });

    /** Moves the focus to a day, turning the month if it is in another one. */
    const go = (ms: number): void => {
      const target = clamp(ms);
      const start = calc.start(target);
      active = target;
      if (start !== view) {
        const way = start > view ? "next" : "previous";
        view = start;
        build(way);
      } else paint();
      day(target)?.focus();
    };

    /** Turns to the month before or after, keeping the focus on the arrow, as a phone does. */
    const turn = (by: number): void => {
      const start = by > 0 ? calc.next(view) : calc.start(view - DAY);
      const [min, max] = bounds();
      if (start > max || calc.next(start) <= min) return;
      view = start;
      active = calc.shift(active, by);
      build(by > 0 ? "next" : "previous");
    };
    scope.listen(previous, "click", () => {
      if (!previous.hasAttribute("aria-disabled")) turn(-1);
    });
    scope.listen(next, "click", () => {
      if (!next.hasAttribute("aria-disabled")) turn(1);
    });

    /** Sets the input to a day, as choosing it on a phone does. */
    const choose = (ms: number): void => {
      if (input.disabled || input.readOnly) return;
      active = ms;
      const date = iso(ms);
      if (input.value !== date) {
        input.value = value = date;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      paint();
    };
    scope.listen(weeks, "click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("[data-date]");
      const ms = parse(button?.dataset["date"] ?? "");
      if (button && ms !== null && !button.hasAttribute("aria-disabled")) choose(ms);
    });

    scope.listen(weeks, "keydown", (event) => {
      const key = event as KeyboardEvent;
      if (key.altKey || key.ctrlKey || key.metaKey || !(key.target as Element).closest("[data-date]")) return;
      const rtl = directionOf(element) === "rtl";
      const column = (new Date(active).getUTCDay() - firstDay(locale) + 7) % 7;
      const moves: Record<string, () => number> = {
        ArrowLeft: () => active + (rtl ? DAY : -DAY),
        ArrowRight: () => active + (rtl ? -DAY : DAY),
        ArrowUp: () => active - 7 * DAY,
        ArrowDown: () => active + 7 * DAY,
        Home: () => active - column * DAY,
        End: () => active + (6 - column) * DAY,
        PageUp: () => calc.shift(active, key.shiftKey ? -12 : -1),
        PageDown: () => calc.shift(active, key.shiftKey ? 12 : 1),
      };
      const move = moves[key.key];
      if (!move) return;
      event.preventDefault();
      go(move());
    });

    // The input changed from elsewhere: a script, a form that was reset, new limits. The calendar shows its month.
    const sync = (): void => {
      let month = view;
      const lang = localeOf(element);
      if (lang !== locale) {
        locale = lang;
        calc = months(locale);
        month = Number.NaN;
      }
      if (input.value !== value) {
        value = input.value;
        active = parse(value) ?? active;
      }
      if (calc.start(active) === month) paint();
      else {
        view = calc.start(active);
        build();
      }
    };
    scope.track(new MutationObserver(sync)).observe(input, { attributeFilter: WATCHED });
    scope.listen(input, "change", sync);
    if (input.form)
      scope.listen(input.form, "reset", () => {
        setTimeout(sync);
      });

    build();
  },
});
