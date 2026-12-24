// The Abgin Move try page: one area of objects to move, the six styles, light or dark, the rule for when objects meet,
// a Move pad for people who don't drag, and Reset. Everything on it is an Abgin component; the area is the engine of
// ./move/move.ts, which is tried here before it becomes a package of its own.

import { createScope } from "@abgin/core/lifecycle";
import { startLook } from "@abgin/styles/look";
import { autoInit } from "@abgin/ui/auto";
import { drawHugeicons } from "./hugeicons.ts";
import { moveArea } from "./move/move.ts";

const STYLES = [
  ["standard", "Standard"],
  ["glass", "Glass"],
  ["neumorphism", "Neumorphism"],
  ["clay", "Clay"],
  ["jelly", "Jelly"],
  ["skeuo", "Skeuo"],
] as const;

const desk = document.getElementById("desk") as HTMLElement;
const rule = document.getElementById("rule") as HTMLFieldSetElement;
const reset = document.getElementById("reset") as HTMLButtonElement;
const stylesBox = document.getElementById("styles") as HTMLElement;
const form = document.querySelector<HTMLFormElement>("[data-look-switch]") as HTMLFormElement;

stylesBox.innerHTML = STYLES.map(
  ([name, text]) => `<label class="chip chip-sm"><input type="radio" name="style" value="${name}" />${text}</label>`,
).join("");

// ---- The objects: a few cards with real content, a note with a handle, one with a field and a button, one locked,
// and icons like a desktop's. Placed in px from the area's start, for the room the area has.

interface Thing {
  readonly name: string;
  /** Kept on a phone, where there is room for fewer. */
  readonly phone: boolean;
  readonly html: string;
}

const THINGS: readonly Thing[] = [
  {
    name: "today",
    phone: true,
    html: `<article class="card mv-card" data-move="today" aria-label="Today">
      <div class="card-body">
        <h2 class="card-title">Today</h2>
        <ul class="mv-list">
          <li><span>Design review</span><time>10:30</time></li>
          <li><span>Lunch with Sara</span><time>13:00</time></li>
          <li><span>Call the printer</span><time>16:15</time></li>
        </ul>
      </div>
    </article>`,
  },
  {
    name: "note",
    phone: true,
    html: `<article class="card mv-card mv-note" data-move="note" aria-label="Note">
      <header class="mv-handle" data-move-handle><span data-icon="drag-drop-vertical"></span><span>Note</span></header>
      <div class="card-body"><p>Send the invoice to Arash before Friday, and ask about the second payment.</p></div>
    </article>`,
  },
  {
    name: "reply",
    phone: true,
    html: `<article class="card mv-card mv-reply" data-move="reply" aria-label="Quick reply">
      <div class="card-body">
        <h2 class="card-title">Quick reply</h2>
        <p class="mv-quiet">Mina asked if the photos are ready.</p>
        <form class="mv-send" id="reply-form">
          <input class="input input-sm" name="reply" aria-label="Your reply" placeholder="Write a reply" />
          <button class="btn btn-sm btn-primary" type="submit">Send</button>
        </form>
      </div>
    </article>`,
  },
  {
    name: "status",
    phone: true,
    html: `<article class="card mv-card" data-move="status" data-move-locked aria-label="Server status, locked">
      <div class="card-body">
        <h2 class="card-title mv-locked-title"><span>Server status</span><span data-icon="square-lock-02" aria-label="Locked"></span></h2>
        <p class="mv-line"><span class="status status-online" aria-hidden="true"></span>All systems running</p>
      </div>
    </article>`,
  },
  {
    name: "sales",
    phone: false,
    html: `<dl class="stat mv-stat" data-move="sales" aria-label="Sales">
      <div><dt>Sales this week</dt><dd>$12,480</dd><dd>Up 8% from last week</dd></div>
    </dl>`,
  },
  {
    name: "projects",
    phone: true,
    html: `<div class="tile tile-soft mv-icon" data-move="projects" aria-label="Projects">
      <span class="tile-media" aria-hidden="true"><span data-icon="folder-01"></span></span><span class="tile-label">Projects</span>
    </div>`,
  },
  {
    name: "photos",
    phone: true,
    html: `<div class="tile tile-soft mv-icon" data-move="photos" aria-label="Photos">
      <span class="tile-media" aria-hidden="true"><span data-icon="image-01"></span></span><span class="tile-label">Photos</span>
    </div>`,
  },
  {
    name: "report",
    phone: false,
    html: `<div class="tile tile-soft mv-icon" data-move="report" aria-label="Report.pdf">
      <span class="tile-media" aria-hidden="true"><span data-icon="file-01"></span></span><span class="tile-label">Report.pdf</span>
    </div>`,
  },
];

