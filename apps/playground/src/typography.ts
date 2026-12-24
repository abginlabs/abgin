// The typography review page: the text classes and the type of each style, in the style and the mode chosen, with
// Before and After for the proposal. The style and the mode are a look switcher (@abgin/styles/look); this adds the
// specimens, the six style cards, the numbers each one draws, and the address that keeps the choice.

import { configure } from "@abgin/core/config";
import { startLook, themeOf, type Look } from "@abgin/styles/look";
import { drawHugeicons } from "./hugeicons.ts";

const STYLES = [
  ["standard", "Standard"],
  ["glass", "Glass"],
  ["neumorphism", "Neumorphism"],
  ["clay", "Clay"],
  ["jelly", "Jelly"],
  ["skeuo", "Skeuo"],
] as const;
const STYLE_NAMES: readonly string[] = STYLES.map(([name]) => name);

/** The eleven named styles, then the three helpers, each with words that suit it. */
const SPECIMENS = [
  ["type-large-title", "Large title", "Trips"],
  ["type-title-1", "Title 1", "The night ferry"],
  ["type-title-2", "Title 2", "Before you board"],
  ["type-title-3", "Title 3", "What to pack"],
  ["type-headline", "Headline", "Lakeside cabin, two nights"],
  [
    "type-body",
    "Body",
    "The first hour is the best. The harbor lights fall behind and the engines settle into a low hum.",
  ],
  ["type-callout", "Callout", "Tickets go on sale a month ahead, and the cabins go first."],
  ["type-subheadline", "Subheadline", "Harbor to the old town"],
  ["type-footnote", "Footnote", "Fri, May 8 to Sun, May 10, for two"],
  ["type-caption-1", "Caption 1", "Times are local to where you go."],
  ["type-caption-2", "Caption 2", "Synced a minute ago"],
  [
    "type-lead",
    "Lead",
    "At ten each evening a white ferry leaves the harbor, and by sunrise it is on the other shore.",
  ],
  ["type-body type-muted", "Muted", "Quieter words, in the muted ink, on any of the styles."],
  ["type-label", "Label", "Coming up"],
] as const;

const page = document.getElementById("page") as HTMLElement;
const form = document.getElementById("look") as HTMLFormElement;
const specimens = document.getElementById("specimens") as HTMLElement;
const chars = document.getElementById("chars") as HTMLElement;
const character = document.getElementById("character") as HTMLFieldSetElement;

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

specimens.innerHTML = SPECIMENS.map(
  ([classes, name, words]) => `<li class="ty-specimen">
  <div class="ty-specimen-meta">
    <span class="type-headline">${name}</span>
    <code class="code-inline">.${classes.split(" ").at(-1) ?? ""}</code>
    <span class="type-caption-1 type-muted ty-specimen-numbers" data-numbers></span>
  </div>
  <p class="${classes}" data-sample>${escape(words)}</p>
</li>`,
).join("");

chars.innerHTML = STYLES.map(
  ([name, label]) => `<section class="ty-char-region" data-style="${name}" aria-label="${label}">
  <div class="card ty-char"><div class="card-body">
    <p class="type-label type-muted">${label}</p>
    <div class="ty-char-sample">
      <h3 class="type-title-1" data-title>Morning ferry</h3>
      <p class="type-headline">Harbor to the old town</p>
      <p class="type-body" data-body>The engines settle into a low hum, and the people on deck share tea from flasks.</p>
      <p class="type-caption-1 type-muted">Leaves at 10:00, arrives at 6:30</p>
    </div>
    <dl class="ty-char-facts type-footnote" data-facts></dl>
  </div></div>
</section>`,
).join("");

// ---- The choice in the address, so a view can be shared, and back from it.

const asked = new URLSearchParams(location.search);
const askedStyle = asked.get("style") ?? "standard";
const askedMode = (["light", "dark", "system"] as const).find((m) => m === asked.get("mode")) ?? "system";
const after = asked.get("type") === "after";
configure(
  { style: STYLE_NAMES.includes(askedStyle) ? askedStyle : "standard", theme: themeOf("own", askedMode) },
  { root: page },
);
document.documentElement.dataset["typeCharacter"] = after ? "after" : "before";
const chosen = character.querySelector<HTMLInputElement>(`input[value="${after ? "after" : "before"}"]`);
if (chosen) chosen.checked = true;

drawHugeicons(document);

// ---- The numbers each sample draws: what the browser computed, so they follow the style, After and the fonts.

