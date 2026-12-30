import type { Page } from "./kit/page.ts";

/** A voice, as `barsOf` reads it. */
const long =
  "12 38 60 82 55 30 14 44 78 96 70 48 26 10 34 66 88 72 40 22 52 90 100 76 58 32 16 42 64 80 46 28 12 36 58 74 50 34 20 10";
const short = "18 46 84 62 30 52 96 74 40 22 48 80 58 34 16 28 54 70 38 14";
const message = (bars: string, seconds: string, sound: string, mark = false) =>
  mark
    ? `<div class="[[voice]]" [[data-bars]]="${bars}" [[data-seconds]]="${seconds}">
  <audio controls preload="none" src="/${sound}.m4a"></audio>
</div>`
    : `<div class="voice" data-bars="${bars}" data-seconds="${seconds}"><audio controls preload="none" src="/${sound}.m4a"></audio></div>`;

export const page: Page = {
  since: "0.8.1",
  title: "Voice message",
  lead: "A spoken message with bars, and the row that records one.",
  tile: {
    also: "audio recorder record microphone waveform sound speech note play",
    size: "small",
    html: message(short, "9", "hello"),
  },
  sheets: ["voice", "chat", "avatar", "composer", "input-group"],
  samples: [
    {
      title: "Basic",
      note: "Press anywhere on the bars to go there.",
      code: message(long, "14", "hello", true),
    },
    {
      title: "In a chat",
      note: "It takes the color of its bubble. Only one message plays at a time.",
      wide: true,
      code: `<ol class="chat" aria-label="Messages with Nana Ruth" style="inline-size: 100%">
  <li class="chat-group" [[data-person="4"]]>
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Nana Ruth">NR</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Nana Ruth</span> <time class="chat-time" datetime="18:20">18:20</time></p>
      <div class="chat-bubble">
        ${message(short, "9", "soup")}
      </div>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <div class="chat-bubble">
        ${message(short.split(" ").reverse().join(" "), "7", "thanks")}
      </div>
    </div>
  </li>
</ol>`,
    },
    {
      title: "Record one",
      note: "The button opens the row right after the form, which makes room for it. Your browser asks before it listens.",
      wide: true,
      code: `<form class="composer">
  <div class="input input-group input-group-grow">
    <textarea rows="1" aria-label="Message" placeholder="Message"></textarea>
    <div class="input-bar">
      <button type="button" class="btn btn-ghost btn-circle" [[data-voice-record="recorder"]] aria-label="Record a voice message">{{mic}}</button>
      <button class="btn btn-primary btn-circle composer-send" aria-label="Send">{{arrow-up}}</button>
    </div>
  </div>
</form>
<div class="[[voice-recorder]]" id="recorder" hidden></div>`,
      live: `<div id="voice-try" style="inline-size: 100%"><ol class="chat" aria-label="Your messages" style="margin-block-end: 1rem"></ol><form class="composer">
  <div class="input input-group input-group-grow">
    <textarea rows="1" aria-label="Message" placeholder="Message"></textarea>
    <div class="input-bar">
      <button type="button" class="btn btn-ghost btn-circle" data-voice-record="recorder" aria-label="Record a voice message">{{mic}}</button>
      <button class="btn btn-primary btn-circle composer-send" aria-label="Send">{{arrow-up}}</button>
    </div>
  </div>
</form>
<div class="voice-recorder" id="recorder" hidden></div></div>`,
    },
    {
      title: "Send what was recorded",
      codeOnly: true,
      code: `document.addEventListener("[[abgin:voice]]", async (event) => {
  const { blob, seconds, bars } = event.detail;
  const form = new FormData();
  form.append("sound", blob);
  form.append("seconds", String(seconds));
  form.append("bars", bars.join(" "));
  await fetch("/messages", { method: "POST", body: form });
});`,
    },
    {
      title: "Bars for an older recording",
      note: "It reads the whole file, so do it once and keep the numbers.",
      codeOnly: true,
      code: `import { [[barsOf]] } from "@abgin/ui/voice";

const sound = await (await fetch("/hello.m4a")).blob();
element.dataset.bars = (await barsOf(sound)).join(" ");`,
    },
    {
      title: "In React",
      note: "Give each message a `key`, so another sound gets an element of its own.",
      codeOnly: true,
      code: `import { useEffect, useRef } from "react";
import { voice } from "@abgin/ui/voice";
import { voiceRecorder } from "@abgin/ui/voice-recorder";

export function Voice({ src, seconds, bars }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    voice.mount(element);
    return () => voice.unmount(element);
  }, []);
  return (
    <div className="voice" ref={root} data-bars={bars.join(" ")} data-seconds={seconds}>
      <audio controls preload="none" src={src} />
    </div>
  );
}

export function Recorder({ id, onVoice }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    const hear = (event) => onVoice(event.detail);
    voiceRecorder.mount(element);
    element.addEventListener("abgin:voice", hear);
    return () => {
      element.removeEventListener("abgin:voice", hear);
      voiceRecorder.unmount(element);
    };
  }, [onVoice]);
  return <div className="voice-recorder" id={id} hidden suppressHydrationWarning ref={root} />;
}`,
    },
    {
      title: "In Livewire",
      codeOnly: true,
      code: `<div class="voice-recorder" id="recorder" hidden wire:ignore
  x-on:abgin:voice="$wire.set('seconds', $event.detail.seconds);
    $wire.upload('sound', new File([$event.detail.blob], 'voice'), () => $wire.send())"></div>`,
    },
  ],
  classes: [
    ["A message", "voice"],
    ["The row that records", "voice-recorder"],
    ["Made by the script", "voice-play voice-sign voice-bars voice-time voice-says voice-cancel voice-done"],
  ],
  rows: [
    {
      title: "Settings",
      settings: [
        ["data-bars", "How loud it is from its start to its end, as numbers from 0 to 100"],
        ["data-seconds", "How long it is, so the time stands there before the sound is loaded"],
        ["data-voice-record", "On a button: the `id` of the row it opens"],
        ["data-label-play", "What a screen reader says of the button. `Play` is the default"],
        ["data-label-pause", "And while it plays"],
        ["data-label-place", "How the bars are called"],
        ["data-label-time", "Where it is: `{at} of {all}`"],
        ["data-label-failed", "When the sound can’t be played"],
        ["data-label", "How the row that records is called"],
        ["data-label-cancel", "Its button that throws the recording away"],
        ["data-label-done", "Its button for when you are done"],
        ["data-label-denied", "What it says when the page may not listen"],
        ["data-label-missing", "What it says when there is no microphone"],
      ],
    },
    {
      title: "Customize",
      settings: [
        ["--ab-voice-color", "The bars that were heard"],
        ["--ab-voice-rest", "The bars still to come"],
        ["--ab-voice-height", "How high the loudest bar is"],
        ["--ab-voice-bar", "How wide a bar is"],
        ["--ab-voice-step", "How far it is from one bar to the next"],
      ],
    },
    {
      title: "Its script",
      text: "`autoInit` finds both. Without the script a message is the player of the browser. To start them yourself:",
      code: `import { voice } from "@abgin/ui/voice";
import { voiceRecorder } from "@abgin/ui/voice-recorder";

voice.mount(document.querySelector(".voice"));
voiceRecorder.mount(document.querySelector(".voice-recorder"));`,
    },
    {
      title: "The recording",
      points: [
        "Browsers let a page listen only on `https` and on your own computer.",
        "The microphone is closed as soon as people are done or throw it away.",
        "Each browser records its own format: WebM in most, MP4 in Safari. `blob.type` says which.",
        "A recording under half a second was a slip of the finger, and nothing is sent.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "The bars are a slider: the arrow keys move along, and a screen reader hears the time.",
        "Write what was said under a message where you can, for people who can’t hear it.",
        "Escape throws a recording away, and the focus goes back to the button.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The bars begin on the right.",
    },
  ],
};
