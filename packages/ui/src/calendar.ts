// Calendar: `<div class="calendar">` holding an `<input type="date">`. The input keeps the value, goes with its form, and
// is what you see without a script. This draws the month of its value as a grid of days, as the date picker on a phone
// does, in the language and the calendar of the page: Persian on a Persian page, Buddhist on a Thai one, or whatever a
// `-u-ca-` in `lang` asks for, with the week starting on the day the region starts it. A click or Enter on a day sets the
// input and fires `input` and `change`. The arrow keys move a day or a week, Home and End go to the ends of the week,
// Page Up and Page Down go a month, and a year with Shift. Days before `min` or after `max` show, but you cannot choose
// them or move to them.
// - Two date inputs make a range: the first day you choose is the start, the next the end, and the days between them
//   show as one band. While only the start is chosen, the day under the pointer or the focus shows where it would end.
// - `data-months="2"` shows two months side by side.
// - `data-disabled-dates="2026-12-25 2026-12-31"` and `data-disabled-days="weekend"` (or weekday numbers, 0 for Sunday)
//   are days that show but cannot be chosen. The weekend is that of the region.
// - `data-marks="2026-12-24 2026-12-26:success 2026-12-26:warning"` puts up to three dots under a day, in the calendar's
//   color or in one of the theme. `data-marks-label="events: {count}"` says them to a screen reader.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";
import { enter } from "./enter.ts";

/** Set on each mounted calendar, and on its weeks with `next` or `previous` while a new month slides in. */
export const CALENDAR_ATTRIBUTE = "data-abgin-calendar";
/** Where a month starts sliding in from, its opacity and its shift, when it takes over from one still on its way. */
const FROM = ["--ab-private-calendar-from-opacity", "--ab-private-calendar-from-shift"] as const;

/** The color of a dot under a day, a little toward the text, as far as a light color needs to stand out (status.css). */
const MARK = "--ab-private-calendar-mark";
const markColor = (name: string): string =>
  `color-mix(in oklab, var(--ab-color-base-content) calc(var(--ab-private-ink-${name}, 0%) * 0.75), var(--ab-color-${name}))`;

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
/** Regions whose weekend is Friday alone, or Friday and Saturday, for browsers that cannot tell. Others rest on Saturday
 * and Sunday. */
const FRIDAY = new Set(["IR", "AF"]);
const FRIDAY_SATURDAY = new Set("AE BH DZ EG IQ JO KW LY OM QA SA SD SY YE".split(" "));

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

/** The weekdays of the weekend, 0 for Sunday. */
function weekend(locale: string): number[] {
  try {
    const intl = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { weekend: number[] };
      weekInfo?: { weekend: number[] };
    };
    const info = intl.getWeekInfo?.() ?? intl.weekInfo;
    if (info) return info.weekend.map((day) => day % 7);
    const region = intl.maximize().region ?? "";
    return FRIDAY.has(region) ? [5] : FRIDAY_SATURDAY.has(region) ? [5, 6] : [6, 0];
  } catch {
    return [6, 0];
  }
}

interface Pane {
  readonly header: HTMLElement;
  readonly title: HTMLElement;
  readonly grid: HTMLElement;
  readonly weekdays: HTMLElement;
  readonly weeks: HTMLElement;
}

