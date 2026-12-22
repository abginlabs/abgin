// Color field: `<div class="color-field">` with an `<input type="color">`, which goes to the form, and a text input for its
// code. This keeps the two in step: the picker writes the code, and a code people type or paste moves the picker once it is
// whole, with or without its #, of six digits or three. A code that is no color marks the field invalid when people leave
// it. A `.color-well-group` of presets in the same `.field`, or right after the color field, picks its swatch when the
// color is one of them, and choosing one sets the color. The value of a preset is its code: `value="#e5484d"`.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** The color a code stands for, as `#rrggbb`, or null if it is none: `0A84FF`, `#0a84ff` and `#08f` all count. */
export function colorOf(code: string): string | null {
  const digits = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(code.trim())?.[1]?.toLowerCase();
  if (!digits) return null;
  return `#${digits.length === 3 ? digits.replace(/./g, "$&$&") : digits}`;
}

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
    /** The color of a preset is its value, which it shows too unless it has a color of its own. */
    const colorOfPreset = (radio: HTMLInputElement): string | null => colorOf(radio.value);
    for (const radio of radios()) {
      const color = colorOfPreset(radio);
      if (color && !radio.style.getPropertyValue("--ab-color-well-color"))
        radio.style.setProperty("--ab-color-well-color", color);
    }

    const show = (color: string): void => {
      code.value = color.toUpperCase();
      code.removeAttribute("aria-invalid");
      for (const radio of radios()) radio.checked = colorOfPreset(radio) === color;
    };
    const set = (color: string): void => {
      if (swatch.value === color) return;
      swatch.value = color;
      swatch.dispatchEvent(new Event("input", { bubbles: true }));
      swatch.dispatchEvent(new Event("change", { bubbles: true }));
    };
    /** While people type a code, the picker follows it, and the code stays as they type it until they leave. */
    let typing = false;
    scope.listen(swatch, "input", () => {
      if (!typing) show(swatch.value);
    });
    scope.listen(code, "input", () => {
      const color = colorOf(code.value);
      if (color) {
        code.removeAttribute("aria-invalid");
        typing = true;
        set(color);
        typing = false;
        for (const radio of radios()) radio.checked = colorOfPreset(radio) === color;
      }
    });
    // Leaving the field writes the code out in full, or marks it when it is no color. Left empty, it shows the color again.
    scope.listen(code, "change", () => {
      const color = code.value.trim() ? colorOf(code.value) : swatch.value;
      if (color) show(color);
      else code.setAttribute("aria-invalid", "true");
    });
    if (presets)
      scope.listen(presets, "change", (event) => {
        const radio = event.target as HTMLInputElement;
        const color = radio.type === "radio" ? colorOfPreset(radio) : null;
        if (!color) return;
        set(color);
        show(color);
      });
    show(swatch.value);
  },
});
