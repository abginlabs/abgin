// The theme builder: make a theme file by changing what you see. The whole page wears the theme being made, in one
// mode at a time and in the style chosen; @abgin/css/theme-file writes its CSS as it changes, through the same engine
// a build uses, so what the page shows is what the file makes. The theme stays in the address and on the device.

import themeList from "@abgin/css/themes.json" with { type: "json" };
import tokenJson from "@abgin/css/tokens.json" with { type: "json" };
import {
  COLOR_FORMATS,
  formatHex,
  formatOklch,
  parseColor,
  toOklch,
  writeColor,
  type ColorFormat,
  type Oklch,
  type TokenData,
} from "@abgin/css/theme";
import {
  checkThemeFile,
  DEFAULTS,
  resolveThemeFile,
  STYLE_OWN,
  themeFileCss,
  themeFileIn,
  writeThemeFile,
  type FieldLook,
  type ResolvedTheme,
  type ThemeFile,
} from "@abgin/css/theme-file";
import { createScope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "@abgin/ui/announce";
import { autoInit } from "@abgin/ui/auto";
import { mountClipboard } from "@abgin/ui/clipboard";
import { drawHugeicons } from "./hugeicons.ts";
import { PREVIEW } from "./looks-preview.ts";
import { fileOf, type FileKind } from "./theme-export.ts";
import { deal, fit, MOODS, settle } from "./theme-shuffle.ts";

type Mode = "light" | "dark";
type Colors = Record<string, string>;
/** The theme file while it is made: the same keys as a ThemeFile, which the page changes in place. */
interface Draft {
  name: string;
  label?: string;
  native?: string;
  description?: string;
  extends?: string;
  light?: Colors | false;
  dark?: Colors | false;
  radius?: Record<string, string>;
  size?: Record<string, string>;
  border?: Record<string, string>;
  depth?: number;
  noise?: number;
  font?: Record<string, string>;
  motion?: { speed?: number };
  glass?: { opacity?: number; blur?: string; saturation?: number };
  field?: FieldLook;
}

const tokens = tokenJson as unknown as TokenData;
interface Family {
  readonly name: string;
  readonly label: string;
  readonly css: string;
}
const FAMILIES: readonly Family[] = (themeList as { themes: Family[] }).themes;
const READY_FILES = import.meta.glob<ThemeFile>("../../../packages/css/dist/themes/*.theme.json", {
  import: "default",
  eager: true,
});
const READY: Record<string, ThemeFile> = Object.fromEntries(
  Object.entries(READY_FILES).map(([path, file]) => [/([\w-]+)\.theme\.json$/.exec(path)?.[1] ?? "", file]),
);
const THEME_CSS = import.meta.glob<string>("../../../packages/css/dist/themes/*.css", {
  query: "?inline",
  import: "default",
  eager: true,
});

const STYLES = [
  ["standard", "Standard"],
  ["glass", "Glass"],
  ["neumorphism", "Neumorphism"],
  ["clay", "Clay"],
  ["jelly", "Jelly"],
  ["skeuo", "Skeuo"],
] as const;

/** The colors, in the words of the page: the main four first, then the rest under "All colors". */
const MAIN = [
  ["primary", "Main", "Buttons, links, and what is chosen"],
  ["secondary", "Second", "A second color for quieter accents"],
  ["accent", "Accent", "Highlights and small touches"],
  ["base-100", "Page", "The page and its cards"],
] as const;
const MORE = [
  ["neutral", "Neutral"],
  ["info", "Info"],
  ["success", "Success"],
  ["warning", "Warning"],
  ["error", "Error"],
  ["base-200", "Region"],
  ["base-300", "Well"],
  ["base-content", "Text"],
  ["muted", "Quiet text"],
  ["border", "Border"],
  ["border-strong", "Strong border"],
  ["scrim", "Dim layer"],
  ["primary-content", "Text on main"],
  ["secondary-content", "Text on second"],
  ["accent-content", "Text on accent"],
  ["neutral-content", "Text on neutral"],
  ["info-content", "Text on info"],
  ["success-content", "Text on success"],
  ["warning-content", "Text on warning"],
  ["error-content", "Text on error"],
] as const;
const LABEL: Record<string, string> = Object.fromEntries([...MAIN, ...MORE].map(([key, label]) => [key, label]));
/** The looks of the fields, by their short names. */
const FIELD_LOOKS: readonly (readonly [FieldLook, string])[] = [
  ["box", "Box"],
  ["filled", "Filled"],
  ["outline", "Outline"],
  ["underline", "Underline"],
  ["ghost", "Ghost"],
  ["solo", "Solo"],
  ["solo-filled", "Solo filled"],
  ["solo-inverted", "Inverted"],
];
const FONT_NAMES = [
  ["", "Default"],
  ["system", "System"],
  ["rounded", "Rounded"],
  ["serif", "Serif"],
  ["mono", "Mono"],
] as const;

const STORE = "abgin-theme-builder";
const page = document.getElementById("page") as HTMLElement;
const body = document.getElementById("tb-panel-body") as HTMLElement;
const stage = document.getElementById("tb-stage") as HTMLElement;
const nameInput = document.getElementById("tb-name") as HTMLInputElement;
const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
const round = (value: number, places = 3): number => Number(value.toFixed(places));
const rem = (value: string | undefined, fallback: string): number => {
  const text = value ?? fallback;
  const n = Number.parseFloat(text);
  return text.endsWith("px") ? n / 16 : n;
};
/** Six hex digits, only to tell whether two colors look the same on a screen: never kept or shown. */
const hexOf = (value: string | undefined): string => {
  const color = value ? parseColor(value) : null;
  return color ? formatHex(color).slice(0, 7).toLowerCase() : "";
};
/** A color as the theme keeps it: oklch(). */
const oklchOf = (value: string | undefined): string => {
  const color = value ? parseColor(value) : null;
  return color ? formatOklch(color) : "oklch(0% 0 0)";
};
/** A short oklch() for the panel's rows: enough to tell colors apart, the full code is in the picker. */
const shortOklch = (value: string | undefined): string => {
  const color = value ? parseColor(value) : null;
  return color
    ? `oklch(${String(Math.round(color.l * 100))}% ${color.c.toFixed(2)} ${String(Math.round(color.c < 0.005 ? 0 : color.h))})`
    : "";
};

// ---- The ready-made themes' own CSS, for their color bars ----

const ready = document.createElement("style");
ready.textContent = FAMILIES.map((f) => THEME_CSS[`../../../packages/css/dist/${f.css}`] ?? "").join("\n");
document.head.append(ready);
const own = document.createElement("style");
own.dataset["abginTheme"] = "builder";
document.head.append(own);

// ---- The state: the file, the mode and the style, kept in the address and on the device ----

const builtInPrimary = tokens.themes.light.tokens["--ab-color-primary"] ?? "oklch(54.6% 0.215 262.9)";
const START: Draft = { name: "my-theme", light: { primary: oklchOf(builtInPrimary) } };

function encode(draft: Draft): string {
  const bytes = new TextEncoder().encode(JSON.stringify(draft));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
function decode(text: string): unknown {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))) as unknown;
}
/**
 * A file read from the address, the device or a file someone opens: a copy that the page may change. What the page
 * kept itself before colors were oklch() only (`older`) has its hex colors turned into the same colors in oklch().
 */
