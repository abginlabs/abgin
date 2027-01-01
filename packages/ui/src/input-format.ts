// Formatted typing: `<input class="input input-format" type="number" data-format="money" data-currency="EUR">`. People see
// "1,234.50" while they type, and the form sends "1234.50". Without the script the input is what its `type` says, so a
// number, a date or a time still works. Numbers, dates and patterns are a part each, loaded where one is used.
// - `data-format`: `number`, `money`, `date`, `time`, `expiry`, `phone`, `card`, `postcode`. `data-mask="AA-####"` is a
//   pattern of your own, which an `<option data-mask>` of a country in the same group can set too.
// - The caret stays with the character it was at, deleting goes over fixed characters, and a word being composed (an Android
//   keyboard, an IME) is left alone until it is done.
// - Persian and Arabic digits are read everywhere. They are shown as 0 to 9, and the font of the page draws them.
// - What is wrong is told as the browser would: `min`, `max` and `step` work, in the browser's words or those of the field.
// Each change fires `abgin:value` with the plain value; `readValue` and `writeValue` get and set it.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { enter } from "./enter.ts";

/** Fires on the input when its plain value changes. */
export const VALUE_EVENT = "abgin:value";
export interface ValueDetail {
  /** What the form sends: `1234.5`, `2026-12-21`, `+989123456789`. Half a day or a time is empty, as in a browser's field. */
  readonly value: string;
  /** What people see. */
  readonly text: string;
}

/** What is wrong with a text: a flag of `ValidityState`, and the browser's words for it. */
export type Problem = readonly [reason: string, words: string];

/** How one kind of text is written. Every text here has the digits 0 to 9. */
export interface Shape {
  /** Writes `text` as it should look, and says where the caret at `caret` goes. `typing` is false when something went. */
  write(text: string, caret: number, typing: boolean): readonly [text: string, caret: number];
  /** Only what people typed, without what the shape added. */
  typed(text: string): string;
  /** The value a form sends. */
  plain(text: string): string;
  /** The text for a plain value. */
  show(plain: string): string;
  /** The last touches when someone leaves: "48" is "48.00". */
  finish?(text: string): string;
  /** A pasted piece, as it would be typed here. */
  paste?(piece: string): string;
  problem(text: string): Problem | undefined;
  /** An arrow key. */
  step?(plain: string, up: boolean): string;
  /** The same characters in the pattern of another country. */
  again?(): string;
  /** After every change, and once at the start. */
  changed?(text: string): void;
}

/** Everything a part needs to know of its input. */
export interface Context {
  readonly input: HTMLInputElement;
  readonly kind: string;
  /** The `input-group` around it, if any. */
  readonly group: HTMLElement | null;
  readonly prefix: string;
  readonly lang: string | undefined;
  readonly scope: Scope;
  /** An input of the browser that isn't on the page: it knows the rules and the words. */
  twin(type: string): HTMLInputElement;
  /** Sets an attribute that isn't there yet, and takes it away when the input is let go. */
  hint(name: string, value: string): void;
}

const NATIVE = /[٠-٩۰-۹]/g;
const latin = (text: string): string => text.replace(NATIVE, (digit) => String(digit.charCodeAt(0) & 15));

interface Mounted {
  read(): string;
  /** With `typing` it takes up what someone was typing, if that is the same value. */
  write(value: string, typing?: boolean): void;
}
const mounted = new WeakMap<HTMLInputElement, Mounted>();
/** What a field held when it stopped, in case it starts again while someone types. */
const left = new WeakMap<HTMLInputElement, readonly [text: string, caret: number, settled: string]>();

/** The plain value: `1234.5` for "1,234.50". */
export const readValue = (input: HTMLInputElement): string => mounted.get(input)?.read() ?? input.value;
/** Shows a plain value, without firing `input` or `change`, as setting `value` would. */
export const writeValue = (input: HTMLInputElement, value: string): void => {
  const found = mounted.get(input);
  if (found) found.write(value);
  else enter(input, value);
};

const load = async (context: Context): Promise<Shape> => {
  const { kind } = context;
  if (kind === "number" || kind === "money") return (await import("./input-format-number.ts")).numberShape(context);
  if (kind === "date" || kind === "time" || kind === "expiry")
    return (await import("./input-format-date.ts")).dateShape(context);
  return (await import("./input-format-mask.ts")).maskShape(context);
};

