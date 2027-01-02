// What the gallery page and its frames share: the look in the address, and the markup of a component with a color,
// size, variant, shape, option or state applied. The markup is the documentation playground's, so the gallery shows
// every component the way the docs show it. Development only.

import { configure, DENSITIES, SHAPES, type Density, type Direction, type Shape } from "@abgin/core/config";
import registry from "@abgin/css/components.json" with { type: "json" };
import themeList from "@abgin/css/themes.json" with { type: "json" };
import { drawIcons } from "../../../examples/documentation/src/catalog/icons.ts";
import { HUGEICON_CARDS } from "./gallery-hugeicons.ts";
import { drawHugeicons } from "./hugeicons.ts";
import {
  SPECIMENS,
  cabin,
  type Kind,
  type Specimen,
} from "../../../examples/documentation/src/catalog/playground-specimens.ts";
import { dress } from "./clay-art/pictures.ts";
import type { Light, LightFollow, LightState } from "@abgin/styles/light";

export interface Component {
  readonly name: string;
  readonly base: string;
  readonly category: string;
  readonly modifiers: {
    readonly color: boolean;
    readonly size: readonly string[];
    readonly variant: readonly string[];
    readonly shape: readonly string[];
    readonly layout: readonly string[];
    readonly own: readonly string[];
  };
  /** Another kind of a component, on a card of its own: the component it is a kind of. */
  readonly of?: string;
}

/** The languages the gallery offers: the two of @abgin/css, then the four of @abgin/styles (preview). */
export const DESIGNS = [
  ["standard", "Standard"],
  ["glass", "Glass"],
  ["neumorphism", "Neumorphism"],
  ["clay", "Clay"],
  ["jelly", "Jelly"],
  ["skeuo", "Skeuo"],
] as const;
export type DesignName = (typeof DESIGNS)[number][0];

/** The script a language in progress can bring (its manifest names it as `engine`): it starts the pack's motion. */
export interface PackEngine {
  start(
    region: HTMLElement,
    options?: { readonly follow?: LightFollow; readonly onLight?: (light: LightState) => void },
  ): { readonly profile: LightFollow; readonly light: Light };
  /** Motion that needs no light (a knob's stretch): started in a document, such as a frame's. */
  watch?(doc: Document): void;
}

/** The motion engine of @abgin/styles, one for every style, loaded when the gallery first shows one of them. */
const engine = (): Promise<PackEngine> => import("@abgin/styles/engine");
const ENGINES: Partial<Record<DesignName, () => Promise<PackEngine>>> = {
  neumorphism: engine,
  clay: engine,
  jelly: engine,
  skeuo: engine,
};

/** The engine of a style, if it has one: Standard and Glass have none. */
export async function loadEngine(design: DesignName): Promise<PackEngine | undefined> {
  return ENGINES[design]?.();
}

export const COLORS = ["neutral", "primary", "secondary", "accent", "info", "success", "warning", "error"];
export const THEMES = ["light", "dark"] as const;
export type ThemeName = (typeof THEMES)[number];

/** The kinds of the components, such as `combobox-tags`: each is a card of its own, after the component. */
const KINDS = new Map<string, Kind>(
  Object.entries(SPECIMENS).flatMap(([name, specimen]) =>
    Object.entries(specimen.kinds ?? {}).map(([kind, about]) => [`${name}-${kind}`, about] as const),
  ),
);
export const components = (registry.components as readonly Component[])
  .filter((c) => SPECIMENS[c.name])
  .flatMap((c) => [
    c,
    ...Object.keys(SPECIMENS[c.name]?.kinds ?? {}).map((kind) => ({ ...c, name: `${c.name}-${kind}`, of: c.name })),
  ]);
/** A card's markup: the docs playground's, or the gallery's own where it draws Hugeicons. */
export const specimenOf = (c: Component): Specimen =>
  (KINDS.get(c.name) ?? { ...SPECIMENS[c.name], ...HUGEICON_CARDS[c.name] }) as Specimen;
