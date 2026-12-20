/// <reference types="vite/client" />
// The gallery: every component, in every color, variant, size, shape, option and state, in light and dark side by
// side, in one design language. It is for looking at while a language is being made, not a test: heavy on purpose.
// The page itself is made of Abgin (a navbar, segmented controls, toggles, cards) and takes the style being looked at,
// so in Neumorphism the whole page is soft plastic and in Glass it is glass. Every choice lives in the address
// (?design=neumorphism&theme=dark&shape=round&density=compact&dir=rtl&picture=on&light=off), and changes in place:
// switching never reloads the page or loses your place. Development only.

import { DENSITIES, SHAPES } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { enableTilt, type LightFollow, type LightState } from "../designs/shared/light.ts";
import {
  applyLook,
  COLORS,
  components,
  DESIGNS,
  loadEngine,
  lookFrom,
  markup,
  needsFrame,
  opens,
  searchOf,
  specimenCss,
  specimenOf,
  THEMES,
  title,
  uniquify,
  type Choice,
  type Component,
  type DesignName,
  type Look,
  type PackEngine,
  type ThemeName,
} from "./gallery-shared.ts";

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
const root = document.documentElement;
const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};
const top = document.querySelector<HTMLElement>(".g-top");
const gallery = find("gallery");
if (!top) throw new Error("missing .g-top");

// ---- What each component is: the first sentence of its page in docs/components ----