const round = (n: number, places = 2): string => String(Math.round(n * 10 ** places) / 10 ** places);
const px = (value: string): number => Number.parseFloat(value) || 0;
const em = (style: CSSStyleDeclaration): string => {
  const spacing = style.letterSpacing === "normal" ? 0 : px(style.letterSpacing) / px(style.fontSize);
  return `${round(spacing, 3)} em`;
};
const leading = (style: CSSStyleDeclaration): string => round(px(style.lineHeight) / px(style.fontSize));
/** The font a stack stands for, by its first name: the browser does not say which one it found. */
const family = (style: CSSStyleDeclaration): string => {
  const first = (style.fontFamily.split(",")[0] ?? "").replace(/"/g, "").trim();
  if (/nunito/i.test(first)) return "Nunito";
  if (first === "ui-serif") return "System serif";
  if (first === "ui-monospace") return "System mono";
  return first === "system-ui" || first === "-apple-system" ? "System sans" : first;
};

/** What a piece of text draws without the proposal: Before, read once from the same page. */
let before: Map<Element, CSSStyleDeclaration> | null = null;

function facts(sample: Element, base: CSSStyleDeclaration | undefined): [string, string][] {
  const now = getComputedStyle(sample);
  const pair = (read: (s: CSSStyleDeclaration) => string): string => {
    const value = read(now);
    const was = base ? read(base) : value;
    return value === was ? escape(value) : `<span class="ty-changed">${escape(value)}</span>, was ${escape(was)}`;
  };
  return [
    ["Font", pair(family)],
    ["Weight", pair((s) => s.fontWeight)],
    ["Spacing", pair(em)],
    ["Line height", pair(leading)],
  ];
}

function snapshot(elements: Element[]): Map<Element, CSSStyleDeclaration> {
  const root = document.documentElement;
  const was = root.dataset["typeCharacter"];
  root.dataset["typeCharacter"] = "before";
  const map = new Map<Element, CSSStyleDeclaration>();
  for (const el of elements) {
    const s = getComputedStyle(el);
    map.set(el, {
      fontFamily: s.fontFamily,
      fontWeight: s.fontWeight,
      letterSpacing: s.letterSpacing,
      lineHeight: s.lineHeight,
      fontSize: s.fontSize,
    } as CSSStyleDeclaration);
  }
  root.dataset["typeCharacter"] = was;
  return map;
}

function measure(): void {
  for (const row of specimens.querySelectorAll(".ty-specimen")) {
    const sample = row.querySelector("[data-sample]");
    const out = row.querySelector<HTMLElement>("[data-numbers]");
    if (!sample || !out) continue;
    const s = getComputedStyle(sample);
    out.textContent = `${round(px(s.fontSize))} px, line ${leading(s)}, weight ${s.fontWeight}, spacing ${em(s)}`;
  }
  const titles = [...chars.querySelectorAll("[data-title]")];
  const bodies = [...chars.querySelectorAll("[data-body]")];
  before = snapshot([...titles, ...bodies]);
  for (const card of chars.querySelectorAll<HTMLElement>(".ty-char-region")) {
    const title = card.querySelector("[data-title]");
    const body = card.querySelector("[data-body]");
    const list = card.querySelector<HTMLElement>("[data-facts]");
    if (!title || !body || !list) continue;
    const rows = [
      ...facts(title, before.get(title)).map(([k, v]) => [`Title ${k.toLowerCase()}`, v]),
      ...facts(body, before.get(body))
        .filter(([k]) => k !== "Spacing")
        .map(([k, v]) => [`Body ${k.toLowerCase()}`, v]),
    ];
    list.innerHTML = rows.map(([k, v]) => `<dt class="type-muted">${k}</dt><dd>${v}</dd>`).join("");
  }
}

// ---- Keeping the six cards in the page's mode, and the address in step.

function follow(look: Look): void {
  const theme = page.getAttribute("data-theme") ?? "auto";
  for (const card of chars.querySelectorAll<HTMLElement>(".ty-char-region")) card.setAttribute("data-theme", theme);
  const q = new URLSearchParams();
  if (look.style !== "standard") q.set("style", look.style);
  if (look.mode !== "system") q.set("mode", look.mode);
  if (document.documentElement.dataset["typeCharacter"] === "after") q.set("type", "after");
  history.replaceState(null, "", `${location.pathname}${q.size ? `?${q}` : ""}`);
  measure();
}

let fading: ReturnType<typeof setTimeout> | undefined;
const fade = (): void => {
  page.classList.add("ty-changing");
  clearTimeout(fading);
  fading = setTimeout(() => {
    page.classList.remove("ty-changing");
  }, 400);
};

const switcher = startLook(form);
form.addEventListener("abgin:look", (event) => {
  fade();
  follow((event as CustomEvent<Look>).detail);
});
character.addEventListener("change", (event) => {
  const value = (event.target as HTMLInputElement).value;
  document.documentElement.dataset["typeCharacter"] = value === "after" ? "after" : "before";
  fade();
  follow(switcher.look());
});
follow(switcher.look());
// The height of the bar of controls, for the scroll padding that keeps a heading out from under it.
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--ty-bar", `${form.offsetHeight}px`);
}).observe(form);
form
  .querySelector<HTMLElement>('[data-look="style"] input:checked')
  ?.closest("label")
  ?.scrollIntoView({ block: "nearest", inline: "center" });
// Nunito arrives after the first paint in Clay and Jelly: measure again once the fonts are in.
void document.fonts.ready.then(() => {
  measure();
  document.documentElement.dataset["ready"] = "";
});
