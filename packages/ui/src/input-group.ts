// Input group: `<div class="input input-group">` around one control. The stylesheet makes it look like one field; this
// does the work of the buttons in it, on the plain control, so a form sends what it always would:
// - `.input-reveal` shows a password. It is hidden again before the form is sent, so the browser still knows it as one.
// - `.input-clear` empties the field, as deleting the text would, and shows only while there is some.
// - `.input-copy` copies the text and shows a check for a moment.
// - `.input-count` says how much of `maxlength` is used, and tells a screen reader near the end only.
// - A press on an icon or a unit puts the caret in the field, and `.input-group-grow` grows with its text everywhere.
// Words that are heard come from `data-copied`, `data-failed` and `data-left` on the group, for another language.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { enter } from "./enter.ts";

/** Set on each mounted group: "empty" while there is no text in it. */
export const INPUT_GROUP_ATTRIBUTE = "data-abgin-input-group";

/** How long the check of a copy button stays, in milliseconds. */
const COPIED = 1600;

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** Mount it on each `input-group`, or let `@abgin/ui/auto` do it. */
export const inputGroup: Behavior = /* @__PURE__ */ defineBehavior({
  name: "input-group",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const part = (name: string): string => `.${prefix}input-${name}`;
    const found = element.querySelector<Control>(`:is(input, textarea, select):not(${part("addon")})`);
    if (!element.matches(part("group")) || !found) return;
    const control = found;
    const announcer = createAnnouncer(scope, doc.body);
    const count = element.querySelector<HTMLElement>(part("count"));
    const reveal = element.querySelector<HTMLButtonElement>(part("reveal"));
    const limit = "maxLength" in control ? control.maxLength : -1;
    const grows =
      element.matches(part("group-grow")) &&
      control.localName === "textarea" &&
      !CSS.supports("field-sizing", "content");
    let near = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const say = (key: string, words: string, left = ""): void => {
      announcer.announce((element.dataset[key] ?? words).replace("{left}", left));
    };

    const update = (): void => {
      const { length } = control.value;
      element.setAttribute(INPUT_GROUP_ATTRIBUTE, length ? "" : "empty");
      if (grows) {
        // Its smallest height first, or it would only ever grow.
        control.style.blockSize = "0";
        control.style.blockSize = `${String(control.scrollHeight)}px`;
      }
      if (!count) return;
      count.textContent = String(length) + (limit < 0 ? "" : ` / ${String(limit)}`);
      const left = limit - length;
      const now = limit > 0 && length >= limit * 0.9;
      if (now) count.dataset["left"] = String(left);
      else delete count.dataset["left"];
      // Heard when the end comes near, and at the end, but not at every letter.
      if (now && (!near || left === 0) && doc.activeElement === control)
        say("left", "{left} characters left", String(left));
      near = now;
    };

    let seen = false;
    const show = (visible: boolean): void => {
      seen = visible;
      if (!reveal || !(control instanceof HTMLInputElement)) return;
      const { selectionStart, selectionEnd } = control;
      control.type = visible ? "text" : "password";
      reveal.setAttribute("aria-pressed", String(visible));
      // Some browsers move the caret to the start when the type changes.
      if (doc.activeElement === control) control.setSelectionRange(selectionStart, selectionEnd);
    };
    const clear = (): void => {
      enter(control, "");
      control.dispatchEvent(new Event("input", { bubbles: true }));
      control.dispatchEvent(new Event("change", { bubbles: true }));
      control.focus();
    };
    const copy = async (button: HTMLElement): Promise<void> => {
      try {
        await navigator.clipboard.writeText(control.value);
      } catch {
        // Not allowed, or not a secure page. The text is marked, so it can be copied by hand.
        if (scope.disposed) return;
        if (!(control instanceof HTMLSelectElement)) control.select();
        say("failed", "Couldn't copy. Press Ctrl+C or Command+C.");
        return;
      }
      if (scope.disposed) return;
      say("copied", "Copied.");
      button.dataset["copied"] = "";
      clearTimeout(timer);
      timer = setTimeout(() => {
        delete button.dataset["copied"];
      }, COPIED);
    };

    scope.listen(element, "click", (event) => {
      const target = event.target as Element;
      const button = target.closest<HTMLElement>(part("copy"));
      if (button) void copy(button);
      else if (target.closest(part("clear"))) clear();
      else if (target.closest(part("reveal"))) show(control.getAttribute("type") === "password");
    });
    // The box looks like a field, so all of it is one.
    scope.listen(element, "mousedown", (event) => {
      const target = event.target as Element;
      const own = target.closest(`input, textarea, select, button, a, label, [tabindex], ${part("bar")}`);
      if (own && element.contains(own)) return;
      event.preventDefault();
      control.focus();
    });
    scope.listen(control, "input", update);
    scope.listen(control, "change", update);
    if (control.form) {
      scope.listen(control.form, "submit", () => {
        show(false);
      });
      // The fields are emptied only after this event.
      scope.listen(control.form, "reset", () => {
        setTimeout(() => {
          if (!scope.disposed) update();
        });
      });
    }
    // The width of a label inside, for the gap field-outline leaves in the edge. Read when the browser has laid out.
    const label = element.querySelector<HTMLElement>(`:scope > ${part("float")} > span`);
    if (label) {
      let first = true;
      const observer = scope.track(
        new ResizeObserver(() => {
          const size = label.offsetWidth * 0.8;
          const start =
            getComputedStyle(element).direction === "rtl"
              ? label.offsetLeft + label.offsetWidth - size
              : label.offsetLeft;
          element.style.setProperty("--ab-input-label-size", `${String(size)}px`);
          element.style.setProperty("--ab-input-label-start", `${String(start)}px`);
          // The gap first opens because this script runs, not because of a person: it is there at once.
          if (first)
            for (const move of element.getAnimations({ subtree: true }))
              if (move instanceof CSSTransition) move.finish();
          first = false;
        }),
      );
      observer.observe(label);
      observer.observe(element);
    }
    show(false);
    // React writes the type of a field again after every key. A password people look at stays in sight.
    if (reveal)
      scope
        .track(
          new MutationObserver(() => {
            if (seen && control.type === "password") show(true);
          }),
        )
        .observe(control, { attributeFilter: ["type"] });
    update();
    // A server that draws the form anew (a Livewire morph) takes away what is not in its HTML: the mark on the group, the
    // state of the button, the number of letters. The group starts again then.
    scope
      .track(
        new MutationObserver(() => {
          if (element.hasAttribute(INPUT_GROUP_ATTRIBUTE)) return;
          inputGroup.unmount(element);
          inputGroup.mount(element);
        }),
      )
      .observe(element, { attributeFilter: [INPUT_GROUP_ATTRIBUTE] });
    scope.onDispose(() => {
      clearTimeout(timer);
      show(false);
      element.removeAttribute(INPUT_GROUP_ATTRIBUTE);
      if (grows) control.style.removeProperty("block-size");
    });
  },
});
