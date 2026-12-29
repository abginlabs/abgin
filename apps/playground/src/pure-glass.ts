// Pure glass: one of every component in Glass, straight on a photo, with no card around it. The page checks each one
// and says whether it is really glass (the photo shows through it, blurred), only partly glass, or a solid shape sitting
// on the photo. It is the starting point for giving every component a pure glass look. Development only.
//
// The address holds the choices: ?photo=flowers|lake|city|night|white&theme=light|dark&mark=on. Bars, shells and phone
// screens lay out a whole page, so each is shown in a frame: this same page with ?frame=<component>.

import { createScope } from "@abgin/core/lifecycle";
import { startLook } from "@abgin/styles/look";
import { autoInit } from "@abgin/ui/auto";
import { mountClipboard } from "@abgin/ui/clipboard";
import { countdown } from "@abgin/ui/countdown";
import { drawIcons } from "../../../examples/documentation/src/catalog/icons.ts";
import { drawHugeicons } from "./hugeicons.ts";
import {
  applyLook,
  components,
  loadThemes,
  lookFrom,
  markup,
  needsFrame,
  specimenCss,
  specimenOf,
  title,
  uniquify,
  type Component,
  type ThemeName,
} from "./gallery-shared.ts";

const PHOTOS = [
  ["flowers", "Flowers"],
  ["lake", "Lake"],
  ["city", "City"],
  ["night", "Night"],
  ["white", "White"],
] as const;
type Photo = (typeof PHOTOS)[number][0];

type Verdict = "glass" | "mixed" | "solid" | "bare";
const VERDICTS: Record<Verdict, { readonly label: string; readonly badge: string; readonly about: string }> = {
  glass: { label: "Glass", badge: "badge-info", about: "the photo shows through, blurred" },
  mixed: { label: "Partly glass", badge: "badge-warning", about: "glass, but with solid parts on it" },
  solid: { label: "Solid", badge: "badge-error", about: "a solid shape on the photo" },
  bare: { label: "No surface", badge: "", about: "only text, lines or icons" },
};