/** The flags of `ValidityState` a shape can report, and the `data-` attribute of the field with the words for each. */
const WORDS: Readonly<Record<string, string>> = {
  patternMismatch: "pattern",
  rangeUnderflow: "min",
  rangeOverflow: "max",
  stepMismatch: "step",
};

function start(context: Context, shape: Shape): void {
  const { input, scope, prefix } = context;
  const doc = input.ownerDocument;
  /** The text on show, with the digits 0 to 9. */
  let now = "";
  let plain = "";
  /** The text at the last `change`. */
  let settled = "";
  let told = "";
  let pasted = "";
  /** Where the caret was after the last letter. */
  let at = 0;
  /** A letter came this moment: what the page writes now is from before it. */
  let fresh = false;
  const field = input.closest<HTMLElement>(`.${prefix}field`);
  /** The one message a field writes under its control, for whatever is wrong. It wins over the browser's words. */
  const own = field?.querySelector(`.${prefix}field-validate > .${prefix}field-error`)?.textContent.trim();

  const check = (): void => {
    const problem = now ? shape.problem(now) : undefined;
    const words = problem ? (field?.dataset[WORDS[problem[0]] ?? ""] ?? (own || problem[1])) : "";
    // Words the application set stay, until someone changes the text.
    if (words || input.validationMessage === told) input.setCustomValidity(words);
    told = words;
    if (!words && input.validity.valid) input.removeAttribute("aria-invalid");
  };
  const put = (text: string, caret?: number): void => {
    now = text;
    const shown = text;
    if (input.value !== shown) enter(input, shown);
    // Safari would move the focus here with the caret.
    if (caret !== undefined && doc.activeElement === input) input.setSelectionRange(caret, caret);
    at = caret ?? text.length;
    shape.changed?.(text);
    check();
    const value = shape.plain(text);
    if (value === plain) return;
    plain = value;
    input.dispatchEvent(
      new CustomEvent<ValueDetail>(VALUE_EVENT, { bubbles: true, detail: { value, text: input.value } }),
    );
  };

  const typed = (event: Event): void => {
    const { inputType = "", isComposing = false } = event as Partial<InputEvent>;
    if (isComposing) return;
    fresh = true;
    setTimeout(() => {
      fresh = false;
    });
    let text = latin(input.value);
    let caret = input.selectionStart ?? text.length;
    const typing = !inputType.startsWith("delete");
    if (inputType === "insertFromPaste" && pasted && shape.paste) {
      const from = caret - pasted.length;
      if (text.slice(from, caret) === pasted) {
        const piece = shape.paste(pasted);
        text = text.slice(0, from) + piece + text.slice(caret);
        caret = from + piece.length;
      }
    }
    pasted = "";
    // Only a fixed character went, which would come right back: the one people typed next to it goes instead.
    if (!typing && now.length - text.length === 1 && shape.typed(text) === shape.typed(now)) {
      const back = inputType !== "deleteContentForward";
      let at = back ? caret - 1 : caret + 1;
      while (at >= 0 && at < now.length && !shape.typed(now.charAt(at))) at += back ? -1 : 1;
      if (at >= 0 && at < now.length) {
        text = now.slice(0, at) + now.slice(at + 1);
        caret = at;
      } else text = now;
    }
    put(...shape.write(text, caret, typing));
  };
  const finish = (): void => {
    const [text] = shape.write(now, now.length, false);
    put(shape.finish?.(text) ?? text);
    settled = now;
    if (!input.validity.valid) input.setAttribute("aria-invalid", "true");
  };
  /** Browsers leave `change` out when a script wrote the value, so it is made up for. */
  const settle = (): void => {
    if (now !== settled) input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const show = (value: string, typing = false): void => {
    const held = typing ? left.get(input) : undefined;
    if (held && shape.plain(held[0]) === value) {
      put(held[0], held[1]);
      settled = held[2];
    } else {
      put(value ? shape.show(latin(value)) : "");
      settled = now;
    }
  };

  // First, so everyone else who listens finds the text done.
  const first = { capture: true };
  scope.listen(input, "input", typed, first);
  scope.listen(input, "compositionend", typed, first);
  scope.listen(input, "change", finish, first);
  scope.listen(input, "blur", settle, first);
  scope.listen(input, "paste", (event) => {
    pasted = latin((event as ClipboardEvent).clipboardData?.getData("text").replace(/[\r\n]/g, "") ?? "");
  });
  scope.listen(input, "keydown", (event) => {
    const { key, altKey, ctrlKey, metaKey } = event as KeyboardEvent;
    if (key === "Enter") settle();
    const up = key === "ArrowUp";
    if (!shape.step || (!up && key !== "ArrowDown") || altKey || ctrlKey || metaKey) return;
    event.preventDefault();
    if (input.readOnly) return;
    const text = shape.show(shape.step(plain, up));
    if (text === now) return;
    enter(input, text);
    input.setSelectionRange(text.length, text.length);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  if (input.form) {
    const { form } = input;
    scope.listen(form, "formdata", (event) => {
      const { name } = input;
      if (!name || input.matches(":disabled")) return;
      // Others can have the same name, such as the lines of an order: only this one changes, in its place.
      const same = [...form.elements].filter(
        (other) =>
          (other as HTMLInputElement).name === name &&
          !other.matches(":disabled, button, :is([type='checkbox'], [type='radio']):not(:checked)"),
      );
      const data = (event as FormDataEvent).formData;
      const all = data.getAll(name);
      all[same.indexOf(input)] = plain;
      data.delete(name);
      for (const each of all) data.append(name, each);
    });
    // The fields go back only after this event.
    scope.listen(form, "reset", () => {
      setTimeout(() => {
        if (!scope.disposed) show(input.defaultValue);
      });
    });
  }
  // Another country in the same group.
  if (context.group)
    scope.listen(context.group, "change", (event) => {
      if (shape.again && (event.target as Element).localName === "select") put(shape.again());
    });

  mounted.set(input, {
    read: () => plain,
    write: show,
  });
  // React writes the type of a field again after every key, and the browser throws away a text that is no number or date.
  // What people see comes back before it is drawn, unless the page gave the field another value.
  const { type } = input;
  scope
    .track(
      new MutationObserver(() => {
        if (input.type === type) return;
        const { value } = input;
        const given = value || (plain && input.getAttribute("value") === "" ? "" : plain);
        input.type = type;
        if (fresh || given === plain || given === now) put(now, at);
        else show(given);
      }),
    )
    .observe(input, { attributeFilter: ["type"] });
  scope.onDispose(() => {
    left.set(input, [now, at, settled]);
    mounted.delete(input);
    if (told && input.validationMessage === told) input.setCustomValidity("");
  });
}

/** Mount it on each `input-format`, or let `@abgin/ui/auto` do it. */
export const inputFormat: Behavior = /* @__PURE__ */ defineBehavior({
  name: "input-format",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    if (!element.matches(`input.${prefix}input-format`)) return;
    const input = element as HTMLInputElement;
    const lang = element.closest("[lang]")?.getAttribute("lang") || undefined;
    const type = input.getAttribute("type");
    const hinted: string[] = [];
    const context: Context = {
      input,
      kind: element.dataset["format"] ?? "mask",
      group: element.closest<HTMLElement>(`.${prefix}input-group`),
      prefix,
      lang,
      scope,
      twin(kind) {
        const twin = doc.createElement("input");
        twin.type = kind;
        for (const name of ["min", "max", "step"]) {
          const value = input.getAttribute(name);
          if (value !== null) twin.setAttribute(name, value);
        }
        return twin;
      },
      hint(name, value) {
        if (input.hasAttribute(name)) return;
        input.setAttribute(name, value);
        hinted.push(name);
      },
    };
    void scope.settle(load(context)).then(
      (shape) => {
        if (scope.disposed) return;
        // What the browser holds is the plain value: that of its number, date or time field, or what the page came with.
        const { value } = input;
        const focused = doc.activeElement === input;
        input.type = context.kind === "phone" ? "tel" : "text";
        start(context, shape);
        if (focused) input.focus();
        mounted.get(input)?.write(value, focused);
        const shown = input.type;
        scope.onDispose(() => {
          // A server that drew the field anew gave it its own type back, and the browser threw the text away.
          const lost = !input.value && input.type !== shown;
          const plain = lost ? readValue(input) : shape.plain(latin(input.value));
          if (type === null) input.removeAttribute("type");
          else input.type = type;
          input.value = plain;
          for (const name of hinted) input.removeAttribute(name);
        });
      },
      (error: unknown) => {
        if (!scope.disposed) throw error;
      },
    );
  },
});
