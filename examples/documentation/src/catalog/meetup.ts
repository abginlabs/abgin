// An event page: a meetup with the time left until its doors open, its place, its speakers, the questions people
// asked, and a look switcher. The page is plain Abgin markup; this script starts the countdown and the look switcher,
// and draws the icons.

import { startLook } from "@abgin/styles/look";
import { compare } from "@abgin/ui/compare";
import { composer } from "@abgin/ui/composer";
import { countdown } from "@abgin/ui/countdown";
import { gallery } from "@abgin/ui/gallery";
import { masonry } from "@abgin/ui/masonry";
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

// A question shows under the others at once. Your page would send it, with its files, and wait for the answer.
const ask = document.getElementById("ask") as HTMLFormElement;
composer.mount(ask);
ask.addEventListener("submit", (event) => {
  event.preventDefault();
  const question = document.createElement("li");
  question.className = "chat-group";
  question.innerHTML = `<div class="chat-stack"><p class="chat-bubble"></p></div>`;
  (question.querySelector(".chat-bubble") as HTMLElement).textContent = ask.querySelector("textarea")?.value ?? "";
  document.querySelector("#questions .chat")?.append(question);
  ask.reset();
});

drawIcons();