/** Mount it on each calendar, or let `@abgin/ui/auto` do it. */
export const calendar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "calendar",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const inputs = [...element.querySelectorAll<HTMLInputElement>(":scope > input[type=date]")];
    const [input, last] = inputs;
    if (!element.classList.contains(`${prefix}calendar`) || !input) return;
    /** The input of the end of a range, or null for one day. */
    const end = last ?? null;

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
    const pane = (): Pane => {
      const header = make("div", "header");
      const title = make("span", "title");
      title.id = `ab-calendar-${String(++ids)}`;
      title.setAttribute("aria-live", "polite");
      header.append(title);
      const grid = make("div", "grid", "grid");
      grid.setAttribute("aria-labelledby", title.id);
      if (end) grid.setAttribute("aria-multiselectable", "true");
      const weekdays = make("div", "week", "row");
      const weeks = make("div", "weeks", "rowgroup");
      grid.append(weekdays, weeks);
      return { header, title, grid, weekdays, weeks };
    };
    const arrows = make("span", "");
    // The arrows are buttons: quiet and round, in the look of the page's style.
    const previous = make("button", "button");
    const next = make("button", "button");
    previous.type = next.type = "button";
    for (const arrow of [previous, next])
      arrow.classList.add(...["btn", "btn-ghost", "btn-circle"].map((c) => prefix + c));
    arrows.append(previous, next);
    const panes = [pane()];
    const first = panes[0] as Pane;
    first.header.append(arrows);
    element.append(first.header, first.grid);
    element.setAttribute(CALENDAR_ATTRIBUTE, "");

    // The calendar is named by its input, so a screen reader hears what the date is for.
    const named = !element.hasAttribute("role") && !element.hasAttribute("aria-label");
    const name = input.getAttribute("aria-label") ?? input.labels?.[0]?.textContent.trim();
    if (named && name) {
      element.setAttribute("role", "group");
      element.setAttribute("aria-label", name);
    }
    scope.onDispose(() => {
      for (const { header, grid } of panes) {
        header.remove();
        grid.remove();
      }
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
    const count = (): number => Math.min(3, Math.max(1, Number(element.dataset["months"]) || 1));
    /** The first day of the first month on show, and the day that takes the focus. */
    let view = calc.start(clamp(parse(input.value) ?? today()));
    let active = clamp(parse(input.value) ?? today());
    let value = input.value;
    let endValue = end?.value ?? "";
    /** The day under the pointer or the focus, where a range would end. */
    let hover: number | null = null;
    /** The first day after the months on show. */
    const after = (): number => {
      let to = view;
      for (let i = 0; i < count(); i++) to = calc.next(to);
      return to;
    };

    const day = (ms: number): HTMLButtonElement | null =>
      element.querySelector<HTMLButtonElement>(`[data-date="${iso(ms)}"]`);
    /** Whether a day cannot be chosen, though it is in range: a date or a weekday the page blocks. */
    const blocked = (): ((ms: number) => boolean) => {
      const dates = new Set((element.dataset["disabledDates"] ?? "").split(/[\s,]+/).filter(Boolean));
      const listed = element.dataset["disabledDays"] ?? "";
      const days = new Set(
        listed === "weekend"
          ? weekend(locale)
          : listed
              .split(/[\s,]+/)
              .filter(Boolean)
              .map(Number),
      );
      return (ms) => dates.has(iso(ms)) || days.has(new Date(ms).getUTCDay());
    };

    /** The dots under the days, at most three each: the names of their colors, by date. */
    const marked = (): Map<string, string[]> => {
      const all = new Map<string, string[]>();
      for (const each of (element.dataset["marks"] ?? "").split(/[\s,]+/).filter(Boolean)) {
        const [date = "", color = ""] = each.split(":");
        all.set(date, [...(all.get(date) ?? []), color]);
      }
      return all;
    };

    /** Whether aria-disabled on the calendar comes from its disabled input, and not from the page. */
    let disabledByInput = false;
    /** Marks the chosen days, the band of a range, today, the days you cannot choose, and the one Tab reaches. */
    const paint = (): void => {
      const chosen = parse(input.value);
      const until = end
        ? (parse(end.value) ?? (chosen !== null && hover !== null && hover > chosen ? hover : null))
        : null;
      const now = today();
      const [min, max] = bounds();
      const off = input.disabled;
      const no = blocked();
      element.toggleAttribute("data-preview", !!end && chosen !== null && !end.value && until !== null);
      for (const button of element.querySelectorAll<HTMLButtonElement>("[data-date]")) {
        const ms = parse(button.dataset["date"] ?? "") ?? 0;
        const cell = button.parentElement;
        const edge = ms === chosen || (until !== null && ms === until && !!end?.value);
        // The ends are what is chosen; the days between are the band, which the summary of a date field says in words.
        cell?.setAttribute("aria-selected", String(edge));
        if (end && chosen !== null && until !== null && ms >= chosen && ms <= until)
          cell?.setAttribute("data-range", ms === chosen ? "start" : ms === until ? "end" : "between");
        else cell?.removeAttribute("data-range");
        if (ms === now) button.setAttribute("aria-current", "date");
        else button.removeAttribute("aria-current");
        if (ms < min || ms > max || no(ms)) button.setAttribute("aria-disabled", "true");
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
      previous.disabled = next.disabled = off;
      if (view <= min) previous.setAttribute("aria-disabled", "true");
      else previous.removeAttribute("aria-disabled");
      if (after() > max) next.setAttribute("aria-disabled", "true");
      else next.removeAttribute("aria-disabled");
    };

    /** The months on show: one pane each; with more than one, the arrow on to the next month sits on the last one. */
    const arrange = (): void => {
      const n = count();
      while (panes.length < n) {
        const added = pane();
        (panes.at(-1) as Pane).grid.after(added.header, added.grid);
        panes.push(added);
      }
      while (panes.length > n) {
        const gone = panes.pop() as Pane;
        gone.header.remove();
        gone.grid.remove();
      }
      if (n > 1) {
        const lastHeader = (panes.at(-1) as Pane).header;
        if (next.parentElement !== lastHeader) {
          const holder = make("span", "");
          holder.append(next);
          lastHeader.append(holder);
        }
      } else if (next.parentElement !== arrows) {
        next.parentElement?.remove();
        arrows.append(next);
      }
    };

    /** Draws the months on show; a new month slides in from the side it comes from. */
    const build = (way?: "next" | "previous"): void => {
      arrange();
      const firstWeekday = firstDay(locale);
      const stop = after();
      if (active < view || active >= stop) {
        const chosen = parse(input.value);
        const now = today();
        active = clamp(
          chosen !== null && chosen >= view && chosen < stop ? chosen : now >= view && now < stop ? now : view,
        );
      }
      const text = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
        new Intl.DateTimeFormat(locale, { timeZone: "UTC", numberingSystem: "latn", ...options });
      // Browsers write a Persian date from the year down. People write it the other way round: the month, then the year.
      const written = (format: Intl.DateTimeFormat, ms: number): string => {
        const parts = format.formatToParts(ms);
        if (/^fa\b/.test(locale) && parts[0]?.type === "year") parts.reverse();
        return parts.map((part) => part.value).join("");
      };
      const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
      previous.setAttribute("aria-label", relative.format(-1, "month"));
      next.setAttribute("aria-label", relative.format(1, "month"));

      // Short names of the weekdays, or single letters where short ones are long, as in Persian.
      const sunday = 3 * DAY;
      const order = Array.from({ length: 7 }, (_, i) => sunday + ((firstWeekday + i) % 7) * DAY);
      const short = order.map((ms) => text({ weekday: "short" }).format(ms));
      const names = short.every((label) => label.length <= 4)
        ? short
        : order.map((ms) => text({ weekday: "narrow" }).format(ms));
      const long = text({ weekday: "long" });
      const number = text({ day: "numeric" });
      const full = text({ dateStyle: "full" });
      const marks = marked();
      const focused =
        element.contains(doc.activeElement) && !!(doc.activeElement as HTMLElement | null)?.dataset["date"];
      let month = view;
      for (const { title, weekdays, weeks } of panes) {
        const ends = calc.next(month);
        title.textContent = written(text({ month: "long", year: "numeric" }), month);
        weekdays.replaceChildren(
          ...order.map((ms, i) => {
            const cell = make("span", "weekday", "columnheader");
            cell.textContent = names[i] ?? "";
            cell.setAttribute("aria-label", long.format(ms));
            return cell;
          }),
        );
        const lead = (new Date(month).getUTCDay() - firstWeekday + 7) % 7;
        const days = Math.round((ends - month) / DAY);
        const rows: HTMLElement[] = [];
        for (let i = 0; i < Math.ceil((lead + days) / 7) * 7; i++) {
          if (i % 7 === 0) rows.push(make("div", "week", "row"));
          const cell = make("span", "", "gridcell");
          const n = i - lead;
          if (n >= 0 && n < days) {
            const ms = month + n * DAY;
            const button = make("button", "day");
            button.type = "button";
            button.dataset["date"] = iso(ms);
            button.textContent = number.formatToParts(ms).find((part) => part.type === "day")?.value ?? "";
            const dots = marks.get(iso(ms)) ?? [];
            const said = (element.dataset["marksLabel"] ?? "events: {count}").replace("{count}", String(dots.length));
            button.setAttribute("aria-label", written(full, ms) + (dots.length ? `, ${said}` : ""));
            if (dots.length) {
              const row = make("span", "marks");
              row.setAttribute("aria-hidden", "true");
              for (const color of dots.slice(0, 3)) {
                const dot = doc.createElement("i");
                if (color) dot.style.setProperty(MARK, markColor(color));
                row.append(dot);
              }
              button.append(row);
            }
            cell.append(button);
          }
          rows.at(-1)?.append(cell);
        }
        // A month that comes while the last one is still sliding in starts where that one is, so quick presses
        // never flash the days away or jump them back to the side.
        const sliding = way && weeks.hasAttribute(CALENDAR_ATTRIBUTE) && weeks.getAnimations().length > 0;
        const now = sliding ? getComputedStyle(weeks) : null;
        const from = [now?.opacity, now?.translate.split(" ")[0]];
        weeks.replaceChildren(...rows);
        weeks.removeAttribute(CALENDAR_ATTRIBUTE);
        FROM.forEach((name, i) => {
          const value = from[i];
          if (value && value !== "none") weeks.style.setProperty(name, value);
          else weeks.style.removeProperty(name);
        });
        if (!weeks.getAttribute("style")) weeks.removeAttribute("style");
        if (way) {
          // Read the layout once, so the animation starts again when the months change quickly.
          weeks.getBoundingClientRect();
          weeks.setAttribute(CALENDAR_ATTRIBUTE, way);
        }
        month = ends;
      }
      paint();
      if (focused) day(active)?.focus();
    };
    const onDay = (event: Event): number | null => {
      const button = (event.target as Element).closest<HTMLButtonElement>("[data-date]");
      return button && element.contains(button) ? parse(button.dataset["date"] ?? "") : null;
    };
    // The day you focus, by Tab, a click, or a script, is where the keys go on from.
    scope.listen(element, "focusin", (event) => {
      const ms = onDay(event);
      if (ms === null) return;
      if (end) hover = ms;
      if (ms === active && !end) return;
      active = ms;
      paint();
    });
    scope.listen(element, "animationend", (event) => {
      const target = event.target as HTMLElement;
      if (!target.classList.contains(`${prefix}calendar-weeks`)) return;
      target.removeAttribute(CALENDAR_ATTRIBUTE);
      for (const name of FROM) target.style.removeProperty(name);
      if (!target.getAttribute("style")) target.removeAttribute("style");
    });
    // While only the start of a range is chosen, the day under the pointer shows where it would end.
    if (end) {
      scope.listen(element, "pointerover", (event) => {
        const ms = onDay(event);
        if (ms === null || ms === hover) return;
        hover = ms;
        if (input.value && !end.value) paint();
      });
      scope.listen(element, "pointerleave", () => {
        hover = null;
        if (input.value && !end.value) paint();
      });
    }

    /** Moves the focus to a day, turning the months if it is not on show. */
    const go = (ms: number): void => {
      const target = clamp(ms);
      active = target;
      if (target < view || target >= after()) {
        const way = target > view ? "next" : "previous";
        view = way === "next" ? calc.start(calc.shift(target, 1 - count())) : calc.start(target);
        build(way);
      } else paint();
      day(target)?.focus();
    };

    /** Turns to the month before or after, keeping the focus on the arrow, as a phone does. */
    const turn = (by: number): void => {
      const start = by > 0 ? calc.next(view) : calc.start(view - DAY);
      const [min, max] = bounds();
      // The last month that would show must start by max, and the first one end after min.
      let lastStart = start;
      for (let i = 1; i < count(); i++) lastStart = calc.next(lastStart);
      if (lastStart > max || calc.next(start) <= min) return;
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

    const set = (field: HTMLInputElement, date: string): void => {
      if (field.value === date) return;
      enter(field, date);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    };
    /** Sets the input to a day, as choosing it on a phone does; in a range, the start and then the end. */
    const choose = (ms: number): void => {
      if (input.disabled || input.readOnly) return;
      active = ms;
      const date = iso(ms);
      const from = parse(input.value);
      if (!end) {
        value = date;
        set(input, date);
      } else if (from === null || end.value || ms < from) {
        value = date;
        endValue = "";
        set(end, "");
        set(input, date);
      } else {
        endValue = date;
        set(end, date);
      }
      paint();
    };
    scope.listen(element, "click", (event) => {
      const ms = onDay(event);
      const button = (event.target as Element).closest("[data-date]");
      if (ms !== null && button && !button.hasAttribute("aria-disabled")) choose(ms);
    });

    scope.listen(element, "keydown", (event) => {
      const key = event as KeyboardEvent;
      if (key.altKey || key.ctrlKey || key.metaKey || onDay(event) === null) return;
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

    // The inputs changed from elsewhere: a script, a form that was reset, new limits. The calendar shows their month.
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
      } else if (end && end.value !== endValue) {
        endValue = end.value;
        active = parse(endValue) ?? active;
      }
      if (active >= month && active < after() && panes.length === count()) paint();
      else {
        view = calc.start(active);
        build();
      }
    };
    for (const field of inputs.slice(0, 2)) {
      scope.track(new MutationObserver(sync)).observe(field, { attributeFilter: WATCHED });
      scope.listen(field, "change", sync);
    }
    scope
      .track(
        new MutationObserver(() => {
          build();
        }),
      )
      .observe(element, {
        attributeFilter: ["data-disabled-dates", "data-disabled-days", "data-marks", "data-marks-label", "data-months"],
      });
    if (input.form)
      scope.listen(input.form, "reset", () => {
        setTimeout(sync);
      });

    build();
  },
});
