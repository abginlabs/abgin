// The Abgin Move try page: one area of objects to move and resize, the six styles, light or dark, the rule for when
// objects meet, snapping, right-click menus, a Move pad for people who don't drag, and Reset. Everything on it is an
// Abgin component; the area is the engine in ./move, which is tried here before it becomes a package of its own.

import { createScope } from "@abgin/core/lifecycle";
import { startLook } from "@abgin/styles/look";
import { autoInit } from "@abgin/ui/auto";
import { drawHugeicons } from "./hugeicons.ts";
import { align, bringToFront, pickAll, sendToBack, setLocked, spaceEvenly, tidy, type Edge } from "./move/arrange.ts";
import { MENU_EVENT, MENU_OPEN_EVENT, moveMenu, type MenuDetail, type MenuOpenDetail } from "./move/menu.ts";
import { moveArea, moveAreaOf } from "./move/move.ts";
import { moveResize } from "./move/resize.ts";
import { moveSnap } from "./move/snap.ts";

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
const ruleSelect = document.getElementById("rule-select") as HTMLSelectElement;
const snap = document.getElementById("snap") as HTMLFieldSetElement;
const snapSelect = document.getElementById("snap-select") as HTMLSelectElement;
const moveButton = document.getElementById("move-button") as HTMLButtonElement;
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
    html: `<article class="card mv-card mv-note" data-move="note" data-move-resize aria-label="Note">
      <header class="mv-handle" data-move-handle><span data-icon="drag-drop-vertical"></span><span>Note</span></header>
      <div class="card-body"><p>Send the invoice to Arash before Friday, and ask about the second payment.</p></div>
    </article>`,
  },
  {
    name: "reply",
    phone: true,
    html: `<article class="card mv-card mv-reply" data-move="reply" data-move-resize aria-label="Quick reply">
      <div class="card-body">
        <h2 class="card-title">Quick reply</h2>
        <p class="mv-quiet">Mina asked if the photos are ready.</p>
        <form class="mv-send">
          <input class="input input-sm" name="reply" aria-label="Your reply" placeholder="Write a reply" />
          <button class="btn btn-sm btn-primary" type="submit">Send</button>
        </form>
      </div>
    </article>`,
  },
  {
    name: "status",
    phone: true,
    html: `<article class="card mv-card" data-move="status" data-move-locked aria-label="Server status">
      <div class="card-body">
        <h2 class="card-title">Server status</h2>
        <p class="mv-line"><span class="status status-online" aria-hidden="true"></span>All systems running</p>
      </div>
    </article>`,
  },
  {
    name: "sales",
    phone: false,
    html: `<dl class="stat mv-stat" data-move="sales" data-move-resize aria-label="Sales">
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
  showLocks();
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

// ---- The rule and snapping: segmented controls where there is room, selects on a phone, kept in step.

function setRule(value: string): void {
  desk.dataset["moveOverlap"] = value;
  ruleSelect.value = value;
  const radio = rule.querySelector<HTMLInputElement>(`input[value="${value}"]`);
  if (radio) radio.checked = true;
}
function setSnap(value: string): void {
  desk.dataset["moveSnap"] = value;
  snapSelect.value = value;
  const radio = snap.querySelector<HTMLInputElement>(`input[value="${value}"]`);
  if (radio) radio.checked = true;
}
rule.addEventListener("change", (event) => {
  setRule((event.target as HTMLInputElement).value);
});
ruleSelect.addEventListener("change", () => {
  setRule(ruleSelect.value);
});
snap.addEventListener("change", (event) => {
  setSnap((event.target as HTMLInputElement).value);
});
snapSelect.addEventListener("change", () => {
  setSnap(snapSelect.value);
});

// ---- The Move pad says when there is nothing to move or resize, instead of doing nothing.

const pad = document.getElementById("move-pad") as HTMLElement;
const padNote = document.getElementById("pad-note") as HTMLElement;
const showNote = (): void => {
  padNote.hidden = desk.querySelector("[data-move-picked]") !== null;
};
pad.addEventListener("beforetoggle", showNote);
pad.addEventListener("click", showNote);

function openPad(part: "move" | "size"): void {
  if (!pad.matches(":popover-open")) pad.showPopover({ source: moveButton });
  pad.querySelector<HTMLElement>(part === "size" ? "[data-move-size]" : "[data-move-by]")?.focus();
}

// ---- Locked objects show a lock, so the state isn't told by the cursor alone.

function showLocks(): void {
  for (const el of desk.querySelectorAll<HTMLElement>("[data-move]")) {
    const mark = el.querySelector(":scope > .mv-lock");
    const locked = el.hasAttribute("data-move-locked");
    if (locked && !mark) {
      el.insertAdjacentHTML("beforeend", '<span class="mv-lock" data-icon="square-lock-02" aria-hidden="true"></span>');
      drawHugeicons(el);
    } else if (!locked) mark?.remove();
    if (locked) el.setAttribute("aria-description", "Locked");
    else el.removeAttribute("aria-description");
  }
}

// ---- The menus: the page says what is in them, the engine says what was chosen and for which objects.

desk.addEventListener(MENU_OPEN_EVENT, (event) => {
  const { menu, objects } = (event as CustomEvent<MenuOpenDetail>).detail;
  const lock = menu.querySelector<HTMLElement>('[data-move-action="lock"]');
  if (lock) lock.textContent = objects.every((o) => o.hasAttribute("data-move-locked")) ? "Unlock" : "Lock";
  const size = menu.querySelector<HTMLElement>('[data-move-action="size"]');
  const resizable = objects.some((o) => o.hasAttribute("data-move-resize") && !o.hasAttribute("data-move-locked"));
  if (size) size.setAttribute("aria-disabled", String(!resizable));
  const moving = menu.querySelector<HTMLElement>('[data-move-action="move"]');
  if (moving) moving.setAttribute("aria-disabled", String(objects.every((o) => o.hasAttribute("data-move-locked"))));
});

let copies = 0;
function duplicate(el: HTMLElement): void {
  const ctrl = moveAreaOf(desk);
  const base = el.dataset["move"]?.replace(/-copy-\d+$/, "") ?? "";
  const thing = THINGS.find((t) => t.name === base);
  if (!ctrl || !thing) return;
  const name = `${base}-copy-${++copies}`;
  const holder = document.createElement("div");
  holder.innerHTML = thing.html;
  const copy = holder.firstElementChild as HTMLElement;
  copy.dataset["move"] = name;
  copy.setAttribute("aria-label", `${el.getAttribute("aria-label") ?? base} copy`);
  copy.removeAttribute("data-move-locked");
  for (const key of ["--ab-move-width", "--ab-move-height"])
    copy.style.setProperty(key, el.style.getPropertyValue(key));
  copy.toggleAttribute("data-move-sized", el.hasAttribute("data-move-sized"));
  const from = ctrl.itemOf(el);
  copy.style.setProperty("--ab-move-x", `${(from?.x ?? 0) + 24}px`);
  copy.style.setProperty("--ab-move-y", `${(from?.y ?? 0) + 24}px`);
  desk.append(copy);
  drawHugeicons(copy);
  // The area finds the copy when its observer runs; place it under the rule after that.
  setTimeout(() => {
    const item = ctrl.itemOf(copy);
    if (!item) return;
    ctrl.place([{ item, x: item.x, y: item.y }], "menu");
    ctrl.pick([item]);
    ctrl.announce(`${copy.getAttribute("aria-label")} added.`);
  });
}

function remove(objects: readonly HTMLElement[]): void {
  const ctrl = moveAreaOf(desk);
  const names = objects.map((o) => o.getAttribute("aria-label") ?? o.dataset["move"]).join(", ");
  for (const el of objects) el.remove();
  ctrl?.announce(`${names} deleted.`);
}

const EDGES: Record<string, Edge> = {
  "align-left": "left",
  "align-center": "center",
  "align-right": "right",
  "align-top": "top",
  "align-middle": "middle",
  "align-bottom": "bottom",
};

desk.addEventListener(MENU_EVENT, (event) => {
  const { action, objects } = (event as CustomEvent<MenuDetail>).detail;
  const edge = EDGES[action];
  if (edge) {
    align(desk, objects, edge);
    return;
  }
  switch (action) {
    case "front":
      bringToFront(desk, objects);
      break;
    case "back":
      sendToBack(desk, objects);
      break;
    case "lock":
      setLocked(desk, objects, !objects.every((o) => o.hasAttribute("data-move-locked")));
      showLocks();
      break;
    case "space":
      spaceEvenly(desk, objects);
      break;
    case "move":
    case "size":
      openPad(action);
      break;
    case "duplicate":
      if (objects[0]) duplicate(objects[0]);
      break;
    case "delete":
      remove(objects);
      break;
    case "select-all":
      pickAll(desk);
      break;
    case "tidy":
      tidy(desk);
      break;
    case "reset":
      render();
      break;
  }
});

reset.addEventListener("click", () => {
  render();
});

drawHugeicons();
const scope = createScope();
startLook(form);
// The rule and the snapping the page opens with, also when the browser kept an earlier choice; and the sizes of the
// cards, once their font is there.
setRule(rule.querySelector<HTMLInputElement>("input:checked")?.value ?? "overlap");
setSnap(snap.querySelector<HTMLInputElement>("input:checked")?.value ?? "none");
await document.fonts.ready;
render();
moveArea.mount(desk);
moveResize.mount(desk);
moveSnap.mount(desk);
moveMenu.mount(desk);
void autoInit(scope);
