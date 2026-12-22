// Button feedback (docs/components/button-extra.md): a button says it is working, then that it worked or failed, in its
// own place and at its own size. The look is button-extra.css; this sets the attributes it draws. A form that asks for
// it with data-busy-on-submit makes the button that sent it busy until you say how it went.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { documentOf, type Root } from "./overlay.ts";

export type Feedback = "busy" | "done" | "failed";

export interface FeedbackOptions {
  /** How long a done or failed button shows it before its label comes back, in milliseconds. */
  readonly hold?: number;
}

const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

function set(button: HTMLElement, state: Feedback | null): void {
  clearTimeout(timers.get(button));
  timers.delete(button);
  const prefix = readPrefix(button.ownerDocument.documentElement);
  if (state) button.setAttribute(`data-${prefix}feedback`, state);
  else button.removeAttribute(`data-${prefix}feedback`);
  // It keeps focus and its place in the Tab order; it doesn't look disabled, as it is only waiting.
  if (state === "busy") button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
}

/** Shows the button as busy. With a promise it shows done or failed when the promise settles, and returns it. */
export function busy<T>(button: HTMLElement, work?: Promise<T>, options: FeedbackOptions = {}): Promise<T | undefined> {
  set(button, "busy");
  if (!work) return Promise.resolve(undefined);
  return work.then(
    (value) => {
      done(button, options);
      return value;
    },
    (error: unknown) => {
      failed(button, options);
      throw error;
    },
  );
}

const result =
  (state: "done" | "failed") =>
  (button: HTMLElement, { hold = 1400 }: FeedbackOptions = {}) => {
    set(button, state);
    timers.set(
      button,
      setTimeout(() => {
        timers.delete(button);
        set(button, null);
      }, hold),
    );
  };

/** A tick for a moment, then the label again. */
export const done: (button: HTMLElement, options?: FeedbackOptions) => void = /* @__PURE__ */ result("done");
/** A cross and a shake for a moment, then the label again. */
export const failed: (button: HTMLElement, options?: FeedbackOptions) => void = /* @__PURE__ */ result("failed");
/** The label again, at once. */
export function idle(button: HTMLElement): void {
  set(button, null);
}

/** A fill under the label, from 0 to 1; null takes it away. The button is busy while it fills. */
export function progress(button: HTMLElement, fraction: number | null): void {
  const prefix = readPrefix(button.ownerDocument.documentElement);
  if (fraction === null) {
    button.removeAttribute(`data-${prefix}progress`);
    button.style.removeProperty("--ab-btn-progress");
    button.removeAttribute("aria-busy");
    return;
  }
  const part = Math.min(1, Math.max(0, fraction));
  button.setAttribute(`data-${prefix}progress`, "");
  button.style.setProperty("--ab-btn-progress", String(part));
  if (part < 1) button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
}

/** Forms with data-busy-on-submit: the button that sent one is busy until you call done, failed or idle on it. */
export const button: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "button",
  setup(root, scope) {
    const doc = documentOf(root);
    const prefix = readPrefix(doc.documentElement);
    // Before the form's own handlers, so a second press reaches none of them.
    scope.listen(
      root,
      "submit",
      (e) => {
        const event = e as SubmitEvent;
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.hasAttribute(`data-${prefix}busy-on-submit`)) return;
        const sender =
          event.submitter instanceof HTMLElement ? event.submitter : form.querySelector<HTMLElement>('[type="submit"]');
        // Sent once is enough: a second press waits for the first.
        if (sender?.getAttribute(`data-${prefix}feedback`) === "busy") {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        if (sender) set(sender, "busy");
      },
      { capture: true },
    );
    // Back to a page the browser kept: nothing is being sent any more.
    const view = doc.defaultView;
    if (view)
      scope.listen(view, "pageshow", (e) => {
        if (!(e as PageTransitionEvent).persisted) return;
        for (const sender of doc.querySelectorAll<HTMLElement>(`[data-${prefix}feedback="busy"]`)) idle(sender);
      });
  },
});
