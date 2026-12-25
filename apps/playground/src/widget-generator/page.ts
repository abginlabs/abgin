// The widget generator: pick a widget, change it in words or by hand, and copy its HTML. The preview is the real widget
// and its HTML is the code, so what people see is what they get. What a widget offers comes from its file in
// packages/widgets/about: this page names none of them.

import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";
import { mountClipboard } from "@abgin/ui/clipboard";
import { start } from "@abgin/widgets";
import { drawHugeicons } from "../hugeicons.ts";
import { SCRIPTS } from "../widget-scripts.ts";
import { code as oklch, mean, read } from "./color.ts";
import { content, fields, rowOf } from "./content.ts";
import { byId, glyph, h, nodes, segmented } from "./dom.ts";
import { clean, find, getStyle, isText, parse, setStyle } from "./html.ts";
import { gradient, ground, look, pending, putGradient, setShade, surprise, THEMES } from "./look.ts";
import { mirror, type Mirror } from "./mirror.ts";
import { painted, script, stylesheets } from "./output.ts";
import { STYLES } from "./parts.ts";
import { resolve } from "./pictures.ts";
import { reading } from "./reading.ts";
import { watching } from "./settings.ts";
import {
  about,
  aboutOf,
  canRedo,
  canUndo,
  choose,
  code,
  dressed,
  edit,
  load,
  onChange,
  place,
  redo,
  S,
  setPage,
  startOver,
  undo,
  WIDGETS,
  type Change,
  type Tab,
  type WidgetName,
} from "./store.ts";