/** What a kind of a component is, in a sentence. */
export const kindAbout = (name: string): string | undefined => KINDS.get(name)?.about;
/** Bars, shells and phone screens lay out a whole page: each gets a frame of its own. */
export const needsFrame = (s: Specimen): boolean => s.layout === "page" || s.phone === true;
/**
 * The CSS the specimens need. Each component's own CSS is scoped to its section (`#<name>`), so a rule written for
 * one specimen doesn't reach another; a frame passes its component alone and needs no scope.
 */
export const specimenCss = (only?: Component): string =>
  (only ? [only] : components)
    .map((c) => {
      const css = specimenOf(c).css;
      if (!css) return "";
      return only ? css : `@scope (#${c.name}) {\n${css}\n}`;
    })
    .filter(Boolean)
    .join("\n");

/** The color themes of @abgin/css besides the built-in ones, each a light and a dark one: a new theme file of
    @abgin/css joins the colors dial by itself. */
export const THEME_FAMILIES: readonly { name: string; label: string; light: string; dark: string; css: string }[] =
  themeList.themes;
/** The colors dial: `own` is the built-in themes, which a style with colors of its own turns into its own. */
export const COLOR_CHOICES = ["own", ...THEME_FAMILIES.map((f) => f.name)] as const;
const THEME_CSS = import.meta.glob<string>("../../../packages/css/dist/themes/*.css", {
  query: "?inline",
  import: "default",
  eager: true,
});

/** Puts the stylesheet of every theme family in a document, once: after Abgin's, as an app loads a theme. */
export function loadThemes(doc: Document): void {
  if (doc.getElementById("g-themes-css")) return;
  const style = doc.createElement("style");
  style.id = "g-themes-css";
  style.textContent = THEME_FAMILIES.map((f) => THEME_CSS[`../../../packages/css/dist/${f.css}`] ?? "").join("\n");
  doc.head.append(style);
}

/** The scheme a region of the gallery stands for, light or dark, whatever theme it is in. */
export function schemeOf(element: HTMLElement): "light" | "dark" {
  return (element.dataset["scheme"] ?? element.dataset["theme"]) === "dark" ? "dark" : "light";
}

export interface Look {
  design: DesignName;
  /** `both` shows light and dark side by side. */
  theme: ThemeName | "both";
  /** The colors: `own`, or a theme family of @abgin/css by name, in the scheme of `theme`. */
  colors: string;
  shape: Shape;
  density: Density;
  dir: Direction;
  /** A picture behind the components. On by default for Glass only. */
  picture: boolean;
  /** The light follows the mouse, in a style with an engine. Off unless `light=on`, as it is in an app. */
  light: boolean;
  /** Jelly's mode: see-through (the default) or solid gummy color. */
  jelly: JellyMode;
  /** The look of every field, one of FIELD_LOOKS: a field-* class on the root, as an app puts it on a form. */
  field: FieldLook;
}

export const JELLY_MODES = ["transparent", "opaque"] as const;
export type JellyMode = (typeof JELLY_MODES)[number];

/** The looks of a field, field-* classes: on a field, or on a form for all in it. */
export const FIELD_LOOKS = [
  "box",
  "filled",
  "outline",
  "underline",
  "ghost",
  "solo",
  "solo-filled",
  "solo-inverted",
] as const;
export type FieldLook = (typeof FIELD_LOOKS)[number];

/** The "Colors" dial: one select, since the theme files of @abgin/css can be many. */
export function colorsDial(current: string, label: "shown" | "hidden"): string {
  const choices: [string, string][] = [
    ["own", "Abgineh"],
    ...THEME_FAMILIES.map((f): [string, string] => [f.name, f.label]),
  ];
  const options = choices
    .map(([value, text]) => `<option value="${value}"${value === current ? " selected" : ""}>${text}</option>`)
    .join("");
  const select = (named: string): string =>
    `<select class="select select-sm" id="dial-colors" name="colors"${named}>${options}</select>`;
  return label === "shown"
    ? `<label class="field-label" for="dial-colors">Colors</label>${select("")}`
    : select(' aria-label="Colors"');
}

/**
 * The "Field look" dial of the gallery and the grouping check: one select, since eight looks are too many to stand side by
 * side. Shown with a label of its own, or named for screen readers only, as the dials beside it are.
 */