function draftOf(input: unknown, older = false): Draft | null {
  if (typeof input !== "object" || input === null) return null;
  const copy = structuredClone(input) as Draft & { $schema?: string; version?: number };
  delete copy.$schema;
  delete copy.version;
  if (older)
    for (const m of ["light", "dark"] as const) {
      const given = copy[m];
      if (given)
        for (const [key, value] of Object.entries(given))
          if (typeof value === "string") given[key] = toOklch(value) ?? value;
    }
  if (checkThemeFile(copy).problems.length) return null;
  // "style" is how a file with every option says the style keeps its own: the builder leaves it out, as it means.
  for (const [part, value] of Object.entries(copy.font ?? {}))
    if (value === STYLE_OWN) Reflect.deleteProperty(copy.font ?? {}, part);
  if (copy.font && !Object.keys(copy.font).length) delete copy.font;
  for (const m of ["light", "dark"] as const) {
    const given = copy[m];
    if (given)
      for (const key of ["separator", "connector"]) if (given[key] === STYLE_OWN) Reflect.deleteProperty(given, key);
  }
  return copy;
}

const asked = new URLSearchParams(location.search);
const saved = ((): { draft?: unknown; style?: string; mode?: string } => {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "{}") as { draft?: unknown; style?: string; mode?: string };
  } catch {
    return {};
  }
})();
let draft: Draft = ((): Draft => {
  const fromAddress = asked.get("t");
  if (fromAddress)
    try {
      const d = draftOf(decode(fromAddress), true);
      if (d) return d;
    } catch {
      /* A broken link opens what the device keeps. */
    }
  return draftOf(saved.draft, true) ?? structuredClone(START);
})();
let style: string = asked.get("style") ?? saved.style ?? "standard";
if (!STYLES.some(([name]) => name === style)) style = "standard";
// The sun, the moon and the screen: the page in light, in dark, or as the device is set. The device's setting is the
// start. The modes the theme file has are another choice, made in the panel.
type Choice = Mode | "system";
const device = matchMedia("(prefers-color-scheme: dark)");
const askedMode = asked.get("mode") ?? saved.mode;
let choice: Choice = askedMode === "light" || askedMode === "dark" ? askedMode : "system";
const deviceMode = (): Mode => (device.matches ? "dark" : "light");
let mode: Mode = choice === "system" ? deviceMode() : choice;
const CHOICE_WORDS: Record<Choice, string> = { light: "Light", dark: "Dark", system: "System" };

/** The modes the file has: both, or only one. */
const modes = (): Mode[] => (["light", "dark"] as const).filter((m) => draft[m] !== false);
/** The colors the file gives the mode shown, made if it gives none yet. */
function colors(): Colors {
  const current = draft[mode];
  if (current) return current;
  const made: Colors = {};
  draft[mode] = made;
  return made;
}
/** Empty groups go, so the file says only what it changes. */
function tidy(d: Draft): Draft {
  const out = structuredClone(d) as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(out)) {
    if (value === undefined || value === "") Reflect.deleteProperty(out, key);
    else if (typeof value === "object" && value !== null && !Object.keys(value).length)
      Reflect.deleteProperty(out, key);
  }
  return out as unknown as Draft;
}

// ---- Undo and redo ----

const past: string[] = [];
const future: string[] = [];
let last = JSON.stringify(tidy(draft));
function remember(): void {
  const now = JSON.stringify(tidy(draft));
  if (now === last) return;
  past.push(last);
  if (past.length > 100) past.shift();
  future.length = 0;
  last = now;
}
function travel(from: string[], to: string[]): void {
  const state = from.pop();
  if (state === undefined) return;
  to.push(last);
  last = state;
  draft = JSON.parse(state) as Draft;
  if (!modes().includes(mode)) mode = modes()[0] ?? "light";
  render();
}

// ---- The page: the panel, the preview and the style picker ----

const range = (id: string, label: string, min: number, max: number, step: number, help = ""): string => `
  <div class="field tb-dial">
    <div class="tb-dial-head">
      <label class="field-label" for="${id}">${label}</label>
      <output class="tb-dial-value" for="${id}" id="${id}-value"></output>
    </div>
    <input class="range range-sm" type="range" id="${id}" min="${String(min)}" max="${String(max)}" step="${String(step)}"${help ? ` aria-describedby="${id}-help"` : ""} />
    ${help ? `<p class="field-help tb-dial-help" id="${id}-help">${help}</p>` : ""}
  </div>`;

const fontChoice = (group: string, label: string): string => `
  <div class="field tb-font">
    <label class="field-label" for="tb-font-${group}">${label}</label>
    <select class="select select-sm" id="tb-font-${group}" name="tb-font-${group}">${FONT_NAMES.map(
      ([value, text]) => `<option value="${value}">${text}</option>`,
    ).join("")}</select>
  </div>`;

const colorRow = (key: string, label: string, help = "", lockable = false): string => `
  <li class="tb-color" data-key="${key}"${help ? ` title="${help}"` : ""}>
    <button type="button" class="color-well tb-well" id="tb-c-${key}" aria-expanded="false" aria-controls="tb-pick" aria-describedby="tb-c-${key}-state"></button>
    <label class="tb-color-name" for="tb-c-${key}">${label}</label>
    <span class="tb-color-state" id="tb-c-${key}-state"></span>
    <button type="button" class="btn btn-ghost btn-xs btn-circle tb-reset" data-reset="${key}" aria-label="Work ${label.toLowerCase()} out again" hidden>
      <span data-icon="arrow-turn-backward" aria-hidden="true"></span>
    </button>
    ${
      lockable
        ? `<button type="button" class="btn btn-ghost btn-xs btn-circle tb-lock swap" data-lock="${key}" aria-pressed="false" aria-label="Keep ${label.toLowerCase()} when shuffling">
      <span data-icon="square-unlock-02" aria-hidden="true"></span><span data-icon="square-lock-02" aria-hidden="true"></span>
    </button>`
        : ""
    }
  </li>`;

