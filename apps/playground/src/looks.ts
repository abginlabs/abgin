// The looks page: choose a style and a color template, and see a whole app screen take them at once. The choices are a
// look switcher of @abgin/styles (startLook), so this page adds only what a showcase needs around it: the cards drawn
// in each style and each template, the order and the search of the templates, the address that keeps the choice, and
// the attributes to copy. A new theme file of @abgin/css joins the templates by itself, through themes.json.

import themeList from "@abgin/css/themes.json" with { type: "json" };
import { configure } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { startLook, themeOf, type Look } from "@abgin/styles/look";
import { autoInit } from "@abgin/ui/auto";
import { mountClipboard } from "@abgin/ui/clipboard";
import { drawHugeicons } from "./hugeicons.ts";
import { PREVIEW } from "./looks-preview.ts";

interface Family {
  readonly name: string;
  readonly label: string;
  readonly native?: string;
  readonly light: string;
  readonly dark: string;
  readonly css: string;
}
const FAMILIES: readonly Family[] = (themeList as { themes: Family[] }).themes;

/** The six styles, each in a line people understand before they choose. */
const STYLES = [
  ["standard", "Standard", "Clean and flat, for any app"],
  ["glass", "Glass", "Frosted panes over a picture"],
  ["neumorphism", "Neumorphism", "Soft shapes pressed from the page"],
  ["clay", "Clay", "Puffy and round, like modelling clay"],
  ["jelly", "Jelly", "Glossy sweets that wobble"],
  ["skeuo", "Skeuo", "Real hardware: plates, keys and lamps"],
] as const;
const STYLE_NAMES: readonly string[] = STYLES.map(([name]) => name);

/** The template each style is made in, from its manifest ("theme"): Clay wears Sadaf where the colors are its own. */
const MANIFESTS = import.meta.glob<{ name?: string; theme?: string }>("../../../packages/styles/src/*/*.json", {
  import: "default",
  eager: true,
});
const MADE_IN = new Map(
  Object.values(MANIFESTS).flatMap((m) => (m.name && m.theme ? [[m.name, m.theme] as const] : [])),
);

/** The built-in themes, named for a person; each style with colors of its own wears them here. */
const OWN = { name: "own", label: "Abgineh", native: "آبگینه", line: "The style's own colors" } as const;

const page = document.getElementById("page") as HTMLElement;
const form = document.getElementById("choose") as HTMLFormElement;
const stylesBox = document.getElementById("styles") as HTMLElement;
const colorsBox = document.getElementById("colors") as HTMLElement;
const find = document.getElementById("find") as HTMLInputElement;
const none = document.getElementById("none") as HTMLElement;
const code = document.getElementById("code") as HTMLInputElement;
const system = matchMedia("(prefers-color-scheme: dark)");

// Every template's stylesheet, as an app loads the themes it offers.
const THEME_CSS = import.meta.glob<string>("../../../packages/css/dist/themes/*.css", {
  query: "?inline",
  import: "default",
  eager: true,
});
const sheet = document.createElement("style");
sheet.textContent = FAMILIES.map((f) => THEME_CSS[`../../../packages/css/dist/${f.css}`] ?? "").join("\n");
document.head.append(sheet);

/** Puts words in an element of the page by its id. */
const say = (id: string, words: string): void => {
  const element = document.getElementById(id);
  if (element) element.textContent = words;
};

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

// ---- The styles: each card wears its own style, with a few real pieces in it.

stylesBox.innerHTML = STYLES.map(
  ([name, label, line]) => `<label class="tile l-style-tile" data-style="${name}">
  <input type="radio" name="style" value="${name}" />
  <span class="l-sample" aria-hidden="true" inert>
    <span class="btn btn-sm btn-primary">Book</span>
    <span class="chip chip-sm">Desert</span>
    <input class="toggle toggle-sm" type="checkbox" role="switch" switch checked tabindex="-1" />
  </span>
  <span class="tile-label">${label}</span>
  <span class="l-tile-line">${line}</span>
</label>`,
).join("");

// ---- The templates: each card shows its own colors, light or dark as the page is, whatever template is chosen.

const swatches = (theme: string): string =>
  `<span class="l-swatches" data-theme="${theme}" aria-hidden="true">${[
    "base-content",
    "primary",
    "secondary",
    "accent",
    "base-300",
    "base-100",
  ]
    .map((c) => `<i style="--l-swatch: var(--ab-color-${c})"></i>`)
    .join("")}</span>`;

const colorTile = (name: string, label: string, native: string | undefined, line: string, theme: string): string =>
  `<label class="tile l-color-tile" data-find="${escape(`${name} ${label} ${native ?? ""}`.toLowerCase())}">
  <input type="radio" name="colors" value="${name}" />
  ${swatches(theme)}
  <span class="tile-label l-color-name">${escape(label)}${native ? ` <span class="l-native" lang="fa">${escape(native)}</span>` : ""}</span>
  <span class="l-tile-line">${escape(line)}</span>
</label>`;

colorsBox.innerHTML = [
  colorTile(OWN.name, OWN.label, OWN.native, OWN.line, "light"),
  ...FAMILIES.map((f) => colorTile(f.name, f.label, f.native, lineOf(f), f.light)),
].join("");
say("count-all", String(FAMILIES.length));

/** What a template's description says after its name: "gold and honey on a cream page". */
function lineOf(family: Family): string {
  const description = (family as Family & { description?: string }).description ?? "";
  const after = description.slice(description.indexOf(":") + 1).trim();
  const first = after.split(/\.\s/)[0] ?? "";
  return (first.charAt(0).toUpperCase() + first.slice(1)).replace(/\.$/, "") || family.label;
}

