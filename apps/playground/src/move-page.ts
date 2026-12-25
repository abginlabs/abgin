// The Abgin Move try page: a desk of objects to move and resize, folders to drop files into and open, the six styles,
// light or dark, the rule for when objects meet, snapping, right-click menus, a Move pad for people who don't drag, undo
// and redo, and Reset. The layout is kept in the browser. Everything on it is an Abgin component; the desk is the
// engine in ./move, which is tried here before it becomes a package of its own.

import { createScope } from "@abgin/core/lifecycle";
import { startLook } from "@abgin/styles/look";
import { autoInit } from "@abgin/ui/auto";
import { createToaster, type Toast } from "@abgin/ui/toast";
import { drawHugeicons } from "./hugeicons.ts";
import { align, bringToFront, pickAll, sendToBack, setLocked, spaceEvenly, tidy, type Edge } from "./move/arrange.ts";
import {
  DROPPED_EVENT,
  dropInto,
  freePlace,
  moveDrop,
  moveOut,
  OPEN_EVENT,
  outerAreaOf,
  targetLabel,
  targetsFor,
  type DropDetail,
  type OpenDetail,
} from "./move/drop.ts";
import { HISTORY_EVENT, moveHistory, type HistoryDetail } from "./move/history.ts";
import { loadLayout, saveLayout, type SavedLayout } from "./move/layout.ts";
import { CLOSED_EVENT, moveWindows, openWindow, WINDOW_EVENT, type CloseDetail } from "./move/window.ts";
import { MENU_EVENT, MENU_OPEN_EVENT, moveMenu, type MenuDetail, type MenuOpenDetail } from "./move/menu.ts";
import { areaAround, moveArea, moveAreaOf } from "./move/move.ts";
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
const undoButton = document.getElementById("undo") as HTMLButtonElement;
const redoButton = document.getElementById("redo") as HTMLButtonElement;
const reset = document.getElementById("reset") as HTMLButtonElement;
const stylesBox = document.getElementById("styles") as HTMLElement;
const form = document.querySelector<HTMLFormElement>("[data-look-switch]") as HTMLFormElement;
const scope = createScope();
const toaster = createToaster(scope);

stylesBox.innerHTML = STYLES.map(
  ([name, text]) => `<label class="chip chip-sm"><input type="radio" name="style" value="${name}" />${text}</label>`,
).join("");

// ---- The objects: a few cards with real content, a note with a handle, one with a field and a button, one locked,
// two folders, a file and a picture like a desktop's, and two files inside a folder.

interface Thing {
  readonly name: string;
  /** Kept on a phone, where there is room for fewer. */
  readonly phone: boolean;
  readonly html: string;
}

const tile = (name: string, label: string, icon: string, kind: string, more = ""): string =>
  `<div class="tile tile-soft mv-icon" data-move="${name}" data-move-kind="${kind}" aria-label="${label}"${more}>
      <span class="tile-media" aria-hidden="true"><span data-icon="${icon}"></span></span><span class="tile-label">${label}</span>
    </div>`;

const FOLDERS: Readonly<Record<string, { readonly label: string; readonly accepts: string }>> = {
  projects: { label: "Projects", accepts: "file picture" },
  photos: { label: "Photos", accepts: "picture" },
};
const folder = (name: string, label: string, accepts: string): string =>
  tile(name, label, "folder-01", "folder", ` data-move-accepts="${accepts}" data-move-opens`);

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
  { name: "projects", phone: true, html: folder("projects", "Projects", "file picture") },
  { name: "photos", phone: true, html: folder("photos", "Photos", "picture") },
  { name: "report", phone: true, html: tile("report", "Report.pdf", "file-01", "file") },
  { name: "beach", phone: true, html: tile("beach", "Beach.jpg", "image-01", "picture") },
];

/** What starts inside a folder. */
const INSIDE: readonly Thing[] = [
  { name: "budget", phone: true, html: tile("budget", "Budget.xlsx", "file-01", "file") },
  { name: "brief", phone: true, html: tile("brief", "Brief.docx", "file-01", "file") },
];
const START_INSIDE: Readonly<Record<string, readonly string[]>> = { projects: ["budget", "brief"], photos: [] };

