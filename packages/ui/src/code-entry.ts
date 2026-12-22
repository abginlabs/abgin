// Code entry: the field of `code-entry` is one ordinary input, drawn as a box for each character. This rings the box where
// the next character goes, as iOS does, by passing its number to the stylesheet as `--ab-code-entry-at`, and follows the
// caret as people type, delete, paste, click, or use the arrow keys. Without it, every box shows the focus.
// `data-groups="3 3"` or `"4 4"` shows the code in groups, 123 456, with the pattern typing of `@abgin/ui/input-format`:
// a pasted or offered code fills every box, and a form gets the characters without the space.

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

/** The groups of a code: `data-groups="3 3"` is two groups of three. */
const groupsOf = (element: HTMLElement): number[] =>
  (element.dataset["groups"] ?? "")
    .split(/\s+/)
    .map(Number)
    .filter((size) => size > 0);

/** Mount it on each `code-entry`, or let `@abgin/ui/auto` do it. */
export const codeEntry: Behavior = /* @__PURE__ */ defineBehavior({
  name: "code-entry",
  setup(element: HTMLElement, scope: Scope) {
    const prefix = readPrefix(element.ownerDocument.documentElement);
    const input = element.querySelector<HTMLInputElement>(":scope > input");
    if (!element.classList.contains(`${prefix}code-entry`) || !input) return;

    // In groups, the space between them is a place of its own, with no box: the caret is never there.
    const groups = groupsOf(element);
    const gaps = new Set(groups.slice(0, -1).map((_, i) => groups.slice(0, i + 1).reduce((a, b) => a + b, 0) + i));
    if (groups.length > 1) grouped(input, groups, scope, prefix);

    // "caret" when that box is still empty, so the stylesheet draws a caret in it.
    const update = (): void => {
      let box = boxOf(input);
      if (gaps.has(box)) box++;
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

/** Shows the code in groups: a pattern for the typing format, as long as the groups and the spaces between them. */
function grouped(input: HTMLInputElement, groups: number[], scope: Scope, prefix: string): void {
  const digits = input.inputMode === "numeric";
  const mask = groups.map((size) => (digits ? "#" : "*").repeat(size)).join(" ");
  const had = {
    format: input.dataset["format"],
    mask: input.dataset["mask"],
    send: input.dataset["send"],
    maxlength: input.getAttribute("maxlength"),
    pattern: input.getAttribute("pattern"),
    formatted: input.classList.contains(`${prefix}input-format`),
  };
  input.dataset["format"] = "mask";
  input.dataset["mask"] = mask;
  // The form gets the characters only, without the spaces between the groups.
  input.dataset["send"] = "typed";
  input.maxLength = mask.length;
  // The pattern says what the characters are; the typing format checks the code is whole, with its space.
  input.removeAttribute("pattern");
  input.classList.add(`${prefix}input-format`);
  void scope
    .settle(import("./input-format.ts"))
    .then(({ inputFormat }) => {
      if (scope.disposed) return;
      inputFormat.mount(input);
      scope.onDispose(() => {
        inputFormat.unmount(input);
      });
    })
    .catch((error: unknown) => {
      if (!scope.disposed) throw error;
    });
  scope.onDispose(() => {
    const put = (name: string, value: string | null | undefined): void => {
      if (value == null) input.removeAttribute(name);
      else input.setAttribute(name, value);
    };
    put("data-format", had.format);
    put("data-mask", had.mask);
    put("data-send", had.send);
    put("maxlength", had.maxlength);
    put("pattern", had.pattern);
    if (!had.formatted) input.classList.remove(`${prefix}input-format`);
  });
}