const query = new URLSearchParams(location.search);
const root = document.documentElement;
const pick = <T extends string>(options: readonly T[], value: string | null, fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const state = {
  photo: pick(
    PHOTOS.map(([name]) => name),
    query.get("photo"),
    "flowers",
  ),
  theme: pick<ThemeName>(["light", "dark"], query.get("theme"), "light"),
  mark: query.get("mark") === "on",
};
const look = { ...lookFrom("?design=glass"), theme: state.theme, picture: false };

/** The components, once each: a kind of a component (such as combobox-tags) is left out. */
const shown = components.filter((c) => !c.of);

function setPhoto(photo: Photo): void {
  state.photo = photo;
  root.dataset["photo"] = photo;
  const image = document.getElementById("photo") as HTMLImageElement | null;
  if (image && photo !== "white") image.src = `./pure-glass/${photo}.jpg`;
}

function dress(doc: Document): void {
  applyLook(doc.documentElement, look, state.theme);
  doc.documentElement.classList.toggle("pg-mark", state.mark);
}

/* ---- The check: is a component glass? ---- */

const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

/** How opaque a computed color is, from 0 to 1, whatever color space it is written in. */
function alphaOf(color: string): number {
  if (!probe || color === "transparent") return 0;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "oklch(0% 0 0 / 0)";
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  return (probe.getImageData(0, 0, 1, 1).data[3] ?? 0) / 255;
}

const filtered = (style: CSSStyleDeclaration): boolean => {
  const value = style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter");
  return !!value && value !== "none";
};

/**
 * Marks each painted part of a component as glass (it blurs what is behind it) or solid (an opaque fill or a
 * gradient), and sums their areas. A component is glass when its solid parts are small next to its glass.
 */
function inspect(box: Element, win: Window): Verdict {
  let glass = 0;
  let solid = 0;
  for (const element of box.querySelectorAll<HTMLElement>("*")) {
    delete element.dataset["pg"];
    const r = element.getBoundingClientRect();
    const area = r.width * r.height;
    if (area < 16) continue;
    const style = win.getComputedStyle(element);
    if (style.visibility === "hidden" || Number(style.opacity) < 0.05) continue;
    const before = win.getComputedStyle(element, "::before");
    const after = win.getComputedStyle(element, "::after");
    if (
      filtered(style) ||
      (before.content !== "none" && filtered(before)) ||
      (after.content !== "none" && filtered(after))
    ) {
      element.dataset["pg"] = "glass";
      glass += area;
      continue;
    }
    const painted = alphaOf(style.backgroundColor) >= 0.85 || /gradient/.test(style.backgroundImage);
    if (painted && area >= 64) {
      element.dataset["pg"] = "solid";
      solid += area;
    }
  }
  if (glass > 0) return solid / (glass + solid) < 0.2 ? "glass" : "mixed";
  return solid > 0 ? "solid" : "bare";
}

/* ---- A frame: one component alone on the photo ---- */

function frame(c: Component): void {
  root.classList.add("pg-frame");
  document.getElementById("bar")?.remove();
  document.getElementById("room")?.remove();
  const stage = document.createElement("div");
  stage.id = "stage";
  document.body.append(stage);
  const own = new CSSStyleSheet();
  own.replaceSync(specimenCss(c));
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
  stage.append(markup(c, {}));
}

/* ---- The page ---- */

const frameAddress = (c: Component): string => {
  const q = new URLSearchParams({ frame: c.name, photo: state.photo, theme: state.theme });
  if (state.mark) q.set("mark", "on");
  return `./pure-glass.html?${q.toString()}`;
};

let count = 0;
function tile(c: Component): HTMLElement {
  const s = specimenOf(c);
  const figure = document.createElement("figure");
  figure.className = "pg-tile";
  figure.id = c.name;
  const caption = document.createElement("figcaption");
  caption.className = "pg-name";
  caption.innerHTML = `<span class="badge">${title(c.name)}</span><span class="badge badge-sm" data-verdict></span>`;
  figure.append(caption);
  if (needsFrame(s)) {
    figure.classList.add("pg-wide");
    const iframe = document.createElement("iframe");
    iframe.title = title(c.name);
    iframe.loading = "eager";
    if (s.phone) iframe.className = "pg-phone";
    iframe.height = String(s.height ?? (s.phone ? 720 : 360));
    iframe.src = frameAddress(c);
    iframe.addEventListener("load", () => {
      // The frame draws its component a moment after it loads.
      setTimeout(() => {
        judge(figure);
      }, 400);
    });
    figure.append(iframe);
  } else {
    if (s.layout === "page") figure.classList.add("pg-wide");
    const box = document.createElement("div");
    box.className = `pg-specimen pg-${s.layout ?? "center"}`;
    const fragment = markup(c, {});
    uniquify(fragment, `p${String(count++)}`);
    for (const palette of fragment.querySelectorAll("dialog.command")) palette.setAttribute("data-shortcut", "none");
    box.append(fragment);
    figure.append(box);
  }
  return figure;
}

const verdicts = new Map<string, Verdict>();

function judge(figure: HTMLElement): void {
  const iframe = figure.querySelector("iframe");
  const doc = iframe?.contentDocument;
  const box = iframe ? doc?.getElementById("stage") : figure.querySelector(".pg-specimen");
  const win = iframe ? iframe.contentWindow : window;
  if (!box || !win) return;
  const verdict = inspect(box, win);
  verdicts.set(figure.id, verdict);
  const badge = figure.querySelector<HTMLElement>("[data-verdict]");
  if (badge) {
    badge.className = `badge badge-sm ${VERDICTS[verdict].badge}`;
    badge.textContent = VERDICTS[verdict].label;
    badge.title = VERDICTS[verdict].about;
  }
  summarize();
}

function summarize(): void {
  const summary = document.getElementById("summary");
  if (!summary) return;
  const tally = (v: Verdict): number => [...verdicts.values()].filter((each) => each === v).length;
  summary.innerHTML = (Object.keys(VERDICTS) as Verdict[])
    .map((v) => `<span class="badge ${VERDICTS[v].badge}">${VERDICTS[v].label}: ${String(tally(v))}</span>`)
    .join("");
}

function judgeAll(): void {
  for (const figure of document.querySelectorAll<HTMLElement>(".pg-tile")) {
    if (!figure.querySelector("iframe")) judge(figure);
  }
}

const segmented = (
  name: string,
  options: readonly (readonly [string, string])[],
  current: string,
  label: string,
): string =>
  `<fieldset class="segmented segmented-sm" aria-label="${label}">${options
    .map(
      ([value, text]) =>
        `<label class="segmented-item"><input type="radio" name="${name}" value="${value}"${value === current ? " checked" : ""} />${text}</label>`,
    )
    .join("")}</fieldset>`;

function remember(): void {
  const q = new URLSearchParams();
  if (state.photo !== "flowers") q.set("photo", state.photo);
  if (state.theme !== "light") q.set("theme", state.theme);
  if (state.mark) q.set("mark", "on");
  const search = q.toString();
  history.replaceState(null, "", search ? `?${search}` : location.pathname);
}

/** Frames follow the page: they are given the new address, so they keep the same photo, theme and marks. */
function refreshFrames(): void {
  for (const figure of document.querySelectorAll<HTMLElement>(".pg-tile")) {
    const iframe = figure.querySelector("iframe");
    const c = shown.find((each) => each.name === figure.id);
    if (iframe && c) iframe.src = frameAddress(c);
  }
}

function page(): void {
  const total = document.getElementById("total");
  if (total) total.textContent = String(shown.length);
  const dials = document.getElementById("dials");
  if (dials)
    dials.innerHTML = [
      segmented("photo", PHOTOS, state.photo, "Photo"),
      segmented(
        "theme",
        [
          ["light", "Light"],
          ["dark", "Dark"],
        ],
        state.theme,
        "Theme",
      ),
      `<label class="field-inline"><input class="toggle toggle-sm" type="checkbox" role="switch" switch name="mark"${state.mark ? " checked" : ""} /><span class="field-label">Mark the parts</span></label>`,
    ].join("");
  const own = new CSSStyleSheet();
  own.replaceSync(specimenCss());
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, own];
  const grid = document.getElementById("grid");
  grid?.append(...shown.map(tile));

  dials?.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === "photo") setPhoto(input.value as Photo);
    if (input.name === "theme") {
      state.theme = input.value as ThemeName;
      look.theme = state.theme;
    }
    if (input.name === "mark") state.mark = input.checked;
    dress(document);
    remember();
    refreshFrames();
    requestAnimationFrame(judgeAll);
  });
}

