// Pure glass: one of every component in Glass, straight on a photo, with no card around it. The page checks each one
// and says whether it is really glass (the photo shows through it, blurred), only partly glass, or a solid shape sitting
// on the photo. It is the starting point for giving every component a pure glass look. Development only.
//
// The address holds the choices: ?photo=flowers|lake|city|night|white&theme=light|dark&mark=on. Bars, shells and phone
// screens lay out a whole page, so each is shown in a frame: this same page with ?frame=<component>. ?set=eight shows
// the eight components that got pure glass first, ?set=next the eight after them, ?set=third and ?set=fourth the groups after that.
// ?tint=auto tints all the glass with the main color of the photo (data-glass-tint), ?tint=primary with a theme color.
// The glass engine runs, so where the browser can, glass bends what is behind it; ?engine=off shows the CSS material
// alone, to compare.

import surfaces from "@abgin/css/surfaces.json" with { type: "json" };
import { createScope } from "@abgin/core/lifecycle";
import type { SurfaceManifest } from "@abgin/glass";
import { createGlassLoader } from "@abgin/glass/loader";
import { createWebGLDescriptor } from "@abgin/glass/webgl";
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
  engine: query.get("engine") !== "off",
  /** The glass material of the components (the bar keeps regular): clear is the pure glass mode. */
  material: pick(["regular", "clear"], query.get("material"), "regular"),
  set: pick(["all", "eight", "next", "third", "fourth", "icon", "fifth", "last"], query.get("set"), "all"),
  /** data-glass-tint on the page: a theme color by name, or auto, the main color of the photo. */
  tint: query.get("tint"),
};
const look = { ...lookFrom("?design=glass"), theme: state.theme, picture: false };

/** The boards: the eight that got pure glass first, and the eight after them. */
const SETS = {
  eight: new Set(["toggle", "range", "button", "search", "segmented", "dropdown", "tabbar", "card"]),
  next: new Set(["input", "select", "chip", "badge", "progress", "list", "accordion", "sheet"]),
  third: new Set(["tabs", "alert", "toast", "tooltip", "modal", "table", "calendar", "avatar", "card", "button"]),
  fourth: new Set([
    "menu",
    "tree",
    "radio",
    "pagination",
    "stat",
    "tile",
    "kbd",
    "code",
    "code-entry",
    "countdown",
    "meter",
    "steps",
    "file-input",
    "color-field",
    "status-motion",
  ]),
  icon: new Set(["app-icon", "dock"]),
  fifth: new Set([
    "app-icon",
    "chat",
    "data-table",
    "dock",
    "hero",
    "indicator",
    "mockup",
    "screen",
    "swap",
    "toolbar",
  ]),
  last: new Set(["status", "status-motion", "icon", "tabbar", "list", "menu", "toolbar", "breadcrumbs"]),
};
/** The components, once each: a kind of a component (such as combobox-tags) is left out. */
const shown = components.filter((c) => !c.of && (state.set === "all" || SETS[state.set].has(c.name)));

function setPhoto(photo: Photo): void {
  state.photo = photo;
  root.dataset["photo"] = photo;
  const image = document.getElementById("photo") as HTMLImageElement | null;
  if (image && photo !== "white") image.src = `./pure-glass/${photo}.jpg`;
}

