// Color field: `<div class="color-field">` with an `<input type="color">`, which goes to the form, and a text input for its
// code. This keeps the two in step: the picker writes the code as oklch(), the one form Abgin shows a color in, and a
// code people type or paste moves the picker once it is whole: oklch(), or a hex or rgb() they bring, which becomes
// oklch() when they leave the field. A code that is no color marks the field invalid when people leave it. A
// `.color-well-group` of presets in the same `.field`, or right after the color field, picks its swatch when the color is
// one of them, and choosing one sets the color. The value of a preset is its code: `value="oklch(62.6% 0.193 23)"`.
//
// The browser's color input takes and gives a color only as #rrggbb: the script turns codes into that for it, and back.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { enter } from "./enter.ts";

type Rgb = [number, number, number];
const round = (value: number, digits: number): number => Number(value.toFixed(digits));
const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** sRGB, each channel 0 to 1, as oklch: lightness 0 to 1, chroma, hue in degrees. */
function rgbToOklch([r, g, b]: Rgb): Rgb {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.hypot(a, B);
  return [L, c, c < 0.00002 ? 0 : ((((Math.atan2(B, a) * 180) / Math.PI) % 360) + 360) % 360];
}
/** oklch as sRGB, each channel clipped to 0 to 1: what a screen shows of it. */
function oklchToRgb([L, c, h]: Rgb): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear: Rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((v) => Math.min(1, Math.max(0, fromLinear(v)))) as Rgb;
}
const hexOf = (rgb: Rgb): string =>
  `#${rgb
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** A code as sRGB: oklch(), a hex with or without its # (six digits or three), or rgb(). Null if it is none. */
function rgbOf(code: string): Rgb | null {
  const text = code.trim().toLowerCase();
  const digits = /^#?([\da-f]{3}|[\da-f]{6})$/.exec(text)?.[1];
  if (digits) {
    const full = digits.length === 3 ? digits.replace(/./g, "$&$&") : digits;
    return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
  }
  const fn = /^(oklch|rgb)\(\s*([^)]*)\)$/.exec(text);
  const parts = fn?.[2]?.split(/[\s,/]+/).filter(Boolean) ?? [];
  if (!fn || parts.length < 3 || parts.length > 4) return null;
  const n = parts.slice(0, 3).map((part, i) => {
    const value = Number.parseFloat(part);
    const percent = part.endsWith("%");
    if (Number.isNaN(value)) return Number.NaN;
    if (fn[1] === "rgb") return percent ? value / 100 : value / 255;
    return percent ? value / (i === 0 ? 100 : 250) : value;
  });
  if (n.some((v) => Number.isNaN(v))) return null;
  return fn[1] === "rgb" ? (n.map((v) => Math.min(1, Math.max(0, v))) as Rgb) : oklchToRgb(n as Rgb);
}

/** A color as the code the field shows: oklch(), with the digits it takes to give back the very same pixels. */
const codeOf = (rgb: Rgb): string => {
  const [l, c, h] = rgbToOklch(rgb);
  return `oklch(${String(round(l * 100, 3))}% ${String(round(c, 5))} ${String(round(h, 2))})`;
};

/**
 * The color a code stands for, as the code the field shows (`oklch()`), or null if it is none. `oklch(62% 0.2 255)`,
 * `#0a84ff`, `0A84FF`, `#08f` and `rgb(10 132 255)` all count.
 */
export function colorOf(code: string): string | null {
  const rgb = rgbOf(code);
  return rgb ? codeOf(rgb) : null;
}
/** The #rrggbb the browser's color input takes for a code, or null. */
const swatchOf = (code: string): string | null => {
  const rgb = rgbOf(code);
  return rgb ? hexOf(rgb) : null;
};

/** Mount it on each `color-field`, or let `@abgin/ui/auto` do it. */
export const colorField: Behavior = /* @__PURE__ */ defineBehavior({
  name: "color-field",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    const swatch = element.querySelector<HTMLInputElement>(`:scope > input[type=color]`);
    const code = element.querySelector<HTMLInputElement>(`:scope > .${prefix}color-field-code`);
    if (!element.classList.contains(`${prefix}color-field`) || !swatch || !code) return;
    const group = `.${prefix}color-well-group`;
    const after = element.nextElementSibling;
    const presets =
      element.closest(`.${prefix}field`)?.querySelector<HTMLElement>(group) ?? (after?.matches(group) ? after : null);
    const radios = (): HTMLInputElement[] => [
      ...(presets?.querySelectorAll<HTMLInputElement>("input[type=radio]") ?? []),
    ];
    // A preset shows its own value as its color, unless it has a color of its own.
    for (const radio of radios())
      if (rgbOf(radio.value) && !radio.style.getPropertyValue("--ab-color-well-color"))
        radio.style.setProperty("--ab-color-well-color", colorOf(radio.value) ?? "");
    /** The presets whose color is the one the swatch holds are chosen. */
    const pick = (hex: string): void => {
      for (const radio of radios()) radio.checked = swatchOf(radio.value) === hex;
    };

    const show = (hex: string): void => {
      code.value = colorOf(hex) ?? "";
      code.removeAttribute("aria-invalid");
      pick(hex);
    };
    const set = (hex: string): void => {
      if (swatch.value === hex) return;
      enter(swatch, hex);
      swatch.dispatchEvent(new Event("input", { bubbles: true }));
      swatch.dispatchEvent(new Event("change", { bubbles: true }));
    };
    /** While people type a code, the picker follows it, and the code stays as they type it until they leave. */
    let typing = false;
    scope.listen(swatch, "input", () => {
      if (!typing) show(swatch.value);
    });
    scope.listen(code, "input", () => {
      const hex = swatchOf(code.value);
      if (hex) {
        code.removeAttribute("aria-invalid");
        typing = true;
        set(hex);
        typing = false;
        pick(hex);
      }
    });
    // Leaving the field writes the code out as oklch(), or marks it when it is no color. Left empty, it shows the color
    // again.
    scope.listen(code, "change", () => {
      const typed = code.value.trim();
      const hex = typed ? swatchOf(typed) : swatch.value;
      if (!hex) {
        code.setAttribute("aria-invalid", "true");
        return;
      }
      // A code in oklch() stays as typed; a hex or rgb() one becomes oklch().
      if (/^oklch\(/i.test(typed)) {
        code.removeAttribute("aria-invalid");
        pick(hex);
      } else show(hex);
    });
    if (presets)
      scope.listen(presets, "change", (event) => {
        const radio = event.target as HTMLInputElement;
        const hex = radio.type === "radio" ? swatchOf(radio.value) : null;
        if (!hex) return;
        set(hex);
        code.value = /^oklch\(/i.test(radio.value) ? radio.value : (colorOf(radio.value) ?? "");
        code.removeAttribute("aria-invalid");
        pick(hex);
      });
    // The code in the markup is where the color starts; without one, the swatch's.
    const start = code.value.trim() ? swatchOf(code.value) : null;
    if (start) {
      swatch.value = start;
      if (!/^oklch\(/i.test(code.value.trim())) show(start);
      else pick(start);
    } else show(swatch.value);
  },
});
