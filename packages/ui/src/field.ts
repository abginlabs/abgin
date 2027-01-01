// Field: `<div class="field field-validate">` with one control and a `.field-error`. The message comes when someone leaves
// the control or sends the form while its value is wrong, and goes as soon as it is right, so nobody is told off while
// still typing. The rules are the control's own (`required`, `type`, `pattern`, `minlength`, and so on). The words are
// those for the reason, such as `data-required` on the field, or the text already in the `.field-error`, or the browser's.
// A server's answer goes the same way: `control.setCustomValidity("That name is taken")`, then `control.reportValidity()`.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { createAnnouncer, type Announcer } from "./announce.ts";
import { defineBehavior, type Behavior } from "./behavior.ts";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** What can be wrong, and the `data-` attribute of the field with the words for it. */
const REASONS = [
  ["valueMissing", "required"],
  ["badInput", "type"],
  ["typeMismatch", "type"],
  ["patternMismatch", "pattern"],
  ["tooShort", "short"],
  ["tooLong", "long"],
  ["rangeUnderflow", "min"],
  ["rangeOverflow", "max"],
  ["stepMismatch", "step"],
] as const;

let ids = 0;
/** Forms whose first wrong field has the focus already, while the browser goes through them. */
const focused = new WeakSet<HTMLFormElement>();
/** Fields that showed an error when they stopped: a server drew them anew, and the text is still wrong. */
const left = new WeakSet<HTMLElement>();

/** Mount it on each `field-validate`, or let `@abgin/ui/auto` do it. */
export const field: Behavior = /* @__PURE__ */ defineBehavior({
  name: "field",
  setup(element: HTMLElement, scope: Scope) {
    // The light of the focus spreads from where the field was touched; with the keyboard, from its middle.
    const light = (x: string): void => {
      for (const child of element.children)
        if (child instanceof HTMLElement && child.matches(":hover, :focus-within")) {
          if (x)
            child.style.setProperty(
              "--ab-field-x",
              `${String(Math.round(Number(x) - child.getBoundingClientRect().left))}px`,
            );
          else child.style.removeProperty("--ab-field-x");
        }
    };
    scope.listen(element, "pointerdown", (event) => {
      light(String((event as PointerEvent).clientX));
    });
    scope.listen(element, "keydown", (event) => {
      if ((event as KeyboardEvent).key === "Tab") light("");
    });
    const prefix = readPrefix(element.ownerDocument.documentElement);
    const found = element.querySelector<Control>(`:is(input, textarea, select):not(.${prefix}input-addon)`);
    const error = element.querySelector<HTMLElement>(`.${prefix}field-error`);
    if (!element.matches(`.${prefix}field-validate`) || !found || !error) return;
    const control = found;
    const own = error.textContent.trim();
    if (!error.id) error.id = `abgin-field-${String(++ids)}`;

    let shown = false;
    /** The message is about what is in the field now, not one the page or a server wrote. */
    let ours = false;
    const show = (wrong: boolean): void => {
      shown = wrong;
      error.hidden = !wrong;
      const ids = (control.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((id) => id && id !== error.id);
      if (wrong) {
        ids.push(error.id);
        control.setAttribute("aria-invalid", "true");
      } else control.removeAttribute("aria-invalid");
      if (ids.length) control.setAttribute("aria-describedby", ids.join(" "));
      else control.removeAttribute("aria-describedby");
    };
    const words = (): string => {
      const { validity, validationMessage } = control;
      if (validity.customError) return validationMessage;
      const reason = REASONS.find(([key]) => validity[key])?.[1];
      return (reason && element.dataset[reason]) ?? (own || validationMessage);
    };
    const update = (): void => {
      const wrong = !control.validity.valid;
      if (wrong) error.textContent = words();
      ours = wrong;
      show(wrong);
    };

    if (left.delete(control) && !control.validity.valid) update();
    else show(control.getAttribute("aria-invalid") === "true");
    scope.onDispose(() => {
      if (shown) left.add(control);
    });
    let voice: Announcer | undefined;
    scope.listen(control, "change", () => {
      const before = error.hidden;
      update();
      // A message that comes as someone leaves the field, or changes a choice, is said as well: the words under a
      // field are read when it takes the focus, not when they appear.
      if (before && !error.hidden) {
        voice ??= createAnnouncer(scope, control.closest<HTMLElement>("dialog:modal") ?? element.ownerDocument.body);
        voice.announce(error.textContent);
      }
    });
    scope.listen(control, "input", () => {
      if (!error.hidden) update();
    });
    scope.listen(control, "invalid", (event) => {
      // The message stands under the field, so the browser's own bubble stays away. It would also have moved the focus.
      event.preventDefault();
      update();
      const { form } = control;
      if (form && focused.has(form)) return;
      if (form) {
        focused.add(form);
        setTimeout(() => focused.delete(form));
      }
      control.focus();
    });
    if (control.form)
      // React empties a form after its action, right when the answer of the server stands under the fields: that one stays.
      scope.listen(control.form, "reset", () => {
        if (ours) show((ours = false));
      });
  },
});