export function fieldLookDial(current: FieldLook, label: "shown" | "hidden"): string {
  const options = FIELD_LOOKS.map(
    (each) =>
      `<option value="${each}"${each === current ? " selected" : ""}>${each.charAt(0).toUpperCase()}${each.slice(1).replace("-", " ")}</option>`,
  ).join("");
  const select = (named: string): string =>
    `<select class="select select-sm" id="dial-field" name="field"${named}>${options}</select>`;
  return label === "shown"
    ? `<label class="field-label" for="dial-field">Field look</label>${select("")}`
    : select(' aria-label="Field look"');
}

const pick = <T extends string>(values: readonly T[], value: string | null, fallback: T): T =>
  values.find((v) => v === value) ?? fallback;

export function lookFrom(search: string): Look {
  const q = new URLSearchParams(search);
  const design = pick(
    DESIGNS.map(([name]) => name),
    q.get("design"),
    "standard",
  );
  return {
    design,
    theme: pick(["both", ...THEMES], q.get("theme"), "both"),
    colors: pick(COLOR_CHOICES, q.get("colors"), "own"),
    shape: pick(SHAPES, q.get("shape"), "regular"),
    density: pick(DENSITIES, q.get("density"), "regular"),
    dir: pick(["ltr", "rtl"] as const, q.get("dir"), "ltr"),
    picture: q.has("picture") ? q.get("picture") !== "off" : design === "glass",
    light: q.get("light") === "on",
    jelly: pick(JELLY_MODES, q.get("jelly"), "transparent"),
    field: pick(FIELD_LOOKS, q.get("field"), "box"),
  };
}

/** The address of a look; the defaults stay out of it. */
export function searchOf(look: Look, extra: Readonly<Record<string, string>> = {}): string {
  const q = new URLSearchParams();
  if (look.design !== "standard") q.set("design", look.design);
  if (look.theme !== "both") q.set("theme", look.theme);
  if (look.colors !== "own") q.set("colors", look.colors);
  if (look.shape !== "regular") q.set("shape", look.shape);
  if (look.density !== "regular") q.set("density", look.density);
  if (look.dir !== "ltr") q.set("dir", look.dir);
  if (look.picture !== (look.design === "glass")) q.set("picture", look.picture ? "on" : "off");
  if (look.light) q.set("light", "on");
  if (look.jelly !== "transparent") q.set("jelly", look.jelly);
  if (look.field !== "box") q.set("field", look.field);
  for (const [name, value] of Object.entries(extra)) q.set(name, value);
  return q.size ? `?${q.toString()}` : "";
}

/** Puts a region in a language and a theme (`auto` follows the system), with the dials, the way an application would. */
export function applyLook(root: HTMLElement, look: Look, theme: ThemeName | "auto"): void {
  const family = THEME_FAMILIES.find((f) => f.name === look.colors);
  if (family) loadThemes(root.ownerDocument);
  root.dataset["scheme"] = theme;
  configure(
    {
      style: look.design,
      // A family's own name follows the system, as auto does.
      theme: family ? (theme === "auto" ? family.name : family[theme]) : theme,
      shape: look.shape,
      density: look.density,
      direction: look.dir,
      quality: "lite",
      // Jelly's opaque mode is the framework's reduced transparency.
      transparency: look.design === "jelly" && look.jelly === "opaque" ? "reduced" : null,
    },
    { root },
  );
  // Regular is where every language starts, so it leaves the dial to the language: one may start rounder or denser.
  if (look.shape === "regular") root.removeAttribute("data-shape");
  if (look.density === "regular") root.removeAttribute("data-density");
  root.classList.toggle("picture", look.picture);
  for (const each of FIELD_LOOKS) root.classList.toggle(`field-${each}`, each === look.field && each !== "box");
}

