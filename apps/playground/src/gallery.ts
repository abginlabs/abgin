// The gallery: every component, in every color, variant, size, shape, option and state, in light and dark side by
// side, in one design language. It is for looking at while a language is being made, not a test: heavy on purpose.
// The look lives in the address (?design=neumorphism&theme=dark&shape=round&density=compact&dir=rtl&picture=on), and
// every switch reloads the page with the new address. Development only.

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
  type Look,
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
const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};

// ---- The switches: links, so each look has an address of its own ----

function switches(): string {
  const link = (label: string, next: Partial<Look>, current: boolean): string =>
    `<a class="btn btn-sm${current ? " btn-primary" : " btn-ghost"}" href="./gallery.html${searchOf({ ...look, ...next })}"${current ? ' aria-current="page"' : ""}>${label}</a>`;
  const row = (name: string, links: string[]): string =>
    `<div class="g-switch"><span class="g-switch-name">${name}</span><div class="g-switch-links">${links.join("")}</div></div>`;
  return [
    row(
      "Design",
      DESIGNS.map(([name, label]) => link(label, { design: name, picture: name === "glass" }, look.design === name)),
    ),
    row(
      "Theme",
      (["both", ...THEMES] as const).map((t) =>
        link(t === "both" ? "Light and dark" : t === "light" ? "Light" : "Dark", { theme: t }, look.theme === t),
      ),
    ),
    row(
      "Shape",
      SHAPES.map((s) => link(s.charAt(0).toUpperCase() + s.slice(1), { shape: s }, look.shape === s)),
    ),
    row(
      "Density",
      DENSITIES.map((d) => link(d.charAt(0).toUpperCase() + d.slice(1), { density: d }, look.density === d)),
    ),
    row("Direction", [
      link("Left to right", { dir: "ltr" }, look.dir === "ltr"),
      link("Right to left", { dir: "rtl" }, look.dir === "rtl"),
    ]),
    row("Picture", [link("On", { picture: true }, look.picture), link("Off", { picture: false }, !look.picture)]),
  ].join("");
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
    frame.src = `./gallery-frame.html${searchOf(
      { ...look, theme },
      {
        component: c.name,
        ...(item.choice.state ? { state: item.choice.state } : {}),
        ...(item.choice.open ? { open: "" } : {}),
      },
    )}`;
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

function section(c: Component): HTMLElement {
  const part = document.createElement("section");
  part.className = "g-component";
  part.id = c.name;
  part.setAttribute("aria-labelledby", `${c.name}-title`);
  const heading = document.createElement("h2");
  heading.id = `${c.name}-title`;
  heading.innerHTML = `${title(c.name)} <code>.${c.base}</code>`;
  part.append(heading);
  const themes = look.theme === "both" ? THEMES : [look.theme];
  const columns = document.createElement("div");
  columns.className = "g-themes";
  for (const theme of themes) {
    const column = document.createElement("div");
    column.className = "g-theme";
    applyLook(column, look, theme);
    for (const [name, cells] of rowsOf(c)) {
      const row = document.createElement("div");
      row.className = "g-row";
      const label = document.createElement("h3");
      label.textContent = name;
      const list = document.createElement("div");
      list.className = "g-cells";
      list.append(...cells.map((item) => cell(c, item, theme)));
      row.append(label, list);
      column.append(row);
    }
    columns.append(column);
  }
  part.append(columns);
  return part;
}

// ---- The page ----

const label = DESIGNS.find(([name]) => name === look.design)?.[1] ?? look.design;
document.title = `${label} · Gallery · Abgin playground`;
find("design-name").textContent = label;
find("switches").innerHTML = switches();
const own = new CSSStyleSheet();
own.replaceSync(specimenCss());
document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];

const index = find("index");
const gallery = find("gallery");
for (const [category, name] of CATEGORIES) {
  const members = components.filter((c) => c.category === category);
  if (!members.length) continue;
  const heading = document.createElement("h2");
  heading.className = "g-category";
  heading.textContent = name;
  gallery.append(heading, ...members.map(section));
  index.insertAdjacentHTML(
    "beforeend",
    `<li><span class="g-index-category">${name}</span>${members.map((c) => `<a href="#${c.name}">${title(c.name)}</a>`).join("")}</li>`,
  );
}

// The language's engine, if it brings one, starts what its motion profile asks for: Neumorphism's light follows the
// mouse. The frames are pages of their own: they get the same light.
const handOn = (light: LightState): void => {
  for (const frame of document.querySelectorAll("iframe")) {
    const root = frame.contentDocument?.documentElement;
    if (!root) continue;
    root.style.setProperty("--ab-light-angle", `${light.angle.toFixed(2)}deg`);
    root.style.setProperty("--ab-light-x", light.x.toFixed(3));
    root.style.setProperty("--ab-light-y", light.y.toFixed(3));
  }
};
void loadEngine(look.design).then((loaded) => {
  const region = document.querySelector<HTMLElement>(".g-theme");
  if (!loaded || !region) return;
  const engine = loaded.start(region, { ...(look.light ? {} : { follow: "none" }), onLight: handOn });
  // Nothing to switch when the profile keeps the light still.
  if (engine.profile === "none") return;
  // What the light follows while it is on: the profile's choice, or the tilt once a phone allowed it.
  let wanted: LightFollow = engine.profile;

  // The switch: on, the light follows; off, it glides back to the top left and stays. The address keeps the choice
  // (light=off), for a reload, a shared link, the other switches, and the frames.
  const label = document.createElement("label");
  label.className = "g-light";
  label.innerHTML = `<input type="checkbox" class="toggle" ${look.light ? "checked" : ""} /> Moving light`;
  const toggle = label.querySelector("input");
  toggle?.addEventListener("change", () => {
    look.light = toggle.checked;
    engine.light.follow(look.light ? wanted : "none");
    history.replaceState(null, "", `./gallery.html${searchOf(look)}${location.hash}`);
    find("switches").innerHTML = switches();
  });
  const heading = find("design-name").closest("h1");
  heading?.after(label);

  // On a phone the light can follow the tilt instead; iPhone and iPad ask first, from a tap.
  if (matchMedia("(pointer: coarse)").matches) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-sm g-tilt";
    button.textContent = "Tilt light";
    button.addEventListener("click", () => {
      void enableTilt().then((allowed) => {
        if (!allowed) return;
        wanted = "tilt";
        if (look.light) engine.light.follow("tilt");
        button.setAttribute("aria-pressed", "true");
      });
    });
    label.after(button);
  }
});

// The forms are for show.
const scope = createScope();
scope.listen(gallery, "submit", (event) => {
  event.preventDefault();
});
void autoInit(scope).ready.then(() => {
  document.documentElement.dataset["ready"] = "true";
  // The address may name a component: go there once the page is drawn.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