body.innerHTML = `
  <section class="tb-section" data-tab="start" aria-labelledby="tb-h-start">
    <h2 class="tb-heading" id="tb-h-start">Start from</h2>
    <ul class="list list-xs tb-starts" id="tb-starts"></ul>
    <button type="button" class="btn btn-sm btn-ghost tb-open" id="tb-open">
      <span data-icon="file-import" aria-hidden="true"></span>Open a theme file
    </button>
    <input type="file" id="tb-file" accept=".json,application/json" hidden />
  </section>

  <section class="tb-section" data-tab="colors" aria-labelledby="tb-h-colors">
    <h2 class="tb-heading" id="tb-h-colors">Colors <span class="tb-heading-note" id="tb-colors-mode"></span></h2>
    <ul class="tb-colors">${MAIN.map(([key, label, help]) => colorRow(key, label, help, true)).join("")}</ul>
    <details class="tb-more" id="tb-all">
      <summary class="tb-more-summary">All colors</summary>
      <ul class="tb-colors">${MORE.map(([key, label]) => colorRow(key, label)).join("")}</ul>
    </details>
    <fieldset class="tb-modes">
      <legend class="field-label">Light, dark or both</legend>
      <div class="segmented segmented-block segmented-sm">
        <label class="segmented-item"><input type="radio" name="tb-modes" value="both" />Both</label>
        <label class="segmented-item"><input type="radio" name="tb-modes" value="light" />Light only</label>
        <label class="segmented-item"><input type="radio" name="tb-modes" value="dark" />Dark only</label>
      </div>
    </fieldset>
  </section>

  <section class="tb-section" data-tab="shape" aria-labelledby="tb-h-shape">
    <div class="tb-heading-row">
      <h2 class="tb-heading" id="tb-h-shape">Shape</h2>
      <button type="button" class="btn btn-ghost btn-xs btn-circle tb-lock swap" data-lock="shape" aria-pressed="false" aria-label="Keep the shape when shuffling">
        <span data-icon="square-unlock-02" aria-hidden="true"></span><span data-icon="square-lock-02" aria-hidden="true"></span>
      </button>
    </div>
    ${range("tb-corners", "Corners", 0, 2, 0.05)}
    ${range("tb-size", "Size", 0.8, 1.4, 0.04)}
    ${range("tb-lines", "Lines", 1, 4, 1)}
    ${range("tb-depth", "Depth", 0, 2, 0.1)}
    <fieldset class="tb-looks" id="tb-looks">
      <legend class="field-label">Fields</legend>
      <div class="tb-looks-grid">${FIELD_LOOKS.map(
        ([look, label]) => `<label class="tb-look">
          <input class="tb-look-radio" type="radio" name="tb-field" value="${look}" />
          <span class="tb-look-field" inert><input class="input input-sm field-${look}" value="Aa" tabindex="-1" aria-hidden="true" /></span>
          <span class="tb-look-name">${label}</span>
        </label>`,
      ).join("")}</div>
    </fieldset>
  </section>

  <section class="tb-section" data-tab="more" aria-labelledby="tb-h-feel">
    <h2 class="tb-heading" id="tb-h-feel">Feel</h2>
    ${fontChoice("text", "Font")}
    ${fontChoice("title", "Titles")}
    ${range("tb-speed", "Speed", 0.8, 2, 0.1)}
    ${range("tb-glass", "Glass", 0.2, 0.95, 0.05, "How much of the glass you can't see through")}
    <details class="tb-more" id="tb-fine">
      <summary class="tb-more-summary">Fine-tune</summary>
      <div class="tb-fine">
        ${range("tb-noise", "Grain", 0, 1, 0.05, "Colors aim higher with it, so text still reads")}
        ${range("tb-r-box", "Corners of cards", 0, 3, 0.125)}
        ${range("tb-r-control", "Corners of controls", 0, 2, 0.0625)}
        ${range("tb-r-small", "Corners of small marks", 0, 1, 0.0625)}
        ${range("tb-s-control", "Size of controls", 0.2, 0.35, 0.01)}
        ${range("tb-s-small", "Size of checks and dots", 0.2, 0.35, 0.01)}
        ${range("tb-s-space", "Space between things", 0.2, 0.35, 0.01)}
        ${range("tb-strong", "Strong lines", 1, 6, 1)}
        ${range("tb-blur", "Glass blur", 0, 40, 1)}
        ${range("tb-saturation", "Glass color", 1, 2.5, 0.1)}
        ${fontChoice("code", "Code")}
        <div class="field">
          <label class="field-label" for="tb-label">Name people see</label>
          <input class="input input-sm" id="tb-label" autocomplete="off" />
        </div>
        <div class="field">
          <label class="field-label" for="tb-native">Name in its own language</label>
          <input class="input input-sm" id="tb-native" autocomplete="off" dir="auto" />
        </div>
        <div class="field">
          <label class="field-label" for="tb-description">Description</label>
          <input class="input input-sm" id="tb-description" autocomplete="off" />
        </div>
      </div>
    </details>
  </section>`;

// The templates: Abgineh, the built-in one, and every ready-made theme, as a thin bar of its colors and its name.
const startItem = (value: string, label: string, theme: string): string =>
  `<li><label class="list-item tb-start">
  <span class="list-content"><span class="tb-bar" data-theme="${theme}" aria-hidden="true">${[
    "primary",
    "secondary",
    "accent",
    "base-300",
  ]
    .map((c) => `<i style="--tb-bar: var(--ab-color-${c})"></i>`)
    .join("")}</span><span class="list-title">${escape(label)}</span></span>
  <input class="list-check" type="radio" name="tb-start" value="${value}" />
</label></li>`;
$("tb-starts").innerHTML = [
  startItem("", "Abgineh", "light"),
  ...FAMILIES.map((f) => startItem(f.name, f.label, `${f.name}-light`)),
].join("");

$("tb-styles").innerHTML = STYLES.map(
  ([name, label]) =>
    `<label class="segmented-item"><input type="radio" name="tb-style" value="${name}" />${label}</label>`,
).join("");

// The screen: the booking app of the looks page, and a card of messages and states, so every color shows on
// something. Each piece says which color it shows, for "touch a piece to change it".
stage.innerHTML = `${PREVIEW}
<div class="tb-kit">
  <section class="card" aria-labelledby="tb-kit-title" data-edit="base-100">
    <div class="card-body">
      <div class="tb-kit-head">
        <h3 class="card-title" id="tb-kit-title" data-edit="base-content">Trip status</h3>
        <span class="badge badge-soft badge-secondary" data-edit="secondary">Shared</span>
      </div>
      <div class="tb-kit-alerts">
        <p class="alert alert-soft alert-info alert-sm" data-edit="info">Check-in opens at 3 pm.</p>
        <p class="alert alert-soft alert-success alert-sm" data-edit="success">Your room is paid.</p>
        <p class="alert alert-soft alert-warning alert-sm" data-edit="warning">Two rooms left this weekend.</p>
        <p class="alert alert-soft alert-error alert-sm" data-edit="error">The boat is booked on Sunday.</p>
      </div>
      <div class="tb-kit-row">
        <label class="tb-kit-label" for="tb-kit-progress">Packing</label>
        <progress class="progress progress-secondary" id="tb-kit-progress" value="60" max="100" data-edit="secondary">60%</progress>
      </div>
      <div class="tb-kit-row">
        <label class="tb-kit-label" for="tb-kit-range">Budget</label>
        <input class="range range-sm range-accent" type="range" id="tb-kit-range" value="40" data-edit="accent" />
      </div>
      <div class="tb-kit-tags">
        <span class="badge badge-accent" data-edit="accent">Lake view</span>
        <span class="badge badge-neutral" data-edit="neutral">Pets OK</span>
        <span class="badge badge-outline" data-edit="border">Quiet</span>
      </div>
      <p class="tb-kit-note" data-edit="muted">Prices include taxes and fees.</p>
    </div>
  </section>
  <section class="card tb-kit-form" aria-labelledby="tb-form-title" data-edit="base-100">
    <div class="card-body">
      <h3 class="card-title" id="tb-form-title" data-edit="base-content">Your details</h3>
      <div class="field">
        <label class="field-label" for="tb-form-name">Full name</label>
        <input class="input" id="tb-form-name" placeholder="As on your ID" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field-label" for="tb-form-email">Email</label>
        <input class="input" id="tb-form-email" type="email" value="jamie@example.com" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field-label" for="tb-form-room">Room</label>
        <select class="select" id="tb-form-room"><option>Lake view, two beds</option><option>Garden view</option></select>
      </div>
      <div class="field">
        <label class="field-label" for="tb-form-phone">Phone</label>
        <input class="input" id="tb-form-phone" type="tel" value="555 01" aria-invalid="true" aria-describedby="tb-form-phone-error" autocomplete="off" />
        <p class="field-error" id="tb-form-phone-error">Add the rest of the number.</p>
      </div>
    </div>
  </section>
</div>`;
const PIECES: readonly (readonly [string, string])[] = [
  [".btn-primary, .badge-primary, .toggle", "primary"],
  [".avatar", "neutral"],
  [".input, .stepper, .select", "field"],
  [".list-subtitle, .card-body > p", "muted"],
  [".card-title, .list-title", "base-content"],
  [".navbar, .card", "base-100"],
];
for (const [selector, key] of PIECES)
  for (const piece of stage.querySelectorAll<HTMLElement>(selector)) piece.dataset["edit"] ??= key;