export interface Choice {
  readonly color?: string;
  readonly size?: string;
  readonly variant?: string;
  readonly shape?: string;
  readonly option?: string;
  readonly state?: string;
  /** Show the menus, popovers and dialogs open, in place, so they can be looked at without clicking. */
  readonly open?: boolean;
  /** Where a tooltip, popover or menu goes beside its control (data-placement): the side, and along it. */
  readonly side?: string;
  readonly align?: string;
  /** How long a hold-to-confirm button is held, in milliseconds (data-hold). */
  readonly hold?: string;
}

/** The hold times a card offers, for specimens with a button you hold. */
export const HOLDS = [
  ["600", "0.6 s"],
  ["1200", "1.2 s"],
  ["2000", "2 s"],
] as const;
/** Whether the component shows a button you hold to confirm. */
export const holds = (c: Component): boolean => /\sdata-hold[\s=>]/.test(specimenOf(c).html);

/** The sides and alignments of a panel beside its control, with the words the card shows. */
export const SIDES = [
  ["block-start", "Top"],
  ["block-end", "Bottom"],
  ["inline-start", "Start"],
  ["inline-end", "End"],
] as const;
export const ALIGNS = [
  ["start", "Start"],
  ["center", "Center"],
  ["end", "End"],
] as const;
/** Where each placeable panel goes when nothing is chosen. */
const PLACED: Readonly<Record<string, readonly [string, string]>> = {
  tooltip: ["block-start", "center"],
  popover: ["block-end", "start"],
  dropdown: ["block-end", "start"],
};
export const placedAt = (c: Component): readonly [string, string] | undefined => PLACED[c.base];

/** Whether the component has a panel that opens: a popover or a dialog. The menus in a table's rows are not its own. */
export const opens = (c: Component): boolean =>
  // A data table's row menus, and a swap's menu, which shows its icon turn as it opens: closed until you open them.
  c.base !== "data-table" && c.base !== "swap" && /\spopover[\s=>]|<dialog[\s>]/.test(specimenOf(c).html);

/** The component's markup with what is chosen: on every element that carries its base class, as the docs do. */
export function markup(c: Component, choice: Choice): DocumentFragment {
  const template = document.createElement("template");
  const s = specimenOf(c);
  template.innerHTML = s.html;
  drawHugeicons(template.content);
  drawIcons(template.content);
  const root = template.content;
  // The markup has no picture of its own, and a cropper without one is an empty box.
  for (const cropper of root.querySelectorAll(".cropper:not(:has(img))")) {
    const picture = document.createElement("img");
    picture.src = cabin(false);
    picture.alt = "A cabin by a lake on a summer day";
    cropper.prepend(picture);
  }
  const m = c.modifiers;
  const swap = (element: Element, family: readonly string[], word: string): void => {
    for (const each of family) element.classList.remove(`${c.base}-${each}`);
    if (word && word !== "md") element.classList.add(`${c.base}-${word}`);
  };
  for (const element of root.querySelectorAll(`[class~="${c.base}"]`)) {
    if (choice.color !== undefined) swap(element, COLORS, choice.color);
    if (choice.size !== undefined) swap(element, m.size, choice.size);
    if (choice.variant !== undefined) swap(element, m.variant, choice.variant);
    if (choice.shape !== undefined) swap(element, m.shape, choice.shape);
    if (choice.option) element.classList.add(`${c.base}-${choice.option}`);
  }
  if (choice.state) s.states?.[choice.state]?.(root);
  if (choice.hold)
    for (const button of root.querySelectorAll("[data-hold]")) button.setAttribute("data-hold", choice.hold);
  const placed = placedAt(c);
  if (placed && (choice.side || choice.align))
    for (const panel of root.querySelectorAll(".tooltip[popover], .popover[popover], .dropdown-menu[popover]"))
      panel.setAttribute("data-placement", `${choice.side ?? placed[0]} ${choice.align ?? placed[1]}`);
  // Clay's own pictures, where a picture belongs; they show only in Clay.
  dress(root);
  if (choice.open) {
    // In the page's flow rather than the top layer: as many can be open as the gallery shows.
    for (const panel of root.querySelectorAll("[popover]")) {
      // A tooltip has its own way to stay open, beside its control, with its arrow.
      if (panel.classList.contains("tooltip")) {
        panel.classList.add("tooltip-open");
        continue;
      }
      panel.removeAttribute("popover");
      panel.classList.add("g-open");
      // Its button shows that it is open, as the script would say.
      if (panel.id) root.querySelector(`[popovertarget="${panel.id}"]`)?.setAttribute("aria-expanded", "true");
    }
    for (const dialog of root.querySelectorAll("dialog")) {
      dialog.setAttribute("open", "");
      dialog.classList.add("g-open");
    }
  }
  return root;
}

