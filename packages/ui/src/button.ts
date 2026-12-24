// Button feedback (docs/components/button.md): a button says it is working, then that it worked or failed, in its own
// place and at its own size. The look is in button-extra.css; this sets the attributes it draws. A form that asks for
// it with data-busy-on-submit makes the button that sent it busy until you say how it went. Careful actions ask for a
// little more than a press: hold one (data-hold) or press it twice (data-press-twice), and it sends abgin:confirm.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { createScope, type Scope } from "@abgin/core/lifecycle";
import { createAnnouncer, type Announcer } from "./announce.ts";
import { documentOf, type Root } from "./overlay.ts";

export type Feedback = "busy" | "done" | "failed";

export interface FeedbackOptions {
  /** How long a done or failed button shows it before its label comes back, in milliseconds. */
  readonly hold?: number;
}

const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** What a screen reader hears as a button starts working and as the work ends, unless the button says otherwise. */
const HEARD: Record<Feedback, string> = { busy: "Working", done: "Done", failed: "Failed" };
/** One announcer for each place it speaks in: the page, or a modal dialog, outside which nothing is heard. */
const voices = new WeakMap<HTMLElement, Announcer>();

function set(button: HTMLElement, state: Feedback | null): void {
  clearTimeout(timers.get(button));
  timers.delete(button);
  const prefix = readPrefix(button.ownerDocument.documentElement);
  const was = button.getAttribute(`data-${prefix}feedback`);
  if (state) button.setAttribute(`data-${prefix}feedback`, state);
  else button.removeAttribute(`data-${prefix}feedback`);
  // It keeps focus and its place in the Tab order; it doesn't look disabled, as it is only waiting.
  if (state === "busy") button.setAttribute("aria-busy", "true");
  else button.removeAttribute("aria-busy");
  // A spinner, a tick and a cross are only seen: they are said too, in the button's words (data-say-busy,
  // data-say-done, data-say-failed) or in English.
  if (state && state !== was) {
    const words = button.dataset[`say${state[0]?.toUpperCase() ?? ""}${state.slice(1)}`] ?? HEARD[state];
    const place = button.closest<HTMLElement>("dialog:modal") ?? button.ownerDocument.body;
    let voice = voices.get(place);
    if (!voice) voices.set(place, (voice = createAnnouncer(createScope(), place)));
    voice.announce(words, { assertive: state === "failed" });
  }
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

/** The event a careful action sends when it is confirmed: held to the end, or pressed a second time. */
export const CONFIRM_EVENT = "abgin:confirm";
/** The detail of `abgin:confirm`: none. */
export type ConfirmDetail = null;

/** How long a first press waits for the second, in milliseconds. */
const WAIT = 3000;
/** How long done is shown before the button is ready again, in milliseconds. */
const SHOWN = 1400;

interface Careful {
  /** How full the hold is, 0 to 1. */
  level: number;
  speed: number;
  held: boolean;
  /** When the hold would be full, from the time it started and how full it was then. */
  start: number;
  time: number;
  last: number;
  frame: number;
  armed: ReturnType<typeof setTimeout> | undefined;
  /** It was held to the end: the click that follows is part of that hold. */
  ended: boolean;
  still: boolean;
}

const states = new WeakMap<HTMLElement, Careful>();

/** What the button says now: holding, armed, done or failed; null for its name. */
export function say(button: HTMLElement, moment: string | null): void {
  const name = `data-${readPrefix(button.ownerDocument.documentElement)}saying`;
  if (moment) button.setAttribute(name, moment);
  else button.removeAttribute(name);
}

function careful(root: Root, scope: Scope, prefix: string): void {
  const doc = documentOf(root);
  const view = doc.defaultView;
  if (!view) return;
  let announcer: Announcer | undefined;
  let audio: AudioContext | undefined;
  // With data-hold-sound, the button clicks as it is confirmed, as a key latching down (Skeuo). Off unless asked for.
  const click = (): void => {
    const Audio = (view as Window & { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    const now = audio.currentTime;
    const tone = audio.createOscillator();
    const level = audio.createGain();
    tone.type = "square";
    tone.frequency.value = 1600;
    level.gain.setValueAtTime(0.12, now);
    level.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    tone.connect(level).connect(audio.destination);
    tone.start(now);
    tone.stop(now + 0.05);
  };
  const find = (target: EventTarget | null): HTMLElement | null =>
    target instanceof view.Element
      ? target.closest<HTMLElement>(`[data-${prefix}hold], [data-${prefix}press-twice]`)
      : null;
  const holds = (button: HTMLElement): boolean => button.hasAttribute(`data-${prefix}hold`);
  const stateOf = (button: HTMLElement): Careful => {
    let state = states.get(button);
    if (!state) {
      state = {
        level: 0,
        speed: 0,
        held: false,
        start: 0,
        time: 0,
        last: 0,
        frame: 0,
        armed: undefined,
        ended: false,
        still: false,
      };
      states.set(button, state);
    }
    return state;
  };
  const show = (button: HTMLElement, state: Careful): void => {
    button.style.setProperty("--ab-btn-hold", String(Math.round(state.level * 1000) / 1000));
  };

  // One frame loop while it is held or drains back.
  const step = (button: HTMLElement, state: Careful) => (now: number) => {
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    if (state.held) {
      state.level = Math.min(1, (now - state.start) / state.time);
      if (state.level >= 1) {
        state.held = false;
        state.ended = true;
        state.frame = 0;
        show(button, state);
        confirm(button, state);
        return;
      }
    } else if (state.still) {
      state.level = Math.max(0, state.level - dt * 5);
    } else {
      // Drains back on a spring, quick at first and settling at empty.
      state.speed += (-180 * state.level - 24 * state.speed) * dt;
      state.level = Math.max(0, state.level + state.speed * dt);
    }
    show(button, state);
    if (state.held || state.level > 0.002) state.frame = view.requestAnimationFrame(step(button, state));
    else {
      state.level = 0;
      state.frame = 0;
      show(button, state);
    }
  };
  const run = (button: HTMLElement, state: Careful): void => {
    if (state.frame) return;
    state.last = view.performance.now();
    state.frame = view.requestAnimationFrame(step(button, state));
  };

  const press = (button: HTMLElement): void => {
    const state = stateOf(button);
    if (state.armed || button.getAttribute(`data-${prefix}saying`) === "done") return;
    const box = button.getBoundingClientRect();
    const style = view.getComputedStyle(button);
    const own = Number(button.getAttribute(`data-${prefix}hold`));
    const token = style.getPropertyValue("--ab-btn-hold-time").trim();
    state.time = own > 0 ? own : token ? parseFloat(token) * (token.endsWith("ms") ? 1 : 1000) || 1200 : 1200;
    state.still = Number(style.getPropertyValue("--ab-motion-scale") || 1) === 0;
    button.style.setProperty("--ab-btn-hold-w", String(Math.round(box.width)));
    button.style.setProperty("--ab-btn-hold-h", String(Math.round(box.height)));
    state.held = true;
    state.speed = 0;
    state.ended = false;
    state.start = view.performance.now() - state.level * state.time;
    say(button, "holding");
    run(button, state);
  };
  const release = (button: HTMLElement): void => {
    const state = states.get(button);
    if (!state?.held) return;
    state.held = false;
    say(button, null);
    run(button, state);
  };

  // A press that is not a whole hold, or any press of a press-twice button: the first asks again, the second confirms.
  const activate = (button: HTMLElement): void => {
    const state = stateOf(button);
    if (state.ended) {
      state.ended = false;
      return;
    }
    if (button.getAttribute(`data-${prefix}saying`) === "done") return;
    if (state.armed) {
      clearTimeout(state.armed);
      state.armed = undefined;
      confirm(button, state);
      return;
    }
    button.style.setProperty("--ab-btn-wait", `${String(WAIT)}ms`);
    say(button, "armed");
    state.armed = setTimeout(() => {
      state.armed = undefined;
      if (button.getAttribute(`data-${prefix}saying`) === "armed") say(button, null);
    }, WAIT);
  };

  const confirm = (button: HTMLElement, state: Careful): void => {
    say(button, "done");
    const words = button.querySelector(`[data-${prefix}say="done"]`)?.textContent.trim();
    if (words) (announcer ??= createAnnouncer(scope, doc.body)).announce(words);
    if (button.hasAttribute(`data-${prefix}hold-sound`)) click();
    // Safari has no vibrate at all.
    if (/Android/i.test(view.navigator.userAgent) && "vibrate" in view.navigator) view.navigator.vibrate(30);
    button.dispatchEvent(new CustomEvent<ConfirmDetail>(CONFIRM_EVENT, { bubbles: true }));
    setTimeout(() => {
      if (button.getAttribute(`data-${prefix}saying`) === "done") say(button, null);
      run(button, state);
    }, SHOWN);
  };

  scope.listen(root, "pointerdown", (e) => {
    const event = e as PointerEvent;
    const button = find(event.target);
    if (!button || !holds(button) || event.button !== 0 || button.matches(":disabled")) return;
    press(button);
  });
  for (const type of ["pointerup", "pointercancel", "pointerout"])
    scope.listen(root, type, (e) => {
      const button = find(e.target);
      if (button && !(type === "pointerout" && button.contains((e as PointerEvent).relatedTarget as Node)))
        release(button);
    });
  // Held from the keyboard: Space or Enter, down until it is full. The keys never click it on their own.
  scope.listen(root, "keydown", (e) => {
    const event = e as KeyboardEvent;
    const button = find(event.target);
    if (!button || !holds(button) || (event.key !== " " && event.key !== "Enter")) return;
    event.preventDefault();
    if (event.repeat) return;
    if (stateOf(button).armed) activate(button);
    else press(button);
  });
  scope.listen(root, "keyup", (e) => {
    const event = e as KeyboardEvent;
    const button = find(event.target);
    if (!button || !holds(button) || (event.key !== " " && event.key !== "Enter")) return;
    event.preventDefault();
    const state = states.get(button);
    if (!state) return;
    // Held to the end: this key let go of a hold that is done.
    if (!state.held) {
      state.ended = false;
      return;
    }
    release(button);
    activate(button);
  });
  scope.listen(root, "focusout", (e) => {
    const button = find(e.target);
    if (button) release(button);
  });
  scope.listen(root, "click", (e) => {
    const button = find(e.target);
    if (!button || button.matches(":disabled")) return;
    e.preventDefault();
    activate(button);
  });
  // A long press on a phone opens no menu over it.
  scope.listen(root, "contextmenu", (e) => {
    const button = find(e.target);
    if (button && holds(button)) e.preventDefault();
  });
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
    careful(root, scope, prefix);
    // Back to a page the browser kept: nothing is being sent any more.
    const view = doc.defaultView;
    if (view)
      scope.listen(view, "pageshow", (e) => {
        if (!(e as PageTransitionEvent).persisted) return;
        for (const sender of doc.querySelectorAll<HTMLElement>(`[data-${prefix}feedback="busy"]`)) idle(sender);
      });
  },
});
