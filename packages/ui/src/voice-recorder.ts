// Voice recorder (docs/components/voice.md): `<div class="voice-recorder" id="recorder" hidden></div>` and a button with
// `data-voice-record="recorder"`. A press on the button asks for the microphone and shows the row: throw it away, the time,
// the bars of what is heard, and done. Then the row sends `abgin:voice` with the sound, how long it is and its bars, and
// your app sends or keeps it. Nothing leaves the page by itself, and the microphone is closed as soon as it is not needed.
//
// Words: `data-label` (the row), `data-label-cancel`, `data-label-done`, `data-label-denied`, `data-label-missing`.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { clock, createBars, drawBars, shorten } from "./voice.ts";

export interface VoiceDetail {
  /** The sound, in the format this browser records. */
  readonly blob: Blob;
  readonly seconds: number;
  /** How loud it is from its start to its end, from 0 to 100: join them with spaces for `data-bars`. */
  readonly bars: readonly number[];
}
/** Sent on the recorder when somebody is done: the sound, its length and its bars. */
export const VOICE_EVENT = "abgin:voice";

/** A shorter one was a slip of the finger. */
const LEAST = 0.6;
/** How often it listens how loud it is, in milliseconds. */
const EACH = 100;

const WORDS = {
  "data-label": "Recording",
  "data-label-cancel": "Throw away",
  "data-label-done": "Done",
  "data-label-denied": "This page may not use the microphone. Allow it in your browser, then try again.",
  "data-label-missing": "No microphone was found.",
} as const;

interface Taking {
  readonly recorder: MediaRecorder;
  readonly heard: number[];
  readonly started: number;
  /** Closes the microphone. */
  end(): void;
}

/** Opens the microphone. `hear` gets how loud it is, from 0 to 100, ten times a second. */
async function listenIn(view: Window & typeof globalThis, hear: (loud: number) => void): Promise<Taking> {
  // Without a safe address (https) a browser has no `mediaDevices` at all.
  const devices = view.navigator.mediaDevices as MediaDevices | undefined;
  if (!devices) throw new DOMException("No microphone", "NotAllowedError");
  const stream = await devices.getUserMedia({ audio: true });
  const sound = new view.AudioContext();
  void sound.resume();
  const ear = sound.createAnalyser();
  ear.fftSize = 512;
  sound.createMediaStreamSource(stream).connect(ear);
  const wave = new Uint8Array(ear.fftSize);
  const heard: number[] = [];
  const timer = view.setInterval(() => {
    ear.getByteTimeDomainData(wave);
    let sum = 0;
    for (const each of wave) sum += ((each - 128) / 128) ** 2;
    // Speech is quiet beside the loudest a microphone can take: the root brings it up.
    const loud = Math.min(100, Math.sqrt(Math.sqrt(sum / wave.length)) * 130);
    heard.push(loud);
    hear(loud);
  }, EACH);
  const recorder = new view.MediaRecorder(stream);
  recorder.start();
  return {
    recorder,
    heard,
    started: view.performance.now(),
    end() {
      view.clearInterval(timer);
      if (recorder.state !== "inactive") recorder.stop();
      for (const track of stream.getTracks()) track.stop();
      void sound.close();
    },
  };
}

