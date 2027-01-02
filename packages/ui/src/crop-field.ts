// Crop field: `<input type="file" accept="image/*" data-crop="1/1">`. The pictures people choose open in a cropper before
// anything on the page hears of them. Then the cut picture takes the place of the chosen one in the field, and the field
// says `input` and `change` as it always does. So a form, Livewire, React and a drop zone get an ordinary file, and send
// it once. Cancel, and the field is as it was before.
//
// The cropper itself is loaded when people reach for the field.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { fileList } from "./file-state.ts";

/** The same file again? Safari makes a new object for it each time, so the object itself says nothing. */
const nameOf = ({ name, size, lastModified }: File): string => [name, size, lastModified].join();

/** Mount it on each file input with `data-crop`, or let `@abgin/ui/auto` do it. */
export const cropField: Behavior = /* @__PURE__ */ defineBehavior({
  name: "crop-field",
  setup(element: HTMLElement, scope: Scope) {
    const view = element.ownerDocument.defaultView;
    if (!view || !(element instanceof view.HTMLInputElement) || element.type !== "file") return;
    const input = element;
    const get = (name: string): string | undefined =>
      input.getAttribute(`data-${readPrefix(input.ownerDocument.documentElement)}${name}`) ?? undefined;
    const load = () => import("./cropper.ts");
    /** What the field holds, as the page knows it, and every file that was in it: a page that takes one out, or puts one
     * back, tells of the others again. */
    let files = [...(input.files ?? [])];
    const known = new Set(files.map(nameOf));
    let busy = false;
    let shown = "";

    const preview = (file: File | undefined): void => {
      const at = get("crop-preview");
      const picture = at ? input.ownerDocument.querySelector<HTMLImageElement>(at) : null;
      if (!picture || !file) return;
      if (shown) URL.revokeObjectURL(shown);
      picture.removeAttribute("srcset");
      picture.src = shown = URL.createObjectURL(file);
    };
    const hold = (next: File[]): void => {
      files = next;
      for (const file of next) known.add(nameOf(file));
    };
    const put = (next: File[]): void => {
      hold(next);
      input.files = fileList(next);
    };
    const open = async (chosen: File[], fresh: File[]): Promise<void> => {
      const old = files;
      const next: File[] = [];
      try {
        const { cropFile } = await scope.settle(load());
        let index = 0;
        for (const file of chosen) {
          if (!fresh.includes(file)) {
            next.push(file);
            continue;
          }
          const made = await cropFile(file, {
            crop: get("crop"),
            tools: get("crop-tools"),
            min: get("crop-min"),
            size: get("crop-size"),
            type: get("crop-type"),
            quality: Number(get("crop-quality")) || undefined,
            from: input,
            words: (name) => input.getAttribute(name),
            count: [++index, fresh.length],
          });
          if (!made) {
            put(old);
            return;
          }
          next.push(made);
        }
      } catch (error) {
        // The chosen picture is better than none.
        if (scope.disposed) return;
        put(chosen);
        report(error);
        say();
        return;
      } finally {
        busy = false;
      }
      put(next);
      preview(next[0]);
      say();
    };
    const say = (): void => {
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const report = (error: unknown): void => {
      console.error("Abgin:", error);
    };

    // At the window, before any listener of the page, a framework's too.
    for (const type of ["input", "change"])
      scope.listen(
        view,
        type,
        (event) => {
          if (event.composedPath()[0] !== input) return;
          const chosen = [...(input.files ?? [])];
          // What people choose is new to the field, even the same picture once more.
          const fresh = chosen.filter(
            (file) => file.type.startsWith("image/") && (event.isTrusted || !known.has(nameOf(file))),
          );
          if (!fresh.length) {
            hold(chosen);
            return;
          }
          event.stopImmediatePropagation();
          if (busy) return;
          busy = true;
          void open(chosen, fresh);
        },
        true,
      );
    // A reset, or the page's own code, may have emptied the field since. What it holds now is what Cancel brings back.
    for (const type of ["click", "dragenter"])
      scope.listen(input, type, () => {
        if (!busy) files = [...(input.files ?? [])];
      });
    for (const type of ["pointerenter", "focus", "dragenter"])
      scope.listen(input, type, () => void load().catch(() => undefined), { once: true });
    scope.onDispose(() => {
      if (shown) URL.revokeObjectURL(shown);
    });
  },
});
