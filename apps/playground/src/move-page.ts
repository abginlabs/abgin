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

/** Places for a wide area and for a phone, in rem from the area's start and top; icons sit in a column at the end. */
const WIDE: Record<string, readonly [number, number]> = {
  today: [1.5, 1.5],
  note: [20, 1.5],
  reply: [36, 1.5],
  status: [1.5, 15],
  sales: [20, 15],
};
/** On a phone the cards stand in one column, in this order, each as tall as its content. */
const PHONE = ["today", "note", "status", "reply"];
const ICONS = ["projects", "photos", "report"];

function render(): void {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const phone = desk.clientWidth < 40 * rem;
  const things = THINGS.filter((t) => !phone || t.phone);
  desk.innerHTML = things.map((t) => t.html).join("");
  drawHugeicons(desk);
  let column = 1;
  for (const thing of phone ? [...things].sort((a, b) => PHONE.indexOf(a.name) - PHONE.indexOf(b.name)) : things) {
    const el = desk.querySelector<HTMLElement>(`[data-move="${thing.name}"]`);
    if (!el) continue;
    const icon = ICONS.indexOf(thing.name);
    let x: number;
    let y: number;
    if (icon >= 0) {
      // A column of icons at the end of the area, as on a desktop.
      x = desk.clientWidth / rem - (phone ? 6.5 : 8);
      y = (phone ? 1 : 1.5) + icon * (phone ? 7.5 : 8.5);
    } else if (phone) {
      x = 1;
      y = column;
      column += el.offsetHeight / rem + 0.75;
    } else {
      [x, y] = WIDE[thing.name] ?? [1, 1];
    }
    el.style.setProperty("--ab-move-x", `${x}rem`);
    el.style.setProperty("--ab-move-y", `${y}rem`);
  }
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

reset.addEventListener("click", () => {
  render();
});

drawHugeicons();
const scope = createScope();
startLook(form);
render();
moveArea.mount(desk);
void autoInit(scope);