const framed = shown.find((c) => c.name === query.get("frame"));
setPhoto(state.photo);
dress(document);
if (framed) frame(framed);
else page();
drawHugeicons(document);
drawIcons(document);

const scope = createScope();
scope.listen(document, "submit", (event) => {
  event.preventDefault();
});
mountClipboard(document, scope);
// A look switcher offers the color families, so the page has them; a countdown counts to two days and five hours away.
const switchers = document.querySelectorAll<HTMLFormElement>("form.look-switch");
if (switchers.length) loadThemes(document);
for (const form of switchers) startLook(form);
const soon = new Date(Date.now() + ((2 * 24 + 5) * 3600 + 17 * 60) * 1000).toISOString();
const before = new Date(Date.now() - (3600 + 15 * 60) * 1000).toISOString();
for (const clock of document.querySelectorAll<HTMLElement>(
  ".countdown:is([data-countdown-to], [data-countdown-from])",
)) {
  if (clock.dataset["countdownTo"] === "") clock.dataset["countdownTo"] = soon;
  if (clock.dataset["countdownFrom"] === "") clock.dataset["countdownFrom"] = before;
  countdown.mount(clock);
}
void autoInit(scope).ready.then(() => {
  root.dataset["ready"] = "true";
  if (!framed) setTimeout(judgeAll, 300);
});
