// TinyMCE in Abgin's look (docs/third-party/tinymce.md). TinyMCE stays TinyMCE: you install it, load it and keep its
// options. `tinymceLook` adds what is needed to them:
//
//   tinymce.init(tinymceLook({ selector: "#story", license_key: "gpl", plugins: "lists link" }));
//
// - Its buttons, menus, fields and dialogs get the classes of Abgin's own (btn, menu-item, input, modal-box ...), so every
//   style and every theme reaches them, and nothing here names one. TinyMCE's stylesheet goes under them, in a layer.
// - The page inside the editor is a document of its own. It gets the look of `prose`, with the values the tokens have around
//   the editor, and again whenever the theme, the style or the density changes.
//
// The types are written here, so that Abgin needs no TinyMCE to build or to install.

import { readPrefix } from "@abgin/core/config";
import { directionOf } from "./direction.ts";
import { TINYMCE_CONTENT } from "./tinymce-content.ts";

/** What this needs of TinyMCE's editor. */
export interface TinymceEditor {
  readonly editorManager: {
    readonly baseURL?: string;
    readonly suffix?: string;
    readonly Resource: { add(id: string, data: unknown): void; get(id: string): unknown; has(id: string): boolean };
  };
  readonly inline: boolean;
  readonly options: { set(name: "directionality", value: "ltr" | "rtl"): unknown };
  readonly ui: { readonly registry: { addIcon(name: string, svg: string): void } };
  getContainer(): HTMLElement | null;
  getDoc(): Document | undefined;
  getElement(): HTMLElement;
  on(events: string, run: () => void): unknown;
  dispatch(event: string): unknown;
}
/** The options of TinyMCE this reads or sets. Every other one goes through as it is. */
export interface TinymceOptions {
  /** TinyMCE's own skin that lies under Abgin's look, by its name. */
  skin?: string | boolean | undefined;
  /** Where that skin is, when it isn't beside TinyMCE. */
  skin_url?: string | undefined;
  content_css?: string | string[] | boolean | undefined;
  content_style?: string | undefined;
  body_class?: string | undefined;
  directionality?: "ltr" | "rtl" | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- TinyMCE's own editor has more, and other types
  setup?: ((editor: any) => void) | undefined;
}
export interface TinymceLook {
  /** Your own drawings for the buttons, as SVG, by TinyMCE's names: `{ bold: "<svg …>" }`. The others stay TinyMCE's. */
  readonly icons?: Readonly<Record<string, string>>;
}

/** The name its skin has for TinyMCE. */
const SKIN = "abgin";

/**
 * What a part of TinyMCE wears. The classes stand whole, so that Tailwind finds them in this file. A part that is made
 * later, such as a menu, gets them as it comes.
 */
const WEAR: Readonly<Record<string, string>> = {
  "tox-tbtn": "btn btn-ghost btn-sm",
  "tox-mbtn": "btn btn-ghost btn-sm",
  "tox-trbtn": "btn btn-ghost btn-sm",
  "tox-button": "btn btn-primary",
  "tox-button--secondary": "btn btn-soft",
  "tox-button--naked": "btn btn-ghost btn-sm btn-square",
  "tox-menu": "dropdown-menu menu",
  "tox-collection__item": "menu-item",
  "tox-dialog__body-nav": "menu",
  "tox-dialog__body-nav-item": "menu-item",
  "tox-textfield": "input",
  "tox-textarea": "textarea",
  "tox-listbox": "input",
  "tox-checkbox__input": "checkbox",
  "tox-dialog": "modal-box",
  "tox-dialog__title": "modal-title",
  "tox-tooltip__body": "tooltip",
  "tox-pop__dialog": "toolbar",
  "tox-toolbar__overflow": "toolbar",
  "tox-notification": "alert alert-soft",
  "tox-notification--info": "alert-info",
  "tox-notification--success": "alert-success",
  "tox-notification--warning": "alert-warning",
  "tox-notification--warn": "alert-warning",
  "tox-notification--error": "alert-error",
};
/** A button is one kind only. */
const KINDS = ["tox-button--secondary", "tox-button--naked"];

