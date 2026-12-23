// The grouping check: one block for each Gestalt principle, made of real components, in every style, light and dark, at
// full width and at a phone's. It is for looking at while the gaps, surfaces and lines are tuned, not a test. Every
// choice lives in the address (?design=clay&theme=dark&density=compact&dir=rtl&field=outline&width=phone#proximity) and
// changes in place. The fields show once, in the look chosen with Field look. Development only.

import { DENSITIES } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { enterTogether, leaveTogether, moveTogether } from "@abgin/core/motion";
import { autoInit } from "@abgin/ui/auto";
import { VALUE_EVENT, type ValueDetail } from "@abgin/ui/input-format";
import { createToaster } from "@abgin/ui/toast";
import { drawIcons } from "../../../examples/documentation/src/catalog/icons.ts";
import { drawHugeicons } from "./hugeicons.ts";
import {
  answerOptions,
  applyLook,
  DESIGNS,
  fieldLookDial,
  loadEngine,
  lookFrom,
  searchOf,
  THEMES,
  uniquify,
  type DesignName,
  type PackEngine,
  type ThemeName,
  colorsDial,
  schemeOf,
} from "./gallery-shared.ts";
import { focalAsked, watchFocal } from "./focal.ts";
import { BLOCKS, type Block } from "./gestalt-blocks.ts";

const look = lookFrom(location.search);
const focal = focalAsked();
let phone = new URLSearchParams(location.search).get("width") === "phone";
const root = document.documentElement;
const find = (id: string): HTMLElement => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
};
const bar = find("bar");
const main = find("blocks");

// ---- The controls ----

type Options = readonly (readonly [value: string, label: string])[];
const words = (values: readonly string[]): Options =>
  values.map((word) => [word, word.charAt(0).toUpperCase() + word.slice(1)]);

