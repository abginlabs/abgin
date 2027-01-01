// Composer: the field at the foot of a chat, `<form class="composer">`. The form stays a form: its text and its files are
// sent with `submit`, and a page that answers in place listens to that event and calls `form.reset()`. This adds:
// - Enter sends and Shift with Enter starts a new line. On a phone, where a keyboard has one Enter key, it starts a new
//   line, unless the textarea has `enterkeyhint="send"`.
// - Nothing is sent while there is nothing to send: no text and no file.
// - The files chosen, pasted or dropped are listed over the text, each with a button that takes it out again. They stay in
//   the native `<input type="file">`, so the form sends them. An app that uploads them before shows how far each one is
//   with `setFileState`, as in a file field.
// - While the form has `aria-busy="true"` the round button turns into a stop button and sends `abgin:stop`.
// Words that are heard come from `data-stop-label` on the button and `data-files-label` and
// `data-remove-label` on the field of the files.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { followFiles } from "./file-state.ts";

/** On the form while the script runs; `over` while files are held over it. */
export const COMPOSER_ATTRIBUTE = "data-abgin-composer";

/** Whether a file is one that the field asks for with `accept`. */
function accepted(file: File, accept: string): boolean {
  const wanted = accept
    .toLowerCase()
    .split(",")
    .flatMap((word) => word.trim() || []);
  return (
    !wanted.length ||
    wanted.some((word) =>
      word.startsWith(".")
        ? file.name.toLowerCase().endsWith(word)
        : word.endsWith("/*")
          ? file.type.startsWith(word.slice(0, -1))
          : file.type === word,
    )
  );
}