stage.dataset["edit"] = "base-200";

// ---- Showing the theme ----

let theme: ResolvedTheme | null = null;
let shownName = draft.name;
const READY_THEMES = READY;

/** What the theme's text-color rules moved, in the mode shown: the colors the file gives that don't read as given. */
function moved(): string[] {
  const values = theme?.modes[mode]?.values;
  const given = draft[mode];
  if (!values || !given) return [];
  return Object.entries(given)
    .filter(([key, value]) => {
      const now = values.get(`--ab-color-${key}`);
      return now !== undefined && parseColor(value) && hexOf(value) !== hexOf(now);
    })
    .map(([key]) => key);
}

function readLine(problems: readonly string[]): void {
  const text = $("tb-read-text");
  const icon = $("tb-read-icon");
  const fix = $("tb-fix") as HTMLButtonElement;
  const changed = problems.length ? [] : moved();
  const line = $("tb-read");
  if (problems.length) {
    line.dataset["state"] = "problem";
    text.textContent =
      problems.length > 1 ? `${problems[0] ?? ""} (and ${String(problems.length - 1)} more)` : (problems[0] ?? "");
  } else if (changed.length) {
    line.dataset["state"] = "moved";
    const names = changed.map((key) => LABEL[key] ?? key);
    text.textContent = `${names.join(", ")} ${changed.length > 1 ? "move" : "moves"} a little, so ${changed.length > 1 ? "their" : "its"} text reads at ${draft.noise ? "4.5:1 under the grain" : "4.5:1"}.`;
  } else {
    line.dataset["state"] = "good";
    text.textContent = draft.noise
      ? "Every text reads at 4.5:1 or more, under the grain too."
      : "Every text reads at 4.5:1 or more.";
  }
  icon.innerHTML = `<span data-icon="${line.dataset["state"] === "good" ? "checkmark-circle-02" : "alert-02"}"></span>`;
  drawHugeicons(icon);
  fix.hidden = !changed.length;
}

function render(): void {
  // A theme with both modes shows the one chosen; a theme of one mode, that one.
  if (modes().length === 2) mode = choice === "system" ? deviceMode() : choice;
  const file = tidy(draft);
  const { problems } = checkThemeFile(file);
  const words = problems.map((p) => (p.path ? `${p.path}: ${p.message}` : p.message));
  if (!problems.length) {
    try {
      const asFile = file as unknown as ThemeFile;
      theme = resolveThemeFile(asFile, tokens, { themes: READY_THEMES });
      own.textContent = themeFileCss(asFile, tokens, { themes: READY_THEMES });
      shownName = file.name;
    } catch (error) {
      words.push((error as Error).message);
    }
  }
  nameInput.setAttribute("aria-invalid", String(problems.some((p) => p.path === "name")));
  page.dataset["theme"] = `${shownName}-${mode}`;
  // The page around it wears the theme too, so what shows past the screen's edge, like the room kept for a scrollbar
  // while the modal is open, is in its colors.
  document.documentElement.dataset["theme"] = page.dataset["theme"];
  page.dataset["style"] = style;
  document.documentElement.style.colorScheme = mode;
  // Its fill as well: a style such as Neumorphism has a page color of its own, which the page's root, outside the
  // style, does not have, and the room beside the scrollbar shows the root's.
  document.documentElement.style.backgroundColor = getComputedStyle(page).backgroundColor;
  readLine([...words, ...(theme?.problems ?? [])]);
  syncPanel();
  syncUse(file);
  // The address and the device keep it.
  const q = new URLSearchParams({ t: encode(file) });
  if (style !== "standard") q.set("style", style);
  q.set("mode", choice);
  history.replaceState(null, "", `?${q.toString()}`);
  try {
    localStorage.setItem(STORE, JSON.stringify({ draft: file, style, mode: choice }));
  } catch {
    /* A private window keeps it in the address only. */
  }
  ($("tb-undo") as HTMLButtonElement).disabled = !past.length;
  ($("tb-redo") as HTMLButtonElement).disabled = !future.length;
}

const setValue = (id: string, value: number, shown: string): void => {
  const input = $(id) as HTMLInputElement;
  if (document.activeElement !== input) input.value = String(value);
  $(`${id}-value`).textContent = shown;
};
const percent = (value: number): string => `${String(Math.round(value * 100))}%`;