/** The icons stand in a column at the end of the area, as on a desktop; the cards fill the rest. */
const ICONS = ["projects", "photos", "report", "beach"];
/** On a phone the cards come in this order, one under the other. */
const PHONE = ["today", "note", "status", "reply"];

/** Every object the page made, by name: on the desk, in a folder, or deleted and kept for an undo. */
const known = new Map<string, HTMLElement>();
/** Copies the page made, so it can make them again after a reload. */
const copies: { name: string; base: string; label: string }[] = [];
/** What a closed folder holds; an open folder holds its objects in its panel's area. */
const inside = new Map<string, HTMLElement[]>();
/** The open windows, by the name of what they show. */
const panels = new Map<string, HTMLElement>();

const templateOf = (name: string): Thing | undefined => [...THINGS, ...INSIDE].find((t) => t.name === name);

function make(name: string): HTMLElement | null {
  const had = known.get(name);
  if (had) return had;
  const copy = copies.find((c) => c.name === name);
  const thing = templateOf(copy?.base ?? name);
  if (!thing) return null;
  const holder = document.createElement("div");
  holder.innerHTML = thing.html;
  const el = holder.firstElementChild as HTMLElement;
  if (copy) {
    el.dataset["move"] = copy.name;
    el.setAttribute("aria-label", copy.label);
    el.removeAttribute("data-move-locked");
    const label = el.querySelector(".tile-label");
    if (label) label.textContent = copy.label;
  }
  drawHugeicons(el);
  known.set(name, el);
  return el;
}

/**
 * Lays the desk out for the room it has, so the objects start without overlap at any width: the cards in rows, as
 * many in a row as fit before the column of icons, then the next row under the tallest card of the one before. The area
 * grows when it is too short for them. Sizes are measured, so long words and other fonts can't make two meet.
 */