const REFERENCES = [
  "for",
  "aria-controls",
  "aria-labelledby",
  "aria-describedby",
  "aria-owns",
  "aria-activedescendant",
  "aria-details",
  "aria-errormessage",
  "popovertarget",
  "commandfor",
  "list",
  "form",
  "headers",
];

/** Gives every id (and every radio group and accordion) a suffix, so the same markup can be on the page many times. */
export function uniquify(root: DocumentFragment | Element, suffix: string): void {
  const ids = new Set<string>();
  for (const element of root.querySelectorAll("[id]")) {
    ids.add(element.id);
    element.id = `${element.id}-${suffix}`;
  }
  for (const name of REFERENCES)
    for (const element of root.querySelectorAll(`[${name}]`)) {
      const value = element.getAttribute(name) ?? "";
      element.setAttribute(
        name,
        value
          .split(/\s+/)
          .map((token) => (ids.has(token) ? `${token}-${suffix}` : token))
          .join(" "),
      );
    }
  for (const element of root.querySelectorAll("a[href^='#']")) {
    const target = element.getAttribute("href")?.slice(1) ?? "";
    if (ids.has(target)) element.setAttribute("href", `#${target}-${suffix}`);
  }
  for (const element of root.querySelectorAll("input[type=radio][name], details[name]"))
    element.setAttribute("name", `${element.getAttribute("name") ?? ""}-${suffix}`);
}

export const title = (name: string): string =>
  KINDS.get(name)?.title ??
  (
    {
      appbar: "App bar",
      join: "Button group",
      kbd: "Keyboard key",
      list: "Grouped list",
      search: "Search field",
      segmented: "Segmented control",
      shell: "Application shell",
      swipe: "Swipe actions",
      tabbar: "Tab bar",
    } as Record<string, string>
  )[name] ??
  (name.charAt(0).toUpperCase() + name.slice(1)).replace(/-/g, " ");

/** People the demo "server" knows. */
const PEOPLE = [
  "Mina Rahimi",
  "Arash Karimi",
  "Sara Ahmadi",
  "Reza Moradi",
  "Neda Jafari",
  "Omid Tavakoli",
  "Leila Hosseini",
  "Kian Safavi",
  "Parisa Nouri",
  "Dariush Kamali",
  "Shirin Azadi",
  "Babak Farahani",
];

/**
 * Answers `abgin:options` the way an application would: a moment later, four people at a time, with `data-more` while
 * there are more. The framework itself never fetches.
 */
export function answerOptions(doc: Document): void {
  const pages = new WeakMap<HTMLElement, number>();
  doc.addEventListener("abgin:options", (event) => {
    const box = event.target as HTMLElement;
    const { query, more } = (event as CustomEvent<{ query: string; more: boolean }>).detail;
    const page = more ? (pages.get(box) ?? 1) + 1 : 1;
    pages.set(box, page);
    setTimeout(() => {
      const found = PEOPLE.filter((name) => name.toLowerCase().includes(query.toLowerCase()));
      const shown = found.slice(0, page * 4);
      box.toggleAttribute("data-more", shown.length < found.length);
      const select = box.querySelector("select");
      if (select) {
        const kept = [...select.selectedOptions].filter((option) => option.value && !shown.includes(option.value));
        const first = [...select.options].find((option) => !option.value);
        select.replaceChildren(
          ...(first ? [first] : []),
          ...kept,
          ...shown.map((name) => new Option(name, name, false, select.value === name)),
        );
      }
      const list = box.querySelector<HTMLInputElement>("input[aria-controls]")?.list ?? box.querySelector("datalist");
      list?.replaceChildren(...shown.map((name) => new Option("", name)));
    }, 600);
  });
}
