// Numbers and money for `@abgin/ui/input-format`: groups and the decimal mark of the language, a minus only where the range
// goes below zero, and as many decimals as the `step`, `data-decimals` or the currency has. An `input-currency` in the same
// group gets the symbol, on the side where the language writes it. Numbers stay text all the way, so none is rounded.

import type { Context, Shape } from "./input-format.ts";
import { step } from "./stepper.ts";

/** How many decimals a `step` such as 0.25 has, or undefined without one. */
const decimalsOf = (value: string | null): number | undefined =>
  value && value !== "any" ? (value.split(".")[1]?.length ?? 0) : undefined;

export function numberShape(context: Context): Shape {
  const { input, kind, group, prefix, lang, native } = context;
  const { currency, decimals: own } = input.dataset;
  const money = kind === "money";
  const system = native ? {} : { numberingSystem: "latn" };
  const whole = new Intl.NumberFormat(lang, { ...system, maximumFractionDigits: 0 });
  const priced = currency
    ? new Intl.NumberFormat(lang, { ...system, style: "currency", currency, currencyDisplay: "narrowSymbol" })
    : undefined;
  const sample = new Intl.NumberFormat(lang, { ...system, minimumFractionDigits: 1 }).formatToParts(1234567.5);
  const mark = (type: string): string => sample.find((part) => part.type === type)?.value ?? "";
  const point = mark("decimal") || ".";
  const comma = mark("group");
  const fixed = money ? Number(own ?? priced?.resolvedOptions().maximumFractionDigits ?? 2) : 0;
  const most = money ? fixed : Number(own ?? decimalsOf(input.getAttribute("step")) ?? 20);
  const minus = Number(input.getAttribute("min") ?? "-1") < 0;
  const twin = context.twin("number");
  if (!twin.hasAttribute("step")) twin.step = "any";
  // The number pad of an iPhone has no minus.
  if (input.getAttribute("min") === null || !minus) context.hint("inputmode", most ? "decimal" : "numeric");

  const slot = group?.querySelector<HTMLElement>(`.${prefix}input-currency`);
  if (slot && priced && !slot.textContent.trim()) {
    const parts = priced.formatToParts(1);
    const at = (type: string): number => parts.findIndex((part) => part.type === type);
    slot.textContent = parts[at("currency")]?.value ?? "";
    // Persian writes the symbol on the left of the number, though it comes first in the text.
    const turned = priced.format(1).startsWith("\u200e") && input.matches(":dir(rtl)");
    if (at("currency") > at("integer") !== turned) slot.dataset["side"] = "end";
    context.scope.onDispose(() => {
      slot.textContent = "";
      delete slot.dataset["side"];
    });
  }

  /** A full stop also does as the decimal mark, for the number pad, unless it groups here. */
  const isPoint = (char: string): boolean => char === point || (char === "." && comma !== ".");
  const counts = (char: string): boolean => /[\d\-−]/.test(char) || isPoint(char);
  /** The parts of a text: sign, whole digits, and decimals, or undefined without a decimal mark. */
  const read = (text: string): readonly [sign: string, digits: string, rest: string | undefined] => {
    let sign = "";
    let digits = "";
    let rest: string | undefined;
    for (const char of text)
      if (/\d/.test(char)) {
        if (rest === undefined) digits += char;
        else if (rest.length < most) rest += char;
      } else if (/[-−]/.test(char)) {
        if (minus && !digits && rest === undefined) sign = "-";
      } else if (isPoint(char) && most) rest ??= "";
    return [sign, digits, rest];
  };
  const join = (sign: string, digits: string, rest: string | undefined): string =>
    sign +
    (digits && whole.format(BigInt(digits)).replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))) +
    (rest === undefined ? "" : point + rest);
  const plain = (text: string): string => {
    const [sign, digits, rest] = read(text);
    return digits || rest ? `${sign}${digits ? String(BigInt(digits)) : "0"}${rest ? `.${rest}` : ""}` : "";
  };
  const show = (value: string): string => finish(value.replace(".", point));
  const finish = (text: string): string => {
    const [sign, digits, rest] = read(text);
    if (!digits && !rest) return "";
    const tail = (rest ?? "").padEnd(fixed, "0");
    return join(sign, digits || "0", tail || undefined);
  };

  return {
    write(text, caret) {
      const [sign, digits, rest] = read(text);
      const out = join(sign, digits, rest);
      // The caret stays behind as many characters that count. Zeros at the front go, so they don't.
      const before = read(text.slice(0, caret));
      const zeros = digits.length - (digits ? String(BigInt(digits)).length : 0);
      let left =
        before[0].length + Math.max(0, before[1].length - zeros) + (before[2] === undefined ? 0 : before[2].length + 1);
      let at = 0;
      while (at < out.length && left > 0) if (counts(out.charAt(at++))) left--;
      return [out, at];
    },
    typed: (text) => Array.from(text).filter(counts).join(""),
    plain,
    show,
    finish,
    paste(piece) {
      // "$1,234.56", "1.234,56 €" and "1 234,56" all mean the same, whatever the language of the page.
      const text = piece.replace(/٫/g, ".").replace(/[^\d.,\-−]/g, "");
      const marks = Array.from(text).filter((char) => char === "." || char === ",");
      const last = marks.at(-1);
      let decimal = -1;
      if (last) {
        const at = text.lastIndexOf(last);
        const several = new Set(marks).size > 1;
        const digits = text.length - at - 1;
        if (several || (marks.length === 1 && (isPoint(last) || digits !== 3))) decimal = at;
      }
      return Array.from(text)
        .map((char, i) => (i === decimal ? point : /[.,]/.test(char) ? "" : char))
        .join("");
    },
    problem(text) {
      twin.value = plain(text);
      const { validity } = twin;
      const reason = twin.value
        ? (["rangeUnderflow", "rangeOverflow", "stepMismatch"] as const).find((flag) => validity[flag])
        : undefined;
      return reason && [reason, twin.validationMessage];
    },
    step(value, up) {
      twin.value = value;
      step(twin, up);
      return twin.value;
    },
  };
}