/** The templates in the order of the color wheel, by their main color; the grays last. Fifty stay easy to scan. */
function sortByHue(): void {
  const tiles = [...colorsBox.querySelectorAll<HTMLElement>(".l-color-tile")];
  const [own, ...rest] = tiles;
  const hueOf = (tile: HTMLElement): number => {
    const strip = tile.querySelector<HTMLElement>(".l-swatches");
    const value = strip ? getComputedStyle(strip).getPropertyValue("--ab-color-primary") : "";
    const match = /oklch\(\s*[\d.]+%?\s+([\d.]+)\s+([\d.]+)/.exec(value);
    if (!match) return 999;
    const [chroma, hue] = [Number(match[1]), Number(match[2])];
    return chroma < 0.04 ? 900 + hue : hue;
  };
  const sorted = rest.map((tile) => [tile, hueOf(tile)] as const).sort((a, b) => a[1] - b[1]);
  colorsBox.replaceChildren(...(own ? [own] : []), ...sorted.map(([tile]) => tile));
}
sortByHue();

find.addEventListener("input", () => {
  const words = find.value.trim().toLowerCase();
  let shown = 0;
  for (const tile of colorsBox.querySelectorAll<HTMLElement>(".l-color-tile")) {
    const match = !words || (tile.dataset["find"] ?? "").includes(words);
    // A class, not hidden: the look switcher owns the hidden attribute of its choices.
    tile.classList.toggle("l-out", !match);
    if (match) shown++;
  }
  none.hidden = shown > 0;
});

// ---- The preview: one app screen made of Abgin, which wears the look as it changes.

const stage = document.getElementById("stage") as HTMLElement;
stage.innerHTML = PREVIEW;

// ---- The choice in the address, so a look can be shared, and back from it.

const asked = new URLSearchParams(location.search);
const askedStyle = asked.get("style") ?? "standard";
const askedColors = asked.get("colors") ?? "own";
const askedMode = (["light", "dark", "system"] as const).find((m) => m === asked.get("mode")) ?? "system";
const direction = asked.get("dir") === "rtl" ? "rtl" : null;
configure(
  {
    style: STYLE_NAMES.includes(askedStyle) ? askedStyle : "standard",
    theme: themeOf(
      askedColors === "own" || FAMILIES.some((f) => f.name === askedColors) ? askedColors : "own",
      askedMode,
      system.matches,
    ),
    ...(direction ? { direction } : {}),
  },
  { root: page },
);

// A short cross-fade while the look changes; with reduced motion the CSS leaves it out.
let fading: ReturnType<typeof setTimeout> | undefined;
const fade = (): void => {
  page.classList.add("l-changing");
  clearTimeout(fading);
  // Within the 320 ms a change of the whole page may take (AGENTS.md, rule 8).
  fading = setTimeout(() => {
    page.classList.remove("l-changing");
  }, 320);
};
form.addEventListener("change", fade, { capture: true });
form.addEventListener(
  "click",
  (event) => {
    if (event.target instanceof Element && event.target.closest('[data-look="dark"]')) fade();
  },
  { capture: true },
);

const isDark = (look: Look): boolean => look.mode === "dark" || (look.mode === "system" && system.matches);

/** Shows the choice in words, in the template cards, in the address and in the attributes to copy. */
function show(look: Look): void {
  const style = STYLES.find(([name]) => name === look.style) ?? STYLES[0];
  // The style's own colors are a template too, for a style made in one: say which.
  const own = FAMILIES.find((f) => f.name === MADE_IN.get(look.style));
  const family = FAMILIES.find((f) => f.name === look.colors) ?? (look.colors === "own" ? own : undefined);
  say("now-style", style[1]);
  say("now-colors", family?.label ?? OWN.label);
  say("now-native", family ? (family.native ?? "") : OWN.native);
  const dark = isDark(look);
  for (const strip of colorsBox.querySelectorAll<HTMLElement>(".l-swatches")) {
    const value = strip.closest(".l-color-tile")?.querySelector("input")?.value ?? "own";
    const f = FAMILIES.find((each) => each.name === value);
    strip.dataset["theme"] = f ? (dark ? f.dark : f.light) : dark ? "dark" : "light";
  }
  const theme = themeOf(look.colors, look.mode, system.matches);
  code.value = `data-style="${look.style}" data-theme="${theme}"`;
  const q = new URLSearchParams();
  if (look.style !== "standard") q.set("style", look.style);
  if (look.colors !== "own") q.set("colors", look.colors);
  if (look.mode !== "system") q.set("mode", look.mode);
  if (direction) q.set("dir", direction);
  history.replaceState(null, "", q.size ? `?${q.toString()}` : location.pathname);
  const gallery = new URLSearchParams({ design: look.style });
  if (look.colors !== "own") gallery.set("colors", look.colors);
  (document.getElementById("to-gallery") as HTMLAnchorElement).href = `./gallery.html?${gallery.toString()}`;
}

drawHugeicons(document);
const scope = createScope();
const switcher = startLook(form);
form.addEventListener("abgin:look", (event) => {
  show((event as CustomEvent<Look>).detail);
});
// A named template that follows the device: the attributes can't say it, so the switch is turned on once here.
if (askedMode === "system" && askedColors !== "own") {
  const follow = form.querySelector<HTMLInputElement>('input[data-look="system"]');
  if (follow && !follow.checked) {
    follow.checked = true;
    follow.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
show(switcher.look());
mountClipboard(document, scope);
void autoInit(scope);
