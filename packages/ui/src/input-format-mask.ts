// Patterns for `@abgin/ui/input-format`: `#` is a digit, `A` a letter, `*` either, and any other character stands there by
// itself (`\#` for one of those three). What comes after a `?` can be left out. Phone numbers, cards and postcodes are
// patterns too, picked by what people type: +49 151 …, or the 4-6-5 of an American Express card. An `input-brand` in the
// same group names the brand of the card, or shows the picture you give it for that brand.

import type { Context, Shape } from "./input-format.ts";

type Token = string | RegExp;
interface Pattern {
  readonly tokens: readonly Token[];
  /** Where the part starts that can be left out. */
  readonly least: number;
}

const SLOTS: Readonly<Record<string, RegExp>> = { "#": /\d/, A: /\p{L}/u, "*": /[\p{L}\d]/u };
const parsed = new Map<string, Pattern>();
function parse(mask: string): Pattern {
  let pattern = parsed.get(mask);
  if (pattern) return pattern;
  const tokens: Token[] = [];
  let least = -1;
  for (const [, fixed, char = ""] of mask.matchAll(/\\(.)|(.)/gu))
    if (fixed) tokens.push(fixed);
    else if (char === "?") least = tokens.length;
    else tokens.push(SLOTS[char] ?? char);
  parsed.set(mask, (pattern = { tokens, least: least < 0 ? tokens.length : least }));
  return pattern;
}

/** Country codes with two digits; 1 and 7 have one, and all others three. */
const TWO = /^(2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58])/;
function phone(text: string): string {
  const digits = text.replace(/\D/g, "");
  if (!text.trimStart().startsWith("+")) return digits.startsWith("0") ? "#### ###? #### ####" : "### ###? #### #####";
  const code = /^[17]/.test(digits) ? 1 : TWO.test(digits) ? 2 : 3;
  return `+${"#".repeat(code)} ### ###? #### ####`;
}

const BRANDS: readonly (readonly [brand: string, name: string, starts: RegExp])[] = [
  ["visa", "Visa", /^4/],
  ["mastercard", "Mastercard", /^(5[1-5]|2(2[2-9]|[3-6]|7[01]|720))/],
  ["amex", "Amex", /^3[47]/],
  ["discover", "Discover", /^6(011|4[4-9]|5)/],
  ["diners", "Diners", /^3(0[0-5]|[689])/],
  ["jcb", "JCB", /^35/],
  ["unionpay", "UnionPay", /^62/],
];
const brandOf = (text: string) => BRANDS.find(([, , starts]) => starts.test(text.replace(/\D/g, "")));
const card = (text: string): string =>
  brandOf(text)?.[0] === "amex" ? "#### ###### #####" : "#### #### #### ##?## ###";

const POSTCODES: Readonly<Record<string, string>> = {
  AT: "####",
  AU: "####",
  BR: "#####-###",
  CA: "A#A #A#",
  CH: "####",
  DE: "#####",
  ES: "#####",
  FR: "#####",
  IN: "######",
  IR: "#####-#####",
  IT: "#####",
  JP: "###-####",
  NL: "#### AA",
  PL: "##-###",
  PT: "####-###",
  SE: "### ##",
  US: "#####?-####",
};