/** The icons stand in a column at the end of the area, as on a desktop; the cards fill the rest. */
const ICONS = ["projects", "photos", "report"];
/** On a phone the cards come in this order, one under the other. */
const PHONE = ["today", "note", "status", "reply"];

/**
 * Lays the objects out for the room the area has, so they start without overlap at any width: the cards in rows, as
 * many in a row as fit before the column of icons, then the next row under the tallest card of the one before. The area
 * grows when it is too short for them. Sizes are measured, so long words and other fonts can't make two meet.
 */
function render(): void {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const phone = desk.clientWidth < 40 * rem;
  const things = THINGS.filter((t) => !phone || t.phone);
  desk.style.minBlockSize = "";
  desk.innerHTML = things.map((t) => t.html).join("");
  drawHugeicons(desk);
  const style = getComputedStyle(desk);
  const pad = Number.parseFloat(style.paddingTop) || 0;
  const gap = (phone ? 0.75 : 1.5) * rem;
  const inner = desk.clientWidth - pad * 2;
  const element = (name: string): HTMLElement | null => desk.querySelector<HTMLElement>(`[data-move="${name}"]`);
  const place = (el: HTMLElement, x: number, y: number): void => {
    el.style.setProperty("--ab-move-x", `${x / rem}rem`);
    el.style.setProperty("--ab-move-y", `${y / rem}rem`);
  };
  let bottom = 0;
  // The icons: a column at the end.
  const icons = ICONS.map(element).filter((el): el is HTMLElement => el !== null);
  const iconWidth = Math.max(0, ...icons.map((el) => el.offsetWidth));
  let iconY = pad + gap / 2;
  for (const el of icons) {
    place(el, pad + inner - iconWidth - gap / 2, iconY);
    iconY += el.offsetHeight + gap / 2;
  }
  bottom = Math.max(bottom, iconY);
  // The cards: rows, in the room before the icons.
  const room = pad + inner - iconWidth - gap;
  const order = things.filter((t) => !ICONS.includes(t.name)).map((t) => t.name);
  if (phone) order.sort((a, b) => PHONE.indexOf(a) - PHONE.indexOf(b));
  let x = pad + gap / 2;
  let y = pad + gap / 2;
  let row = 0;
  for (const name of order) {
    const el = element(name);
    if (!el) continue;
    if (x > pad + gap / 2 && x + el.offsetWidth > room) {
      x = pad + gap / 2;
      y += row + gap;
      row = 0;
    }
    place(el, x, y);
    x += el.offsetWidth + gap;
    row = Math.max(row, el.offsetHeight);
  }
  bottom = Math.max(bottom, y + row + gap / 2 + pad);
  if (bottom > desk.clientHeight) desk.style.minBlockSize = `${bottom / rem}rem`;
}

// The reply form only says it was sent: a field and a button inside a movable object keep working.
desk.addEventListener("submit", (event) => {
  event.preventDefault();
  const formEl = event.target as HTMLFormElement;
  const button = formEl.querySelector("button");
  const input = formEl.querySelector("input");
  if (button) button.textContent = "Sent";
  if (input) input.value = "";
});

rule.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  desk.dataset["moveOverlap"] = input.value;
});

// The Move pad says when there is nothing to move, instead of doing nothing.
const pad = document.getElementById("move-pad") as HTMLElement;
const padNote = document.getElementById("pad-note") as HTMLElement;
const showNote = (): void => {
  padNote.hidden = desk.querySelector("[data-move-picked]") !== null;
};
pad.addEventListener("beforetoggle", showNote);
pad.addEventListener("click", showNote);

reset.addEventListener("click", () => {
  render();
});

drawHugeicons();
const scope = createScope();
startLook(form);
// The rule the page opens with, also when the browser kept an earlier choice; and the sizes of the cards, once their font
// is there.
desk.dataset["moveOverlap"] = rule.querySelector<HTMLInputElement>("input:checked")?.value ?? "overlap";
await document.fonts.ready;
render();
moveArea.mount(desk);
void autoInit(scope);
