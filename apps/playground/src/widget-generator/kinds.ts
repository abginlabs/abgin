// The small widgets people choose from: the list of all of them, and the designs of the one in hand. Each is the real
// widget in the look it would have.

import { h } from "./dom.ts";
import { setStyle } from "./html.ts";
import { mirror } from "./mirror.ts";
import { resolve } from "./pictures.ts";
import { aboutOf, choose, designsOf, dressed, kindOf, S, type WidgetName } from "./store.ts";

export interface Choice {
  readonly name: WidgetName;
  readonly box: HTMLElement;
  /** Draws it as it would look now. */
  readonly dress: () => void;
  /** Whether it is the one in hand. */
  readonly mark: (on: boolean) => void;
}
export function choice(name: WidgetName, label: string, took?: () => void): Choice {
  const small = h("div", { class: "g-thumb", inert: true, "aria-hidden": "true" });
  const copy = mirror(small, resolve);
  const take = (): void => {
    choose(name);
    took?.();
  };
  const press = h("button", { type: "button", title: aboutOf(name).text, on: { click: take } }, label);
  const box = h("div", { class: "g-kind" }, small, press);
  return {
    name,
    box,
    dress: () => {
      const widget = dressed(name);
      widget.classList.remove("widget-m", "widget-l");
      widget.classList.add("widget-s");
      for (const side of ["inline-size", "block-size"]) setStyle(widget, side, null);
      copy.sync(widget);
    },
    mark: (on) => {
      box.toggleAttribute("data-on", on);
      press.setAttribute("aria-pressed", String(on));
    },
  };
}

const row = h("div", { class: "g-kinds g-designs", role: "group", "aria-label": "Design" });
let shown: readonly Choice[] = [];
/** Draws the designs again. They stay the same elements while the kind of widget does. */
function draw(): void {
  if (shown[0]?.name !== kindOf(S.name)) {
    shown = designsOf(S.name).map((name) => choice(name, aboutOf(name).design?.name ?? "First"));
    row.replaceChildren(...shown.map(({ box }) => box));
  }
  for (const design of shown) {
    design.mark(design.name === S.name);
    design.dress();
  }
}
export const dressDesigns = (): void => {
  if (row.isConnected) draw();
};
/** The designs of the widget in hand, or nothing while it has only one. */
export const designs = (): HTMLElement | false => {
  if (designsOf(S.name).length < 2) return false;
  draw();
  return h("section", { class: "g-section" }, h("h2", { class: "g-heading" }, "Design"), row);
};