function dial(name: string, label: string, options: Options, current: string): string {
  const items = options
    .map(
      ([value, text]) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === current ? " checked" : ""} />${text}</label>`,
    )
    .join("");
  return `<fieldset class="segmented segmented-sm" aria-label="${label}">${items}</fieldset>`;
}

const WIDTHS: Options = [
  ["full", "Full width"],
  ["phone", "Phone"],
];
const DIRECTIONS: Options = [
  ["ltr", "Left to right"],
  ["rtl", "Right to left"],
];
find("styles").innerHTML = dial("design", "Style", DESIGNS, look.design);
find("dials").innerHTML = [
  dial("theme", "Theme", words([...THEMES, "both"]), look.theme),
  dial("width", "Width", WIDTHS, phone ? "phone" : "full"),
  dial("density", "Density", words(DENSITIES), look.density),
  dial("dir", "Direction", DIRECTIONS, look.dir),
  fieldLookDial(look.field, "hidden"),
  colorsDial(look.colors, "hidden"),
].join("");
find("jumps").innerHTML = BLOCKS.map((b) => `<a class="chip chip-sm" href="#${b.id}">${b.name}</a>`).join("");

// ---- The blocks ----

let count = 0;

function column(block: Block, theme: ThemeName): HTMLElement {
  const box = document.createElement("div");
  box.className = "s-theme";
  box.dataset["theme"] = theme;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", `${block.name}, ${theme}`);
  for (const [caption, html] of block.parts) {
    const part = document.createElement("figure");
    part.className = "s-part";
    const label = document.createElement("figcaption");
    label.className = "text-halo";
    label.textContent = caption;
    const template = document.createElement("template");
    template.innerHTML = `<div class="s-body">${html}</div>`;
    drawHugeicons(template.content);
    drawIcons(template.content);
    uniquify(template.content, `s${String(count++)}`);
    part.append(label, template.content);
    box.append(part);
  }
  return box;
}

function build(): void {
  const shown = look.theme === "both" ? THEMES : [look.theme];
  main.replaceChildren(
    ...BLOCKS.map((block, i) => {
      const section = document.createElement("section");
      section.className = "s-block";
      section.id = block.id;
      section.setAttribute("aria-labelledby", `${block.id}-name`);
      const head = document.createElement("header");
      head.className = "text-halo";
      head.innerHTML = `<h2 id="${block.id}-name">${String(i + 1)}. ${block.name}</h2><p>${block.idea}</p><p class="s-look"><strong>Look for:</strong> ${block.look}</p>`;
      const themes = document.createElement("div");
      themes.className = "s-themes";
      themes.append(...shown.map((theme) => column(block, theme)));
      section.append(head, themes);
      return section;
    }),
  );
}

/** Puts the look on the page and on each column, and in the address. */
function show(): void {
  applyLook(root, look, look.theme === "both" ? "auto" : look.theme);
  main.dataset["width"] = phone ? "phone" : "full";
  for (const box of main.querySelectorAll<HTMLElement>(".s-theme")) applyLook(box, look, schemeOf(box));
  document.title = `${DESIGNS.find(([name]) => name === look.design)?.[1] ?? ""} · Grouping check`;
  history.replaceState(
    null,
    "",
    `./gestalt.html${searchOf(look, { ...(phone ? { width: "phone" } : {}), ...(focal ? { focal: "1" } : {}) })}${location.hash}`,
  );
  find("gallery-link").setAttribute("href", `./gallery.html${searchOf(look)}`);
}

let engine: ReturnType<PackEngine["start"]> | undefined;
let loading = 0;
async function startEngine(design: DesignName): Promise<void> {
  engine?.light.stop();
  engine = undefined;
  const ticket = ++loading;
  const loaded = await loadEngine(design);
  if (ticket !== loading || !loaded) return;
  engine = loaded.start(root, { follow: look.light ? "pointer" : "none" });
}

const scope = createScope();
scope.listen(bar, "change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return;
  // The block at the top of the window stays there while the ones above it change their height.
  const below = bar.getBoundingClientRect().bottom + 8;
  const anchor = [...main.children].find((block) => block.getBoundingClientRect().bottom > below)?.id ?? "";
  const topOf = (): number => document.getElementById(anchor)?.getBoundingClientRect().top ?? 0;
  const before = topOf();
  switch (input.name) {
    case "design":
      look.design = input.value as DesignName;
      look.picture = look.design === "glass";
      void startEngine(look.design);
      break;
    case "theme":
      look.theme = input.value as typeof look.theme;
      build();
      break;
    case "density":
      look.density = input.value as typeof look.density;
      break;
    case "dir":
      look.dir = input.value as typeof look.dir;
      break;
    case "width":
      phone = input.value === "phone";
      break;
    case "field":
      look.field = input.value as typeof look.field;
      break;
    case "colors":
      look.colors = input.value;
      break;
  }
  show();
  scrollBy({ top: topOf() - before, behavior: "instant" });
});
if (focal) watchFocal(main, ".s-body");
// ---- Moving together ----

const toaster = createToaster(scope);
let told = 0;
/** Each list of rows and those that left it, in their places. */
const kept = new WeakMap<Element, HTMLElement[]>();
scope.listen(main, "click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("button") : null;
  if (button?.hasAttribute("data-toast")) toaster.show(`Message ${String(++told)}: your photos are saved.`);
  if (!button?.hasAttribute("data-rows-go") || button.ariaDisabled === "true") return;
  const list = button.parentElement?.querySelector<HTMLElement>("[data-rows]");
  if (!list) return;
  const all = kept.get(list) ?? ([...list.children] as HTMLElement[]);
  kept.set(list, all);
  const gone = all.filter((row) => !row.isConnected);
  button.textContent = gone.length ? "Archive what I read" : "Bring them back";
  if (gone.length) {
    moveTogether([...list.children] as HTMLElement[], () => {
      list.replaceChildren(...all);
    });
    void enterTogether(gone, { side: "inline-end" });
    return;
  }
  button.ariaDisabled = "true";
  void leaveTogether(all.filter((row) => row.querySelector("[data-read]"))).then(() => {
    button.ariaDisabled = null;
  });
});

// The links and forms on show go nowhere.
scope.listen(main, "submit", (event) => {
  event.preventDefault();
});
scope.listen(main, "click", (event) => {
  if (event.target instanceof Element && event.target.closest('a[href="#blocks"]')) event.preventDefault();
});

// Under a field with formatted typing: what a form would get.
scope.listen(main, VALUE_EVENT, (event) => {
  const input = event.target as HTMLInputElement;
  const output = main.querySelector(`output[for="${input.id}"]`);
  if (output) output.textContent = (event as CustomEvent<ValueDetail>).detail.value || "nothing yet";
});

// Under a field to choose from: what a form would get.
const tellSent = (control: HTMLInputElement | HTMLSelectElement): void => {
  const output = control.closest(".combobox") && main.querySelector(`output[for="${control.id}"]`);
  if (!output) return;
  const values =
    control instanceof HTMLSelectElement ? [...control.selectedOptions].map((option) => option.value) : [control.value];
  output.textContent = values.filter(Boolean).join(", ") || "nothing yet";
};
scope.listen(main, "change", (event) => {
  tellSent(event.target as HTMLInputElement);
});
answerOptions(document);

// What stays at the top of a data table stops under this page's bar.
scope
  .track(
    new ResizeObserver(() => {
      root.style.setProperty("--s-bar", `${String(bar.offsetHeight)}px`);
    }),
  )
  .observe(bar);

build();
show();
void startEngine(look.design);
void autoInit(scope).ready.then(() => {
  for (const control of main.querySelectorAll<HTMLInputElement>(".combobox > :is(select, input)")) tellSent(control);
  root.dataset["ready"] = "true";
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