function dress(doc: Document): void {
  applyLook(doc.documentElement, look, state.theme);
  if (state.tint) doc.body.dataset["glassTint"] = state.tint;
  // The gallery keeps glass to CSS; here the engine may take it further.
  if (state.engine) doc.documentElement.removeAttribute("data-quality");
  doc.documentElement.classList.toggle("pg-mark", state.mark);
  for (const id of ["grid", "stage"]) {
    const box = doc.getElementById(id);
    if (box) box.dataset["material"] = state.material;
  }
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
/**
 * Parts that stay solid on purpose, in pure glass too: a count that must be seen at once, a picture or drawing, a device
 * with the page it shows, and the paper, kind and small app faces drawn in an icon. They are marked, but not counted.
 */
const KEPT = [
  ".indicator-item",
  ".hero-media",
  ".mockup",
  ".mockup *",
  ".app-icon-kind",
  ".app-icon-mini",
  ".app-icon-sheet",
].join(", ");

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
    // A gradient drawn zero pixels high (the unused underline of a code entry) paints nothing, and neither does one
    // whose colors are all clear (the light a button keeps ready for a press).
    const drawn = !/(^|[\s,])0px\b/.test(style.backgroundSize);
    const stops = style.backgroundImage.match(/(?:oklab|oklch|lab|lch|rgba?|hsla?|color)\([^()]*\)/g) ?? [];
    const opaque = stops.some((stop) => alphaOf(stop) >= 0.85);
    const painted =
      alphaOf(style.backgroundColor) >= 0.85 || (/gradient/.test(style.backgroundImage) && drawn && opaque);
    if (painted && area >= 64 && element.matches(KEPT)) {
      element.dataset["pg"] = "kept";
      continue;
    }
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
  lineUpPhoto();
}

/**
 * A frame shows the page's own photo, at the same size and place as the big one behind it, so the frame has no picture
 * of its own: the component sits on the one photo, and its glass still has that photo to blur and bend.
 */
function lineUpPhoto(): void {
  const host = window.frameElement;
  const outer = window.parent;
  const image = document.getElementById("photo");
  if (!host || outer === window || !image) return;
  let pending = 0;
  const place = (): void => {
    pending = 0;
    const box = host.getBoundingClientRect();
    const big = outer.document.getElementById("photo")?.getBoundingClientRect();
    if (!big) return;
    Object.assign(image.style, {
      inset: "auto",
      left: `${String(big.left - box.left - host.clientLeft)}px`,
      top: `${String(big.top - box.top - host.clientTop)}px`,
      inlineSize: `${String(big.width)}px`,
      blockSize: `${String(big.height)}px`,
    });
  };
  const soon = (): void => {
    if (pending === 0) pending = requestAnimationFrame(place);
  };
  outer.addEventListener("scroll", soon, { passive: true });
  outer.addEventListener("resize", soon);
  window.addEventListener("resize", soon);
  place();
}

/* ---- The eight: one board, laid out like the pictures of the target look ---- */

