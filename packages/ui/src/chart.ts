// Chart: draws the numbers of a `chart` (chart.css) as bars, a line, one split bar, or a heat grid.
//
//   <div class="chart chart-bars" data-values="240, 310, 180, 420" data-labels="Mon, Tue, Wed, Thu"
//     aria-label="Orders this week"></div>
//
// - `data-values` holds the numbers and `data-labels` their names, split by commas, or as a JSON list when a name has a
//   comma in it. When an attribute changes, the chart moves to the new numbers.
// - Bars and lines get a scale of round numbers. `data-max` and `data-min` set its ends; without them it holds all the
//   numbers, and bars begin at zero. `chart-plain`, `chart-sm`, `chart-xs`, and bars with their numbers on them have none.
// - `data-average="Avg"` draws the average as a dashed line with that word.
// - A heat grid takes the names of its columns and rows: `data-columns="Mon, Tue"` and `data-rows="Morning, Evening"`.
// - `data-format` writes the numbers in the language of the page: `compact`, `percent`, or `currency:USD`.
// - `data-current` makes one bar stand out: its name, or `last`.
// - `data-colors` gives each part a color of its own.
// - Each number is a mark with its text inside, so a screen reader reads the chart as a list. The mouse and the arrow
//   keys show it in Abgin's tooltip, when `@abgin/ui/tooltip` runs. With `role="img"` the chart is one picture with one
//   name, and none of that happens.
//
// From a script: `setChart(chart, [240, 310])`. For a line drawn on a server: `linePath([240, 310])`.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf, inlineSign } from "./direction.ts";

const WATCHED = "values labels max min format current colors average columns rows"
  .split(" ")
  .map((name) => `data-${name}`);
/** The box a line is drawn in; the stylesheet stretches it. */
const BOX = 100;
/** About the room of the scale, of a letter, and between two names, in pixels: names that would touch are left out. */
const ASIDE = 45;
const LETTER = 7;
const AIR = 8;

/** A list from an attribute: a JSON list, or words split by commas. */
function listOf(text: string | undefined): string[] {
  const all = (text ?? "").trim();
  if (all.startsWith("[")) {
    try {
      const list: unknown = JSON.parse(all);
      if (Array.isArray(list)) return list.map(String);
    } catch {
      return [];
    }
  }
  return all ? all.split(",").map((word) => word.trim()) : [];
}

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * A smooth line through the numbers, as the `d` of an SVG path in a box of 100 by 100. It never swings past a number,
 * so a hill in the picture is a hill in the data (a monotone cubic curve).
 */
