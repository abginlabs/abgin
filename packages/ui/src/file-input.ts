// File input zone: a `<label class="file-input-zone">` around an `<input type="file" class="file-input">`. Without a script
// a click in the zone opens the file picker, and the field inside takes the files dropped on it. This makes the field cover
// the whole zone out of sight, so a drop anywhere in it counts, and lights the zone up while files are dragged over it.
// Under the zone it lists the chosen files: a preview of a picture or the type of another file, the name, the size in the
// page's language, and a button that removes the file from the field, firing `input` and `change` as a new choice would.
// The remove buttons say "Remove" and the name; give the field `data-remove-label` to say it in another language.
// The framework sends nothing: an app that uploads the files shows how far each one is with `setFileState`, a bar while it
// goes, a check when it is done, and its message in red when it failed.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { followFiles } from "./file-state.ts";

/** On the zone while the script runs; `over` while files are dragged over it. */
export const FILE_INPUT_ATTRIBUTE = "data-abgin-file-input";

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;

/** A size the way the page's language writes it, in steps of 1000 as phones and Macs count: "2.4 MB". Bytes are
 * spelled out, "12 bytes", since the short unit of some languages reads oddly ("12 byte"). */
export function formatSize(bytes: number, locale?: string): string {
  let unit = 0;
  while (bytes >= 1000 && unit < UNITS.length - 1) {
    bytes /= 1000;
    unit++;
  }
  return bytes.toLocaleString(locale, {
    numberingSystem: "latn",
    style: "unit",
    unit: UNITS[unit],
    unitDisplay: unit === 0 ? "long" : "short",
    maximumFractionDigits: unit > 1 ? 1 : 0,
  });
}

export { setFileState, type FileState } from "./file-state.ts";

/** Mount it on each zone, or let `@abgin/ui/auto` do it. */
export const fileInput: Behavior = /* @__PURE__ */ defineBehavior({
  name: "file-input",
  setup(zone: HTMLElement, scope: Scope) {
    const doc = zone.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const input = zone.querySelector<HTMLInputElement>(`:scope > input[type=file]`);
    if (!zone.classList.contains(`${prefix}file-input-zone`) || !input) return;
    const list = doc.createElement("ul");
    list.className = `${prefix}file-input-list`;
    list.hidden = true;
    zone.after(list);
    zone.setAttribute(FILE_INPUT_ATTRIBUTE, "");
    /** Addresses of the pictures on show, to give back when they go. */
    let urls: string[] = [];
    const release = (): void => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls = [];
    };
    scope.onDispose(() => {
      release();
      list.remove();
      zone.removeAttribute(FILE_INPUT_ATTRIBUTE);
    });

    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string): HTMLElementTagNameMap[K] => {
      const element = doc.createElement(tag);
      element.className = `${prefix}file-input-${part}`;
      return element;
    };
    const locale = (): string | undefined => input.closest<HTMLElement>("[lang]")?.lang || undefined;
    const draw = followFiles(input, scope, (index, file) => {
      paint(list.children[index] as HTMLElement, file);
    });
    /** Writes the state of a file into its row: the bar, the line under the name, and `data-state`. */
    const paint = (item: HTMLElement, file: File): void => {
      const size = item.querySelector("small");
      if (!size?.parentElement) return;
      const now = draw(item, size.parentElement, file, `${prefix}progress ${prefix}file-input-progress`);
      size.textContent =
        typeof now === "string"
          ? now
          : (now === undefined
              ? ""
              : `${now.toLocaleString(locale(), { numberingSystem: "latn", style: "percent" })} · `) +
            formatSize(file.size, locale());
    };
    const render = (): void => {
      release();
      const files = [...(input.files ?? [])];
      list.replaceChildren(
        ...files.map((file) => {
          const item = make("li", "item");
          const thumb = make("span", "thumb");
          if (file.type.startsWith("image/")) {
            const image = doc.createElement("img");
            image.alt = "";
            image.src = URL.createObjectURL(file);
            urls.push(image.src);
            thumb.append(image);
          } else thumb.textContent = /\.([^.]{1,4})$/.exec(file.name)?.[1] ?? "";
          const name = make("span", "name");
          const title = doc.createElement("span");
          const size = doc.createElement("small");
          title.textContent = file.name;
          name.append(title, size);
          const remove = make("button", "remove");
          remove.classList.add(`${prefix}btn`, `${prefix}btn-ghost`, `${prefix}btn-circle`, `${prefix}btn-sm`);
          remove.type = "button";
          remove.disabled = input.disabled;
          remove.setAttribute("aria-label", `${input.dataset["removeLabel"] ?? "Remove"} ${file.name}`);
          item.append(thumb, name, remove);
          paint(item, file);
          return item;
        }),
      );
      list.hidden = !files.length;
    };
    scope.listen(input, "change", render);
    // A form that resets empties the field without a change event.
    scope.listen(doc, "reset", (event) => {
      if (event.target === input.form)
        setTimeout(() => {
          if (!scope.disposed) render();
        });
    });
    scope.listen(list, "click", (event) => {
      const item = (event.target as Element).closest(`.${prefix}file-input-remove`)?.parentElement;
      const index = item ? [...list.children].indexOf(item) : -1;
      if (index < 0) return;
      const rest = new DataTransfer();
      for (const [i, file] of [...(input.files ?? [])].entries()) if (i !== index) rest.items.add(file);
      input.files = rest.files;
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      // The keyboard stays in the list, or goes back to the field when it is empty.
      const buttons = list.querySelectorAll<HTMLElement>("button");
      (buttons[Math.min(index, buttons.length - 1)] ?? input).focus();
    });

    // While files are dragged over the zone. Its parts send their own enter and leave events, so they are counted.
    let depth = 0;
    const over = (on: boolean): void => {
      if (on) zone.setAttribute(FILE_INPUT_ATTRIBUTE, "over");
      else zone.setAttribute(FILE_INPUT_ATTRIBUTE, "");
    };
    scope.listen(zone, "dragenter", (event) => {
      if (input.disabled || !(event as DragEvent).dataTransfer?.types.includes("Files")) return;
      depth++;
      over(true);
    });
    scope.listen(zone, "dragleave", () => {
      if (depth && !--depth) over(false);
    });
    scope.listen(zone, "drop", () => {
      depth = 0;
      over(false);
    });
    render();
  },
});
