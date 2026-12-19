// Code entry: the field of `code-entry` is one ordinary input, drawn as a box for each character. This rings the box where
// the next character goes, as iOS does, by passing its number to the stylesheet as `--ab-code-entry-at`, and follows the
// caret as people type, delete, paste, click, or use the arrow keys. Without it, every box shows the focus.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";

/** The custom property that holds the box the next character goes in, counted from 0. */
export const CODE_ENTRY_PROPERTY = "--ab-code-entry-at";

/** The box the caret is in: where the next character goes, or the last box once the code is complete. */
export function boxOf(input: HTMLInputElement): number {
  const length = input.maxLength > 0 ? input.maxLength : 6;
  const caret = input.selectionStart ?? input.value.length;
  return Math.max(0, Math.min(caret, length - 1));
}

/** Mount it on each `code-entry`, or let `@abgin/ui/auto` do it. */
export const codeEntry: Behavior = /* @__PURE__ */ defineBehavior({
  name: "code-entry",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    const input = element.querySelector<HTMLInputElement>(":scope > input");
    if (!element.classList.contains(`${prefix}code-entry`) || !input) return;

    // "caret" when that box is still empty, so the stylesheet draws a caret in it.
    const update = (): void => {
      const box = boxOf(input);
      element.style.setProperty(CODE_ENTRY_PROPERTY, String(box));
      element.setAttribute("data-abgin-code-entry", box >= input.value.length ? "caret" : "");
    };
    update();
    // The caret moves on typing, on a click, and on the arrow keys; selectionchange covers them where it reaches inputs.
    for (const type of ["input", "focus", "keyup", "pointerup", "select", "selectionchange"])
      scope.listen(input, type, update);
    scope.onDispose(() => {
      element.removeAttribute("data-abgin-code-entry");
      element.style.removeProperty(CODE_ENTRY_PROPERTY);
    });
  },
});
