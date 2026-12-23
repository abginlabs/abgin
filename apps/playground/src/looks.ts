// The looks page: choose a style and a color template, and see an app screen take them at once. The choices are a look
// switcher of @abgin/styles (startLook), so this page adds only what a showcase needs around it: a card for each style
// and a color bar for each template, all drawn in the look that is chosen, the order of the templates, the address that
// keeps the choice, and the code to copy. A new theme file of @abgin/css joins the templates by itself, through
// themes.json.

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
  readonly light: string;
  readonly dark: string;
  readonly css: string;
}
const FAMILIES: readonly Family[] = (themeList as { themes: Family[] }).themes;

const STYLES = [
  ["standard", "Standard"],
  ["glass", "Glass"],
  ["neumorphism", "Neumorphism"],
  ["clay", "Clay"],
  ["jelly", "Jelly"],
  ["skeuo", "Skeuo"],
] as const;
const STYLE_NAMES: readonly string[] = STYLES.map(([name]) => name);

/** The colors each style brings of its own, the built-in template Abgineh, offered first. */
const OWN = { name: "own", label: "Abgineh" } as const;

const page = document.getElementById("page") as HTMLElement;
const form = document.getElementById("choose") as HTMLFormElement;
const stylesBox = document.getElementById("styles") as HTMLElement;
const colorsBox = document.getElementById("colors") as HTMLElement;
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

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** The button of a style card, in its two looks; the radio button under it says the same to a screen reader. */
const SELECT = `<span class="btn btn-sm btn-outline l-select" aria-hidden="true">Select</span>
  <span class="btn btn-sm btn-primary l-selected" aria-hidden="true"><span data-icon="tick-02"></span>Selected</span>`;

// ---- The styles: a card each, a name and a button, all in the look that is chosen.

stylesBox.innerHTML = STYLES.map(
  ([name, label]) => `<label class="tile l-style-tile">
  <input type="radio" name="style" value="${name}" />
  <span class="tile-label l-style-name">${label}</span>
  ${SELECT}
</label>`,
).join("");

// ---- The templates: a quiet list, each a thin bar of its own colors, light or dark as the page is, and its name. The
// chosen one has a check, as a list marks its choice.

const bar = (theme: string): string =>
  `<span class="l-bar" data-theme="${theme}" aria-hidden="true">${["primary", "secondary", "accent", "base-300"]
    .map((c) => `<i style="--l-bar: var(--ab-color-${c})"></i>`)
    .join("")}</span>`;

const colorItem = (name: string, label: string, theme: string): string =>
  `<li class="l-color-item"><label class="list-item">
  <span class="list-content">${bar(theme)}<span class="list-title">${escape(label)}</span></span>
  <input class="list-check" type="radio" name="colors" value="${name}" />
</label></li>`;

colorsBox.innerHTML = [
  colorItem(OWN.name, OWN.label, "light"),
  ...FAMILIES.map((f) => colorItem(f.name, f.label, f.light)),
].join("");

/** The templates in the order of the color wheel, by their main color; the grays last. */
function sortByHue(): void {
  const items = [...colorsBox.querySelectorAll<HTMLElement>(".l-color-item")];
  const [own, ...rest] = items;
  const hueOf = (item: HTMLElement): number => {
    const strip = item.querySelector<HTMLElement>(".l-bar");
    const value = strip ? getComputedStyle(strip).getPropertyValue("--ab-color-primary") : "";
    const match = /oklch\(\s*[\d.]+%?\s+([\d.]+)\s+([\d.]+)/.exec(value);
    if (!match) return 999;
    const [chroma, hue] = [Number(match[1]), Number(match[2])];
    return chroma < 0.04 ? 900 + hue : hue;
  };
  const sorted = rest.map((item) => [item, hueOf(item)] as const).sort((a, b) => a[1] - b[1]);
  colorsBox.replaceChildren(...(own ? [own] : []), ...sorted.map(([item]) => item));
}
sortByHue();

// ---- The preview: one app screen made of Abgin, which wears the look as it changes.

const stage = document.getElementById("stage") as HTMLElement;
stage.innerHTML = PREVIEW;

// ---- The choice in the address, so a look can be shared, and back from it. Old links open too.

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

/** Shows the choice in words, in the color bars, in the address and in the code to copy. */
function show(look: Look): void {
  const style = STYLES.find(([name]) => name === look.style) ?? STYLES[0];
  const family = FAMILIES.find((f) => f.name === look.colors);
  const dark = isDark(look);
  (document.getElementById("now") as HTMLElement).textContent =
    `${style[1]}, ${family?.label ?? OWN.label}, ${dark ? "dark" : "light"}`;
  for (const strip of colorsBox.querySelectorAll<HTMLElement>(".l-bar")) {
    const value = strip.closest(".l-color-item")?.querySelector("input")?.value ?? "own";
    const f = FAMILIES.find((each) => each.name === value);
    strip.dataset["theme"] = f ? (dark ? f.dark : f.light) : dark ? "dark" : "light";
  }
  const theme = themeOf(look.colors, look.mode, system.matches);
  (document.getElementById("code") as HTMLElement).textContent = `data-style="${look.style}" data-theme="${theme}"`;
  const q = new URLSearchParams();
  if (look.style !== "standard") q.set("style", look.style);
  if (look.colors !== "own") q.set("colors", look.colors);
  if (look.mode !== "system") q.set("mode", look.mode);
  if (direction) q.set("dir", direction);
  history.replaceState(null, "", q.size ? `?${q.toString()}` : location.pathname);
}

drawHugeicons(document);
const scope = createScope();
const switcher = startLook(form);
form.addEventListener("abgin:look", (event) => {
  show((event as CustomEvent<Look>).detail);
});
// A named template that follows the device: the attributes can't say it, so the hidden switch is turned on once here.
if (askedMode === "system" && askedColors !== "own") {
  const follow = form.querySelector<HTMLInputElement>('input[data-look="system"]');
  if (follow && !follow.checked) {
    follow.checked = true;
    follow.dispatchEvent(new Event("change", { bubbles: true }));
  }
}
show(switcher.look());
// On a phone the choices are strips that scroll sideways: the chosen ones start in view, without moving the page.
for (const strip of [stylesBox, colorsBox]) {
  const chosen = strip.querySelector<HTMLElement>("input:checked")?.closest<HTMLElement>(".tile, li");
  if (chosen && strip.scrollWidth > strip.clientWidth) {
    // From the right to the left too; the strips sit at the top of the page, so the page itself stays still.
    chosen.scrollIntoView({ block: "nearest", inline: "center" });
  }
}
mountClipboard(document, scope);
void autoInit(scope);
