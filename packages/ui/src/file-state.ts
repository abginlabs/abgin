// What an app says about the files of a field while it sends them, and how the row of a file shows it: a bar while it goes,
// a check when it is done, and the message when it failed. For `file-input` and `composer`; the looks are in their CSS.

import type { Scope } from "@abgin/core/lifecycle";

/** How far the upload of a file is: `progress` from 0 to 1 while it goes, then `done`, or `error` with a message. */
export interface FileState {
  readonly progress?: number;
  readonly state?: "done" | "error";
  readonly message?: string;
}

const painters = new WeakMap<HTMLInputElement, (file: File | number, state: FileState | null) => void>();

/** Shows how far the upload of a file of the field is, by the file or its place in the list; null clears it. */
export function setFileState(input: HTMLInputElement, file: File | number, state: FileState | null): void {
  painters.get(input)?.(file, state);
}

/**
 * Follows what the app says about the files of `input`, and calls `show` for the file at a place in the list. Returns
 * what draws it into a row: a bar with the classes `bars` in `place` while the file goes, and `data-state`. That one
 * returns how far the file is while it goes, or the message when it failed.
 */
export function followFiles(
  input: HTMLInputElement,
  scope: Scope,
  show: (index: number, file: File) => void,
): (row: HTMLElement, place: Element, file: File, bars: string) => number | string | undefined {
  const states = new WeakMap<File, FileState>();
  painters.set(input, (which, said) => {
    const files = [...(input.files ?? [])];
    const index = typeof which === "number" ? which : files.indexOf(which);
    const file = files[index];
    if (!file) return;
    if (said) states.set(file, said);
    else states.delete(file);
    show(index, file);
  });
  scope.onDispose(() => {
    painters.delete(input);
  });
  return (row, place, file, bars) => {
    const { progress, state, message } = states.get(file) ?? {};
    const going = progress !== undefined && !state;
    let bar = row.querySelector("progress");
    if (going) {
      if (!bar) {
        bar = row.ownerDocument.createElement("progress");
        bar.className = bars;
        bar.setAttribute("aria-label", file.name);
        place.append(bar);
      }
      bar.value = progress; // less than 0 is none and more than 1 is all of it, as the browser has it
    } else bar?.remove();
    const word = state ?? (going && "loading");
    if (word) row.dataset["state"] = word;
    else delete row.dataset["state"];
    return state === "error"
      ? (message ?? input.dataset["errorLabel"] ?? "Couldn't upload")
      : going
        ? progress
        : undefined;
  };
}