/** Mount it on each `composer`, or let `@abgin/ui/auto` do it. */
export const composer: Behavior = /* @__PURE__ */ defineBehavior({
  name: "composer",
  setup(form: HTMLElement, scope: Scope) {
    const doc = form.ownerDocument;
    const prefix = readPrefix(doc.documentElement);
    const text = form.querySelector("textarea");
    if (!(form instanceof HTMLFormElement) || !text) return;
    const send = form.querySelector<HTMLButtonElement>(`.${prefix}composer-send`);
    const picker = form.querySelector<HTMLInputElement>("input[type=file]");
    const name = send?.getAttribute("aria-label") ?? null;
    let files: File[] = [];
    let list: HTMLElement | null = null;

    const busy = (): boolean => form.getAttribute("aria-busy") === "true";
    const empty = (): boolean => !text.value.trim() && !files.length;
    const sync = (): void => {
      if (!send) return;
      const stops = busy();
      send.setAttribute("aria-disabled", String(!stops && empty()));
      send.querySelector(`.${prefix}swap`)?.classList.toggle(`${prefix}swap-on`, stops);
      const label = stops ? (send.dataset["stopLabel"] ?? "Stop") : name;
      if (label !== null) send.setAttribute("aria-label", label);
    };

    const draw =
      picker &&
      followFiles(picker, scope, (index, file) => {
        paint(list?.children[index] as HTMLElement, file);
      });
    const paint = (item: HTMLElement, file: File): void => {
      const wrong = draw?.(item, item, file, `${prefix}progress`);
      item.querySelector("span + span")?.remove();
      if (typeof wrong !== "string") return;
      const words = doc.createElement("span");
      words.textContent = wrong;
      item.firstElementChild?.after(words);
    };

    /** Shows `next` over the text, and puts it into the field, where the form finds it. */
    const keep = (next: File[], tell = true): void => {
      files = next;
      if (picker) {
        const data = new DataTransfer();
        for (const file of files) data.items.add(file);
        picker.files = data.files;
      }
      if (!list && files.length) {
        list = doc.createElement("ul");
        list.className = `${prefix}composer-files`;
        list.setAttribute("aria-label", picker?.dataset["filesLabel"] ?? "Files");
        text.before(list);
      }
      list?.replaceChildren(
        ...files.map((file) => {
          const item = doc.createElement("li");
          const words = doc.createElement("span");
          const remove = doc.createElement("button");
          item.className = `${prefix}chip`;
          words.textContent = file.name;
          remove.type = "button";
          remove.className = `${prefix}chip-remove`;
          remove.setAttribute("aria-label", `${picker?.dataset["removeLabel"] ?? "Remove"} ${file.name}`);
          item.append(words, remove);
          paint(item, file);
          return item;
        }),
      );
      if (!files.length) {
        list?.remove();
        list = null;
      }
      sync();
      if (tell) picker?.dispatchEvent(new CustomEvent("change", { bubbles: true, detail: files }));
    };
    const add = (more: Iterable<File>, tell?: boolean): void => {
      if (!picker || picker.disabled) return;
      const fresh = [...more].filter(
        (file) =>
          accepted(file, picker.accept) &&
          !files.some(
            (had) => had.name === file.name && had.size === file.size && had.lastModified === file.lastModified,
          ),
      );
      if (fresh.length || !tell)
        keep(picker.multiple ? [...files, ...fresh] : (fresh.length ? fresh : files).slice(-1), tell);
    };

    scope.listen(text, "keydown", (event) => {
      const { key, shiftKey, isComposing, defaultPrevented } = event as KeyboardEvent;
      if (key !== "Enter" || shiftKey || isComposing || defaultPrevented) return;
      const finger = doc.defaultView?.matchMedia("(hover: none) and (pointer: coarse)").matches;
      if (finger && text.enterKeyHint !== "send") return;
      event.preventDefault();
      if (!busy() && !empty()) form.requestSubmit(send?.type === "submit" ? send : null);
    });
    if (send)
      scope.listen(send, "click", (event) => {
        if (busy()) {
          event.preventDefault();
          form.dispatchEvent(new CustomEvent<null>("abgin:stop", { bubbles: true }));
        } else if (empty()) event.preventDefault();
        else return;
        text.focus();
      });
    // A page can fill or empty the field by itself, which sends no event. The CSS starts an animation then that nobody
    // sees, and that one is heard; it needs words in the empty field, if only a space.
    text.placeholder ||= " ";
    for (const type of ["input", "focusin", "animationstart"]) scope.listen(form, type, sync);
    scope.listen(form, "reset", () => {
      setTimeout(() => {
        if (!scope.disposed) keep([], false);
      });
    });
    // A new choice in the browser's own window takes the place of the last one: here it joins it.
    if (picker)
      scope.listen(picker, "change", (event) => {
        if (event.isTrusted || !(event instanceof CustomEvent)) add(picker.files ?? [], false);
      });
    scope.listen(form, "click", (event) => {
      const item = (event.target as Element).closest(`.${prefix}chip-remove`)?.parentElement;
      const index = item && list ? [...list.children].indexOf(item) : -1;
      if (index < 0) return;
      keep(files.filter((_, i) => i !== index));
      const buttons = list?.querySelectorAll("button") ?? [];
      (buttons[Math.min(index, buttons.length - 1)] ?? text).focus();
    });

    if (picker) {
      scope.listen(text, "paste", (event) => {
        const pasted = (event as ClipboardEvent).clipboardData?.files;
        if (!pasted?.length) return;
        event.preventDefault();
        add(pasted, true);
      });
      // Its parts send their own enter and leave events, so they are counted.
      let depth = 0;
      const over = (on: boolean): void => {
        if (!on) depth = 0;
        form.setAttribute(COMPOSER_ATTRIBUTE, on ? "over" : "");
      };
      const held = (event: Event): boolean => {
        const has = !picker.disabled && !!(event as DragEvent).dataTransfer?.types.includes("Files");
        if (has) event.preventDefault();
        return has;
      };
      scope.listen(form, "dragenter", (event) => {
        if (held(event) && ++depth) over(true);
      });
      scope.listen(form, "dragover", held);
      scope.listen(form, "dragleave", () => {
        if (depth && !--depth) over(false);
      });
      scope.listen(form, "drop", (event) => {
        if (held(event)) add((event as DragEvent).dataTransfer?.files ?? [], true);
        over(false);
      });
    }

    const watch = scope.track(new MutationObserver(sync));
    watch.observe(form, { attributes: true, attributeFilter: ["aria-busy"] });
    form.setAttribute(COMPOSER_ATTRIBUTE, "");
    scope.onDispose(() => {
      form.removeAttribute(COMPOSER_ATTRIBUTE);
      list?.remove();
      send?.removeAttribute("aria-disabled");
      if (name !== null) send?.setAttribute("aria-label", name);
    });
    keep([...(picker?.files ?? [])], false);
  },
});
