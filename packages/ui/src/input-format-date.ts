// Dates, times and the end of a card for `@abgin/ui/input-format`: two or three numbers with a mark between them, in the
// order of the language. A 4 for a month can only be 04, so its zero comes by itself, and so does the mark. A form gets
// what the browser's own field would send: `2026-12-21`, `09:30`. A Persian page types the Persian calendar.

import type { Context, Shape } from "./input-format.ts";

/** The largest first digit each number can have; after a larger one it has only one digit. */
const FIRST: Readonly<Record<string, number>> = { month: 1, day: 3, hour: 2, minute: 5 };
const two = (value: string | number): string => String(value).padStart(2, "0");

/** The parts of a day in a calendar, as "1405-09-30". */
function inCalendar(calendar: string, time: number): string {
  const parts = new Intl.DateTimeFormat("en", {
    calendar,
    timeZone: "UTC",
    numberingSystem: "latn",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(time);
  const of = (type: string): string => parts.find((part) => part.type === type)?.value.replace(/\D/g, "") ?? "";
  return `${of("year")}-${two(of("month"))}-${two(of("day"))}`;
}

const DAY = 864e5;
/** The day of a Persian date as the browser writes it, or "" when there is none. */
function fromPersian(value: string): string {
  const [year = 0, month = 0, day = 0] = value.split("-").map(Number);
  // Six months of 31 days, then months of 30, from March 21 or a day beside it. The browser knows which.
  const about = Date.UTC(year + 621, 2, 20) + ((month - 1) * 30 + Math.min(month - 1, 6) + day) * DAY;
  for (const by of [0, -1, 1])
    if (inCalendar("persian", about + by * DAY) === value) return new Date(about + by * DAY).toISOString().slice(0, 10);
  return "";
}

export function dateShape(context: Context): Shape {
  const { kind, lang } = context;
  const date = kind === "date";
  const persian = date && new Intl.DateTimeFormat(lang).resolvedOptions().calendar === "persian";
  let names = kind === "time" ? ["hour", "minute"] : ["month", "year"];
  let mark = kind === "time" ? ":" : "/";
  if (date) {
    const parts = new Intl.DateTimeFormat(lang, {
      calendar: persian ? "persian" : "gregory",
      numberingSystem: "latn",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(0);
    names = parts.map((part) => part.type).filter((type) => /^(year|month|day)$/.test(type));
    // Between two numbers, without marks for the direction.
    mark = parts[parts.findIndex((part) => part.type === names[0]) + 1]?.value.replace(/[\u200e\u200f]/g, "") || "/";
  }
  const sizes = names.map((name) => (date && name === "year" ? 4 : 2));
  const last = names.length - 1;
  const twin = context.twin(date ? "date" : kind === "time" ? "time" : "text");
  /** Whether the browser has a field of this kind: one it doesn't know is a text field, which takes any day or time. */
  const own = twin.type !== "text";
  /** Whether a day or a time exists, where the browser can't say. */
  const exists = (value: string): boolean => {
    const [a = 0, b = 0, c = 0] = value.split(/[-:]/).map(Number);
    return date ? new Date(Date.UTC(a, b - 1, c)).toISOString().slice(0, 10) === value : a < 24 && b < 60;
  };
  const wrong = context.twin("text");
  wrong.pattern = "0{9}";
  wrong.value = "1";

  context.hint("inputmode", "numeric");
  context.hint("autocomplete", kind === "expiry" ? "cc-exp" : "off");

  /** The numbers in a text. `typing` adds zeros, and `more` says that a mark comes after it. */
  const read = (text: string, typing: boolean, more = false): string[] => {
    const found = [""];
    let at = 0;
    for (const [i, char] of Array.from(text).entries()) {
      if (/\d/.test(char)) {
        if (found[at]?.length === sizes[at]) {
          // One too many: it starts the next number, unless that is there already.
          if (at === last || more || /[^\d\s]/.test(text.slice(i))) continue;
          found[++at] = "";
        }
        if (typing && !found[at] && Number(char) > (FIRST[names[at] ?? ""] ?? 9)) found[at] = "0";
        found[at] = (found[at] ?? "") + char;
      } else if (/\S/.test(char) && at < last && (at || found[0])) {
        if (typing && found[at]?.length === 1) found[at] = `0${found[at] ?? ""}`;
        found[++at] = "";
      }
    }
    return found;
  };
  /** The numbers as a text. `open` keeps the mark at the end, where the next number goes. */
  const join = (found: readonly string[], typing: boolean, open = typing): string => {
    const end = found.findLastIndex(Boolean);
    if (end < 0) return "";
    const full = typing && found[end]?.length === sizes[end];
    return found.slice(0, end + 1).join(mark) + (end < last && (full || (open && found.length > end + 1)) ? mark : "");
  };
  const plain = (text: string): string => {
    const found = read(text, false);
    if (found.length <= last || found.some((part, i) => part.length !== sizes[i])) return "";
    const of = (name: string): string => found[names.indexOf(name)] ?? "";
    if (kind === "expiry")
      return Number(of("month")) > 0 && Number(of("month")) < 13 ? `${of("month")}/${of("year")}` : "";
    const value = date ? `${of("year")}-${of("month")}-${of("day")}` : `${of("hour")}:${of("minute")}`;
    // The browser's own field takes only a day or a time that exists.
    const day = persian ? fromPersian(value) : value;
    if (!own) return day && exists(day) ? day : "";
    twin.value = day;
    return twin.value;
  };
  const show = (value: string): string => {
    if (kind === "expiry") return join(read(value.replace(/\b\d\d(?=\d\d$)/, ""), false), false);
    if (!date) return value.slice(0, 5);
    const [year = "", month = "", day = ""] = (
      persian ? inCalendar("persian", Date.parse(`${value}T00:00Z`) || 0) : value
    ).split("-");
    const parts: Readonly<Record<string, string>> = { year, month, day };
    return names.map((name) => parts[name]).join(mark);
  };
  // The order of the numbers, for those who don't know it: the last day of this year.
  if (date) {
    const native = new Intl.NumberFormat(lang, context.native ? {} : { numberingSystem: "latn" });
    context.hint(
      "placeholder",
      show(`${String(new Date().getFullYear())}-12-31`).replace(/\d/g, (digit) => native.format(Number(digit))),
    );
  }

  return {
    write(text, caret, typing) {
      const more = /[^\d\s]/.test(text.slice(caret));
      return [join(read(text, typing), typing), join(read(text.slice(0, caret), typing, more), typing, true).length];
    },
    typed: (text) => text.replace(/\D/g, ""),
    plain,
    show,
    finish(text) {
      const found = read(text, true);
      if (!found[0]) return "";
      if (kind === "time") found[1] ||= "00";
      return names
        .map((name, i) => {
          const part = found[i] ?? "";
          if (!part || sizes[i] !== 4) return part && two(part);
          // "26" is 2026, and "05" on a Persian page is 1405.
          const today = inCalendar(persian ? "persian" : "gregory", Date.now()).slice(0, 2);
          return part.length === 2 ? today + part : part;
        })
        .join(mark)
        .replace(/\D+$/, "");
    },
    paste: (piece) => (date && /^\d{4}-\d\d-\d\d$/.test(piece.trim()) ? show(piece.trim()) : piece),
    problem(text) {
      const value = plain(text);
      if (!value) return ["patternMismatch", wrong.validationMessage];
      if (kind === "expiry") {
        // A card is good until its month is over. The browser has no words for that: the field's are used (data-min).
        const [month = 0, year = 0] = value.split("/").map(Number);
        const today = new Date();
        const past = (year - (today.getFullYear() % 100)) * 12 + month - today.getMonth() <= 0;
        return past ? ["rangeUnderflow", wrong.validationMessage] : undefined;
      }
      if (!own) {
        // Days and times written this way compare as text. The words are the field's (data-min, data-max).
        const [min, max] = [context.input.getAttribute("min"), context.input.getAttribute("max")];
        const reason = min && value < min ? "rangeUnderflow" : max && value > max ? "rangeOverflow" : undefined;
        return reason && [reason, wrong.validationMessage];
      }
      const { validity, validationMessage } = twin;
      const reason = (["rangeUnderflow", "rangeOverflow"] as const).find((flag) => validity[flag]);
      return reason && [reason, validationMessage];
    },
  };
}