export function linePath(
  values: readonly number[],
  min: number = Math.min(...values),
  max: number = Math.max(...values),
): string {
  const last = values.length - 1;
  if (last < 0) return "";
  const width = BOX / Math.max(1, last);
  const y = values.map((value) => (max > min ? BOX - ((value - min) / (max - min)) * BOX : BOX / 2));
  const at = (i: number): number => y[i] ?? 0;
  if (last === 0) return `M0 ${String(round(at(0)))}H${String(BOX)}`;
  /** How steep the line is at a number: flat where it turns. */
  const steep = (i: number): number => {
    const after = i < last ? at(i + 1) - at(i) : at(i) - at(i - 1);
    const before = i > 0 ? at(i) - at(i - 1) : after;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  let path = `M0 ${String(round(at(0)))}`;
  for (let i = 1; i <= last; i += 1) {
    const from = (i - 1) * width;
    const points = [
      from + width / 3,
      at(i - 1) + steep(i - 1) / 3,
      from + (width * 2) / 3,
      at(i) - steep(i) / 3,
      from + width,
      at(i),
    ];
    path += `C${points.map((n) => String(round(n))).join(" ")}`;
  }
  return path;
}

/**
 * The round numbers of a scale that holds `min` to `max`, about four steps: 0, 100, 200, 300 for 0 to 260. An end
 * that is given stays where it is.
 */
function ticksOf(
  [min, max]: readonly [number, number],
  [from, to]: readonly [number | undefined, number | undefined],
  whole: boolean,
): number[] {
  const ten = 10 ** Math.floor(Math.log10(max - min));
  let best: number[] = [min, max];
  let least = Infinity;
  for (const times of [0.2, 0.25, 0.5, 1, 2, 2.5, 5]) {
    const step = Number((times * ten).toPrecision(12));
    if (whole && step % 1) continue;
    const low = from ?? Math.floor(min / step + 1e-9) * step;
    const high = to ?? Math.ceil(max / step - 1e-9) * step;
    const steps = (high - low) / step;
    if (steps < 2 || steps > 5) continue;
    // The one that wastes the least room, with about four steps.
    const waste = (high - low) * (1 + Math.abs(steps - 4) / 20);
    if (waste >= least) continue;
    least = waste;
    best = Array.from({ length: Math.floor(steps + 1e-9) + 1 }, (_, i) => Number((low + i * step).toPrecision(12)));
  }
  return best;
}

/** Gives a chart new numbers, and names if they change too. The chart moves to them. */
export function setChart(chart: HTMLElement, values: readonly number[], labels?: readonly string[]): void {
  chart.dataset["values"] = values.join(",");
  if (labels) chart.dataset["labels"] = JSON.stringify(labels);
}

/** Writes a number as `data-format` asks, in the language around the chart: short on a scale, 12K for 12,000. */
function writer(element: HTMLElement, short = false): (value: number) => string {
  const [style, currency] = (element.dataset["format"] ?? "").split(":");
  const options: Intl.NumberFormatOptions =
    style === "currency" && currency
      ? { style, currency, maximumFractionDigits: 0 }
      : style === "percent"
        ? { style, maximumFractionDigits: 1 }
        : style === "compact"
          ? { notation: "compact" }
          : {};
  if (short) options.notation = "compact";
  const format = new Intl.NumberFormat(element.closest<HTMLElement>("[lang]")?.lang || undefined, options);
  return (value) => format.format(value);
}

let ids = 0;

/** Mount it on each `chart`, or let `@abgin/ui/auto` do it. */
export const chart: Behavior = /* @__PURE__ */ defineBehavior({
  name: "chart",
  setup(element, scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const is = (shape: string): boolean => element.classList.contains(`${prefix}chart-${shape}`);
    const marks = (): HTMLElement[] => [...element.querySelectorAll<HTMLElement>(":scope > i")];
    const picture = element.getAttribute("role") === "img";
    if (!element.hasAttribute("role")) element.setAttribute("role", "list");

    /** The name (<span>) and the number (<b>) of a mark, made when first needed. Read aloud, the name comes first. */
    const part = (mark: HTMLElement, name: "span" | "b"): HTMLElement => {
      const found = mark.querySelector<HTMLElement>(`:scope > ${name}`);
      if (found) return found;
      const made = doc.createElement(name);
      if (name === "span") mark.prepend(made);
      else mark.append(made);
      return made;
    };

    const drawLine = (values: readonly number[], min: number, max: number): void => {
      const line = linePath(values, min, max);
      let drawings = [...element.querySelectorAll(":scope > svg")];
      if (drawings.length < 2) {
        for (const old of drawings) old.remove();
        drawings = [0, 1].map(() => {
          const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("viewBox", `0 0 ${String(BOX)} ${String(BOX)}`);
          svg.setAttribute("preserveAspectRatio", "none");
          svg.setAttribute("aria-hidden", "true");
          svg.append(doc.createElementNS("http://www.w3.org/2000/svg", "path"));
          return svg;
        });
        const scale = own("scale");
        if (scale) scale.after(...drawings);
        else element.prepend(...drawings);
      }
      // The wash under the line, then the line.
      drawings.forEach((svg, i) => svg.firstElementChild?.setAttribute("d", i ? line : `${line}V${String(BOX)}H0Z`));
    };

    /** A part of the picture that is only for the eye: the marks say it all to a screen reader. */
    const sight = (name: string): HTMLElement => {
      const made = doc.createElement("span");
      made.className = `${prefix}chart-${name}`;
      made.setAttribute("aria-hidden", "true");
      return made;
    };
    const own = (name: string): HTMLElement | null => element.querySelector(`:scope > .${prefix}chart-${name}`);

    const drawScale = (ticks: readonly number[], range: number, mean: number): void => {
      const { average } = element.dataset;
      let line = own("average");
      if (average === undefined || Number.isNaN(mean)) line?.remove();
      else {
        if (!line) {
          line = sight("average");
          element.append(line);
        }
        line.textContent = ticks.length ? average : "";
        line.style.setProperty("--ab-chart-value", String(mean));
      }
      let scale = own("scale");
      if (!ticks.length) {
        scale?.remove();
        return;
      }
      if (!scale) {
        scale = sight("scale");
        element.prepend(scale);
      }
      const write = writer(element, Math.abs(ticks.at(-1) ?? 0) >= 10_000);
      const words = ticks.map(write);
      while (scale.children.length > ticks.length) scale.lastElementChild?.remove();
      ticks.forEach((tick, i) => {
        const mark = scale.children[i] ?? scale.appendChild(doc.createElement("span"));
        mark.textContent = words[i] ?? "";
        (mark as HTMLElement).style.setProperty("--ab-chart-value", String(tick));
        mark.toggleAttribute("data-base", ticks.includes(0) ? tick === 0 : i === 0);
        // Its number makes room for the word of the average.
        mark.toggleAttribute("data-quiet", average !== undefined && Math.abs(tick - mean) < range * 0.08);
      });
      const letters = Math.max(...words.map((word) => word.length), average?.length ?? 0);
      element.style.setProperty("--ab-private-chart-letters", String(letters));
    };

    /** The names over the columns and beside the rows of a heat grid. A place with no name keeps an empty one. */
    const nameSquares = (count: number): void => {
      for (const old of element.querySelectorAll(`:scope > .${prefix}chart-name`)) old.remove();
      const days = is("days");
      const columns = listOf(element.dataset["columns"]);
      const rows = listOf(element.dataset["rows"]);
      const wide = days
        ? Math.ceil(count / 7)
        : columns.length || Number(getComputedStyle(element).getPropertyValue("--ab-chart-columns")) || 7;
      if (days || columns.length) element.style.setProperty("--ab-chart-columns", String(wide));
      const top = columns.length ? 1 : 0;
      const side = rows.length ? 1 : 0;
      const name = (text: string, row: number, column: number): HTMLElement => {
        const made = sight("name");
        if (side && column === 1) made.classList.add(`${prefix}chart-name-row`);
        made.textContent = text;
        made.style.gridArea = `${String(row)} / ${String(column)}`;
        return made;
      };
      const names: HTMLElement[] = [];
      if (top)
        for (let i = 0; i < wide + side; i += 1) names.push(name(i < side ? "" : (columns[i - side] ?? ""), 1, i + 1));
      if (side)
        for (let i = 0; i < (days ? 7 : Math.ceil(count / wide)); i += 1)
          names.push(name(rows[i] ?? "", i + 1 + top, 1));
      element.prepend(...names);
    };

    let width = 0;
    const draw = (): void => {
      if (!element.hasAttribute("data-values")) return;
      const { dataset } = element;
      // What is no number, such as an empty place in the list, is left out, and its name and color with it. In a heat
      // grid it keeps its place, as an empty square.
      const given = listOf(dataset["values"]).map((text) => (text ? Number(text) : NaN));
      const kept = <T>(list: readonly T[]): T[] =>
        is("heat") ? [...list] : list.filter((_, i) => Number.isFinite(given[i]));
      const values = kept(given);
      const names = kept(listOf(dataset["labels"]));
      const colors = kept(listOf(dataset["colors"]));
      const write = writer(element);
      const asked = (name: string): number | undefined => (dataset[name] ? Number(dataset[name]) : undefined);
      const line = is("line");
      const real = values.filter(Number.isFinite);
      const sum = real.reduce((all, value) => all + value, 0);
      let min = asked("min") ?? (line ? Math.min(...real) : Math.min(0, ...real));
      let max = asked("max") ?? (is("split") ? sum : Math.max(...real));
      // All the same: a line lies in the middle, a bar is full, and nothing at all is empty.
      if (!(max > min)) [min, max] = line ? [min - 1, min + 1] : [min, min + 1];
      const plot = line || is("bars");
      const plain = ["plain", "xs", "sm"].some(is) || (!line && is("values"));
      const ticks =
        plot && !plain && values.length
          ? ticksOf([min, max], [asked("min"), asked("max")], values.every(Number.isInteger))
          : [];
      min = Math.min(min, ...ticks);
      max = Math.max(max, ...ticks);

      element.style.setProperty("--ab-chart-min", String(min));
      element.style.setProperty("--ab-chart-max", String(max));
      const all = marks();
      for (const extra of all.splice(values.length)) extra.remove();
      const longest = Math.max(0, ...names.map((name) => name.length));
      width = element.clientWidth;
      const room = width - ASIDE;
      // Seven names are enough for a chart of a usual width; a wide one shows more.
      const fit = Math.floor(Math.min(room / (longest * LETTER + AIR), Math.max(7, room / 50)));
      const step = Math.ceil(names.length / Math.max(2, fit));
      // A square of a heat grid is named by its row and its column.
      const columns = listOf(dataset["columns"]);
      const rows = listOf(dataset["rows"]);
      const squares =
        is("heat") && !is("days") && columns.length
          ? (i: number): string =>
              [rows[Math.floor(i / columns.length)], columns[i % columns.length]].filter(Boolean).join(", ")
          : undefined;
      const current = dataset["current"];
      let before = 0;
      values.forEach((value, i) => {
        let mark = all[i];
        if (!mark) {
          mark = doc.createElement("i");
          // After the others, and before the legend, the average, and the tooltip.
          const last = all.at(-1);
          if (last) last.after(mark);
          else element.prepend(mark);
          all.push(mark);
        }
        if (!picture) mark.setAttribute("role", "listitem");
        const name = names[i] ?? squares?.(i);
        if (name !== undefined) {
          const label = part(mark, "span");
          if (label.textContent !== name) label.textContent = name;
          // With many names only some are shown, counted from the last one, which is the newest. A screen reader reads all.
          label.toggleAttribute("data-quiet", (values.length - 1 - i) % step > 0);
        } else mark.querySelector(":scope > span")?.remove();
        const text = Number.isFinite(value) ? write(value) : "–";
        const number = part(mark, "b");
        if (number.textContent !== text) number.textContent = text;
        mark.style.setProperty("--ab-chart-value", String(Number.isFinite(value) ? value : min));
        if (is("split")) {
          // Where its share begins, from 0 to 1: for a shape that is no bar, such as a ring.
          mark.style.setProperty("--ab-chart-from", String(before / max));
          before += value;
        }
        mark.toggleAttribute("data-below", value < 0);
        if (colors[i]) mark.style.setProperty("--ab-chart-color", colors[i]);
        else mark.style.removeProperty("--ab-chart-color");
        if (line) {
          const count = Math.max(1, values.length - 1);
          mark.style.setProperty("--ab-private-chart-at", String(i / count));
          mark.style.setProperty("--ab-private-chart-step", String(1 / count));
        }
        if (current !== undefined && (current === name || (current === "last" && i === values.length - 1)))
          mark.setAttribute("aria-current", "true");
        else mark.removeAttribute("aria-current");
      });
      if (line) drawLine(values, min, max);
      drawScale(ticks, max - min, plot ? sum / values.length : NaN);
      if (is("heat")) nameSquares(values.length);
      if (is("split") && names.length) {
        let legend = own("legend");
        if (!legend) {
          legend = sight("legend");
          element.append(legend);
        }
        legend.replaceChildren(
          ...values.map((value, i) => {
            const name = doc.createElement("span");
            name.textContent = names[i] ?? "";
            if (is("values")) name.append(Object.assign(doc.createElement("b"), { textContent: write(value) }));
            if (colors[i]) name.style.setProperty("--ab-chart-color", colors[i]);
            return name;
          }),
        );
      }
    };
    draw();
    scope
      .track(new MutationObserver(draw))
      .observe(element, { attributes: true, attributeFilter: [...WATCHED, "class", "lang"] });
    // In more or less room other names fit.
    scope
      .track(
        new ResizeObserver(() => {
          if (element.clientWidth !== width) draw();
        }),
      )
      .observe(element);
    if (picture) return;

    // One tooltip for the whole chart. It names the mark under the mouse or with the focus, so Abgin's tooltip behavior
    // shows it there, and a screen reader hears the name and the number once.
    let tip: HTMLElement | null = null;
    let told: HTMLElement | null = null;
    const markOf = (target: EventTarget | null): HTMLElement | null => {
      const mark = target instanceof Element ? target.closest<HTMLElement>("i") : null;
      return mark?.parentElement === element ? mark : null;
    };
    const tell = (target: EventTarget | null): void => {
      const mark = markOf(target);
      if (!mark) return;
      if (!tip) {
        tip = doc.createElement("span");
        tip.className = `${prefix}tooltip`;
        tip.id = `${prefix}chart-tip-${String((ids += 1))}`;
        tip.popover = "manual";
        tip.ariaHidden = "true";
        element.append(tip);
      }
      const words = ["span", "b"].map((name) => mark.querySelector(`:scope > ${name}`)?.textContent).filter(Boolean);
      tip.textContent = words.join(": ");
      if (told !== mark) told?.removeAttribute("aria-labelledby");
      told = mark;
      mark.setAttribute("aria-labelledby", tip.id);
    };
    /** One stop for the Tab key; the arrow keys go from mark to mark. */
    const rove = (to: HTMLElement | undefined): void => {
      for (const mark of marks()) mark.tabIndex = mark === to ? 0 : -1;
    };
    const first = (): void => {
      const all = marks();
      if (!all.some((mark) => mark.tabIndex === 0)) rove(all.at(is("line") ? -1 : 0));
    };
    first();
    scope.track(new MutationObserver(first)).observe(element, { childList: true });
    // Before the tooltip hears of it.
    scope.listen(element, "pointerover", (event) => {
      tell(event.target);
    });
    scope.listen(element, "pointerdown", (event) => {
      tell(event.target);
    });
    scope.listen(element, "focusin", (event) => {
      tell(event.target);
    });
    scope.listen(element, "keydown", (event) => {
      const { key } = event as KeyboardEvent;
      const mark = markOf(event.target);
      if (!mark) return;
      const all = marks();
      const at = all.indexOf(mark);
      const days = is("days");
      const columns =
        is("heat") && !days ? Number(getComputedStyle(element).getPropertyValue("--ab-chart-columns")) || 1 : 1;
      const side = inlineSign(directionOf(element)) * (days ? 7 : 1);
      const to = {
        ArrowRight: at + side,
        ArrowLeft: at - side,
        ArrowDown: at + columns,
        ArrowUp: at - columns,
        Home: 0,
        End: all.length - 1,
      }[key];
      const next = to === undefined ? undefined : all[to];
      if (to === undefined) return;
      event.preventDefault();
      if (!next) return;
      rove(next);
      next.focus();
    });
    scope.onDispose(() => {
      told?.removeAttribute("aria-labelledby");
      tip?.remove();
      for (const mark of marks()) mark.removeAttribute("tabindex");
    });
  },
});