/** Mount it on each `voice-recorder`, or let `@abgin/ui/auto` do it. */
export const voiceRecorder: Behavior = /* @__PURE__ */ defineBehavior({
  name: "voice-recorder",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView ?? window;
    const prefix = readPrefix(doc.documentElement);
    const word = (name: keyof typeof WORDS): string => element.getAttribute(name) ?? WORDS[name];
    const make = (tag: string, ...names: string[]): HTMLElement => {
      const made = doc.createElement(tag);
      made.className = names.map((name) => prefix + name).join(" ");
      return made;
    };
    const button = (label: string, ...names: string[]): HTMLElement => {
      const made = make("button", "btn", "btn-circle", ...names);
      (made as HTMLButtonElement).type = "button";
      made.setAttribute("aria-label", label);
      return made;
    };

    const cancel = button(word("data-label-cancel"), "btn-ghost", "voice-cancel");
    const light = make("span", "status", "status-error", "status-pulse");
    light.setAttribute("aria-hidden", "true");
    const time = make("span", "voice-time");
    time.setAttribute("role", "timer");
    const track = make("span", "voice-bars");
    const bars = createBars(doc);
    track.append(bars);
    const says = make("p", "voice-says");
    says.setAttribute("role", "alert");
    const done = button(word("data-label-done"), "btn-primary", "voice-done");
    const parts = [cancel, light, time, track, says, done];
    element.append(...parts);
    const role = element.getAttribute("role");
    const label = element.getAttribute("aria-label");
    if (!role) element.setAttribute("role", "group");
    if (!label) element.setAttribute("aria-label", word("data-label"));

    /** The button that was pressed: it gets the focus back. */
    let opener: HTMLElement | null = null;
    let taking: Taking | null = null;
    /** Counts the presses, so an answer that comes too late is thrown away. */
    let turn = 0;

    const look = (problem = ""): void => {
      says.textContent = problem;
      says.hidden = !problem;
      for (const part of [light, time, track, done]) part.hidden = !!problem;
    };
    const close = (): void => {
      turn++;
      taking?.end();
      taking = null;
      opener?.removeAttribute("aria-busy");
      if (element.hidden) return;
      const inside = element.contains(doc.activeElement);
      element.hidden = true;
      if (inside) opener?.focus();
    };
    const start = async (from: HTMLElement): Promise<void> => {
      if (taking || from.hasAttribute("aria-busy")) return;
      close();
      opener = from;
      const mine = turn;
      from.setAttribute("aria-busy", "true");
      const recent: number[] = [];
      try {
        const opened = await listenIn(view, (loud) => {
          recent.push(loud);
          if (recent.length > 240) recent.shift();
          bars.style.setProperty("--ab-private-voice-count", String(recent.length));
          drawBars(bars, recent);
          time.textContent = clock(((taking?.heard.length ?? 0) * EACH) / 1000);
        });
        if (mine !== turn || scope.disposed) {
          opened.end();
          return;
        }
        taking = opened;
        time.textContent = clock(0);
        drawBars(bars, []);
        look();
      } catch (error) {
        if (mine !== turn) return;
        look(word((error as Error).name === "NotFoundError" ? "data-label-missing" : "data-label-denied"));
      }
      from.removeAttribute("aria-busy");
      element.hidden = false;
      (taking ? done : cancel).focus({ preventScroll: true });
    };
    const finish = (): void => {
      if (!taking) return;
      const { recorder, heard, started } = taking;
      const seconds = (view.performance.now() - started) / 1000;
      const data: Blob[] = [];
      recorder.addEventListener("dataavailable", (e) => {
        data.push(e.data);
      });
      recorder.addEventListener("stop", () => {
        if (seconds < LEAST) return;
        const detail: VoiceDetail = {
          blob: new Blob(data, { type: recorder.mimeType }),
          seconds: Math.round(seconds * 10) / 10,
          bars: shorten(heard, 40),
        };
        element.dispatchEvent(new CustomEvent<VoiceDetail>(VOICE_EVENT, { bubbles: true, detail }));
      });
      close();
    };

    scope.listen(doc, "click", (e) => {
      const from = (e.target as Element | null)?.closest<HTMLElement>("[data-voice-record]");
      if (from && element.id && from.getAttribute("data-voice-record") === element.id) void start(from);
    });
    scope.listen(cancel, "click", close);
    scope.listen(done, "click", finish);
    scope.listen(element, "keydown", (e) => {
      if ((e as KeyboardEvent).key === "Escape") close();
    });
    scope.onDispose(() => {
      close();
      for (const part of parts) part.remove();
      if (!role) element.removeAttribute("role");
      if (!label) element.removeAttribute("aria-label");
    });
  },
});
