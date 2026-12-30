// Voice (docs/components/voice.md): a voice message, `<div class="voice" data-bars="20 55 90"><audio src="…"></audio></div>`.
// This makes a play button, the bars and the time of it. The browser's own `<audio>` plays, so your app can use it as any
// other. The bars are a slider: a press or a drag on them goes there, and the arrow keys move along. One message plays at a
// time, on the whole page.
//
// `data-bars` holds how loud the voice is from its start to its end, as numbers from 0 to 100. `barsOf()` finds them in a
// recording, for messages that come without. `data-seconds` is how long it takes, so the time stands there before the
// sound is loaded. Words: `data-label-play`, `data-label-pause`, `data-label-place`, `data-label-time`, `data-label-failed`.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { directionOf } from "./direction.ts";

/** On a mounted voice message: `playing`, `paused` or `failed`. */
export const VOICE_ATTRIBUTE = "data-abgin-voice";
/** How many bars there are when nobody says how loud the voice is. */
const BARS = 40;

const WORDS = {
  "data-label-play": "Play",
  "data-label-pause": "Pause",
  "data-label-place": "Place in the message",
  "data-label-time": "{at} of {all}",
  "data-label-failed": "This sound can't be played",
} as const;

/** A time in seconds, as 0:07. */
export function clock(seconds: number): string {
  const all = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(all / 60))}:${String(all % 60).padStart(2, "0")}`;
}

/** The bars as one path: a standing line for each, five units wide and a hundred high. */
export function drawBars(svg: SVGElement, bars: readonly number[]): void {
  const doc = svg.ownerDocument;
  const path = svg.firstElementChild ?? svg.appendChild(doc.createElementNS("http://www.w3.org/2000/svg", "path"));
  svg.setAttribute("viewBox", `0 0 ${String(Math.max(1, bars.length) * 5)} 100`);
  path.setAttribute(
    "d",
    bars
      .map((bar, i) => {
        const high = 6 + Math.min(100, Math.max(0, bar)) * 0.86;
        return `M${String(i * 5 + 2.5)} ${(50 - high / 2).toFixed(1)}v${high.toFixed(1)}`;
      })
      .join(""),
  );
}
export function createBars(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("preserveAspectRatio", "none");
  const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  // The lines keep their width, however wide the picture is drawn.
  path.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(path);
  return svg;
}

/** The loudest of each part of `values`, `count` numbers from 0 to 100. */
export function shorten(values: ArrayLike<number>, count: number): number[] {
  const each = Math.max(1, values.length / count);
  const bars = Array.from({ length: Math.min(count, values.length) }, (_, i) => {
    let loud = 0;
    const end = Math.max(Math.floor(i * each) + 1, Math.floor((i + 1) * each));
    for (let n = Math.floor(i * each); n < end; n++) loud = Math.max(loud, Math.abs(values[n] ?? 0));
    return loud;
  });
  const most = Math.max(...bars, 0.0001);
  return bars.map((bar) => Math.round((bar / most) * 100));
}

/** How loud a recording is from its start to its end, for `data-bars`. Reads the whole file, so do it once and keep it. */
export async function barsOf(sound: Blob | ArrayBuffer, count: number = BARS): Promise<number[]> {
  const data = sound instanceof Blob ? await sound.arrayBuffer() : sound.slice(0);
  const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
  return shorten(decoded.getChannelData(0), count);
}

/** The one that plays now. */
let current: HTMLAudioElement | null = null;

/** Mount it on each `voice`, or let `@abgin/ui/auto` do it. */
export const voice: Behavior = /* @__PURE__ */ defineBehavior({
  name: "voice",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const view = doc.defaultView ?? window;
    const prefix = readPrefix(doc.documentElement);
    const audio = element.querySelector("audio");
    if (!audio) return;
    const word = (name: keyof typeof WORDS): string => element.getAttribute(name) ?? WORDS[name];
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, ...names: string[]): HTMLElementTagNameMap[K] => {
      const made = doc.createElement(tag);
      made.className = names.map((name) => prefix + name).join(" ");
      return made;
    };

    // A button of your own keeps its look.
    const own = element.querySelector<HTMLElement>(`:scope > .${prefix}voice-play`);
    const button = own ?? make("button", "btn", "btn-primary", "btn-circle", "voice-play");
    if (!own) (button as HTMLButtonElement).type = "button";
    const sign = make("span", "voice-sign");
    sign.setAttribute("aria-hidden", "true");
    button.append(sign);

    const track = make("span", "voice-bars");
    const rest = createBars(doc);
    const heard = createBars(doc);
    const range = doc.createElement("input");
    range.type = "range";
    range.min = "0";
    range.setAttribute("aria-label", word("data-label-place"));
    track.append(rest, heard, range);
    const time = make("span", "voice-time");
    // The slider says it.
    time.setAttribute("aria-hidden", "true");
    element.append(...(own ? [] : [button]), track, time);
    scope.onDispose(() => {
      for (const each of [...(own ? [sign] : [button]), track, time]) each.remove();
      element.removeAttribute(VOICE_ATTRIBUTE);
    });

    /** Where it is, in seconds. Kept here too: before the sound is loaded, the browser may not know a place in it. */
    let at = 0;
    let failed = false;
    const all = (): number => {
      // A recording fresh from the browser doesn't know its own length.
      const known = audio.duration;
      const said = Number(element.getAttribute("data-seconds"));
      return Number.isFinite(known) && known > 0 ? known : said > 0 ? said : 0;
    };
    const show = (): void => {
      const long = all();
      const part = long ? Math.min(1, at / long) : 0;
      const playing = !audio.paused && !audio.ended;
      element.setAttribute(VOICE_ATTRIBUTE, failed ? "failed" : playing ? "playing" : "paused");
      element.style.setProperty("--ab-private-voice-at", part.toFixed(4));
      sign.toggleAttribute("data-on", playing);
      const says = word(playing ? "data-label-pause" : "data-label-play");
      if (button.getAttribute("aria-label") !== says) button.setAttribute("aria-label", says);
      const now = clock(playing || at ? at : long);
      const text = failed ? word("data-label-failed") : now;
      if (time.textContent !== text) time.textContent = text;
      if (range.max !== String(long || 1)) range.max = String(long || 1);
      // Steps of a second for the keys; short messages have at least ten of them.
      range.step = String(Math.min(1, (long || 1) / 10));
      if (doc.activeElement !== range || playing) range.value = String(at);
      range.setAttribute(
        "aria-valuetext",
        word("data-label-time").replace("{at}", clock(at)).replace("{all}", clock(long)),
      );
    };
    const draw = (): void => {
      const said = (element.getAttribute("data-bars") ?? "")
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      const bars = said.length ? said : Array.from({ length: BARS }, () => 12);
      element.style.setProperty("--ab-private-voice-count", String(bars.length));
      drawBars(rest, bars);
      drawBars(heard, bars);
    };
    const go = (to: number): void => {
      at = Math.min(all(), Math.max(0, to));
      if (audio.readyState) audio.currentTime = at;
      show();
    };

    // The browser tells the time four times a second only; the bars move with every picture on the screen.
    let frame = 0;
    const tick = (): void => {
      at = audio.currentTime;
      show();
      frame = audio.paused ? 0 : view.requestAnimationFrame(tick);
    };
    scope.onDispose(() => {
      view.cancelAnimationFrame(frame);
      if (current === audio) current = null;
      // Started again at once, because a server drew it anew, it plays on.
      queueMicrotask(() => {
        if (current !== audio) audio.pause();
      });
    });

    scope.listen(audio, "play", () => {
      if (current !== audio) current?.pause();
      current = audio;
      failed = false;
      if (!frame) frame = view.requestAnimationFrame(tick);
    });
    scope.listen(audio, "pause", show);
    scope.listen(audio, "ended", () => {
      at = 0;
      if (audio.readyState) audio.currentTime = 0;
      show();
    });
    scope.listen(audio, "seeked", () => {
      if (audio.paused && !audio.ended) at = audio.currentTime;
      show();
    });
    scope.listen(audio, "loadedmetadata", () => {
      // The place that was chosen before.
      if (at) audio.currentTime = at;
      show();
    });
    scope.listen(audio, "durationchange", show);
    scope.listen(audio, "emptied", () => {
      at = 0;
      failed = false;
      show();
    });
    scope.listen(
      audio,
      "error",
      () => {
        failed = true;
        show();
      },
      true,
    );

    scope.listen(button, "click", () => {
      // A message that can't be played says so in its own place.
      if (audio.paused) void audio.play().catch(show);
      else audio.pause();
    });
    scope.listen(range, "input", () => {
      go(Number(range.value));
    });

    // A press on the bars, and a drag along them.
    let held: number | null = null;
    const follow = (e: PointerEvent): void => {
      const box = track.getBoundingClientRect();
      const part = box.width ? (e.clientX - box.left) / box.width : 0;
      go((directionOf(track) === "rtl" ? 1 - part : part) * all());
    };
    scope.listen(track, "pointerdown", (raw) => {
      const e = raw as PointerEvent;
      if (e.button || !e.isPrimary) return;
      held = e.pointerId;
      if (e.isTrusted) track.setPointerCapture(e.pointerId);
      follow(e);
      // No text is chosen along the way.
      e.preventDefault();
    });
    scope.listen(track, "pointermove", (e) => {
      if (held === (e as PointerEvent).pointerId) follow(e as PointerEvent);
    });
    for (const kind of ["pointerup", "pointercancel"])
      scope.listen(track, kind, () => {
        held = null;
      });

    const watch = new MutationObserver(() => {
      draw();
      show();
    });
    watch.observe(element, { attributes: true, attributeFilter: ["data-bars", "data-seconds"] });
    scope.onDispose(() => {
      watch.disconnect();
    });
    draw();
    at = audio.currentTime;
    show();
    if (audio.paused) return;
    current = audio;
    tick();
  },
});