const DOCS = import.meta.glob<string>("../../../docs/components/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

function summaryOf(c: Component): string {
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
const address = (): string => `./gallery.html${searchOf(look)}${location.hash}`;
const remember = (): void => {
  history.replaceState(null, "", address());
};

// ---- The controls: Abgin's own, in the bar ----

type Options = readonly (readonly [value: string, label: string])[];
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

function segmented(name: string, options: Options, current: string, label?: string): string {
  const id = `dial-${name}`;
  const items = options
    .map(
      ([value, text]) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === current ? " checked" : ""} />${text}</label>`,
    )
    .join("");
  const set = `<fieldset class="segmented segmented-sm" ${label ? `aria-labelledby="${id}"` : `aria-label="Style"`}>${items}</fieldset>`;
  return label ? `<div class="g-dial"><span class="field-label" id="${id}">${label}</span>${set}</div>` : set;
}

const toggle = (name: string, label: string, on: boolean, extra = ""): string =>
  `<label class="field-inline g-dial"${extra}><input class="toggle toggle-sm" type="checkbox" role="switch" switch name="${name}"${on ? " checked" : ""} /><span class="field-label">${label}</span></label>`;

function controls(): void {
  find("styles").innerHTML = segmented("design", DESIGNS, look.design);
  find("dials").innerHTML = [
    segmented(
      "theme",
      [...THEMES.map((t) => [t, capital(t)] as const), ["both", "Both"] as const],
      look.theme,
      "Theme",
    ),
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
    toggle("picture", "Picture", look.picture),
    toggle("light", "Moving light", look.light, " hidden"),
    `<button type="button" class="btn btn-sm g-dial" id="tilt" hidden>Tilt light</button>`,
  ].join("");
}

function named(name: string): string {
  return DESIGNS.find(([value]) => value === name)?.[1] ?? name;
}

function showDesign(): void {
  const label = named(look.design);
  document.title = `${label} · Gallery · Abgin playground`;
  find("design-name").textContent = label;
}

// ---- The rows of one component ----

interface Cell {
  readonly label: string;
  readonly choice: Choice;
}
type Row = readonly [title: string, cells: readonly Cell[]];

function rowsOf(c: Component): Row[] {
  const s = specimenOf(c);
  const m = c.modifiers;
  const rows: Row[] = [["Default", [{ label: "As written", choice: {} }]]];
  if (opens(c)) rows.push(["Open", [{ label: "open, shown in place", choice: { open: true } }]]);
  const states = Object.keys(s.states ?? {});
  if (needsFrame(s)) {
    // A frame each: the default and the states are enough to see the language.
    if (states.length) rows.push(["States", states.map((state) => ({ label: state, choice: { state } }))]);
    return rows;
  }
  if (m.color) {
    rows.push(["Colors", COLORS.map((color) => ({ label: color, choice: { color } }))]);
    for (const variant of m.variant)
      rows.push([`Variant: ${variant}`, COLORS.map((color) => ({ label: color, choice: { color, variant } }))]);
  } else if (m.variant.length) {
    rows.push(["Variants", m.variant.map((variant) => ({ label: variant, choice: { variant } }))]);
  }
  if (m.size.length) rows.push(["Sizes", m.size.map((size) => ({ label: size, choice: { size } }))]);
  if (m.shape.length) rows.push(["Shapes", m.shape.map((shape) => ({ label: shape, choice: { shape } }))]);
  const options = s.options ?? [...m.layout, ...m.own];
  if (options.length) rows.push(["Options", options.map((option) => ({ label: option, choice: { option } }))]);
  if (states.length) rows.push(["States", states.map((state) => ({ label: state, choice: { state } }))]);
  return rows;
}

let count = 0;

/** The address of a frame: its component and choice, in the gallery's look and the frame's theme. */
function frameAddress(frame: HTMLIFrameElement): string {
  const theme = frame.dataset["theme"] === "dark" ? "dark" : "light";
  const extra = JSON.parse(frame.dataset["extra"] ?? "{}") as Record<string, string>;
  return `./gallery-frame.html${searchOf({ ...look, theme }, extra)}`;
}

function cell(c: Component, item: Cell, theme: ThemeName): HTMLElement {
  const s = specimenOf(c);
  const figure = document.createElement("figure");
  figure.className = "g-cell";
  if (needsFrame(s)) {
    figure.classList.add("g-cell-frame");
    const frame = document.createElement("iframe");
    frame.title = `${title(c.name)}, ${item.label}, ${theme}`;
    frame.loading = "lazy";
    frame.width = String(s.phone ? 390 : 720);
    if (!s.phone) frame.style.inlineSize = "100%";
    frame.height = String(s.height ?? (s.phone ? 720 : 420));
    frame.dataset["theme"] = theme;
    frame.dataset["extra"] = JSON.stringify({
      component: c.name,
      ...(item.choice.state ? { state: item.choice.state } : {}),
      ...(item.choice.open ? { open: "" } : {}),
    });
    frame.src = frameAddress(frame);
    figure.append(frame);
  } else {
    const box = document.createElement("div");
    box.className = `g-specimen g-${s.layout ?? "center"}`;
    const fragment = markup(c, item.choice);
    uniquify(fragment, `g${String(count++)}`);
    box.append(fragment);
    figure.append(box);
  }
  const caption = document.createElement("figcaption");
  caption.textContent = item.label;
  figure.append(caption);
  return figure;
}

/** A component: a card with its name, what it is, and its specimens in each theme shown. */
function card(c: Component): HTMLElement {
  const article = document.createElement("article");
  article.className = "card g-component";
  article.id = c.name;
  article.dataset["category"] = c.category;
  article.setAttribute("aria-labelledby", `${c.name}-title`);
  const body = document.createElement("div");
  body.className = "card-body";
  const heading = document.createElement("h3");
  heading.className = "card-title";
  heading.id = `${c.name}-title`;
  const base = document.createElement("span");
  base.className = "badge badge-outline badge-sm";
  base.textContent = `.${c.base}`;
  heading.append(`${title(c.name)} `, base);
  const about = document.createElement("p");
  about.textContent = summaryOf(c);
  const columns = document.createElement("div");
  columns.className = "g-themes";
  for (const theme of look.theme === "both" ? THEMES : [look.theme]) {
    const column = document.createElement("div");
    column.className = "g-theme";
    column.dataset["theme"] = theme;
    column.setAttribute("aria-label", `${capital(theme)} theme`);
    column.setAttribute("role", "group");
    applyLook(column, look, theme);
    for (const [name, cells] of rowsOf(c)) {
      const row = document.createElement("div");
      row.className = "g-row";
      const label = document.createElement("h4");
      label.textContent = name;
      const list = document.createElement("div");
      list.className = "g-cells";
      list.append(...cells.map((item) => cell(c, item, theme)));
      row.append(label, list);
      column.append(row);
    }
    columns.append(column);
  }
  body.append(heading, about, columns);
  article.append(body);
  return article;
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
  gallery.replaceChildren(...parts);
}

// ---- Changing the look in place ----

/** Runs a change and scrolls so the component at the top of the window stays where it was. */
function keepPlace(change: () => void): void {
  const below = top?.getBoundingClientRect().bottom ?? 0;
  const anchor = [...gallery.querySelectorAll<HTMLElement>(".g-component:not([hidden])")].find(
    (element) => element.getBoundingClientRect().bottom > below,
  );
  const before = anchor?.getBoundingClientRect().top;
  change();
  const after = anchor ? document.getElementById(anchor.id) : null;
  if (after && before !== undefined) scrollBy({ top: after.getBoundingClientRect().top - before, behavior: "instant" });
}

/** The page, each theme column and each frame, in the look now chosen. */
function restyle(): void {
  applyLook(root, look, pageTheme());
  for (const column of gallery.querySelectorAll<HTMLElement>(".g-theme"))
    applyLook(column, look, column.dataset["theme"] === "dark" ? "dark" : "light");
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

// ---- The language's engine: Neumorphism's light follows the mouse ----

/** The frames are pages of their own: they get the same light. */
const handOn = (light: LightState): void => {
  for (const frame of gallery.querySelectorAll("iframe")) {
    const frameRoot = frame.contentDocument?.documentElement;
    if (!frameRoot) continue;
    frameRoot.style.setProperty("--ab-light-angle", `${light.angle.toFixed(2)}deg`);
    frameRoot.style.setProperty("--ab-light-x", light.x.toFixed(3));
    frameRoot.style.setProperty("--ab-light-y", light.y.toFixed(3));
  }
};

let engine: ReturnType<PackEngine["start"]> | undefined;
let loading = 0;
let tilted = false;
const coarse = matchMedia("(pointer: coarse)").matches;

/** What the light follows while it is on: the profile's choice, or the tilt once a phone allowed it. */
const wanted = (): LightFollow => (engine && engine.profile !== "none" ? (tilted ? "tilt" : engine.profile) : "none");

async function startEngine(design: DesignName): Promise<void> {
  engine?.light.stop();
  engine = undefined;
  const ticket = ++loading;
  const lightDial = find("dials").querySelector<HTMLElement>('[name="light"]')?.closest("label");
  const tilt = document.getElementById("tilt");
  if (lightDial) lightDial.hidden = true;
  if (tilt) tilt.hidden = true;
  const loaded = await loadEngine(design);
  if (ticket !== loading || !loaded) return;
  engine = loaded.start(root, { follow: "none", onLight: handOn });
  // The switch is there only when the style moves its light.
  if (engine.profile === "none") return;
  engine.light.follow(look.light ? wanted() : "none");
  if (lightDial) lightDial.hidden = false;
  if (tilt) tilt.hidden = !coarse;
}

// ---- What the controls do ----

top.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const value = input.value;
  switch (input.name) {
    case "design": {
      look.design = value as DesignName;
      // A picture behind is Glass's default, as in the address.
      look.picture = look.design === "glass";
      const picture = find("dials").querySelector<HTMLInputElement>('[name="picture"]');
      if (picture) picture.checked = look.picture;
      keepPlace(restyle);
      showDesign();
      void startEngine(look.design);
      break;
    }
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
    case "picture":
      look.picture = input.checked;
      restyle();
      break;
    case "light":
      look.light = input.checked;
      engine?.light.follow(look.light ? wanted() : "none");
      break;
    default:
      return;
  }
  remember();
});

// On a phone the light can follow the tilt instead; iPhone and iPad ask first, from a tap.
top.addEventListener("click", (event) => {
  const button = (event.target as Element).closest("#tilt");
  if (!button) return;
  void enableTilt().then((allowed) => {
    if (!allowed) return;
    tilted = true;
    button.setAttribute("aria-pressed", "true");
    if (look.light) engine?.light.follow("tilt");
  });
});

// The sticky bar covers the top of the page: a jump to a component stops below it.
new ResizeObserver(() => {
  root.style.setProperty("scroll-padding-block-start", `${String(Math.ceil(top.getBoundingClientRect().height))}px`);
}).observe(top);

// ---- The page ----

applyLook(root, look, pageTheme());
showDesign();
controls();
const own = new CSSStyleSheet();
own.replaceSync(specimenCss());
document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
build();
void startEngine(look.design);

// The forms are for show.
const scope = createScope();
scope.listen(gallery, "submit", (event) => {
  event.preventDefault();
});
void autoInit(scope).ready.then(() => {
  root.dataset["ready"] = "true";
  // The address may name a component: go there once the page is drawn.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