function syncPanel(): void {
  const values = theme?.modes[mode]?.values;
  const given = theme?.given[mode];
  const mine = draft[mode] || {};
  for (const row of body.querySelectorAll<HTMLElement>(".tb-color")) {
    const key = row.dataset["key"] ?? "";
    const value = values?.get(`--ab-color-${key}`);
    const well = row.querySelector<HTMLElement>(".tb-well");
    if (well && value) well.style.setProperty("--ab-color-well-color", value);
    const state = mine[key] !== undefined ? "set" : given?.has(key as never) ? "template" : "auto";
    row.dataset["state"] = state;
    const label = row.querySelector(".tb-color-state");
    if (label)
      label.textContent =
        state === "set"
          ? shortOklch(mine[key])
          : state === "template"
            ? `From ${FAMILIES.find((f) => f.name === draft.extends)?.label ?? "the template"}`
            : "Worked out";
    const reset = row.querySelector<HTMLElement>(".tb-reset");
    if (reset) reset.hidden = state !== "set";
  }
  $("tb-colors-mode").textContent = mode === "dark" ? "in dark" : "in light";
  const both = modes().length === 2;
  const onlyOne = draft.light === false ? "dark" : draft.dark === false ? "light" : "both";
  for (const radio of body.querySelectorAll<HTMLInputElement>('input[name="tb-modes"]'))
    radio.checked = radio.value === onlyOne;
  const switcher = $("tb-mode") as HTMLButtonElement;
  switcher.disabled = !both;
  // A theme of one mode shows that mode, whatever was chosen.
  const shown: Choice = both ? choice : mode;
  switcher.setAttribute("data-abgin-theme-choice", shown);
  switcher.setAttribute("aria-label", `Theme: ${CHOICE_WORDS[shown]}`);
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="tb-start"]'))
    radio.checked = radio.value === (draft.extends ?? "");
  for (const bar of document.querySelectorAll<HTMLElement>(".tb-bar")) {
    const value = bar.closest(".tb-start")?.querySelector("input")?.value ?? "";
    bar.dataset["theme"] = value ? `${value}-${mode}` : mode;
  }
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="tb-style"]'))
    radio.checked = radio.value === style;
  if (document.activeElement !== nameInput) nameInput.value = draft.name;
  syncPicker();

  const corners = rem(draft.radius?.["box"], DEFAULTS.radius.box);
  setValue("tb-corners", corners, percent(corners));
  const size = rem(draft.size?.["control"], DEFAULTS.size.control) / 0.25;
  setValue("tb-size", size, percent(size));
  const lines = rem(draft.border?.["width"], DEFAULTS.border.width) * 16;
  setValue("tb-lines", lines, `${String(round(lines))} px`);
  const depth = draft.depth ?? DEFAULTS.depth;
  setValue("tb-depth", depth, depth === 0 ? "Flat" : percent(depth));
  const speed = draft.motion?.speed ?? DEFAULTS.motion.speed;
  setValue("tb-speed", speed, speed === 1 ? "As built" : speed > 1 ? "Quicker" : "Calmer");
  const glass = draft.glass?.opacity ?? DEFAULTS.glass.opacity;
  setValue("tb-glass", glass, percent(glass));
  const noise = draft.noise ?? 0;
  setValue("tb-noise", noise, noise ? percent(noise) : "None");
  for (const [id, group, key] of [
    ["tb-r-box", "radius", "box"],
    ["tb-r-control", "radius", "control"],
    ["tb-r-small", "radius", "small"],
    ["tb-s-control", "size", "control"],
    ["tb-s-small", "size", "small"],
    ["tb-s-space", "size", "space"],
  ] as const) {
    const fallback = (DEFAULTS[group] as Record<string, string>)[key] ?? "0";
    const value = rem(draft[group]?.[key], fallback);
    setValue(id, value, `${String(round(value, 4))} rem`);
  }
  const strong = rem(draft.border?.["strong"], DEFAULTS.border.strong) * 16;
  setValue("tb-strong", strong, `${String(round(strong))} px`);
  const blur = Number.parseFloat(draft.glass?.blur ?? DEFAULTS.glass.blur);
  setValue("tb-blur", blur, `${String(blur)} px`);
  const saturation = draft.glass?.saturation ?? DEFAULTS.glass.saturation;
  setValue("tb-saturation", saturation, percent(saturation));
  for (const radio of body.querySelectorAll<HTMLInputElement>('input[name="tb-field"]'))
    radio.checked = radio.value === (draft.field ?? "box");
  for (const group of ["text", "title", "code"] as const)
    ($(`tb-font-${group}`) as HTMLSelectElement).value = draft.font?.[group] ?? "";
  for (const key of ["label", "native", "description"] as const) {
    const input = $(`tb-${key}`) as HTMLInputElement;
    if (document.activeElement !== input) input.value = draft[key] ?? "";
  }
}

// ---- "Use this theme": the CSS, the file, and the browser call, each to copy or download ----

// The form colors are written in: oklch() as Abgin writes them, or hex or rgb() for a tool that wants those. The theme
// keeps oklch() inside; the choice changes only what you copy or download, here and in the color picker. The device
// keeps the choice.
const FORMAT_STORE = "abgin-theme-builder-format";
const FORMAT_LINE: Record<ColorFormat, string> = {
  oklch: "As Abgin writes them, every color as it is",
  hex: "For tools that take hex; a screen's usual colors only",
  rgb: "For tools that take rgb(); a screen's usual colors only",
};
let format: ColorFormat = ((): ColorFormat => {
  try {
    const kept = localStorage.getItem(FORMAT_STORE) as ColorFormat | null;
    return kept && COLOR_FORMATS.includes(kept) ? kept : "oklch";
  } catch {
    return "oklch";
  }
})();
function syncFormat(): void {
  for (const radio of document.querySelectorAll<HTMLInputElement>(
    'input[name="tb-format"], input[name="tb-pick-format"]',
  ))
    radio.checked = radio.value === format;
}
document.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (input.name !== "tb-format" && input.name !== "tb-pick-format") return;
  format = COLOR_FORMATS.includes(input.value as ColorFormat) ? (input.value as ColorFormat) : "oklch";
  try {
    localStorage.setItem(FORMAT_STORE, format);
  } catch {
    /* A private window forgets it. */
  }
  syncFormat();
  syncPicker();
  syncUse(tidy(draft));
});

// Simple, only what you changed, or Advanced, every option ready to edit (theme-export.ts): both make the same theme.
// The device keeps the choice.
const KIND_STORE = "abgin-theme-builder-file";
const KIND_LINE: Record<FileKind, string> = {
  simple: "Only what you changed",
  advanced: "Every option, ready to edit",
};
let kind: FileKind = ((): FileKind => {
  try {
    return localStorage.getItem(KIND_STORE) === "advanced" ? "advanced" : "simple";
  } catch {
    return "simple";
  }
})();
/** The CSS of both files is the same text: the choice says nothing on the CSS tab. */
let sameCss = true;
function syncKind(): void {
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="tb-use-kind"]'))
    radio.checked = radio.value === kind;
  $("tb-use-kind-line").textContent = KIND_LINE[kind];
  const onCss = $("tb-tab-css").getAttribute("aria-selected") === "true";
  $("tb-use-kind").hidden = onCss && sameCss;
}
$("tb-use-kind").addEventListener("change", (event) => {
  kind = (event.target as HTMLInputElement).value === "advanced" ? "advanced" : "simple";
  try {
    localStorage.setItem(KIND_STORE, kind);
  } catch {
    /* A private window forgets it. */
  }
  syncUse(tidy(draft));
});
// The row shows on the tab it is for: watch the CSS tab itself, since the tabs script turns it after a click is heard.
new MutationObserver(syncKind).observe($("tb-tab-css"), { attributes: true, attributeFilter: ["aria-selected"] });