function render(): void {
  for (const [name, win] of [...panels]) {
    forget(name, win);
    win.remove();
  }
  known.clear();
  copies.length = 0;
  inside.clear();
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const phone = desk.clientWidth < 40 * rem;
  const things = THINGS.filter((t) => !phone || t.phone);
  desk.style.minBlockSize = "";
  desk.replaceChildren(...things.flatMap((t) => make(t.name) ?? []));
  for (const [name, names] of Object.entries(START_INSIDE))
    inside.set(
      name,
      names.flatMap((n) => make(n) ?? []),
    );
  showLocks();
  const style = getComputedStyle(desk);
  const pad = Number.parseFloat(style.paddingTop) || 0;
  const gap = (phone ? 0.75 : 1.5) * rem;
  const inner = desk.clientWidth - pad * 2;
  const place = (el: HTMLElement, x: number, y: number): void => {
    el.style.setProperty("--ab-move-x", `${x / rem}rem`);
    el.style.setProperty("--ab-move-y", `${y / rem}rem`);
  };
  // The icons: a column at the end.
  const icons = ICONS.flatMap((name) => known.get(name) ?? []).filter((el) => el.parentElement === desk);
  const iconWidth = Math.max(0, ...icons.map((el) => el.offsetWidth));
  let iconY = pad + gap / 2;
  for (const el of icons) {
    place(el, pad + inner - iconWidth - gap / 2, iconY);
    iconY += el.offsetHeight + gap / 2;
  }
  // The cards: rows, in the room before the icons.
  const room = pad + inner - iconWidth - gap;
  const order = things.filter((t) => !ICONS.includes(t.name)).map((t) => t.name);
  if (phone) order.sort((a, b) => PHONE.indexOf(a) - PHONE.indexOf(b));
  let x = pad + gap / 2;
  let y = pad + gap / 2;
  let row = 0;
  for (const name of order) {
    const el = known.get(name);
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
  // The dock of the windows lies over the bottom of the desk and moves nothing: the start leaves it a band of its own,
  // so nothing starts under it.
  const sample = document.createElement("div");
  sample.className = "toolbar move-dock";
  sample.style.visibility = "hidden";
  sample.innerHTML = `<button type="button" class="btn btn-ghost btn-sm">Window</button>`;
  desk.append(sample);
  const dockSpace = sample.offsetHeight + (Number.parseFloat(getComputedStyle(sample).bottom) || 0) + gap / 2;
  sample.remove();
  const bottom = Math.max(iconY, y + row + gap / 2) + Math.max(pad, dockSpace);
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

// ---- The rule and snapping: segmented controls where there is room, selects on a phone, kept in step, and the same in
// every area on the page.

const allAreas = (): HTMLElement[] => [desk, ...desk.querySelectorAll<HTMLElement>(".move-area")];

function setRule(value: string): void {
  for (const area of allAreas()) area.dataset["moveOverlap"] = value;
  ruleSelect.value = value;
  const radio = rule.querySelector<HTMLInputElement>(`input[value="${value}"]`);
  if (radio) radio.checked = true;
}
function setSnap(value: string): void {
  for (const area of allAreas()) area.dataset["moveSnap"] = value;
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
  padNote.hidden = desk.querySelector(":scope > [data-move-picked]") !== null;
};
pad.addEventListener("beforetoggle", showNote);
pad.addEventListener("click", showNote);

function openPad(part: "move" | "size"): void {
  if (!pad.matches(":popover-open")) pad.showPopover({ source: moveButton });
  pad.querySelector<HTMLElement>(part === "size" ? "[data-move-size]" : "[data-move-by]")?.focus();
}

// ---- Locked objects show a lock, so the state isn't told by the cursor alone.

function showLocks(): void {
  for (const el of known.values()) {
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

// ---- History: the engine keeps moves, sizes, layers, locks and moves between areas; the page adds what only it does.

const history = moveHistory(desk, scope);
let lastToast: Toast | null = null;

/** A short toast with Undo, for the step just kept. */
function toastFor(message: string): void {
  // The engine keeps its own steps once the change is done: wait for it.
  setTimeout(() => {
    const step = history.top();
    lastToast?.close();
    lastToast = toaster.show({
      message,
      duration: 5000,
      action: {
        label: "Undo",
        onClick: () => {
          if (step && history.top() === step) history.undo();
        },
      },
    });
  });
}

desk.addEventListener(HISTORY_EVENT, (event) => {
  const { canUndo, canRedo, kind } = (event as CustomEvent<HistoryDetail>).detail;
  undoButton.disabled = !canUndo;
  redoButton.disabled = !canRedo;
  if (kind !== "add") lastToast?.close();
  if (kind !== "clear") fresh = false;
  showLocks();
  keep();
});
undoButton.addEventListener("click", () => history.undo());
redoButton.addEventListener("click", () => history.redo());

/** Where an object was, in its area, to put it back on an undo. */
interface Spot {
  readonly el: HTMLElement;
  readonly area: HTMLElement;
  readonly x: number;
  readonly y: number;
}

/** Puts an object back in an area, near where it was, under the area's rule; an area that is gone means the desk. */
function putAt(spot: Spot): void {
  const area = spot.area.isConnected ? spot.area : desk;
  const ctrl = moveAreaOf(area);
  if (!ctrl) return;
  const { bounds } = ctrl.measure();
  const x = bounds.x0 + spot.x;
  const y = bounds.y0 + spot.y;
  const item = ctrl.take(spot.el, x, y);
  if (item) ctrl.place([{ item, x, y }], "menu");
}

function spotOf(el: HTMLElement): Spot | null {
  const area = areaAround(el.parentElement);
  const ctrl = moveAreaOf(area);
  const item = ctrl?.itemOf(el);
  if (!area || !ctrl || !item) return null;
  const { bounds } = ctrl.room();
  const rest = ctrl.restOf(item);
  return { el, area, x: rest.x - bounds.x0, y: rest.y - bounds.y0 };
}

// ---- Folders: what is in them, and in their window's area when one is open.

const areaOfFolder = (name: string): HTMLElement | null =>
  panels.get(name)?.querySelector<HTMLElement>(".move-area") ?? null;

/** Puts objects into a folder: into its panel, each to a free place, when it is open; among what it holds when not. */
function addToFolder(name: string, els: readonly HTMLElement[]): void {
  const area = areaOfFolder(name);
  const ctrl = moveAreaOf(area);
  const taken: { x: number; y: number; w: number; h: number }[] = [];
  for (const el of els) {
    for (const a of el.getAnimations()) a.cancel();
    el.removeAttribute("data-move-picked");
    if (area && ctrl) {
      const w = el.isConnected ? el.offsetWidth : 0;
      const h = el.isConnected ? el.offsetHeight : 0;
      if (!el.isConnected) {
        // Measured where it goes, so it gets a free place of its own size.
        el.style.visibility = "hidden";
        area.append(el);
      }
      const size = [w || el.offsetWidth, h || el.offsetHeight] as const;
      const [x, y] = freePlace(ctrl, size[0], size[1], taken);
      el.style.visibility = "";
      taken.push({ x, y, w: size[0], h: size[1] });
      ctrl.take(el, x, y);
    } else {
      el.remove();
      const list = inside.get(name) ?? [];
      if (!list.includes(el)) list.push(el);
      inside.set(name, list);
    }
  }
}

function takeFromFolder(name: string, els: readonly HTMLElement[]): void {
  inside.set(
    name,
    (inside.get(name) ?? []).filter((el) => !els.includes(el)),
  );
}

// ---- Windows: an open folder, with its objects in an area of their own, and a file or a picture to look at.

/** Words and a table for a file, and a scene for a picture: enough to look real, nothing to edit. */
const VIEWS: Readonly<Record<string, string>> = {
  report: `<article class="mv-doc">
      <h3>Quarterly report</h3>
      <p class="mv-quiet">October to December</p>
      <p>Sales grew by 8% over the quarter, most of it from the two new shops. Returns stayed under 2%.</p>
      <table class="table table-sm">
        <thead><tr><th scope="col">Month</th><th scope="col">Sales</th></tr></thead>
        <tbody><tr><td>October</td><td>$38,200</td></tr><tr><td>November</td><td>$41,900</td></tr>
        <tr><td>December</td><td>$47,600</td></tr></tbody>
      </table>
    </article>`,
  budget: `<article class="mv-doc">
      <table class="table table-sm">
        <thead><tr><th scope="col">Item</th><th scope="col">Planned</th><th scope="col">Spent</th></tr></thead>
        <tbody><tr><td>Printing</td><td>$2,400</td><td>$2,150</td></tr><tr><td>Photos</td><td>$1,800</td><td>$1,920</td></tr>
        <tr><td>Travel</td><td>$900</td><td>$640</td></tr></tbody>
      </table>
    </article>`,
  brief: `<article class="mv-doc">
      <h3>Spring catalog</h3>
      <p>Twelve pages, the new chairs first. Photos by Mina, words by Arash, proofs to the printer by March 3.</p>
      <p class="mv-quiet">Ask about the paper before ordering.</p>
    </article>`,
  beach: `<figure class="mv-photo">
      <div class="mv-scene" role="img" aria-label="A beach at low tide: wet sand in front, a calm sea, a pale sky"></div>
      <figcaption class="mv-quiet">Taken in Kish, 4 May</figcaption>
    </figure>`,
};

/** The window of what a name shows: a folder, or a file or a picture, a copy too. */
const baseOf = (name: string): string => name.replace(/-copy-\d+$/, "");
const canOpen = (name: string): boolean => Boolean(FOLDERS[name] ?? VIEWS[baseOf(name)]);

function windowFor(name: string, label: string, icon: string, body: string): HTMLElement {
  const holder = document.createElement("div");
  holder.innerHTML = `<section class="card move-window mv-window" data-move="${name}-window" data-move-window data-move-resize
      data-move-menu="menu-window" aria-label="${label}">
    <header class="move-window-bar" data-move-handle>
      <span class="move-window-icon" data-icon="${icon}" aria-hidden="true"></span><h2 class="move-window-title">${label}</h2>
    </header>
    <div class="move-window-body">${body}</div>
  </section>`;
  const win = holder.firstElementChild as HTMLElement;
  drawHugeicons(win);
  return win;
}

/** Opens a window, or shows it again when it is open: a folder's, or a file's or a picture's. */
function openThing(name: string): void {
  fresh = false;
  const open = panels.get(name);
  const from = known.get(name) ?? null;
  if (open) {
    openWindow(desk, open, undefined, from);
    return;
  }
  const f = FOLDERS[name];
  const view = VIEWS[baseOf(name)];
  const label = f?.label ?? from?.getAttribute("aria-label") ?? name;
  let win: HTMLElement;
  if (f) {
    win = windowFor(
      name,
      label,
      "folder-01",
      `<div class="move-area mv-folder-area" id="area-${name}" role="region" aria-label="${f.label}"
        data-move-accepts="${f.accepts}" data-move-menu-object="menu-object" data-move-menu-group="menu-group"></div>`,
    );
    win.classList.add("mv-folder-window");
  } else if (view) {
    const picture = from?.dataset["moveKind"] === "picture";
    win = windowFor(name, label, picture ? "image-01" : "file-01", view);
  } else return;
  panels.set(name, win);
  openWindow(desk, win, undefined, from);
  drawHugeicons(desk);
  const area = areaOfFolder(name);
  if (f && area) {
    area.dataset["moveOverlap"] = desk.dataset["moveOverlap"] ?? "overlap";
    area.dataset["moveSnap"] = desk.dataset["moveSnap"] ?? "none";
    for (const behavior of [moveArea, moveResize, moveSnap, moveMenu, moveDrop]) behavior.mount(area);
    // What the folder holds: where each stood last, or to a free place when it never was here.
    const contents = inside.get(name) ?? [];
    inside.set(name, []);
    for (const el of contents) if (el.style.getPropertyValue("--ab-move-x")) area.append(el);
    addToFolder(
      name,
      contents.filter((el) => !el.isConnected),
    );
  }
  setTimeout(() => {
    history.rebase();
    keep();
  });
}

/** What a closed folder's window held goes back into the folder, and its area stops. */
function forget(name: string, win: HTMLElement): void {
  panels.delete(name);
  const area = win.querySelector<HTMLElement>(".move-area");
  if (!area || !FOLDERS[name]) return;
  const contents = [...area.children].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute("data-move"),
  );
  for (const behavior of [moveDrop, moveMenu, moveSnap, moveResize, moveArea]) behavior.unmount(area);
  for (const el of contents) {
    el.removeAttribute("data-move-picked");
    el.remove();
  }
  inside.set(name, contents);
}

const nameOfWindow = (win: HTMLElement): string => (win.dataset["move"] ?? "").replace(/-window$/, "");

// The window part asks before a window closes and says when it is gone: then the page puts things away.
desk.addEventListener(CLOSED_EVENT, (event) => {
  const win = (event as CustomEvent<CloseDetail>).detail.window;
  forget(nameOfWindow(win), win);
  fresh = false;
  history.rebase();
  keep();
});
desk.addEventListener(WINDOW_EVENT, () => {
  keep();
});

desk.addEventListener("dblclick", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("[data-move-window] > .move-window-bar")) return;
  const el = target?.closest<HTMLElement>("[data-move]");
  const name = el?.dataset["move"];
  if (name && !el.hasAttribute("data-move-window") && canOpen(name)) openThing(name);
});
desk.addEventListener("keydown", (event) => {
  const el = event.target instanceof HTMLElement ? event.target : null;
  const name = el?.dataset["move"];
  if (event.key !== "Enter" || !name || el.hasAttribute("data-move-window") || !canOpen(name)) return;
  event.preventDefault();
  openThing(name);
});
// A drag that rests on a folder opens it, and goes on into it.
desk.addEventListener(OPEN_EVENT, (event) => {
  const name = (event as CustomEvent<OpenDetail>).detail.target.dataset["move"];
  if (name && FOLDERS[name]) openThing(name);
});

// ---- Drops: into a folder, the page moves the elements; between areas the engine did, and the page only copies.

function copyOf(el: HTMLElement): HTMLElement | null {
  const base = (el.dataset["move"] ?? "").replace(/-copy-\d+$/, "");
  const label = `${(el.getAttribute("aria-label") ?? base).replace(/ copy$/, "")} copy`;
  const name = `${base}-copy-${copies.length + 1}`;
  copies.push({ name, base, label });
  const copy = make(name);
  if (!copy) return null;
  for (const key of ["--ab-move-width", "--ab-move-height"])
    copy.style.setProperty(key, el.style.getPropertyValue(key));
  copy.toggleAttribute("data-move-sized", el.hasAttribute("data-move-sized"));
  return copy;
}

function said(detail: DropDetail): string {
  const names = detail.objects.map((o) => o.getAttribute("aria-label") ?? "").join(", ");
  const done = detail.mode === "copy" ? "copied" : "moved";
  if (detail.into === "area" && detail.target.contains(detail.from))
    return `${names} ${done} out of ${targetLabel(detail.from)}.`;
  return `${names} ${done} into ${targetLabel(detail.target)}.`;
}

/** Which folder holds an element now, closed or open. */
function folderOfEl(el: HTMLElement): string | null {
  for (const [name, list] of inside) if (list.includes(el)) return name;
  for (const name of panels.keys()) if (areaOfFolder(name)?.contains(el)) return name;
  return null;
}

document.addEventListener(DROPPED_EVENT, (event) => {
  const detail = (event as CustomEvent<DropDetail>).detail;
  const name = detail.target.dataset["move"] ?? "";
  const f = FOLDERS[name];
  if (detail.into === "object" && f) {
    if (detail.mode === "move") {
      const spots: Spot[] = detail.objects.map((el) => {
        const home = detail.home.find((h) => h.el === el);
        return { el, area: detail.from, x: home?.x ?? 0, y: home?.y ?? 0 };
      });
      const apply = (): void => {
        addToFolder(name, detail.objects);
      };
      apply();
      history.add({
        label: `Move into ${f.label}`,
        undo: () => {
          takeFromFolder(name, detail.objects);
          for (const spot of spots) putAt(spot);
        },
        redo: () => {
          for (const el of detail.objects) {
            const was = folderOfEl(el);
            if (was) takeFromFolder(was, [el]);
          }
          apply();
        },
      });
    } else {
      const made = detail.objects.flatMap((el) => copyOf(el) ?? []);
      addToFolder(name, made);
      history.add({
        label: `Copy into ${f.label}`,
        undo: () => {
          takeFromFolder(name, made);
          for (const el of made) el.remove();
        },
        redo: () => {
          addToFolder(name, made);
        },
      });
    }
    // The toast tells it, so the area says nothing.
    event.preventDefault();
    toastFor(said(detail));
    return;
  }
  if (detail.into === "area") {
    if (detail.mode === "copy") {
      const made: Spot[] = detail.places.flatMap((p) => {
        const copy = copyOf(p.el);
        return copy ? [{ el: copy, area: detail.target, x: p.x, y: p.y }] : [];
      });
      // Copies land where the objects were let go; the objects themselves go back.
      for (const spot of made) putAt(spot);
      history.add({
        label: "Copy",
        undo: () => {
          for (const spot of made) spot.el.remove();
        },
        redo: () => {
          for (const spot of made) putAt(spot);
        },
      });
    }
    // The toast tells it, so the area says nothing.
    event.preventDefault();
    toastFor(said(detail));
  }
});

// ---- The menus: the page says what is in them, the engine says what was chosen and for which objects.

/** The targets the open menu offers, by their place in its list. */
let menuTargets: HTMLElement[] = [];
/** Which "Move to" was chosen: the click comes before the menu's event. */
let chosenTarget = -1;

function fillMoveTo(menu: HTMLElement, objects: readonly HTMLElement[]): void {
  for (const old of menu.querySelectorAll("[data-move-to-item]")) old.remove();
  const anchor = menu.querySelector('[data-move-action="move"]')?.closest("li");
  if (!anchor) return;
  const outer = outerAreaOf(objects);
  const own = areaAround(objects[0]?.parentElement ?? null);
  // The folder these objects are in already is no place to move them to.
  const seen = new Set<string>(own && own !== desk ? [targetLabel(own)] : []);
  // An open folder's area comes before the folder itself; the area around these objects is Move out.
  menuTargets = targetsFor(objects)
    .filter((t) => t !== outer)
    .sort((a, b) => Number(moveAreaOf(b) !== null) - Number(moveAreaOf(a) !== null))
    .filter((t) => {
      const label = targetLabel(t);
      if (seen.has(label)) return false;
      seen.add(label);
      return true;
    });
  const item = (action: string, text: string, index = -1): HTMLElement => {
    const li = document.createElement("li");
    li.setAttribute("role", "none");
    li.dataset["moveToItem"] = "";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "menu-item";
    button.setAttribute("role", "menuitem");
    button.dataset["moveAction"] = action;
    if (index >= 0) button.dataset["moveTo"] = String(index);
    button.textContent = text;
    li.append(button);
    return li;
  };
  const items = menuTargets.map((t, index) => item("move-to", `Move to ${targetLabel(t)}`, index));
  const from = areaAround(objects[0]?.parentElement ?? null);
  if (outer && from && from !== desk) items.push(item("move-out", `Move out of ${targetLabel(from)}`));
  if (!items.length) return;
  const line = document.createElement("li");
  line.setAttribute("role", "separator");
  line.dataset["moveToItem"] = "";
  anchor.before(...items, line);
}

desk.addEventListener(MENU_OPEN_EVENT, (event) => {
  const { menu, objects, kind } = (event as CustomEvent<MenuOpenDetail>).detail;
  const lock = menu.querySelector<HTMLElement>('[data-move-action="lock"]');
  if (lock) lock.textContent = objects.every((o) => o.hasAttribute("data-move-locked")) ? "Unlock" : "Lock";
  // The Move pad works on the desk.
  const onDesk = areaAround(objects[0]?.parentElement ?? null) === desk;
  const size = menu.querySelector<HTMLElement>('[data-move-action="size"]');
  const resizable = objects.some((o) => o.hasAttribute("data-move-resize") && !o.hasAttribute("data-move-locked"));
  if (size) size.setAttribute("aria-disabled", String(!resizable || !onDesk));
  const moving = menu.querySelector<HTMLElement>('[data-move-action="move"]');
  const locked = objects.every((o) => o.hasAttribute("data-move-locked"));
  if (moving) moving.setAttribute("aria-disabled", String(locked || !onDesk));
  if (kind === "object" && menu.id !== "menu-window") fillMoveTo(menu, objects);
  const max = menu.querySelector<HTMLElement>('[data-move-action="window-max"]');
  if (max) max.textContent = objects[0]?.getAttribute("data-move-zone") === "max" ? "Restore" : "Maximize";
});

function duplicate(el: HTMLElement): void {
  const area = areaAround(el.parentElement);
  const ctrl = moveAreaOf(area);
  const from = ctrl?.itemOf(el);
  const copy = copyOf(el);
  if (!area || !ctrl || !from || !copy) return;
  const { bounds } = ctrl.room();
  const spot: Spot = { el: copy, area, x: from.x + 24 - bounds.x0, y: from.y + 24 - bounds.y0 };
  putAt(spot);
  const item = ctrl.itemOf(copy);
  if (item) ctrl.pick([item]);
  ctrl.announce(`${copy.getAttribute("aria-label")} added.`);
  history.add({
    label: "Duplicate",
    undo: () => {
      copy.remove();
    },
    redo: () => {
      putAt(spot);
    },
  });
}

function remove(objects: readonly HTMLElement[]): void {
  const spots = objects.flatMap((el) => spotOf(el) ?? []);
  const names = objects.map((o) => o.getAttribute("aria-label") ?? o.dataset["move"]).join(", ");
  for (const el of objects) el.remove();
  history.add({
    label: "Delete",
    undo: () => {
      for (const spot of spots) putAt(spot);
    },
    redo: () => {
      for (const spot of spots) spot.el.remove();
    },
  });
  toastFor(`${names} deleted.`);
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
  const { action, objects, from } = (event as CustomEvent<MenuDetail>).detail;
  const area = event.target as HTMLElement;
  const edge = EDGES[action];
  if (edge) {
    align(area, objects, edge);
    return;
  }
  switch (action) {
    case "front":
      bringToFront(area, objects);
      break;
    case "back":
      sendToBack(area, objects);
      break;
    case "lock":
      setLocked(area, objects, !objects.every((o) => o.hasAttribute("data-move-locked")));
      showLocks();
      break;
    case "space":
      spaceEvenly(area, objects);
      break;
    case "move":
    case "size":
      openPad(action);
      break;
    case "move-to": {
      // The focus follows: onto the folder they went into, or onto them in the area they went to.
      const target = menuTargets[chosenTarget];
      if (!target || !dropInto(objects, target)) from.focus();
      else if (moveAreaOf(target)) objects[0]?.focus();
      else target.focus();
      break;
    }
    case "move-out":
      if (moveOut(objects)) objects[0]?.focus();
      else from.focus();
      break;
    case "duplicate":
      if (objects[0]) duplicate(objects[0]);
      break;
    case "delete":
      remove(objects);
      break;
    case "select-all":
      pickAll(area);
      break;
    case "tidy":
      tidy(area);
      break;
    case "reset":
      startOver();
      break;
  }
});
document.addEventListener(
  "click",
  (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-move-to]") : null;
    if (button) chosenTarget = Number(button.dataset["moveTo"] ?? -1);
  },
  true,
);