const STUDIO = `<div class="pg-studio">
  <div class="pg-cell pg-toggle">
    <label class="field-inline"><input class="toggle toggle-lg toggle-success" type="checkbox" role="switch" switch checked /><span class="field-label">Wi-Fi</span></label>
    <label class="field-inline"><input class="toggle toggle-lg" type="checkbox" role="switch" switch /><span class="field-label">Night mode</span></label>
  </div>
  <div class="pg-cell pg-range">
    <label class="field-label" for="pg-volume">Volume</label>
    <input class="range" type="range" id="pg-volume" min="0" max="100" value="45" />
  </div>
  <form class="pg-cell pg-search search search-lg" role="search">
    <span class="search-icon" data-icon="search"></span>
    <input class="search-input" type="search" placeholder="Search photos" aria-label="Search photos" />
    <button class="search-clear" type="reset" aria-label="Clear search"></button>
  </form>
  <div class="pg-cell pg-buttons">
    <button type="button" class="btn btn-circle btn-xl" aria-label="Add"><span data-icon="plus"></span></button>
    <button type="button" class="btn btn-lg">Not now</button>
    <button type="button" class="btn btn-primary btn-lg">Continue</button>
  </div>
  <fieldset class="pg-cell pg-segmented segmented" aria-label="Show">
    <label class="segmented-item"><input type="radio" name="pg-span" value="day" checked />Day</label>
    <label class="segmented-item"><input type="radio" name="pg-span" value="week" />Week</label>
    <label class="segmented-item"><input type="radio" name="pg-span" value="month" />Month</label>
  </fieldset>
  <div class="pg-cell pg-menu dropdown" data-glass-group>
    <button type="button" class="btn btn-circle btn-lg" popovertarget="pg-more" aria-haspopup="menu" aria-label="More"><span data-icon="more"></span></button>
    <div class="dropdown-menu" popover id="pg-more" role="menu" aria-label="More" data-placement="inline-end start">
      <ul class="menu" role="none">
        <li role="none"><button type="button" class="menu-item" role="menuitem"><span class="icon" data-icon="share"></span>Share</button></li>
        <li role="none"><button type="button" class="menu-item" role="menuitem"><span class="icon" data-icon="copy"></span>Duplicate</button></li>
        <li role="none"><button type="button" class="menu-item" role="menuitem"><span class="icon" data-icon="folder"></span>Move</button></li>
        <li role="separator"></li>
        <li role="none"><button type="button" class="menu-item text-error" role="menuitem"><span class="icon" data-icon="trash"></span>Delete</button></li>
      </ul>
    </div>
  </div>
  <article class="pg-cell pg-card card" data-surface="overlay">
    <div class="card-body">
      <h2 class="card-title">Morning walk</h2>
      <p>24 songs, 1 hour 12 minutes</p>
      <div class="card-actions">
        <button type="button" class="btn btn-primary">Play</button>
        <button type="button" class="btn">Shuffle</button>
      </div>
    </div>
  </article>
  <div class="pg-cell pg-tabbar tabbar-dock" data-glass-group>
    <nav class="tabbar" aria-label="Main">
      <a class="tabbar-item" href="#" aria-current="page"><span class="icon" data-icon="home"></span><span class="tabbar-label">Home</span></a>
      <a class="tabbar-item" href="#"><span class="icon" data-icon="library"></span><span class="tabbar-label">Library</span></a>
      <a class="tabbar-item" href="#"><span class="icon" data-icon="radio"></span><span class="tabbar-label">Radio</span></a>
    </nav>
    <a class="tabbar-search" href="#" aria-label="Search"><span data-icon="search"></span></a>
  </div>
</div>`;

/* ---- The next eight: fields, chips, badges, progress, a list, an accordion and a sheet ---- */

const row = (icon: string, title: string, subtitle: string, trailing: string): string =>
  `<li><a class="list-row" href="#"><span class="list-leading"><span class="icon" data-icon="${icon}"></span></span><span class="list-content"><span class="list-title">${title}</span><span class="list-subtitle">${subtitle}</span></span><span class="list-trailing">${trailing}</span><span class="list-chevron" aria-hidden="true"></span></a></li>`;

const NEXT = `<div class="pg-studio pg-next">
  <div class="pg-cell pg-input field">
    <label class="field-label" for="pg-name">Album name</label>
    <input class="input input-lg" id="pg-name" type="text" value="Summer in the hills" />
  </div>
  <div class="pg-cell pg-select field">
    <label class="field-label" for="pg-sort">Sort by</label>
    <select class="select select-lg" id="pg-sort"><option>Newest first</option><option>Oldest first</option><option>Name</option></select>
  </div>
  <fieldset class="pg-cell pg-chips" aria-label="Show">
    <label class="chip"><input type="radio" name="pg-kind" value="all" checked /> All</label>
    <label class="chip"><input type="radio" name="pg-kind" value="photos" /> Photos</label>
    <label class="chip"><input type="radio" name="pg-kind" value="videos" /> Videos</label>
    <label class="chip"><input type="radio" name="pg-kind" value="people" /> People</label>
  </fieldset>
  <div class="pg-cell pg-badges">
    <span class="badge">New</span>
    <span class="badge badge-primary">12</span>
    <span class="badge badge-success">Synced</span>
    <span class="badge badge-error">3 left</span>
  </div>
  <div class="pg-cell pg-progress">
    <label class="field-label" for="pg-upload">Uploading 18 of 24</label>
    <progress class="progress progress-lg" id="pg-upload" max="100" value="72"></progress>
    <label class="field-label" for="pg-space">Space used</label>
    <progress class="progress progress-lg progress-warning" id="pg-space" max="100" value="38"></progress>
  </div>
  <ul class="pg-cell pg-list list" aria-label="Albums">
${row("sun", "The old bridge", "48 photos", "Today")}
${row("leaf", "The garden", "126 photos", "Mon")}
${row("video", "The concert", "17 videos", "Sat")}
  </ul>
  <div class="pg-cell pg-accordion accordion">
    <details class="accordion-item" name="pg-faq" open>
      <summary>Who can see this album?</summary>
      <p>Only the people you share it with.</p>
    </details>
    <details class="accordion-item" name="pg-faq">
      <summary>Can I add more photos later?</summary>
      <p>Yes, at any time.</p>
    </details>
    <details class="accordion-item" name="pg-faq">
      <summary>Where are my originals?</summary>
      <p>On your device, as they were.</p>
    </details>
  </div>
  <div class="pg-cell pg-sheet-spot">
    <dialog class="sheet" id="pg-sheet" aria-labelledby="pg-sheet-title">
      <span class="sheet-grabber" aria-hidden="true"></span>
      <div class="sheet-header">
        <h2 class="sheet-title" id="pg-sheet-title">Share album</h2>
      </div>
      <div class="sheet-body">
        <p>Anyone with the link can look at the photos.</p>
        <button type="button" class="btn btn-primary btn-lg btn-block">Copy link</button>
      </div>
    </dialog>
  </div>
</div>`;

