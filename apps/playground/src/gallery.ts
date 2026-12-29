/// <reference types="vite/client" />
// The gallery: every component once, in one design language, in light and dark side by side. Each card has a bar of
// its own to try the component's colors, sizes, variants, field looks, shapes, options and states (gallery-card.ts), so
// the page stays light and every look is a click away.
// The page itself is made of Abgin (a navbar, segmented controls, toggles, cards) and takes the style being looked at,
// so in Neumorphism the whole page is soft plastic and in Glass it is glass. Every choice lives in the address
// (?design=neumorphism&theme=dark&shape=round&density=compact&dir=rtl&field=outline&picture=on&light=on), and changes in
// place:
// switching never reloads the page or loses your place. Development only.

import { DENSITIES, SHAPES } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { startLook } from "@abgin/styles/look";
import { autoInit } from "@abgin/ui/auto";
import { countdown } from "@abgin/ui/countdown";
import { mountClipboard } from "@abgin/ui/clipboard";
import { drawIcons } from "../../../examples/documentation/src/catalog/icons.ts";
import { drawHugeicons } from "./hugeicons.ts";
import { enableTilt, type LightFollow, type LightState } from "@abgin/styles/light";
import {
  applyLook,
  answerOptions,
  components,
  kindAbout,
  DESIGNS,
  JELLY_MODES,
  loadEngine,
  lookFrom,
  markup,
  needsFrame,
  searchOf,
  specimenCss,
  specimenOf,
  THEMES,
  title,
  uniquify,
  type Component,
  type DesignName,
  type Look,
  type PackEngine,
  type ThemeName,
  FIELD_LOOKS,
  fieldLookDial,
  colorsDial,
  schemeOf,
  loadThemes,
} from "./gallery-shared.ts";
import { focalAsked, watchFocal } from "./focal.ts";
import {
  barOf,
  choiceOf,
  paramsOf,
  readControl,
  settingsFrom,
  tidy,
  takeFieldLook,
  type CardSettings,
} from "./gallery-card.ts";

const CATEGORIES: readonly (readonly [string, string])[] = [
  ["actions", "Actions"],
  ["forms", "Forms"],
  ["navigation", "Navigation"],
  ["overlays", "Overlays"],
  ["feedback", "Feedback"],
  ["data", "Content"],
  ["layout", "Layout"],
];

const look = lookFrom(location.search);
const focal = focalAsked();
const root = document.documentElement;
const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};
const top = find("bar");
const gallery = find("gallery");
const sections = find("sections");
const byName = new Map(components.map((c) => [c.name, c]));
const categoryName = (category: string): string => CATEGORIES.find(([key]) => key === category)?.[1] ?? category;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// ---- What each component is: the first sentence of its page in docs/components ----

