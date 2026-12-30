// The panel of a date field (`@abgin/ui/date-field`): the calendar with quick choices and a foot, or the times of a day.
// It loads the first time a field opens, so a page pays for it only when someone picks a date.

import type { Scope } from "@abgin/core/lifecycle";

const DAY = 864e5;
let ids = 0;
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
/** Words a language has for the days around today: "today", "tomorrow". */
const RELATIVE: Readonly<Record<string, number>> = { today: 0, tomorrow: 1, yesterday: -1 };

/** What the field gives its panel. */
export interface Field {
  readonly scope: Scope;
  readonly doc: Document;
  readonly prefix: string;
  readonly element: HTMLElement;
  readonly panel: HTMLElement;
  readonly input: HTMLInputElement;
  readonly range: HTMLInputElement | null;
  readonly fields: readonly HTMLInputElement[];
  readonly timed: boolean;
  readonly lang: string | undefined;
  readonly label: string;
  readonly word: (name: string, english: string) => string;
  readonly make: <K extends keyof HTMLElementTagNameMap>(tag: K, part: string) => HTMLElementTagNameMap[K];
  readonly read: (field: HTMLInputElement) => string;
  readonly put: (field: HTMLInputElement, value: string) => void;
  readonly close: (focus?: boolean) => void;
}

/** What the field does with its panel once built: tell it the values, and put the focus in it. */
export interface Parts {
  readonly fill: () => void;
  readonly focusIn: () => void;
}

/** Builds the panel of a field, and says how to fill it. */
export async function buildPanel(field: Field): Promise<Parts> {
  const { scope, doc, prefix, element, panel, input, range, fields, timed, lang, label, word, make, read, put, close } =
    field;
  const newId = (): string => `ab-date-field-panel-${String(++ids)}`;
  /** Set by the parts below: what tells the panel the values, and where the focus goes in it. */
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
    for (const name of ["disabledDates", "disabledDays", "marks", "marksLabel"] as const) {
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
    // The inputs of the calendar are its own: what they say stays in the panel, and the field tells the form.
    for (const type of ["input", "change"])
      scope.listen(month, type, (event) => {
        event.stopPropagation();
      });
    const summary = make("span", "summary");
    summary.setAttribute("aria-live", "polite");
    panel.append(foot(summary));
    const text = new Intl.DateTimeFormat(lang, {
      timeZone: "UTC",
      numberingSystem: "latn",
      month: "short",
      day: "numeric",
    });
    const tell = (): void => {
      const [from, to] = twins.map((twin) => parse(twin.value));
      summary.textContent =
        range && from != null
          ? to != null
            ? `${text.format(from)} – ${text.format(to)} · ${word("days", "{count} days").replace("{count}", String(Math.round((to - from) / DAY) + 1))}`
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
    const format = new Intl.DateTimeFormat(lang, {
      timeZone: "UTC",
      numberingSystem: "latn",
      hour: "numeric",
      minute: "2-digit",
    });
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
    const rows = (): HTMLElement[] => [...list.querySelectorAll<HTMLElement>("[data-value]:not([aria-disabled=true])")];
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

  if (timed) timeParts();
  else await dateParts();
  return {
    fill: () => {
      fill?.();
    },
    focusIn: () => {
      focusIn();
    },
  };
}