function studio(grid: HTMLElement, board: string): void {
  grid.classList.add("pg-board");
  grid.innerHTML = board;
  // The sheet stays open on the board, in its place, so its glass can be looked at.
  const sheet = grid.querySelector<HTMLDialogElement>("#pg-sheet");
  if (sheet) {
    sheet.show();
    // Opened by a script, not a key: no focus ring on its button.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}

/* ---- The page ---- */

const frameAddress = (c: Component): string => {
  const q = new URLSearchParams({ frame: c.name, photo: state.photo, theme: state.theme });
  if (state.mark) q.set("mark", "on");
  if (!state.engine) q.set("engine", "off");
  if (state.material !== "regular") q.set("material", state.material);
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
    // Tabs come twice: on the page, and soft, with a track of glass.
    const tabs = c.name === "tabs" ? box.querySelector(".tabs") : null;
    if (tabs) {
      const soft = tabs.cloneNode(true) as HTMLElement;
      soft.classList.add("tabs-soft");
      uniquify(soft, `p${String(count++)}`);
      box.append(soft);
    }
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
  if (state.material !== "regular") q.set("material", state.material);
  if (state.set !== "all") q.set("set", state.set);
  if (!state.engine) q.set("engine", "off");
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
        "material",
        [
          ["regular", "Regular"],
          ["clear", "Pure"],
        ],
        state.material,
        "Glass",
      ),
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
  if (grid && (state.set === "eight" || state.set === "next")) studio(grid, state.set === "eight" ? STUDIO : NEXT);
  else grid?.append(...shown.map(tile));

  dials?.addEventListener("change", (event) => {
    const input = event.target as HTMLInputElement;
    if (input.name === "photo") setPhoto(input.value as Photo);
    if (input.name === "theme") {
      state.theme = input.value as ThemeName;
      look.theme = state.theme;
    }
    if (input.name === "mark") state.mark = input.checked;
    if (input.name === "material") state.material = input.value === "clear" ? "clear" : "regular";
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
dress(document);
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
if (state.engine) {
  const loader = createGlassLoader({
    surfaces: (surfaces as SurfaceManifest).surfaces,
    backends: [createWebGLDescriptor()],
  });
  scope.onDispose(() => {
    loader.close();
  });
}
void autoInit(scope).ready.then(() => {
  root.dataset["ready"] = "true";
  if (!framed) setTimeout(judgeAll, 300);
  // The board's menu is shown open, beside its button, so its glass can be looked at.
  if (state.set !== "eight") return;
  document.querySelector<HTMLButtonElement>('[popovertarget="pg-more"]')?.click();
  // Opened by a script, not a key: no focus ring on its first item.
  requestAnimationFrame(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
});