function syncUse(draftFile: Draft): void {
  const name = draftFile.name;
  const asFile = draftFile as unknown as ThemeFile;
  let file = draftFile;
  let css = own.textContent;
  try {
    const both = {
      simple: fileOf("simple", asFile, tokens, READY_THEMES),
      advanced: fileOf("advanced", asFile, tokens, READY_THEMES),
    };
    const sheets = {
      simple: writeThemeFile(both.simple, tokens, { themes: READY_THEMES, format }),
      advanced: writeThemeFile(both.advanced, tokens, { themes: READY_THEMES, format }),
    };
    const written = themeFileIn(both[kind], format);
    file = written.file as unknown as Draft;
    css = sheets[kind].css;
    sameCss = sheets.simple.css === sheets.advanced.css;
    formatLine(
      sheets[kind].moved.length + written.moved.length > 0 ? sheets[kind].moved.concat(written.moved) : [],
      sheets[kind].unreadable.length,
    );
  } catch {
    /* A theme with a problem gives the file as it is; the readability line says what is wrong. */
    sameCss = true;
    formatLine([], 0);
  }
  syncKind();
  syncFormat();
  const json = JSON.stringify({ $schema: "./node_modules/@abgin/css/dist/theme.schema.json", ...file }, null, 2);
  const js = `import { applyTheme } from "@abgin/css/theme-file";
import tokens from "@abgin/css/tokens.json" with { type: "json" };${
    file.extends
      ? `\nimport ${camel(file.extends)} from "@abgin/css/themes/${file.extends}.theme.json" with { type: "json" };`
      : ""
  }

applyTheme(${JSON.stringify(file, null, 2)}, tokens${file.extends ? `, { themes: { ${camel(file.extends)} } }` : ""});
document.documentElement.dataset.theme = "${name}";`;
  $("tb-use-line").innerHTML =
    `Load <code class="code-inline" dir="ltr">${escape(name)}.css</code> after the Abgin stylesheets, then turn it on with <code class="code-inline" dir="ltr">&lt;html data-theme="${escape(name)}"&gt;</code>`;
  $("tb-use-note").textContent =
    `The name alone follows the device; ${name}-light and ${name}-dark always show one mode.`;
  fill("css", css, `${name}.css`, "text/css", "CSS");
  fill("json", json, `${name}.theme.json`, "application/json", "JSON");
  fill("js", js, `${name}.js`, "text/javascript", "JavaScript");
}
/** What the form says, and which colors it could not show as they are. */
function formatLine(moved: readonly { from: string }[], unreadable: number): void {
  const colors = new Set(moved.map((note) => note.from)).size;
  const lost =
    colors === 0
      ? ""
      : ` ${String(colors)} ${colors === 1 ? "color is" : "colors are"} past what hex and rgb() can show, so ${colors === 1 ? "it shows" : "they show"} a little less strong.`;
  const hard = unreadable ? " Some text then reads under 4.5:1: keep oklch() for those." : "";
  $("tb-use-format-line").textContent = `${FORMAT_LINE[format]}.${format === "oklch" ? "" : lost + hard}`;
}
const camel = (name: string): string => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
const downloads = new Map<string, { text: string; file: string; type: string }>();
function fill(kind: string, text: string, file: string, type: string, label: string): void {
  downloads.set(kind, { text, file, type });
  const pane = $(`tb-pane-${kind}`);
  if (!pane.firstElementChild)
    pane.innerHTML = `<figure class="code-block tb-code">
    <figcaption class="code-caption"><span id="tb-file-${kind}"></span> <span class="code-label" dir="ltr">${label}</span></figcaption>
    <pre class="code-scroll" dir="ltr"><code id="tb-code-${kind}"></code></pre>
  </figure>`;
  $(`tb-file-${kind}`).textContent = file;
  $(`tb-code-${kind}`).textContent = text;
}
// Copy and Download sit with Close at the foot of the box, always in view, and take the code of the tab that is open.
document.addEventListener(
  "click",
  (event) => {
    if (!(event.target as Element).closest("#tb-copy, #tb-download")) return;
    const open = document.querySelector<HTMLElement>('.tb-use-tabs [role="tab"][aria-selected="true"]');
    const shown = open?.id.replace("tb-tab-", "") ?? "css";
    $("tb-copy").setAttribute("data-copy-from", `tb-code-${shown}`);
    $("tb-download").setAttribute("data-download", shown);
  },
  true,
);
document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-download]");
  const what = button ? downloads.get(button.dataset["download"] ?? "") : undefined;
  if (!what) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([what.text], { type: what.type }));
  link.download = what.file;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 0);
});

// ---- The color picker: lightness, strength and hue, in oklch ----

// One picker, opened under the row of the color it changes. Its tracks show the colors each slider gives; a color a
// screen can't show gets a gentle note and the nearest one it can. A code pasted in, hex or rgb() included, becomes
// oklch() at once.
const picker = document.createElement("li");
picker.className = "tb-pick";
picker.id = "tb-pick";
picker.hidden = true;
picker.innerHTML = `
  ${range("tb-pick-l", "Lightness", 0, 100, 0.1)}
  ${range("tb-pick-c", "Strength", 0, 0.37, 0.001)}
  ${range("tb-pick-h", "Hue", 0, 360, 0.1)}
  <div class="field">
    <label class="field-label" for="tb-pick-code">Code</label>
    <input class="input input-sm tb-pick-code" id="tb-pick-code" dir="ltr" spellcheck="false" autocomplete="off" aria-describedby="tb-pick-code-help" />
    <p class="field-help tb-dial-help" id="tb-pick-code-help">Paste a color from anywhere, as oklch(), hex or rgb(). The theme keeps it as oklch().</p>
  </div>
  <div class="tb-pick-format">
    <fieldset class="segmented segmented-xs" aria-label="Show the code as">
      <label class="segmented-item"><input type="radio" name="tb-pick-format" value="oklch" />OKLCH</label>
      <label class="segmented-item"><input type="radio" name="tb-pick-format" value="hex" />Hex</label>
      <label class="segmented-item"><input type="radio" name="tb-pick-format" value="rgb" />RGB</label>
    </fieldset>
    <button type="button" class="btn btn-xs btn-outline btn-copy" id="tb-pick-copy" data-copy-from="tb-pick-code"><span data-icon="copy-01" aria-hidden="true"></span><span class="btn-say"><span>Copy</span><span data-say="done" aria-hidden="true">Copied</span></span></button>
  </div>
  <p class="tb-pick-note" id="tb-pick-note" role="status" hidden>
    <span>A screen can't show this color, so it shows the nearest one.</span>
    <button type="button" class="btn btn-xs btn-outline" id="tb-pick-fit">Use the nearest</button>
  </p>`;
let picking: string | null = null;

function openPicker(key: string): void {
  const row = body.querySelector<HTMLElement>(`.tb-color[data-key="${key}"]`);
  if (!row) return;
  closePicker();
  picking = key;
  row.after(picker);
  picker.hidden = false;
  picker.setAttribute("aria-label", `${row.querySelector(".tb-color-name")?.textContent ?? key} color`);
  row.querySelector(".tb-well")?.setAttribute("aria-expanded", "true");
  syncPicker();
}
function closePicker(): void {
  if (picking) body.querySelector(`.tb-color[data-key="${picking}"] .tb-well`)?.setAttribute("aria-expanded", "false");
  picking = null;
  picker.hidden = true;
}
picker.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !picking) return;
  event.stopPropagation();
  const well = body.querySelector<HTMLElement>(`.tb-color[data-key="${picking}"] .tb-well`);
  closePicker();
  well?.focus();
});