const DOCS = import.meta.glob<string>("../../../docs/components/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

function summaryOf(c: Component): string {
  const own = kindAbout(c.name);
  if (own) return own;
  const text = DOCS[`../../../docs/components/${c.name}.md`] ?? "";
  const paragraph = text.split(/\r?\n\s*\r?\n/).find((part) => part.trim() && !part.trimStart().startsWith("#")) ?? "";
  const plain = paragraph
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return /^.+?[.!?](?=\s|$)/.exec(plain)?.[0] ?? plain;
}

// ---- The address ----

/** The page's own theme: the one shown, or the system's when light and dark are side by side. */
const pageTheme = (): ThemeName | "auto" => (look.theme === "both" ? "auto" : look.theme);

/** What is shown: the words searched for, one category, or one component alone. */
const asked = new URLSearchParams(location.search);
const shown = {
  q: asked.get("q") ?? "",
  category: CATEGORIES.some(([key]) => key === asked.get("category")) ? (asked.get("category") ?? "") : "",
  only: byName.has(asked.get("only") ?? "") ? (asked.get("only") ?? "") : "",
};

function address(): string {
  const params = new URLSearchParams(searchOf(look));
  for (const [key, value] of Object.entries(shown)) if (value) params.set(key, value);
  if (focal) params.set("focal", "1");
  const search = params.toString();
  return `./gallery.html${search ? `?${search}` : ""}${location.hash}`;
}
const remember = (): void => {
  history.replaceState(null, "", address());
};

// ---- The controls: Abgin's own, in the bar ----

type Options = readonly (readonly [value: string, label: string])[];
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

function segmented(name: string, options: Options, current: string, label?: string, hidden = false): string {
  const id = `dial-${name}`;
  const items = options
    .map(
      ([value, text]) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === current ? " checked" : ""} />${text}</label>`,
    )
    .join("");
  const set = `<fieldset class="segmented segmented-sm" ${label ? `aria-labelledby="${id}"` : `aria-label="Style"`}>${items}</fieldset>`;
  return label
    ? `<div class="g-dial"${hidden ? " hidden" : ""}><span class="field-label" id="${id}">${label}</span>${set}</div>`
    : set;
}

const toggle = (name: string, label: string, on: boolean, extra = ""): string =>
  `<label class="field-inline g-dial"${extra}><input class="toggle toggle-sm" type="checkbox" role="switch" switch name="${name}"${on ? " checked" : ""} /><span class="field-label">${label}</span></label>`;

function controls(): void {
  find("styles").innerHTML =
    `<span class="field-label" id="style-label" hidden>Style</span>` + segmented("design", DESIGNS, look.design);
  find("dials").innerHTML = [
    segmented(
      "theme",
      [...THEMES.map((t) => [t, capital(t)] as const), ["both", "Both"] as const],
      look.theme,
      "Theme",
    ),
    `<div class="g-dial">${colorsDial(look.colors, "shown")}</div>`,
    segmented(
      "shape",
      SHAPES.map((s) => [s, capital(s)] as const),
      look.shape,
      "Shape",
    ),
    segmented(
      "density",
      DENSITIES.map((d) => [d, capital(d)] as const),
      look.density,
      "Density",
    ),
    segmented(
      "dir",
      [
        ["ltr", "Left to right"],
        ["rtl", "Right to left"],
      ],
      look.dir,
      "Direction",
    ),
    segmented(
      "jelly",
      JELLY_MODES.map((m) => [m, capital(m)] as const),
      look.jelly,
      "Jelly",
      look.design !== "jelly",
    ),
    `<div class="g-dial">${fieldLookDial(look.field, "shown")}</div>`,
    toggle("picture", "Picture", look.picture),
    toggle("light", "Moving light", look.light, " hidden"),
    `<button type="button" class="btn btn-sm g-dial" id="tilt" hidden>Tilt light</button>`,
  ].join("");
  const chip = (value: string, label: string): string =>
    `<label class="chip chip-sm"><input type="radio" name="category" value="${value}"${value === shown.category ? " checked" : ""} /><span>${label}</span> <span class="badge badge-sm" data-count="${value}"></span></label>`;
  find("filters").innerHTML =
    `<fieldset class="chip-group g-categories"><legend class="visually-hidden">Category</legend>${chip("", "All")}${CATEGORIES.map(([key, label]) => chip(key, label)).join("")}</fieldset>` +
    `<span class="chip chip-sm chip-soft chip-primary" id="only" hidden><span id="only-name"></span><button type="button" class="chip-remove" aria-label="Show every component"></button></span>`;
  const words = find("find").querySelector("input");
  if (words) words.value = shown.q;
}

function named(name: string): string {
  return DESIGNS.find(([value]) => value === name)?.[1] ?? name;
}

function showDesign(): void {
  const label = named(look.design);
  document.title = `${label} · Gallery · Abgin playground`;
  find("design-name").textContent = label;
}

// ---- Each card's own settings, over the page's dials ----

const cards = new Map<string, CardSettings>();
/** ?open=on shows every menu, popover and dialog open in its card, for a check of what they hold. */
const allOpen: CardSettings = asked.get("open") === "on" ? { open: true } : {};
const settingsOf = (name: string): CardSettings => cards.get(name) ?? allOpen;

/** The address of a card: its name, and its settings after it (#button?color=error&size=lg). */
function cardHash(name: string): string {
  const params = paramsOf(settingsOf(name));
  return `#${name}${params ? `?${params}` : ""}`;
}

// A link may open a card with its settings.
const [hashName = "", hashQuery = ""] = location.hash.slice(1).split("?");
const linked = byName.get(hashName);
if (linked) cards.set(linked.name, settingsFrom(linked, new URLSearchParams(hashQuery)));

let count = 0;

/** The address of a frame: its component and choice, in the gallery's look and the frame's theme. */
function frameAddress(frame: HTMLIFrameElement): string {
  const theme = frame.dataset["theme"] === "dark" ? "dark" : "light";
  const extra = JSON.parse(frame.dataset["extra"] ?? "{}") as Record<string, string>;
  return `./gallery-frame.html${searchOf({ ...look, theme }, focal ? { ...extra, focal: "1" } : extra)}`;
}

function cell(c: Component, theme: ThemeName): HTMLElement {
  const choice = choiceOf(c, settingsOf(c.name));
  const s = specimenOf(c);
  const figure = document.createElement("figure");
  figure.className = "g-cell";
  if (needsFrame(s)) {
    figure.classList.add("g-cell-frame");
    const frame = document.createElement("iframe");
    frame.title = `${title(c.name)}, ${theme}`;
    frame.loading = "lazy";
    frame.width = String(s.phone ? 390 : 720);
    if (!s.phone) frame.style.inlineSize = "100%";
    frame.height = String(s.height ?? (s.phone ? 720 : 420));
    frame.dataset["theme"] = theme;
    frame.dataset["extra"] = JSON.stringify({
      component: c.name,
      ...(choice.state ? { state: choice.state } : {}),
      ...(choice.open ? { open: "" } : {}),
    });
    frame.src = frameAddress(frame);
    figure.append(frame);
  } else {
    const box = document.createElement("div");
    box.className = `g-specimen g-${s.layout ?? "center"}`;
    const fragment = markup(c, choice);
    uniquify(fragment, `g${String(count++)}`);
    // A panel shown open in place doesn't take the focus as the page loads: the browser would scroll to it.
    if (choice.open)
      for (const control of fragment.querySelectorAll("[autofocus]")) control.removeAttribute("autofocus");
    // Ctrl+K is the gallery's own: the palettes on show open from their buttons only.
    for (const palette of fragment.querySelectorAll("dialog.command")) palette.setAttribute("data-shortcut", "none");
    box.append(fragment);
    figure.append(box);
  }
  return figure;
}

/** Puts a theme column in the page's look, then in the card's own field look, if it has one. */
function styleColumn(column: HTMLElement): void {
  applyLook(column, look, schemeOf(column));
  const own = settingsOf(column.closest(".g-component")?.id ?? "").field;
  if (own) for (const each of FIELD_LOOKS) column.classList.toggle(`field-${each}`, each === own);
}

/** A card whose specimen is wider than its column takes the whole row, and if it is still too wide its themes stack. All
    cards that changed are measured together: one layout of this long page for each step, not one for each card. */
const fitting = new ResizeObserver((entries) => {
  fit(entries.map((entry) => entry.target.closest<HTMLElement>(".g-component")));
});
function fit(articles: readonly (HTMLElement | null)[]): void {
  const cards = [...new Set(articles)].filter(
    (card): card is HTMLElement => !!card && card.dataset["wide"] !== "always",
  );
  const over = (card: HTMLElement): boolean => [...card.querySelectorAll<HTMLElement>(".g-theme")].some(sticksOut);
  for (const card of cards) card.classList.remove("g-wide", "g-stacked");
  const wide = cards.filter(over);
  for (const card of wide) card.classList.add("g-wide");
  const stacked = wide.filter(over);
  for (const card of stacked) card.classList.add("g-stacked");
}

/**
 * Whether anything in a column reaches past its edges. A specimen's overflow is only ink (it has layout containment),
 * so the boxes are measured. What scrolls or clips inside its own box shows what it hides itself, and a code entry's
 * field reaches past its boxes on purpose.
 */
function sticksOut(column: HTMLElement): boolean {
  const box = column.getBoundingClientRect();
  for (const element of column.querySelectorAll("*")) {
    if (element.closest("[popover]:not(:popover-open), dialog:not([open]), [hidden], .code-entry > input")) continue;
    let inside = element.parentElement;
    while (inside && inside !== column && getComputedStyle(inside).overflowX === "visible")
      inside = inside.parentElement;
    if (inside !== column) continue;
    const r = element.getBoundingClientRect();
    if (r.width && r.height && (r.left < box.left - 1 || r.right > box.right + 1)) return true;
  }
  return false;
}

/** The specimen of a component once in each theme the card shows: its own theme, or the page's. */
function columnsOf(c: Component): HTMLElement {
  const columns = document.createElement("div");
  columns.className = "g-themes";
  fitting.observe(columns);
  const theme = settingsOf(c.name).theme ?? look.theme;
  for (const each of theme === "both" ? THEMES : [theme]) {
    const column = document.createElement("div");
    column.className = "g-theme";
    column.dataset["theme"] = each;
    column.setAttribute("aria-label", `${capital(each)} theme`);
    column.setAttribute("role", "group");
    column.append(cell(c, each));
    // A script may draw the specimen later (a calendar its month): measured again when it grows.
    if (column.firstElementChild) fitting.observe(column.firstElementChild);
    columns.append(column);
  }
  return columns;
}

/** A component: a card with its name, what it is, its own settings, and its specimen in each theme shown. */
function card(c: Component): HTMLElement {
  const article = document.createElement("article");
  article.className = "card g-component";
  if (needsFrame(specimenOf(c)) || specimenOf(c).layout === "page") {
    article.classList.add("g-wide");
    article.dataset["wide"] = "always";
    if (specimenOf(c).stack) article.classList.add("g-stacked");
  }
  article.id = c.name;
  article.dataset["category"] = c.category;
  // A card is laid out once it comes into view (content-visibility): measured then.
  article.addEventListener("contentvisibilityautostatechange", (event) => {
    if (!(event as Event & { skipped: boolean }).skipped) fit([article]);
  });
  article.setAttribute("aria-labelledby", `${c.name}-title`);
  article.tabIndex = -1;
  const body = document.createElement("div");
  body.className = "card-body";
  const heading = document.createElement("h3");
  heading.className = "card-title";
  heading.id = `${c.name}-title`;
  const base = document.createElement("span");
  base.className = "badge badge-outline badge-sm";
  base.textContent = `.${c.base}`;
  heading.append(`${title(c.name)} `, base);
  const head = document.createElement("div");
  head.className = "g-card-head";
  const alone = document.createElement("button");
  alone.type = "button";
  alone.className = "btn btn-ghost btn-xs";
  alone.dataset["only"] = c.name;
  alone.setAttribute("aria-label", `Show only ${title(c.name)}`);
  alone.textContent = "Only this";
  // On a phone the bar is in a sheet: this opens it.
  const tune = document.createElement("button");
  tune.type = "button";
  tune.className = "btn btn-ghost btn-xs g-card-tune";
  tune.dataset["tune"] = c.name;
  tune.setAttribute("aria-label", `Settings for ${title(c.name)}`);
  tune.textContent = "Settings";
  const actions = document.createElement("div");
  actions.className = "g-card-actions";
  actions.append(tune, alone);
  head.append(heading, actions);
  const about = document.createElement("p");
  about.textContent = summaryOf(c);
  const bar = document.createElement("template");
  bar.innerHTML = barOf(c, settingsOf(c.name), look.theme);
  body.append(head, about, bar.content, columnsOf(c));
  article.append(body);
  return article;
}

/** Draws a card's specimen again, after one of its settings changed. */
function redraw(c: Component): void {
  const article = document.getElementById(c.name);
  const old = article?.querySelector(".g-themes");
  if (!article || !old) return;
  const fresh = columnsOf(c);
  old.replaceWith(fresh);
  for (const column of fresh.querySelectorAll<HTMLElement>(".g-theme")) styleColumn(column);
  if (loaded)
    for (const frame of fresh.querySelectorAll("iframe"))
      frame.addEventListener("load", () => loaded?.watch?.(frame.contentDocument ?? document), { once: true });
  const bar = barFor(c.name);
  const reset = bar?.querySelector<HTMLElement>("[data-reset]");
  if (reset) reset.hidden = !paramsOf(settingsOf(c.name));
}

/** Where a card's bar is: in its card, or in the sheet on a phone. */
const barFor = (name: string): HTMLElement | null => document.querySelector(`.g-card-bar[data-card="${name}"]`);

/** Whether the field looks change each component: asked once, the first time the page is drawn. */
const fieldTakers = new Map<string, boolean>();

/** Shows the field look control on the cards whose component the field looks change. */
function offerFieldLooks(): void {
  const articles = [...sections.querySelectorAll<HTMLElement>(".g-component")];
  const unknown = articles.filter((article) => !fieldTakers.has(article.id));
  const columns = unknown.map((article) => article.querySelector<HTMLElement>(".g-theme") ?? article);
  takeFieldLook(columns).forEach((takes, index) => fieldTakers.set(unknown[index]?.id ?? "", takes));
  for (const article of articles) {
    const control = barFor(article.id)?.querySelector<HTMLElement>('[data-key="field"]');
    if (control) control.hidden = !fieldTakers.get(article.id);
  }
}

function build(): void {
  const parts: HTMLElement[] = [];
  const heading = document.createElement("h1");
  heading.className = "visually-hidden";
  heading.textContent = `${named(look.design)}: every component`;
  parts.push(heading);
  for (const [category, name] of CATEGORIES) {
    const members = components.filter((c) => c.category === category);
    if (!members.length) continue;
    const section = document.createElement("section");
    section.className = "g-category";
    section.id = `category-${category}`;
    section.dataset["category"] = category;
    section.setAttribute("aria-labelledby", `category-${category}-title`);
    const h2 = document.createElement("h2");
    h2.id = `category-${category}-title`;
    const amount = document.createElement("span");
    amount.className = "badge badge-soft";
    amount.textContent = String(members.length);
    h2.append(`${name} `, amount);
    section.append(h2, ...members.map(card));
    parts.push(section);
  }
  sections.replaceChildren(...parts);
  for (const column of sections.querySelectorAll<HTMLElement>(".g-theme")) styleColumn(column);
  // Asking costs three passes of styling over the page: the first time, it waits until the page is drawn and idle.
  if (fieldTakers.size) offerFieldLooks();
  // Safari has no idle callback: a moment later does the same.
  else if ("requestIdleCallback" in window) requestIdleCallback(offerFieldLooks, { timeout: 2000 });
  else setTimeout(offerFieldLooks, 200);
  labelPicture();
  filter(false);
}

// ---- Finding things: the search, the categories, one component alone ----

/** Text to compare: lowercase, without accents, one space between words. */
const fold = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
const wordsOf = (c: Component): string => fold(`${title(c.name)} ${c.name} ${c.base} ${categoryName(c.category)}`);

let saying: ReturnType<typeof setTimeout> | undefined;

/** Hides what is not asked for, counts what is left, and says the count once typing pauses. */
function filter(announce = true): void {
  const words = fold(shown.q).split(" ").filter(Boolean);
  const matching = new Map<string, number>();
  let total = 0;
  let visible = 0;
  for (const article of sections.querySelectorAll<HTMLElement>(".g-component")) {
    const c = byName.get(article.id);
    if (!c) continue;
    const text = wordsOf(c);
    const matches = words.every((word) => text.includes(word));
    if (matches) {
      total += 1;
      matching.set(c.category, (matching.get(c.category) ?? 0) + 1);
    }
    const show =
      matches &&
      (!shown.category || c.category === shown.category) &&
      (!shown.only || c.name === shown.only || c.of === shown.only);
    article.hidden = !show;
    if (show) visible += 1;
    const alone = article.querySelector<HTMLElement>("[data-only]");
    if (alone) {
      alone.textContent = shown.only ? "Show all" : "Only this";
      alone.setAttribute("aria-label", shown.only ? "Show every component" : `Show only ${title(c.name)}`);
    }
  }
  for (const section of sections.querySelectorAll<HTMLElement>(".g-category"))
    section.hidden = !section.querySelector(".g-component:not([hidden])");
  for (const badge of find("filters").querySelectorAll<HTMLElement>("[data-count]")) {
    const key = badge.dataset["count"] ?? "";
    badge.textContent = String(key ? (matching.get(key) ?? 0) : total);
  }
  const only = find("only");
  only.hidden = !shown.only;
  find("only-name").textContent = shown.only ? `Only ${title(shown.only)}` : "";
  const nothing = find("nothing");
  nothing.hidden = visible > 0;
  find("nothing-title").textContent = shown.q ? `Nothing matches “${shown.q}”` : "Nothing in this category";
  const all = components.length;
  const line =
    visible === all
      ? `${String(all)} components`
      : `${String(visible)} of ${String(all)} components${shown.q ? ` match “${shown.q}”` : ""}`;
  // The count is a status: screen readers say it when it changes, so it changes once typing pauses.
  clearTimeout(saying);
  if (announce) saying = setTimeout(() => (find("count").textContent = line), 400);
  else find("count").textContent = line;
}

/** After the list changes under you, the results start at the top of the window. */
function toResults(): void {
  if (scrollY > gallery.offsetTop) scrollTo({ top: 0, behavior: "instant" });
}

/** Shows everything again: no search, every category, every component. */
function showAll(): void {
  shown.q = "";
  shown.category = "";
  shown.only = "";
  const words = find("find").querySelector("input");
  if (words) words.value = "";
  const every = find("filters").querySelector<HTMLInputElement>('input[name="category"][value=""]');
  if (every) every.checked = true;
  filter();
  remember();
}

/** Goes to a component, showing it first if a search or a category hid it. */
function go(name: string): void {
  const article = document.getElementById(name);
  if (!article) return;
  if (article.hidden) showAll();
  article.scrollIntoView({ block: "start", behavior: "instant" });
  article.focus({ preventScroll: true });
  history.replaceState(null, "", address().replace(/#.*$/, "") + cardHash(name));
}

// ---- Changing the look in place ----

/** Runs a change and scrolls so the component at the top of the window stays where it was. */
function keepPlace(change: () => void): void {
  const below = top.getBoundingClientRect().bottom;
  const anchor = [...sections.querySelectorAll<HTMLElement>(".g-component:not([hidden])")].find(
    (element) => element.getBoundingClientRect().bottom > below,
  );
  const before = anchor?.getBoundingClientRect().top;
  change();
  const after = anchor ? document.getElementById(anchor.id) : null;
  if (after && before !== undefined) scrollBy({ top: after.getBoundingClientRect().top - before, behavior: "instant" });
}

/** Over the picture, plain text is lost: the labels sit on badges there, as an app puts text over a photo. */
function labelPicture(): void {
  for (const label of document.querySelectorAll("#count")) label.classList.toggle("badge", look.picture);
}

/** The page, each theme column and each frame, in the look now chosen. */
function restyle(): void {
  applyLook(root, look, pageTheme());
  labelPicture();
  for (const column of gallery.querySelectorAll<HTMLElement>(".g-theme")) styleColumn(column);
  for (const frame of gallery.querySelectorAll<HTMLIFrameElement>("iframe")) {
    const url = frameAddress(frame);
    const inside = frame.contentWindow;
    if (!inside?.location.pathname.endsWith("gallery-frame.html")) {
      frame.src = url;
      continue;
    }
    // A frame that is showing restyles in place, and keeps the look if it reloads.
    applyLook(inside.document.documentElement, look, frame.dataset["theme"] === "dark" ? "dark" : "light");
    inside.history.replaceState(null, "", url);
  }
}

// ---- The style's engine: its own motion, and the light that follows the mouse when the switch is on ----

/** The frames are pages of their own: they get the same light. */
const handOn = (light: LightState): void => {
  for (const frame of gallery.querySelectorAll("iframe")) {
    const frameRoot = frame.contentDocument?.documentElement;
    if (!frameRoot) continue;
    frameRoot.style.setProperty("--ab-light-angle", `${light.angle.toFixed(1)}deg`);
  }
};

let engine: ReturnType<PackEngine["start"]> | undefined;
let loaded: PackEngine | undefined;
let loading = 0;
let tilted = false;
const coarse = matchMedia("(pointer: coarse)").matches;

/** What the light follows: nothing until the switch is on, then the mouse, or the tilt once a phone allowed it. */
const wanted = (): LightFollow => (!look.light ? "none" : tilted ? "tilt" : "pointer");

async function startEngine(design: DesignName): Promise<void> {
  engine?.light.stop();
  engine = undefined;
  const ticket = ++loading;
  const lightDial = find("dials").querySelector<HTMLElement>('[name="light"]')?.closest("label");
  const tilt = document.getElementById("tilt");
  if (lightDial) lightDial.hidden = true;
  if (tilt) tilt.hidden = true;
  loaded = undefined;
  const pack = await loadEngine(design);
  if (ticket !== loading || !pack) return;
  loaded = pack;
  engine = pack.start(root, { follow: wanted(), onLight: handOn });
  // The frames are pages of their own: they get the pack's own motion too.
  for (const frame of gallery.querySelectorAll("iframe"))
    if (frame.contentDocument) pack.watch?.(frame.contentDocument);
  // The switch is there only when the style can move its light.
  if (lightDial) lightDial.hidden = false;
  if (tilt) tilt.hidden = !coarse;
}

// ---- What the controls do ----

function setDesign(design: DesignName): void {
  look.design = design;
  // A picture behind is Glass's default, as in the address.
  look.picture = look.design === "glass";
  const picture = find("dials").querySelector<HTMLInputElement>('[name="picture"]');
  if (picture) picture.checked = look.picture;
  const radio = find("styles").querySelector<HTMLInputElement>(`input[value="${design}"]`);
  if (radio) radio.checked = true;
  const jellyDial = find("dials").querySelector('[name="jelly"]')?.closest<HTMLElement>(".g-dial");
  if (jellyDial) jellyDial.hidden = design !== "jelly";
  keepPlace(restyle);
  showDesign();
  void startEngine(look.design);
}

function setField(field: Look["field"]): void {
  look.field = field;
  const select = document.querySelector<HTMLSelectElement>("#dial-field");
  if (select) select.value = field;
  keepPlace(restyle);
  remember();
}

const onChange = (event: Event): void => {
  const input = event.target;
  if (input instanceof HTMLSelectElement && input.name === "field") {
    setField(input.value as Look["field"]);
    return;
  }
  if (input instanceof HTMLSelectElement && input.name === "colors") {
    look.colors = input.value;
    keepPlace(restyle);
    remember();
    return;
  }
  if (!(input instanceof HTMLInputElement)) return;
  const value = input.value;
  switch (input.name) {
    case "design":
      setDesign(value as DesignName);
      break;
    case "category":
      shown.category = value;
      shown.only = "";
      filter();
      toResults();
      break;
    case "theme":
      look.theme = value as Look["theme"];
      keepPlace(() => {
        applyLook(root, look, pageTheme());
        build();
      });
      break;
    case "shape":
      look.shape = value as Look["shape"];
      keepPlace(restyle);
      break;
    case "density":
      look.density = value as Look["density"];
      keepPlace(restyle);
      break;
    case "dir":
      look.dir = value as Look["dir"];
      keepPlace(restyle);
      break;
    case "jelly":
      look.jelly = value as Look["jelly"];
      restyle();
      break;
    case "picture":
      look.picture = input.checked;
      restyle();
      break;
    case "light":
      look.light = input.checked;
      engine?.light.follow(wanted());
      break;
    default:
      return;
  }
  remember();
};
top.addEventListener("change", onChange);
find("settings").addEventListener("change", onChange);

// ---- A card's own bar ----

/** A control of a card's bar changed: the card takes it, and the address keeps it. */
const onCardChange = (event: Event): void => {
  const control = event.target;
  if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) return;
  const name = control.closest<HTMLElement>(".g-card-bar")?.dataset["card"];
  const c = name ? byName.get(name) : undefined;
  if (!c) return;
  const read = readControl(c, control);
  if (!read) return;
  const [key, value] = read;
  // The theme the page shows already is no setting of the card's own.
  cards.set(
    c.name,
    tidy({ ...settingsOf(c.name), [key]: key === "theme" && value === look.theme ? undefined : value }),
  );
  redraw(c);
  history.replaceState(null, "", address().replace(/#.*$/, "") + cardHash(c.name));
};
sections.addEventListener("change", onCardChange);
answerOptions(document);
find("card-sheet").addEventListener("change", onCardChange);

/** Reset puts the card back as written, in the page's dials. */
document.addEventListener("click", (event) => {
  const reset = (event.target as Element).closest<HTMLElement>("[data-reset]");
  const name = reset?.closest<HTMLElement>(".g-card-bar")?.dataset["card"];
  const c = name ? byName.get(name) : undefined;
  if (!reset || !c) return;
  cards.delete(c.name);
  const bar = barFor(c.name);
  const fresh = document.createElement("template");
  fresh.innerHTML = barOf(c, {}, look.theme);
  const next = fresh.content.firstElementChild;
  if (bar && next) {
    bar.replaceWith(next);
    const control = next.querySelector<HTMLElement>('[data-key="field"]');
    if (control) control.hidden = !fieldTakers.get(c.name);
  }
  redraw(c);
  next?.querySelector<HTMLElement>("input, select")?.focus();
  history.replaceState(null, "", address().replace(/#.*$/, "") + `#${c.name}`);
});

// On a phone a card's bar opens in a sheet, and goes back to its card when the sheet closes.
const sheet = find("card-sheet") as HTMLDialogElement;
document.addEventListener("click", (event) => {
  const tune = (event.target as Element).closest<HTMLElement>("[data-tune]");
  const name = tune?.dataset["tune"] ?? "";
  const bar = barFor(name);
  if (!tune || !bar) return;
  find("card-sheet-title").textContent = `${title(name)} settings`;
  find("card-sheet-body").replaceChildren(bar);
  sheet.showModal();
});
sheet.addEventListener("close", () => {
  const bar = find("card-sheet-body").querySelector<HTMLElement>(".g-card-bar");
  const home = bar ? document.getElementById(bar.dataset["card"] ?? "")?.querySelector(".card-body > p") : null;
  if (bar && home) home.after(bar);
  document.querySelector<HTMLElement>(`[data-tune="${bar?.dataset["card"] ?? ""}"]`)?.focus();
});

// On a phone the light can follow the tilt instead; iPhone and iPad ask first, from a tap.
document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest("#tilt");
  if (!button) return;
  void enableTilt().then((allowed) => {
    if (!allowed) return;
    tilted = true;
    button.setAttribute("aria-pressed", "true");
    engine?.light.follow(wanted());
  });
});

// The search filters as you type; the clear button resets the form, and "/" goes to the field.
const search = find("find");
const field = search.querySelector("input");
search.addEventListener("input", () => {
  shown.q = field?.value ?? "";
  filter();
  toResults();
  remember();
});
search.addEventListener("reset", () => {
  setTimeout(() => {
    shown.q = "";
    filter();
    remember();
  });
});
search.addEventListener("submit", (event) => {
  event.preventDefault();
  // Enter goes to the first component left.
  const first = sections.querySelector<HTMLElement>(".g-component:not([hidden])");
  if (first) go(first.id);
});
document.addEventListener("keydown", (event) => {
  const target = event.target;
  const typing =
    target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
  if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  field?.focus();
});

// "Only this" on a card, and the chip that takes it back.
document.addEventListener("click", (event) => {
  const target = event.target as Element;
  const alone = target.closest<HTMLElement>("[data-only]");
  if (alone) {
    const name = alone.dataset["only"] ?? "";
    shown.only = shown.only ? "" : name;
    filter();
    remember();
    document.getElementById(name)?.scrollIntoView({ block: "start" });
    alone.focus();
    return;
  }
  if (target.closest("#only .chip-remove") || target.closest("#show-all")) showAll();
});

// Ctrl+K (⌘K on a Mac): every component and every style.
const apple = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
find("jump-keys").textContent = apple ? "⌘ K" : "Ctrl K";
find("jump-button").setAttribute("aria-keyshortcuts", apple ? "Meta+K" : "Control+K");
const item = (attribute: string, value: string, label: string, small: string, keywords: string): string =>
  `<li><button type="button" class="command-item" ${attribute}="${value}" data-keywords="${keywords}">${label} <small>${small}</small></button></li>`;
const group = (key: string, heading: string, rows: string): string =>
  `<section class="command-group" aria-labelledby="jump-${key}"><h2 id="jump-${key}">${heading}</h2><ul>${rows}</ul></section>`;
find("jump-list").innerHTML =
  CATEGORIES.map(([key, heading]) =>
    group(
      key,
      heading,
      components
        .filter((c) => c.category === key)
        .map((c) => item("data-go", c.name, title(c.name), `.${c.base}`, `${c.name} ${c.base} ${heading}`))
        .join(""),
    ),
  ).join("") +
  group(
    "styles",
    "Styles",
    DESIGNS.map(([value, label]) => item("data-style", value, label, "Style", `style design look ${value}`)).join(""),
  ) +
  group(
    "fields",
    "Field looks",
    FIELD_LOOKS.map((each) =>
      item("data-field", each, capital(each.replace("-", " ")), `.field-${each}`, `field look input form ${each}`),
    ).join(""),
  );
find("jump-list").addEventListener("click", (event) => {
  const row = (event.target as Element).closest<HTMLElement>(".command-item");
  const name = row?.dataset["go"];
  const design = row?.dataset["style"];
  const fieldLook = row?.dataset["field"];
  if (name) go(name);
  if (fieldLook) setField(fieldLook as Look["field"]);
  if (design) {
    setDesign(design as DesignName);
    remember();
  }
});

// Back to top, once the top is out of sight.
const toTop = find("to-top");
new IntersectionObserver(([entry]) => {
  toTop.hidden = entry?.isIntersecting ?? true;
}).observe(find("count"));
toTop.addEventListener("click", (event) => {
  event.preventDefault();
  scrollTo({ top: 0, behavior: reduced.matches ? "instant" : "smooth" });
  gallery.focus({ preventScroll: true });
});

// A small window: the dials, and on a phone the style too, go into the settings sheet, and the bar keeps the title,
// the search and the categories. Moving them keeps their state; the segmented controls fill the sheet's width.
const narrow = matchMedia("(width < 64rem)");
const phone = matchMedia("(width < 40rem)");
function place(): void {
  const body = find("settings-body");
  const dials = find("dials");
  const styles = find("styles");
  const opener = top.querySelector<HTMLElement>(".g-settings-open");
  const inSheet = (element: HTMLElement, wanted: boolean, home: () => void): void => {
    if (wanted === (element.parentElement === body)) return;
    if (wanted) body.append(element);
    else home();
    for (const set of element.querySelectorAll(".segmented")) set.classList.toggle("segmented-block", wanted);
  };
  inSheet(styles, phone.matches, () => top.querySelector(".navbar-brand")?.after(styles));
  // On a phone the style comes first in the sheet, with its name over it as the other dials have.
  styles.classList.toggle("g-dial", phone.matches);
  find("style-label").hidden = !phone.matches;
  if (phone.matches) body.prepend(styles);
  inSheet(dials, narrow.matches, () => {
    find("filters").before(dials);
  });
  if (opener) opener.hidden = !narrow.matches;
  const settings = find("settings") as HTMLDialogElement;
  if (!narrow.matches && settings.open) settings.close();
}
narrow.addEventListener("change", place);
phone.addEventListener("change", place);

// The sticky bar covers the top of the page: a jump to a component stops below it.
new ResizeObserver(() => {
  root.style.setProperty("scroll-padding-block-start", `${String(Math.ceil(top.getBoundingClientRect().height))}px`);
}).observe(top);

// ---- The page ----

applyLook(root, look, pageTheme());
showDesign();
controls();
place();
drawHugeicons(document);
drawIcons(document);
const own = new CSSStyleSheet();
own.replaceSync(specimenCss());
document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
build();
void startEngine(look.design);

// The forms are for show.
const scope = createScope();
if (focal) watchFocal(gallery);
scope.listen(sections, "submit", (event) => {
  event.preventDefault();
});
// Copy buttons copy, and say so.
mountClipboard(document, scope);
// A status button goes on to the next status, so the flow of its color and its one ping can be seen.
const STATUSES = [
  ["online", "Online"],
  ["busy", "Busy"],
  ["away", "Away"],
  ["offline", "Offline"],
] as const;
scope.listen(sections, "click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-g-status-cycle]");
  const dot = button?.querySelector<HTMLElement>(".status");
  if (!button || !dot) return;
  const now = STATUSES.findIndex(([word]) => dot.classList.contains(`status-${word}`));
  const next = STATUSES[(now + 1) % STATUSES.length];
  if (!next) return;
  const [word, name] = next;
  for (const [each] of STATUSES) dot.classList.remove(`status-${each}`);
  dot.classList.add(`status-${word}`);
  const title = button.querySelector(".status-title");
  if (title) title.textContent = name;
});
// The toast card's buttons show real toasts, in the theme of their side: one toaster for each side of the card.
const toasters = new WeakMap<HTMLElement, Promise<import("@abgin/ui/toast").Toaster>>();
scope.listen(sections, "click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-g-toast]");
  const side = button?.closest<HTMLElement>(".g-theme");
  if (!button || !side) return;
  let toaster = toasters.get(side);
  if (!toaster) {
    // The light side's toasts in the start corner, the dark side's in the end one, so both can be seen at once.
    const first = side.parentElement?.querySelector(".g-theme") === side;
    toaster = import("@abgin/ui/toast").then(({ createToaster }) =>
      createToaster(scope, { container: side, placement: `block-end ${first ? "start" : "end"}` }),
    );
    toasters.set(side, toaster);
  }
  const { gToast: color = "neutral", gTitle: title, gMessage: message = "", gAction: action } = button.dataset;
  void toaster.then((t) =>
    t.show({
      color: color as import("@abgin/ui/toast").ToastColor,
      message,
      ...(title ? { title } : {}),
      ...(action ? { action: { label: action, onClick: () => undefined } } : {}),
    }),
  );
});
// A look switcher changes its side of the card. It offers the color families, so the page has them.
const looks = new WeakSet<HTMLFormElement>();
const startLooks = (): void => {
  const forms = [...sections.querySelectorAll<HTMLFormElement>("form.look-switch")].filter((f) => !looks.has(f));
  if (forms.length) loadThemes(document);
  for (const form of forms) {
    looks.add(form);
    startLook(form);
  }
};
// A countdown counts to two days, five hours and a quarter from when the page opened; one that goes on counting up
// after its moment counts ten seconds first, and one that counts up counts from an hour and a quarter before.
const countdownEnd = new Date(Date.now() + ((2 * 24 + 5) * 3600 + 17 * 60 + 42) * 1000).toISOString();
const countdownSoon = new Date(Date.now() + 10_000).toISOString();
const countdownStart = new Date(Date.now() - (3600 + 15 * 60) * 1000).toISOString();
const startCountdowns = (): void => {
  for (const clock of sections.querySelectorAll<HTMLElement>(
    ".countdown:is([data-countdown-to], [data-countdown-from])",
  )) {
    if (clock.dataset["countdownTo"] === "")
      clock.dataset["countdownTo"] = clock.dataset["countdownAfter"] === "up" ? countdownSoon : countdownEnd;
    if (clock.dataset["countdownFrom"] === "") clock.dataset["countdownFrom"] = countdownStart;
    countdown.mount(clock);
  }
};
/** The markup of the playground has no pictures of its own: fogged glass gets one here. */
const givePhotos = (): void => {
  for (const pane of sections.querySelectorAll(".fog:not(:has(img))")) {
    const photo = new Image();
    photo.alt = "";
    photo.src = "background-assets/wide.png";
    pane.prepend(photo);
  }
};
const startScripts = (): void => {
  givePhotos();
  startLooks();
  startCountdowns();
};
startScripts();
new MutationObserver(startScripts).observe(sections, { childList: true, subtree: true });
void autoInit(scope).ready.then(() => {
  root.dataset["ready"] = "true";
  // The address may name a component: go there once the page is drawn.
  if (hashName) document.getElementById(hashName)?.scrollIntoView();
  else if (shown.only) document.getElementById(shown.only)?.scrollIntoView();
});
