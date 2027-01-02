// An event page: a meetup with the time left until its doors open, its place, its speakers, the questions people
// asked, and a look switcher. The page is plain Abgin markup; this script starts the countdown and the look switcher,
// and draws the icons.

import { startLook } from "@abgin/styles/look";
import { beads } from "@abgin/ui/beads";
import { compare } from "@abgin/ui/compare";
import { composer } from "@abgin/ui/composer";
import { countdown } from "@abgin/ui/countdown";
import { cropper } from "@abgin/ui/cropper";
import { fog } from "@abgin/ui/fog";
import { gallery } from "@abgin/ui/gallery";
import { handwriting } from "@abgin/ui/handwriting";
import { masonry } from "@abgin/ui/masonry";
import { voice } from "@abgin/ui/voice";
import { voiceRecorder, type VoiceDetail } from "@abgin/ui/voice-recorder";
import { hum } from "./hum.ts";
import { drawIcons } from "./icons.ts";

// The doors open twelve days from today at six in the evening, so the example always has time left. A real page
// writes its own moment into data-countdown-to.
const doors = new Date();
doors.setDate(doors.getDate() + 12);
doors.setHours(18, 0, 0, 0);
const clock = document.getElementById("countdown") as HTMLElement;
clock.dataset["countdownTo"] = doors.toISOString();
countdown.mount(clock);

compare.mount(document.querySelector(".compare") as HTMLElement);
startLook(document.getElementById("look") as HTMLFormElement);

// The build gives the pictures names of their own, and writes them into each <img> but not into a link. Your page links
// to a larger picture than the one it shows.
const walk = document.querySelector("#pictures .gallery") as HTMLElement;
for (const link of walk.querySelectorAll("a")) link.href = link.querySelector("img")?.src ?? link.href;
gallery.mount(walk);

masonry.mount(document.querySelector("#notes .masonry") as HTMLElement);

cropper.mount(document.querySelector("#badge .cropper") as HTMLElement);

// A question shows under the others at once. Your page would send it, with its files, and wait for the answer.
const ask = document.getElementById("ask") as HTMLFormElement;
composer.mount(ask);
ask.addEventListener("submit", (event) => {
  event.preventDefault();
  addQuestion().textContent = ask.querySelector("textarea")?.value ?? "";
  ask.reset();
});
function addQuestion(): HTMLElement {
  const question = document.createElement("li");
  question.className = "chat-group";
  question.innerHTML = `<div class="chat-stack"><div class="chat-bubble"></div></div>`;
  document.querySelector("#questions .chat")?.append(question);
  return question.querySelector(".chat-bubble") as HTMLElement;
}

// A question can be spoken too. The one that is there has a sound made by the page.
const spoken = document.getElementById("spoken") as HTMLElement;
hum(spoken);
voice.mount(spoken);
voiceRecorder.mount(document.getElementById("recorder") as HTMLElement);
document.addEventListener("abgin:voice", (event) => {
  const { blob, seconds, bars } = (event as CustomEvent<VoiceDetail>).detail;
  const message = document.createElement("div");
  message.className = "voice";
  message.dataset["bars"] = bars.join(" ");
  message.dataset["seconds"] = String(seconds);
  const audio = document.createElement("audio");
  audio.controls = true;
  audio.src = URL.createObjectURL(blob);
  message.append(audio);
  addQuestion().append(message);
  voice.mount(message);
});

beads.mount(document.getElementById("garland") as HTMLElement);
fog.mount(document.getElementById("window") as HTMLElement);
handwriting.mount(document.getElementById("thanks") as HTMLElement);

drawIcons();