function syncPicker(): void {
  if (!picking) return;
  const value = theme?.modes[mode]?.values.get(`--ab-color-${picking}`);
  const given = draft[mode];
  const shown = given ? given[picking] : undefined;
  const color = parseColor(shown ?? value ?? "");
  if (!color) return;
  const hue = color.c < 0.0005 ? Number(($("tb-pick-h") as HTMLInputElement).value) || 0 : color.h;
  const l = `${String(round(color.l * 100, 2))}%`;
  setValue("tb-pick-l", round(color.l * 100, 2), l);
  setValue("tb-pick-c", round(color.c, 4), String(round(color.c, 3)));
  setValue("tb-pick-h", round(hue, 1), `${String(Math.round(hue))}°`);
  const c = String(round(color.c, 4));
  const h = String(round(hue, 1));
  const strong = String(Math.max(0.1, color.c));
  $("tb-pick-l").style.setProperty(
    "--tb-track",
    `linear-gradient(to right, oklch(0% ${c} ${h}), oklch(50% ${c} ${h}), oklch(100% ${c} ${h}))`,
  );
  $("tb-pick-c").style.setProperty(
    "--tb-track",
    `linear-gradient(to right, oklch(${l} 0 ${h}), oklch(${l} 0.37 ${h}))`,
  );
  $("tb-pick-h").style.setProperty(
    "--tb-track",
    `linear-gradient(to right in oklch longer hue, oklch(${l} ${strong} 0), oklch(${l} ${strong} 0))`,
  );
  const code = $("tb-pick-code") as HTMLInputElement;
  if (document.activeElement !== code) {
    code.value =
      format !== "oklch"
        ? writeColor(color, format).text
        : shown && /^oklch\(/i.test(shown)
          ? shown
          : formatOklch(color);
    code.removeAttribute("aria-invalid");
  }
  syncFormat();
  $("tb-pick-note").hidden = fit(color).c >= color.c - 0.002;
}

// ---- Changes ----

/** A change that undo can take back: made, shown, and remembered. */
function change(work: () => void): void {
  work();
  remember();
  render();
}
/** A change while a slider moves: shown at once, remembered when it lets go. */
let frame = 0;
function preview(work: () => void): void {
  work();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(render);
}
const group = (key: "radius" | "size" | "border" | "font"): Record<string, string> => (draft[key] ??= {});

const DIALS: Record<string, (value: number) => void> = {
  "tb-corners": (r) => {
    draft.radius = {
      small: `${String(round(0.25 * r, 4))}rem`,
      control: `${String(round(0.5 * r, 4))}rem`,
      box: `${String(round(r, 4))}rem`,
    };
  },
  "tb-size": (s) => {
    const unit = `${String(round(0.25 * s, 4))}rem`;
    draft.size = { small: unit, control: unit, space: unit };
  },
  "tb-lines": (px) => {
    group("border")["width"] = `${String(px)}px`;
  },
  "tb-depth": (v) => {
    draft.depth = v;
  },
  "tb-speed": (v) => {
    draft.motion = { speed: v };
  },
  "tb-glass": (v) => {
    draft.glass = { ...draft.glass, opacity: v };
  },
  "tb-noise": (v) => {
    if (v) draft.noise = v;
    else delete draft.noise;
  },
  "tb-r-box": (v) => {
    group("radius")["box"] = `${String(v)}rem`;
  },
  "tb-r-control": (v) => {
    group("radius")["control"] = `${String(v)}rem`;
  },
  "tb-r-small": (v) => {
    group("radius")["small"] = `${String(v)}rem`;
  },
  "tb-s-control": (v) => {
    group("size")["control"] = `${String(v)}rem`;
  },
  "tb-s-small": (v) => {
    group("size")["small"] = `${String(v)}rem`;
  },
  "tb-s-space": (v) => {
    group("size")["space"] = `${String(v)}rem`;
  },
  "tb-strong": (px) => {
    group("border")["strong"] = `${String(px)}px`;
  },
  "tb-blur": (px) => {
    draft.glass = { ...draft.glass, blur: `${String(px)}px` };
  },
  "tb-saturation": (v) => {
    draft.glass = { ...draft.glass, saturation: v };
  },
};

body.addEventListener("input", (event) => {
  const input = event.target as HTMLInputElement;
  const dial = DIALS[input.id];
  if (dial) {
    preview(() => {
      dial(Number(input.value));
    });
    return;
  }
  if (picking && ["tb-pick-l", "tb-pick-c", "tb-pick-h"].includes(input.id)) {
    const key = picking;
    const color = {
      l: Number(($("tb-pick-l") as HTMLInputElement).value) / 100,
      c: Number(($("tb-pick-c") as HTMLInputElement).value),
      h: Number(($("tb-pick-h") as HTMLInputElement).value),
      alpha: 1,
    };
    preview(() => {
      colors()[key] = formatOklch(color);
    });
    return;
  }
  if (picking && input.id === "tb-pick-code") {
    // A code that is a color shows at once; a pasted hex or rgb() becomes oklch(), and only that is kept.
    const key = picking;
    const oklch = toOklch(input.value);
    if (!oklch) return;
    input.removeAttribute("aria-invalid");
    preview(() => {
      colors()[key] = oklch;
    });
  }
});
body.addEventListener("change", (event) => {
  const input = event.target as HTMLInputElement;
  if (DIALS[input.id] || ["tb-pick-l", "tb-pick-c", "tb-pick-h"].includes(input.id)) {
    remember();
    render();
    return;
  }
  if (input.id === "tb-pick-code") {
    if (toOklch(input.value)) {
      input.blur();
      remember();
      render();
      syncPicker();
    } else input.setAttribute("aria-invalid", "true");
    return;
  }
  if (input.name.startsWith("tb-font-")) {
    const key = input.name.slice("tb-font-".length);
    change(() => {
      if (input.value) group("font")[key] = input.value;
      else Reflect.deleteProperty(group("font"), key);
    });
  } else if (input.name === "tb-field") {
    change(() => {
      if (input.value === "box") delete draft.field;
      else draft.field = input.value as FieldLook;
    });
  } else if (input.name === "tb-start") {
    change(() => {
      // A new start: its colors, with what you set of the shape and the feel kept.
      delete draft.light;
      delete draft.dark;
      if (input.value) draft.extends = input.value;
      else {
        delete draft.extends;
        draft.light = { primary: oklchOf(builtInPrimary) };
      }
    });
  } else if (input.name === "tb-modes") {
    change(() => {
      if (input.value === "both") {
        if (draft.light === false) delete draft.light;
        if (draft.dark === false) delete draft.dark;
      } else {
        const other = input.value === "light" ? "dark" : "light";
        if (draft[input.value as Mode] === false) Reflect.deleteProperty(draft, input.value);
        // The one mode keeps the colors given for it, or takes the ones of the mode that goes.
        if (!draft[input.value as Mode] && draft[other]) draft[input.value as Mode] = draft[other];
        draft[other] = false;
        mode = input.value as Mode;
      }
    });
  } else if (["tb-label", "tb-native", "tb-description"].includes(input.id)) {
    const key = input.id.slice(3) as "label" | "native" | "description";
    change(() => {
      if (input.value.trim()) draft[key] = input.value.trim();
      else Reflect.deleteProperty(draft, key);
    });
  } else if (input.id === "tb-file") {
    void open(input);
  }
});
body.addEventListener("click", (event) => {
  const target = event.target as Element;
  const reset = target.closest<HTMLElement>("[data-reset]");
  if (reset) {
    const key = reset.dataset["reset"] ?? "";
    change(() => {
      Reflect.deleteProperty(colors(), key);
    });
    return;
  }
  const well = target.closest<HTMLElement>(".tb-well");
  if (well) {
    const key = well.closest<HTMLElement>(".tb-color")?.dataset["key"] ?? "";
    if (picking === key) closePicker();
    else openPicker(key);
    return;
  }
  if (target.closest("#tb-pick-fit") && picking) {
    const key = picking;
    const color = parseColor(colors()[key] ?? theme?.modes[mode]?.values.get(`--ab-color-${key}`) ?? "");
    if (color)
      change(() => {
        colors()[key] = formatOklch(fit(color));
      });
    return;
  }
  const lock = target.closest<HTMLElement>("[data-lock]");
  if (lock) lock.setAttribute("aria-pressed", String(lock.getAttribute("aria-pressed") !== "true"));
  if (target.closest("#tb-open")) $("tb-file").click();
});

nameInput.addEventListener("input", () => {
  preview(() => {
    draft.name = nameInput.value.trim();
  });
});
nameInput.addEventListener("change", () => {
  remember();
  render();
});

$("tb-undo").addEventListener("click", () => {
  travel(past, future);
});
$("tb-redo").addEventListener("click", () => {
  travel(future, past);
});
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
  if ((event.target as Element).closest("input:not([type=range]):not([type=color]):not([type=radio]), textarea"))
    return;
  event.preventDefault();
  if (event.shiftKey) travel(future, past);
  else travel(past, future);
});