function dress(part: Element, prefix: string): void {
  const own = part.classList;
  if (!own.length) return;
  const kind = KINDS.find((name) => own.contains(name));
  for (const name of [...own]) {
    if (name === "tox-button" && kind) continue;
    // Only what is missing: to add a class again is a change too, and this listens to changes.
    for (const word of WEAR[name]?.split(" ") ?? []) if (!own.contains(prefix + word)) own.add(prefix + word);
  }
}
function dressAll(root: Element, prefix: string): void {
  dress(root, prefix);
  for (const part of root.querySelectorAll('[class*="tox-"]')) dress(part, prefix);
}

/**
 * The layer TinyMCE's stylesheet goes into: under Abgin's components, and over the resets. That is `abgin.base`, and
 * Tailwind's `components` where the Tailwind plugin writes Abgin's classes as utilities. A button that is there for a moment
 * tells which.
 */
function layerUnder(doc: Document, prefix: string): string {
  const view = doc.defaultView;
  const layers = ["abgin.base", "components"];
  if (!view) return "abgin.base";
  const probe = doc.createElement("i");
  const style = doc.createElement("style");
  probe.className = `${prefix}btn`;
  probe.hidden = true;
  doc.head.append(style);
  doc.body.append(probe);
  const found = layers.find((layer) => {
    style.textContent = `@layer ${layer}{.${prefix}btn.${prefix}btn{--ab-btn-border:none}}`;
    return view.getComputedStyle(probe).getPropertyValue("--ab-btn-border").trim() !== "none";
  });
  probe.remove();
  style.remove();
  return found ?? "abgin.base";
}

const ORDER = "@layer abgin.reset,abgin.tokens,abgin.base,abgin.components,abgin.design,abgin.utilities;";

/** TinyMCE's stylesheets under Abgin's: from the modules a bundler brought, or from where TinyMCE itself is. */
function layered(editor: TinymceEditor, options: TinymceOptions, prefix: string): void {
  const { Resource, baseURL = "", suffix = "" } = editor.editorManager;
  if (Resource.has(`ui/${SKIN}/skin.css`)) return;
  const name = typeof options.skin === "string" ? options.skin : "oxide";
  const doc = editor.getElement().ownerDocument;
  const from = new URL(options.skin_url ?? `${baseURL}/skins/ui/${name}`, doc.baseURI).href;
  const layer = layerUnder(doc, prefix);
  const text = (file: string, into: string): string => {
    const brought = Resource.get(`ui/${name}/${file}.css`);
    if (typeof brought === "string") return into ? `@layer ${into}{${brought}}` : brought;
    return `@import url("${from}/${file}${suffix}.css")${into ? ` layer(${into})` : ""};`;
  };
  Resource.add(`ui/${SKIN}/skin.css`, (layer === "abgin.base" ? ORDER : "") + text("skin", layer));
  Resource.add(`ui/${SKIN}/skin.shadowdom.css`, text("skin.shadowdom", layer));
  Resource.add(`ui/${SKIN}/content.css`, text("content", ""));
  Resource.add(`ui/${SKIN}/content.inline.css`, text("content.inline", layer));
}

/** The tokens the page inside takes from the page around it: those its stylesheet reads. */
const TOKENS = /* @__PURE__ */ (() => [...new Set(TINYMCE_CONTENT.match(/--ab-(?!prose)[\w-]+/g) ?? [])])();