// ---- Kept in the browser: the layout, what the folders hold, which are open, what was copied or deleted.

const KEY = "abgin-move-desk";

interface Kept {
  readonly layout: SavedLayout;
  readonly folders: Readonly<Record<string, readonly string[]>>;
  readonly open: readonly string[];
  readonly gone: readonly string[];
  readonly copies: readonly { name: string; base: string; label: string }[];
}

let restoring = false;
/** After Reset nothing is kept until something changes. */
let fresh = false;
function keep(): void {
  if (restoring || fresh) return;
  const folders: Record<string, string[]> = {};
  for (const name of Object.keys(FOLDERS)) {
    const area = areaOfFolder(name);
    const els = area ? [...area.querySelectorAll<HTMLElement>(":scope > [data-move]")] : (inside.get(name) ?? []);
    folders[name] = els.map((el) => el.dataset["move"] ?? "");
  }
  const held = new Set(Object.values(folders).flat());
  const gone = [...known.entries()].filter(([name, el]) => !el.isConnected && !held.has(name)).map(([name]) => name);
  const kept: Kept = { layout: saveLayout(desk), folders, open: [...panels.keys()], gone, copies: [...copies] };
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // A browser that keeps nothing still has the page.
  }
}

function restore(): void {
  let kept: Kept | null;
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
  } catch {
    kept = null;
  }
  if (!kept?.layout) {
    history.clear();
    return;
  }
  restoring = true;
  copies.push(...kept.copies);
  for (const name of kept.gone) known.get(name)?.remove();
  for (const [name, names] of Object.entries(kept.folders)) {
    const els = names.flatMap((n) => make(n) ?? []);
    for (const el of els) el.remove();
    inside.set(name, els);
  }
  // Copies and others that were on the desk come back to it; the layout puts them in their places.
  const held = new Set(Object.values(kept.folders).flat());
  for (const area of kept.layout.areas) {
    if (area.id !== desk.id) continue;
    for (const object of area.objects) {
      if (held.has(object.name) || kept.gone.includes(object.name) || object.name.endsWith("-panel")) continue;
      const el = make(object.name);
      if (el && !el.isConnected) desk.append(el);
    }
  }
  showLocks();
  for (const name of kept.open) openThing(name);
  const layout = kept.layout;
  // The areas adopt new objects when their observers run; load after that.
  setTimeout(() => {
    loadLayout(desk, layout);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    restoring = false;
    history.clear();
  });
}

function startOver(): void {
  fresh = true;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing kept.
  }
  render();
  setTimeout(() => {
    history.clear();
  });
}

reset.addEventListener("click", startOver);

drawHugeicons();
startLook(form);
// The rule and the snapping the page opens with, also when the browser kept an earlier choice; and the sizes of the
// cards, once their font is there.
setRule(rule.querySelector<HTMLInputElement>("input:checked")?.value ?? "overlap");
setSnap(snap.querySelector<HTMLInputElement>("input:checked")?.value ?? "none");
await document.fonts.ready;
render();
for (const behavior of [moveArea, moveResize, moveSnap, moveMenu, moveDrop, moveWindows]) behavior.mount(desk);
restore();
void autoInit(scope);
