// Combobox: `<div class="combobox">` around what people choose from. Each kind works without the script, as the browser's
// own control, and gets a list in the look of the page with it:
// - A text `<input list>` and its `<datalist>`: suggestions. The list keeps the ones that contain what you typed
//   (ignoring case and accents), the arrow keys move through them, and Enter or a click puts one in the field. What you
//   type is the value, unless the input has `data-strict`: then it must be one of the list, or the field is wrong.
// - A `<select>`: a field that opens the options with a search box, and chips for a `<select multiple>`. The select stays
//   in the form, so it sends what it always sends (`./combobox-select.ts`, loaded where one is used).
// - An `<input data-tags>`: what you type turns into chips on Enter, a comma or a paste (`./combobox-tags.ts`).
// With `data-options="server"` on the combobox the options come from your application: each search fires
// `abgin:options` with the query, the list shows that it is loading until you change the options, and `data-more` adds a
// row that asks for more.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { suggest } from "./combobox-parts.ts";

export { OPTIONS_EVENT, type OptionsDetail } from "./combobox-parts.ts";

/** Mount it on each combobox, or let `@abgin/ui/auto` do it. */
export const combobox: Behavior = /* @__PURE__ */ defineBehavior({
  name: "combobox",
  setup(element: HTMLElement, scope: Scope) {
    const doc = element.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    // Without popovers, the browser's own controls stay.
    if (!element.classList.contains(`${prefix}combobox`) || !("showPopover" in element)) return;
    const select = element.querySelector("select");
    const tags = element.querySelector<HTMLInputElement>("input[data-tags]");
    const later = (part: Promise<void>): void => {
      void scope.settle(part).catch((error: unknown) => {
        if (!scope.disposed) throw error;
      });
    };
    if (select)
      later(
        import("./combobox-select.ts").then(({ selectBox }) => {
          if (!scope.disposed) selectBox(element, select, scope);
        }),
      );
    else if (tags)
      later(
        import("./combobox-tags.ts").then(({ tagBox }) => {
          if (!scope.disposed) tagBox(element, tags, scope);
        }),
      );
    else {
      const input = element.querySelector<HTMLInputElement>("input[list]");
      const data = input?.list;
      if (input && data) suggest(element, input, data, scope);
    }
  },
});