// The sun, the moon and the screen: each press goes on to the next, and a screen reader hears it.
const NEXT_CHOICE: Record<Choice, Choice> = { light: "dark", dark: "system", system: "light" };
$("tb-mode").addEventListener("click", () => {
  choice = NEXT_CHOICE[choice];
  render();
  said.announce(`Theme: ${CHOICE_WORDS[choice]}`);
});
// Set to the device, the page follows it as it changes.
device.addEventListener("change", () => {
  if (choice === "system") render();
});
$("tb-styles").addEventListener("change", (event) => {
  style = (event.target as HTMLInputElement).value;
  render();
});

// Shuffle: a new theme dealt from a mood, the page, the colors and the shape together (see theme-shuffle.ts). What
// is locked stays; the name stays if someone typed it. It is settled against the engine first, so it reads at 4.5:1
// as dealt, and it comes in as one short move of the whole page.
const STATUS = Object.fromEntries(
  (["light", "dark"] as const).map((m) => [
    m,
    ["info", "success", "warning", "error"].flatMap((key) => {
      const color = parseColor(tokens.themes[m].tokens[`--ab-color-${key}`] ?? "");
      return color ? [color] : [];
    }),
  ]),
) as Record<Mode, Oklch[]>;
const UNTYPED = new Set([START.name, ...MOODS.map((m) => m.id), ...Object.keys(READY)]);
let lastDeal: { mood: string; hue: number } | undefined;
const still = matchMedia("(prefers-reduced-motion: reduce)");

function shuffle(): void {
  const locked = new Set(
    [...body.querySelectorAll<HTMLElement>('[data-lock][aria-pressed="true"]')].map((b) => b.dataset["lock"] ?? ""),
  );
  const current = { light: draft.light || undefined, dark: draft.dark || undefined };
  const dealt = deal({
    modes: modes(),
    shown: mode,
    current,
    locked,
    status: STATUS,
    ...(lastDeal ? { last: lastDeal } : {}),
  });
  lastDeal = { mood: dealt.mood.id, hue: dealt.hue };
  const next = structuredClone(draft);
  // A new card: the theme it started from and the colors it set go; Undo brings them back.
  delete next.extends;
  for (const m of modes()) next[m] = { ...dealt.colors[m] };
  if (dealt.shape) {
    next.radius = dealt.shape.radius;
    next.border = { ...next.border, ...dealt.shape.border };
    next.depth = dealt.shape.depth;
    if (dealt.shape.field === "box") delete next.field;
    else next.field = dealt.shape.field;
  }
  if (UNTYPED.has(next.name)) next.name = dealt.mood.id;
  const colorsOf = { light: next.light || undefined, dark: next.dark || undefined };
  settle(colorsOf, () => resolveThemeFile(tidy(next), tokens, { themes: READY_THEMES }));
  const swap = (): void => {
    change(() => {
      draft = next;
    });
  };
  if (still.matches || !("startViewTransition" in document)) swap();
  else document.startViewTransition(swap);
  $("tb-dealt").textContent = `Shuffled: ${dealt.mood.label}`;
}
$("tb-shuffle").addEventListener("click", shuffle);
// The key S shuffles too, when nobody is typing.
document.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() !== "s" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  const target = event.target as Element;
  if (
    target.closest(
      "input:not([type=range]):not([type=color]):not([type=radio]):not([type=checkbox]), textarea, select, [contenteditable]",
    )
  )
    return;
  if (document.querySelector("dialog[open]")) return;
  event.preventDefault();
  shuffle();
});

// "Fix it": the colors the rules moved are written as they read, so the file says what the page shows.
$("tb-fix").addEventListener("click", () => {
  const values = theme?.modes[mode]?.values;
  change(() => {
    const mine = colors();
    for (const key of moved()) mine[key] = oklchOf(values?.get(`--ab-color-${key}`));
  });
});

// "Open a theme file": checked as a build checks it; what is wrong shows in the readability line.
async function open(input: HTMLInputElement): Promise<void> {
  const chosen = input.files?.[0];
  input.value = "";
  if (!chosen) return;
  let data: unknown;
  try {
    data = JSON.parse(await chosen.text()) as unknown;
  } catch {
    readLine([`${chosen.name} is not JSON.`]);
    return;
  }
  const opened = draftOf(data);
  if (!opened) {
    const { problems } = checkThemeFile(data);
    readLine(problems.map((p) => `${chosen.name}: ${p.path ? `${p.path}: ` : ""}${p.message}`));
    return;
  }
  change(() => {
    draft = opened;
    if (!modes().includes(mode)) mode = modes()[0] ?? "light";
  });
}

// Touch a piece of the screen: its color opens in the panel.
stage.addEventListener(
  "click",
  (event) => {
    const piece = (event.target as Element).closest<HTMLElement>("[data-edit]");
    const key = piece?.dataset["edit"];
    // A field opens the look of the fields, in Shape.
    if (key === "field") {
      event.preventDefault();
      const shape = document.querySelector<HTMLInputElement>('input[name="tb-tab"][value="shape"]');
      if (shape) shape.checked = true;
      const looks = $("tb-looks");
      looks.scrollIntoView({
        block: "nearest",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
      looks.classList.remove("tb-flash");
      looks.getBoundingClientRect();
      looks.classList.add("tb-flash");
      body.querySelector<HTMLInputElement>('input[name="tb-field"]:checked')?.focus({ preventScroll: true });
      return;
    }
    const row = key ? body.querySelector<HTMLElement>(`.tb-color[data-key="${key}"]`) : null;
    if (!row) return;
    event.preventDefault();
    const tab = document.querySelector<HTMLInputElement>('input[name="tb-tab"][value="colors"]');
    if (tab) tab.checked = true;
    const all = row.closest("details");
    if (all) all.open = true;
    row.scrollIntoView({
      block: "nearest",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    row.classList.remove("tb-flash");
    row.getBoundingClientRect();
    row.classList.add("tb-flash");
    openPicker(key ?? "");
    row.querySelector<HTMLElement>(".tb-well")?.focus({ preventScroll: true });
  },
  { capture: true },
);

render();
drawHugeicons(document);
const scope = createScope();
const said = createAnnouncer(scope);
// The picker's code is in a field: the copy button copies its value.
mountClipboard(document, scope, {
  getText: (trigger) => (trigger.id === "tb-pick-copy" ? ($("tb-pick-code") as HTMLInputElement).value : undefined),
});
void autoInit(scope);
