// Tags, for `@abgin/ui/combobox`: `<div class="combobox"><input class="input" name="tags" data-tags></div>`. What you type
// turns into a chip on Enter or a comma, and a pasted list into one chip each. Backspace in an empty field takes the last
// one back. The input stays in the form, hidden, with the tags joined by commas, as one would type them without the
// script. A tag that is there already isn't added twice (unless `data-duplicates="allow"`), `data-max` limits how many,
// and a `list` suggests some.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { motionScale } from "@abgin/core/motion";
import { fold, newId, quiet, suggest, wordsOf } from "./combobox-parts.ts";
import { chipFor, dropChip, fieldFor } from "./combobox-chip.ts";
import { enter } from "./enter.ts";

/** Where one tag ends and the next begins in a pasted list. */
const SPLIT = /[,;\n\r\t]+/;

export function tagBox(element: HTMLElement, input: HTMLInputElement, scope: Scope): void {
  const doc = element.ownerDocument;
  const prefix = readPrefix(doc.documentElement);
  const say = wordsOf(element);
  const twice = input.dataset["duplicates"] === "allow";
  const max = Number(input.dataset["max"]) || Number.POSITIVE_INFINITY;
  const field = fieldFor(input, prefix);
  field.classList.add(`${prefix}combobox-tags`);
  const typing = doc.createElement("input");
  typing.className = `${prefix}combobox-type`;
  typing.type = "text";
  typing.id = newId();
  typing.enterKeyHint = "enter";
  typing.placeholder = input.placeholder;
  const label = input.labels?.[0];
  if (label) {
    label.id ||= newId();
    typing.setAttribute("aria-labelledby", label.id);
  } else typing.setAttribute("aria-label", input.getAttribute("aria-label") ?? "");
  const described = input.getAttribute("aria-describedby");
  if (described) typing.setAttribute("aria-describedby", described);
  const list = input.getAttribute("list");
  if (list) typing.setAttribute("list", list);
  quiet(typing, scope);
  field.append(typing);

  const before = [input.getAttribute("tabindex"), input.getAttribute("aria-hidden")] as const;
  // The field that stays in the form keeps no list either, so the browser has no suggestions of its own to show.
  input.removeAttribute("list");
  input.classList.add(`${prefix}combobox-native`);
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  input.after(field);
  scope.onDispose(() => {
    field.remove();
    if (list) input.setAttribute("list", list);
    input.classList.remove(`${prefix}combobox-native`);
    if (before[0] === null) input.removeAttribute("tabindex");
    else input.setAttribute("tabindex", before[0]);
    if (before[1] === null) input.removeAttribute("aria-hidden");
    else input.setAttribute("aria-hidden", before[1]);
  });

  let tags: string[] = [];
  const chips = new Map<HTMLElement, string>();
  const parse = (text: string): string[] =>
    text
      .split(SPLIT)
      .map((tag) => tag.trim())
      .filter(Boolean);
  const has = (tag: string): boolean => tags.some((one) => fold(one) === fold(tag));

  const tell = (): void => {
    enter(input, tags.join(", "));
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const chipOf = (tag: string): HTMLElement => {
    const chip = chipFor(field, prefix, tag, null, say("remove", "Remove {item}", { item: tag }));
    chips.set(chip, tag);
    return chip;
  };
  /** Shows the tags of `text`, as when the page starts, sets the field by itself, or resets the form. */
  const show = (text: string): void => {
    const next = parse(text);
    // The chips at the start that stay the same stay in the page: one that is put back would pop in again.
    let same = 0;
    while (same < tags.length && tags[same] === next[same]) same++;
    for (const chip of [...chips.keys()].slice(same)) {
      chip.remove();
      chips.delete(chip);
    }
    tags = next;
    typing.before(...tags.slice(same).map(chipOf));
    typing.readOnly = tags.length >= max;
  };
  /** A small shake for what was refused, on the chip that is there already or on the field. */
  const refuse = (tag: string): void => {
    const same = [...chips].find(([, one]) => fold(one) === fold(tag))?.[0] ?? field;
    const scale = motionScale(same);
    if (scale)
      same.animate([{}, { translate: "4px" }, { translate: "-4px" }, {}], {
        duration: 240 * scale,
        easing: "ease-in-out",
      });
  };
  const add = (text: string): void => {
    for (const tag of parse(text)) {
      if (tags.length >= max || (!twice && has(tag))) {
        refuse(tag);
        continue;
      }
      tags.push(tag);
      typing.before(chipOf(tag));
    }
    typing.value = "";
    typing.readOnly = tags.length >= max;
    tell();
  };
  const remove = (chip: HTMLElement): void => {
    const tag = chips.get(chip);
    if (tag === undefined) return;
    chips.delete(chip);
    tags.splice(tags.indexOf(tag), 1);
    typing.readOnly = tags.length >= max;
    tell();
    dropChip(chip, () => {
      chip.remove();
    });
  };

  scope.listen(typing, "keydown", (e) => {
    const event = e as KeyboardEvent;
    if (event.defaultPrevented || event.isComposing) return;
    // Enter on a suggestion is for the list.
    const marked = typing.hasAttribute("aria-activedescendant");
    if ((event.key === "Enter" && typing.value.trim() && !marked) || event.key === ",") {
      event.preventDefault();
      add(typing.value);
    } else if (event.key === "Backspace" && !typing.value && typing.selectionStart === 0) {
      const last = [...chips.keys()].at(-1);
      if (last) remove(last);
    }
  });
  scope.listen(typing, "paste", (e) => {
    const text = (e as ClipboardEvent).clipboardData?.getData("text") ?? "";
    if (!SPLIT.test(text)) return;
    e.preventDefault();
    add(typing.value + text);
  });
  // What is left when someone leaves is a tag too.
  scope.listen(typing, "change", () => {
    if (typing.value.trim()) add(typing.value);
  });
  scope.listen(field, "click", (event) => {
    const remover = (event.target as Element).closest(`.${prefix}chip-remove`);
    const chip = remover?.closest<HTMLElement>(`.${prefix}combobox-chip`);
    if (chip) remove(chip);
    typing.focus();
  });
  // A page that sets the field by itself says so with `change`. Its own is no news: the tags are the same.
  scope.listen(input, "change", () => {
    show(input.value);
  });
  // The label points at the input, which only hands the focus on.
  scope.listen(input, "focus", () => {
    typing.focus();
  });
  if (input.form) {
    const { form } = input;
    scope.listen(form, "reset", () => {
      setTimeout(() => {
        if (scope.disposed) return;
        show(input.defaultValue);
      });
    });
  }
  const data = typing.list;
  if (data)
    suggest(element, typing, data, scope, {
      pick: add,
      skip: (value) => !twice && has(value),
      under: field,
    });

  show(input.value);
}