const root = document.documentElement;
const page = byId("page");
const stage = byId("stage");
const wide = matchMedia("(min-width: 75rem)");
const dark = matchMedia("(prefers-color-scheme: dark)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** Runs once things have been quiet for a moment. */
function later(run: () => void, wait: number): () => void {
  let timer = 0;
  return () => {
    clearTimeout(timer);
    timer = window.setTimeout(run, wait);
  };
}

/* ---- The page around the widget ---- */

const THEME_FILES = import.meta.glob<string>("../../../../packages/css/dist/themes/*.css", {
  query: "?inline",
  import: "default",
});
const loaded = new Set<string>();
/** Loads the colors of a theme the first time it is worn. */
function wear(theme: string): void {
  const file = THEME_FILES[`../../../../packages/css/dist/themes/${theme}.css`];
  if (!file || loaded.has(theme)) return;
  loaded.add(theme);
  void file().then((css) => {
    document.head.append(h("style", { "data-theme-file": theme }, css));
    judge();
  });
}
const mode = (): "light" | "dark" => S.page.mode || (dark.matches ? "dark" : "light");
const styleItems = Object.entries(STYLES);
const themeItems = [["", "No theme"] as const, ...THEMES];
const pickers = { style: byId("page-style") as HTMLSelectElement, theme: byId("page-theme") as HTMLSelectElement };
for (const [picker, items] of [
  [pickers.style, styleItems],
  [pickers.theme, themeItems],
] as const)
  picker.append(...items.map(([value, label]) => h("option", { value }, label)));
pickers.style.addEventListener("change", () => {
  setPage({ style: pickers.style.value });
});
pickers.theme.addEventListener("change", () => {
  setPage({ theme: pickers.theme.value });
});
byId("mode").addEventListener("click", () => {
  setPage({ mode: mode() === "dark" ? "light" : "dark" });
});
byId("page-dir").addEventListener("click", () => {
  setPage({ dir: S.page.dir === "rtl" ? "" : "rtl" });
});
dark.addEventListener("change", () => {
  drawPage();
});

function drawPage(): void {
  const { style, theme, dir } = S.page;
  root.dataset["mode"] = mode();
  page.dataset["style"] = style;
  page.dataset["theme"] = theme ? `${theme}-${mode()}` : mode();
  wear(theme);
  stage.dir = dir || "ltr";
  pickers.style.value = style;
  pickers.theme.value = theme;
  const button = byId("mode");
  button.setAttribute("aria-pressed", String(mode() === "dark"));
  button.setAttribute("aria-label", "Dark");
  byId("page-dir").setAttribute("aria-pressed", String(dir === "rtl"));
  const styles = Object.fromEntries(styleItems.map(([value, label]) => [label, value]));
  const now = byId("styles").querySelector<HTMLInputElement>(`input[value="${style}"]`);
  if (now) now.checked = true;
  else
    byId("styles").replaceChildren(
      segmented("Style of your page", styles, style, (value) => {
        setPage({ style: value });
      }),
    );
}

/* ---- The preview ---- */

const view = mirror(stage, resolve);
const line = byId("read");
/** Colors people set themselves go back; the colors of a gradient all go to one side, deep under light words or pale. */
const OWN_COLORS = ["--ab-color-base-content", "--ab-widget-quiet"];
const canMend = (): boolean => OWN_COLORS.some((name) => getStyle(S.widget, name)) || ground() === "gradient";
const mend = (): void => {
  edit(
    () => {
      for (const name of OWN_COLORS) setStyle(S.widget, name, null);
      const now = gradient();
      if (!now) return;
      const pale = mean(now.stops.flatMap((stop) => read(stop.color) ?? [])).l > 0.62;
      for (const stop of now.stops) {
        const color = read(stop.color);
        if (color) stop.color = oklch({ ...color, l: pale ? Math.max(color.l, 0.8) : Math.min(color.l, 0.46) });
      }
      putGradient(now);
    },
    { panel: true, look: true },
  );
};
const judge = later(() => {
  const live = view.root();
  void reading(live)
    .catch(() => null)
    .then((found) => {
      if (live !== view.root()) return;
      if (pending.shade) {
        pending.shade = false;
        if (found?.shade) {
          setShade(found.shade, true);
          return;
        }
      }
      const [first] = found?.bad ?? [];
      line.dataset["state"] = !found ? "none" : first ? "bad" : "good";
      if (!found) {
        line.replaceChildren();
        return;
      }
      if (!first) {
        line.replaceChildren(glyph("tick-02"), "Every word reads well");
        return;
      }
      const { shade } = found;
      const help = shade
        ? () => {
            setShade(shade);
          }
        : canMend()
          ? mend
          : null;
      line.replaceChildren(
        ...nodes([
          glyph("alert-02"),
          h("span", {}, `“${first.slice(0, 28)}” is hard to read here`),
          help && h("button", { type: "button", class: "btn btn-sm btn-outline", on: { click: help } }, "Fix it"),
        ]),
      );
    });
}, 220);
// Its colors fade over, so what counts is how they end.
stage.addEventListener("transitionend", judge);

const grip = byId("grip");
function drawStage(): void {
  view.sync(S.widget);
  wear(S.widget.getAttribute("data-theme")?.replace(/-(light|dark)$/, "") ?? "");
  const size = ["s", "m", "l"].find((name) => S.widget.classList.contains(`widget-${name}`));
  stage.dataset["size"] = size ?? (getStyle(S.widget, "inline-size") ? "own" : "fill");
  grip.hidden = stage.dataset["size"] !== "own";
  judge();
}

/* A press on a piece opens what changes it. */
const hot = byId("hot");
function outline(node: Node | null): void {
  const live = node && view.live(node);
  const element = live && isText(live) ? live.parentElement : live;
  hot.hidden = !(element instanceof Element) || element === view.root();
  if (hot.hidden || !(element instanceof Element)) return;
  const [box, room] = [element.getBoundingClientRect(), stage.parentElement?.getBoundingClientRect()];
  hot.hidden = box.width < 2;
  const [left, top] = [box.left - (room?.left ?? 0) - 4, box.top - (room?.top ?? 0) - 4];
  Object.assign(hot.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${box.width + 8}px`,
    height: `${box.height + 8}px`,
  });
}
/** The piece of the widget under the pointer that has a field, or is in a row that has some. */
function pieceAt(target: EventTarget | null): Node | null {
  for (let at = view.from(target as Node | null); at && at !== S.widget; at = at.parentNode)
    if (fields.has(at) || rowOf.has(at)) return at;
  return null;
}
function reveal(piece: Node): void {
  const row = rowOf.get(piece);
  row?.open();
  const box = fields.get(piece) ?? [...piece.childNodes].map((child) => fields.get(child)).find(Boolean) ?? row?.box;
  if (!box) return;
  // The rows open first, then the panel knows how far to go.
  requestAnimationFrame(() => {
    box.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
    box.classList.remove("g-flash");
    box.getBoundingClientRect();
    box.classList.add("g-flash");
    const control = box.querySelector<HTMLElement>("input:not([type=file]), textarea, select, button, summary");
    (control ?? box).focus({ preventScroll: true });
  });
}
stage.addEventListener(
  "click",
  (event) => {
    if (S.trial) return;
    event.preventDefault();
    event.stopPropagation();
    show("content");
    const piece = pieceAt(event.target);
    if (piece) reveal(piece);
  },
  { capture: true },
);
for (const type of ["pointerdown", "mousedown"])
  stage.addEventListener(
    type,
    (event) => {
      if (!S.trial) event.stopPropagation();
    },
    { capture: true },
  );
stage.addEventListener("pointermove", (event) => {
  if (!S.trial && event.pointerType !== "touch") outline(pieceAt(event.target));
});
stage.addEventListener("pointerleave", () => {
  outline(null);
});
byId("trial").addEventListener("click", ({ currentTarget }) => {
  S.trial = !S.trial;
  (currentTarget as HTMLElement).setAttribute("aria-pressed", String(S.trial));
  stage.toggleAttribute("data-trial", S.trial);
  outline(null);
});

/* The corner that is pulled, for a size of one's own. */
grip.addEventListener("pointerdown", (event) => {
  const box = view.root()?.getBoundingClientRect();
  if (!box) return;
  event.preventDefault();
  grip.setPointerCapture(event.pointerId);
  const rem = Number.parseFloat(getComputedStyle(root).fontSize);
  const most = (stage.parentElement?.clientWidth ?? 0) / rem - 2;
  // The widget stands in the middle, so it grows to both sides.
  const side = stage.dir === "rtl" ? -2 : 2;
  const length = (pixels: number, max: number): string =>
    `${Math.round(Math.max(9.75, Math.min(max, pixels / rem)) * 4) / 4}rem`;
  const move = (to: PointerEvent): void => {
    edit(
      () => {
        setStyle(S.widget, "inline-size", length(box.width + (to.clientX - event.clientX) * side, most));
        setStyle(S.widget, "block-size", length(box.height + to.clientY - event.clientY, 34));
      },
      { key: "grip", look: true },
    );
  };
  const pulling = new AbortController();
  const end = (): void => {
    pulling.abort();
    drawPanel();
  };
  grip.addEventListener("pointermove", move, { signal: pulling.signal });
  for (const type of ["pointerup", "pointercancel"]) grip.addEventListener(type, end, { signal: pulling.signal });
});

/* ---- The list: each widget is the real one, small, in the look it would have ---- */

const list = byId("widgets");
interface Choice {
  readonly name: WidgetName;
  readonly box: HTMLElement;
  readonly press: HTMLButtonElement;
  readonly copy: Mirror;
}
const choices: readonly Choice[] = WIDGETS.map((name) => {
  const small = h("div", { class: "g-thumb", inert: true, "aria-hidden": "true" });
  const take = (): void => {
    choose(name);
    if (!wide.matches) show("look");
  };
  const { title, text } = aboutOf(name);
  const press = h("button", { type: "button", title: text, on: { click: take } }, title);
  return { name, press, box: h("div", { class: "g-kind" }, small, press), copy: mirror(small, resolve) };
});
const dress = (): void => {
  for (const { name, copy } of choices) {
    const widget = dressed(name);
    widget.classList.remove("widget-m", "widget-l");
    widget.classList.add("widget-s");
    for (const side of ["inline-size", "block-size"]) setStyle(widget, side, null);
    copy.sync(widget);
  }
};
const dressLater = later(dress, 260);
const groups = [...new Set(WIDGETS.map((name) => aboutOf(name).group))].map((title) => {
  const own = choices.filter(({ name }) => aboutOf(name).group === title);
  const kinds = h(
    "div",
    { class: "g-kinds" },
    own.map(({ box }) => box),
  );
  return { own, box: h("section", { class: "g-group" }, h("h2", {}, title), kinds) };
});
list.append(...groups.map(({ box }) => box));
const search = byId("find") as HTMLInputElement;
search.addEventListener("input", () => {
  const asked = search.value.trim().toLowerCase();
  for (const { name, box } of choices) {
    const { title, group, text, find: words } = aboutOf(name);
    box.hidden = !`${title} ${group} ${text} ${words}`.toLowerCase().includes(asked);
  }
  for (const { own, box } of groups) box.hidden = own.every((choice) => choice.box.hidden);
  byId("none").hidden = choices.some(({ box }) => !box.hidden);
});

/* ---- The panel ---- */

const panel = byId("panel");
const CONTROLS = "button, input, select, textarea, summary";
/** Draws the fields again. The panel stays where it was, and so does the focus. */
function drawPanel(): void {
  const top = panel.scrollTop;
  const focus = [...panel.querySelectorAll(CONTROLS)].indexOf(document.activeElement ?? panel);
  watching.length = 0;
  panel.replaceChildren(...nodes([S.tab === "content" ? content() : look()]));
  panel.scrollTop = top;
  if (focus >= 0) panel.querySelectorAll<HTMLElement>(CONTROLS)[focus]?.focus({ preventScroll: true });
}
const TABS: Readonly<Record<string, Tab>> = { Widget: "widgets", Look: "look", Content: "content", Code: "code" };
const PANEL_TABS: Readonly<Record<string, Tab>> = { Look: "look", Content: "content" };
/** Beside the preview: the look or the content. On a narrow screen also the list, and on a phone the code. */
function show(tab: Tab): void {
  const other = S.tab !== tab;
  S.tab = tab;
  page.dataset["tab"] = tab;
  for (const box of [byId("tabs"), byId("panel-tabs")])
    for (const input of box.querySelectorAll("input")) input.checked = input.value === tab;
  if (!other) return;
  drawPanel();
  panel.scrollTop = 0;
}
byId("tabs").append(
  segmented("Show", TABS, S.tab, (tab) => {
    show(tab as Tab);
  }),
);
byId("panel-tabs").append(
  segmented("Change", PANEL_TABS, S.tab, (tab) => {
    show(tab as Tab);
  }),
);
// With room for everything, the list and the code stand beside the panel, so it never shows them.
wide.addEventListener("change", () => {
  if (wide.matches && !Object.values(PANEL_TABS).includes(S.tab)) show("look");
});

/* ---- The code ---- */

const NOTES: Readonly<Record<string, string>> = {
  html: "Only what you changed is in it.",
  css: "Only the files this widget and your page need.",
  js: "This widget lives, so it needs a script.",
};
let shown = "";
function drawCode(): void {
  const live = script();
  if (S.code === "js" && !live) S.code = "html";
  const tabs: Record<string, string> = { HTML: "html", "CSS files": "css", ...(live ? { Script: "js" } : {}) };
  // The same buttons stay, so the one in hand keeps the focus.
  if (shown !== Object.keys(tabs).join()) {
    shown = Object.keys(tabs).join();
    const pick = (tab: string): void => {
      S.code = tab;
      drawCode();
    };
    byId("code-tabs").replaceChildren(segmented("Code", tabs, S.code, pick));
  }
  for (const input of byId("code-tabs").querySelectorAll("input")) input.checked = input.value === S.code;
  const text = S.code === "html" ? code() : S.code === "css" ? stylesheets() : live;
  byId("code").innerHTML = painted(text, S.code);
  byId("code-note").textContent = `${text.split("\n").length} lines. ${NOTES[S.code] ?? ""}`;
}

/* ---- The whole widget: back, again, over, another look, or one that people have ---- */

byId("undo").addEventListener("click", undo);
byId("redo").addEventListener("click", redo);
byId("over").addEventListener("click", startOver);
byId("surprise").addEventListener("click", surprise);
addEventListener("keydown", (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
  // A field that is typed in has its own way back.
  const typing = "input:not([type=range], [type=radio], [type=checkbox]), textarea";
  if (event.target instanceof Element && event.target.matches(typing)) return;
  event.preventDefault();
  if (event.shiftKey) redo();
  else undo();
});
const dialog = byId("paste-box") as HTMLDialogElement;
const given = byId("paste-text") as HTMLTextAreaElement;
const wrong = byId("paste-wrong");
dialog.addEventListener("close", () => {
  given.value = "";
  wrong.textContent = "";
});
byId("paste-use").addEventListener("click", () => {
  const widget = find(`<div>${given.value}</div>`)?.querySelector(".widget");
  const name = WIDGETS.find((known) => widget?.classList.contains(`widget-${known}`));
  if (!name || !widget?.querySelector(".widget-body")) {
    wrong.textContent = 'There is no Abgin widget in this HTML. It begins with <article class="card widget …">.';
    return;
  }
  place(name, parse(clean(widget).outerHTML));
  dialog.close();
  show("look");
});

/* ---- Go ---- */

function draw({ panel: others, look: dressing, name: another, page: around }: Change): void {
  if (around) drawPage();
  else drawStage();
  drawCode();
  judge();
  if (around) return;
  if (dressing) dressLater();
  outline(null);
  if (others) drawPanel();
  else for (const again of watching) again();
  (byId("undo") as HTMLButtonElement).disabled = !canUndo();
  (byId("redo") as HTMLButtonElement).disabled = !canRedo();
  if (!another) return;
  byId("name").textContent = about().title;
  byId("about").textContent = about().text;
  for (const { name, box, press } of choices) {
    box.toggleAttribute("data-on", name === S.name);
    press.setAttribute("aria-pressed", String(name === S.name));
  }
}

drawHugeicons(document);
load();
if (!wide.matches) show("widgets");
drawPage();
draw({ panel: true, name: true });
dress();
onChange(draw);
page.removeAttribute("aria-busy");

const scope = createScope();
mountClipboard(document, scope, {
  // The big button copies the HTML, whatever the code shows.
  getText: ({ id }) => (id === "copy" ? code() : undefined),
});
void autoInit(scope);
start(...SCRIPTS);