/** Gives the page inside the look around the editor. */
function paint(container: HTMLElement, inside: Document): void {
  const view = container.ownerDocument.defaultView;
  if (!view) return;
  const around = view.getComputedStyle(container);
  const root = inside.documentElement;
  for (const name of TOKENS) {
    const value = around.getPropertyValue(name);
    if (root.style.getPropertyValue(name) === value) continue;
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
  // The same scheme as around it: a browser lays a white or black sheet behind a page of another one. Sizes in rem are of
  // the page around it too.
  root.style.colorScheme = around.colorScheme;
  root.style.fontSize = view.getComputedStyle(container.ownerDocument.documentElement).fontSize;
}

/** What can change a token: the theme, the style and the dials, on the page or on any part around the editor. */
const DIALS = ["theme", "style", "material", "transparency", "shape", "density"];

/** Menus and dialogs open at the end of the page. They get the look of the place where the editor is, if it has its own. */
function match(part: Element, editor: TinymceEditor, prefix: string): void {
  for (const dial of DIALS) {
    const name = `data-${prefix}${dial}`;
    const from = editor.getElement().closest(`[${name}]:not(:root)`);
    const value = from && !from.contains(part) ? from.getAttribute(name) : null;
    if (value === null) part.removeAttribute(name);
    else if (part.getAttribute(name) !== value) part.setAttribute(name, value);
  }
}

/**
 * Dresses the editor: its own part, and the part its menus and dialogs open in, as soon as TinyMCE puts them on the page. An
 * inline editor has them from its first focus on. The second comes right after the first, which tells whose it is.
 */
function dressing(editor: TinymceEditor, prefix: string, apart: Element[]): () => void {
  const element = editor.getElement();
  const root = element.getRootNode();
  // Nothing outside an open dialog can be reached, so what an editor in one opens belongs in there too.
  const holder = element.closest("dialog, [popover]");

  const parts = new MutationObserver((changes) => {
    for (const { type, target, addedNodes } of changes) {
      if (type === "attributes") dress(target as Element, prefix);
      else for (const node of addedNodes) if (node.nodeType === 1) dressAll(node as Element, prefix);
    }
  });
  const take = (part: Element): void => {
    dressAll(part, prefix);
    parts.observe(part, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  };

  // What came so far, each part with the editor it came after. TinyMCE names the editor a little later.
  let came: [main: Element, part: Element][] = [];
  let last: Element | undefined;
  const settle = (): void => {
    const main = editor.getContainer();
    for (const [whose, part] of came.filter(([whose]) => whose === main)) {
      if (part === whose) {
        // The editor is a field: it has the frame, the focus and the depth of a textarea. An inline one is a bar.
        const frame = editor.inline ? part.querySelector(".tox-editor-header") : part;
        frame?.classList.add(prefix + (editor.inline ? "toolbar" : "textarea"));
      }
      take(part);
      if (part !== whose || editor.inline) {
        apart.push(part);
        match(part, editor, prefix);
      }
      if (part === whose) continue;
      // Escape closes what TinyMCE has opened, as the key comes up. It may not close the dialog around it before that.
      part.addEventListener("keydown", (event) => {
        if (holder && (event as KeyboardEvent).key === "Escape") event.preventDefault();
      });
      if (part.classList.contains("tox-silver-popup-sink")) continue;
      page.disconnect();
      if (holder && !holder.contains(part)) holder.append(part);
    }
    if (main) came = came.filter(([whose]) => whose !== main);
  };
  const page = new MutationObserver((changes) => {
    for (const { addedNodes } of changes) {
      for (const node of addedNodes as NodeListOf<Element>) {
        if (node.nodeType !== 1) continue;
        if (node.classList.contains("tox-tinymce")) last = node;
        else if (!last || !node.classList.contains("tox-tinymce-aux")) continue;
        came.push([last, node]);
      }
    }
    settle();
  });
  page.observe(root, { childList: true, subtree: true });
  editor.on("PreInit SkinLoaded", settle);
  return () => {
    page.disconnect();
    parts.disconnect();
  };
}

/** What follows the page around the editor: its size, and the look of the page inside. */
function follow(editor: TinymceEditor, prefix: string, apart: readonly Element[], gone: (() => void)[]): void {
  const container = editor.getContainer();
  const doc = editor.getElement().ownerDocument;
  const view = doc.defaultView;
  if (!container || !view) return;
  const space = editor.getElement().getRootNode();

  // TinyMCE has counted what fits in a row, and where the bar of an inline editor goes, before the classes were there, and
  // maybe before its stylesheet was.
  const fit = (): void => {
    editor.dispatch("ResizeWindow");
  };
  // Measuring closes an open menu, so a script that arrives for that menu doesn't count, and no stylesheet does either.
  const late = ({ target }: Event): void => {
    const sheet = (target as Element).matches("style, link[rel~=stylesheet]");
    if (sheet && !container.querySelector('[aria-expanded="true"]')) fit();
  };
  const styles = space === doc ? doc.head : space;
  styles.addEventListener("load", late, true);
  fit();
  gone.push(() => {
    styles.removeEventListener("load", late, true);
  });

  let asked = 0;
  const again = (): void => {
    asked ||= view.requestAnimationFrame(() => {
      asked = 0;
      for (const part of apart) match(part, editor, prefix);
      const inside = editor.getDoc();
      if (inside && !editor.inline && container.isConnected) paint(container, inside);
    });
  };
  const names = DIALS.map((name) => `data-${prefix}${name}`);
  const looks = new view.MutationObserver((changes) => {
    if (changes.some(({ target }) => target.contains(container))) again();
  });
  looks.observe(doc, { subtree: true, attributes: true, attributeFilter: names });
  // A theme made in the browser stands in the style of the page, or in a stylesheet that comes later.
  looks.observe(doc.documentElement, { attributes: true, attributeFilter: [...names, "class", "style"] });
  const sheets = new view.MutationObserver(again);
  sheets.observe(doc.head, { childList: true, subtree: true, characterData: true });
  doc.head.addEventListener("load", again, true);
  const scheme = view.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", again);
  const inside = editor.getDoc();
  if (inside && !editor.inline) paint(container, inside);
  gone.push(() => {
    view.cancelAnimationFrame(asked);
    looks.disconnect();
    sheets.disconnect();
    doc.head.removeEventListener("load", again, true);
    scheme.removeEventListener("change", again);
  });
}

/**
 * TinyMCE's options with Abgin's look: `tinymce.init(tinymceLook({ selector: "#story", license_key: "gpl" }))`. Yours stay,
 * and your `setup` runs too. The page needs `@abgin/abgin/css/third-party/tinymce.css`.
 */
export function tinymceLook<T extends object>(options: T & TinymceOptions, { icons = {} }: TinymceLook = {}): T {
  return {
    content_css: false,
    // A name in the list of formats shows its letters. Its color is the one of the row: a chosen row may be a dark one.
    preview_styles: "font-family font-size font-weight font-style text-decoration text-transform",
    ...options,
    skin: SKIN,
    skin_url: undefined,
    content_style: `${TINYMCE_CONTENT}\n${options.content_style ?? ""}`,
    body_class: `prose ${options.body_class ?? ""}`.trim(),
    setup(editor: TinymceEditor) {
      const prefix = readPrefix(editor.getElement().ownerDocument.documentElement);
      const apart: Element[] = [];
      const gone = [dressing(editor, prefix, apart)];
      layered(editor, options, prefix);
      if (!options.directionality) editor.options.set("directionality", directionOf(editor.getElement()));
      for (const [name, svg] of Object.entries(icons)) editor.ui.registry.addIcon(name, svg);
      editor.on("SkinLoaded", () => {
        // It comes again when the skin is changed.
        if (gone.length === 1) follow(editor, prefix, apart, gone);
      });
      editor.on("remove", () => {
        for (const end of gone.splice(0)) end();
      });
      options.setup?.(editor);
    },
  };
}