export function maskShape(context: Context): Shape {
  const { input, kind, group, prefix, lang } = context;
  const { mask, country } = input.dataset;
  const region = country?.toUpperCase() ?? (lang && new Intl.Locale(lang).region);
  const upper = kind === "postcode";
  /** The pattern for a text, or undefined for a postcode of a country that isn't known here. */
  const patternFor = (text: string): Pattern | undefined => {
    const chosen = group?.querySelector<HTMLOptionElement>("select option:checked[data-mask]")?.dataset["mask"];
    const found =
      chosen ??
      mask ??
      (kind === "phone" ? phone(text) : kind === "card" ? card(text) : upper ? POSTCODES[region ?? ""] : "");
    return found === undefined ? undefined : parse(found);
  };
  /** Fits a text into a pattern. Says what it looks like, how much of the pattern it fills, and what people typed. */
  const fit = (pattern: Pattern, text: string, typing: boolean): { out: string; filled: number; typed: string } => {
    const { tokens, least } = pattern;
    let out = "";
    let typed = "";
    let at = 0;
    /** The length up to the last character people typed. */
    let end = 0;
    let filled = 0;
    for (const char of text) {
      if (at === tokens.length) break;
      if (tokens[at] === char) {
        out += char;
        at++;
        continue;
      }
      let slot = at;
      while (typeof tokens[slot] === "string") slot++;
      const wanted = tokens[slot];
      if (!(wanted instanceof RegExp) || !wanted.test(char)) continue;
      out += tokens.slice(at, slot).join("") + (upper ? char.toUpperCase() : char);
      typed += char;
      at = slot + 1;
      end = out.length;
      filled = at;
    }
    if (typing && typed) while (at < least && typeof tokens[at] === "string") out += tokens[at++] as string;
    return { out: typing ? out : out.slice(0, end), filled, typed };
  };
  /** Without a pattern: capital letters, digits, and a space or a dash between them. */
  const free = (text: string): string =>
    text
      .toUpperCase()
      .replace(/[^\p{L}\d -]/gu, "")
      .trimStart();

  /** What people typed, whatever the pattern put around it. */
  let kept = "";

  const words = context.twin("text");
  words.pattern = "0{9}";
  words.value = "1";
  if (kind === "phone") context.hint("autocomplete", "tel");
  if (kind === "card") context.hint("autocomplete", "cc-number");
  if (upper) {
    context.hint("autocomplete", "postal-code");
    context.hint("autocapitalize", "characters");
  }
  // Only digits to type: the keyboard with only digits.
  if (kind !== "phone" && patternFor("")?.tokens.every((token) => typeof token === "string" || token === SLOTS["#"]))
    context.hint("inputmode", "numeric");
  context.hint("spellcheck", "false");

  const brand = group?.querySelector<HTMLElement>(`.${prefix}input-brand`);
  const pictures = brand ? [...brand.querySelectorAll<HTMLElement>("[data-brand]")] : [];
  if (brand)
    context.scope.onDispose(() => {
      delete brand.dataset["brand"];
      if (!pictures.length) brand.textContent = "";
    });

  return {
    write(text, caret, typing) {
      const pattern = patternFor(text);
      if (!pattern) return [free(text), free(text.slice(0, caret)).length];
      return [fit(pattern, text, typing).out, fit(pattern, text.slice(0, caret), typing).out.length];
    },
    typed: (text) => text.replace(kind === "phone" ? /[^\d+]/g : /[^\p{L}\d]/gu, ""),
    plain(text) {
      const pattern = patternFor(text);
      if (!pattern) return text.trim();
      const { out, typed } = fit(pattern, text, false);
      if (kind === "phone") return out.replace(/[^\d+]/g, "");
      return kind === "card" || input.dataset["send"] === "typed" ? typed : out;
    },
    show(value) {
      const pattern = patternFor(value);
      return pattern ? fit(pattern, value, false).out : free(value);
    },
    finish: (text) => (region === "GB" ? text.replace(/^(\S{2,4}) ?(\d\p{L}{2})$/u, "$1 $2") : text.trim()),
    problem(text) {
      const pattern = patternFor(text);
      return pattern && fit(pattern, text, false).filled < pattern.least
        ? ["patternMismatch", words.validationMessage]
        : undefined;
    },
    again() {
      const pattern = patternFor(kept);
      return pattern ? fit(pattern, kept, false).out : kept;
    },
    changed(text) {
      const pattern = patternFor(text);
      kept = pattern && kind !== "phone" ? fit(pattern, text, false).typed : text;
      if (!brand || kind !== "card") return;
      const [id = "", name = ""] = brandOf(text) ?? [];
      brand.dataset["brand"] = id;
      if (pictures.length) for (const picture of pictures) picture.hidden = picture.dataset["brand"] !== id;
      else brand.textContent = name;
    },
  };
}
