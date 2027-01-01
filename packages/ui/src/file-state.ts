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

/** The files as a field takes them. */
export function fileList(files: readonly File[]): FileList {
  const data = new DataTransfer();
  for (const file of files) data.items.add(file);
  return data.files;
}

/**
 * Follows what the app says about the files of `input`. Returns what draws it into the row of a file, in `list` or on its
 * way there: `data-state`, and a progress bar with the classes `bars` while the file goes. `write` writes the words, from
 * how far the file is while it goes, or the message when it failed, and returns the element that the bar stands after.
 */
export function followFiles(
  input: HTMLInputElement,
  scope: Scope,
  list: () => Element | null,
  bars: string,
  write: (row: Element, file: File, now: number | string | undefined) => Element | null,
): (row: HTMLElement, file: File) => void {
  // No WeakMap: Safari clears away the object of a file that nothing holds, and makes another one for it later.
  let states = new Map<File, FileState | null | undefined>();
  const draw = (row: HTMLElement, file: File): void => {
    const { progress, state, message } = states.get(file) ?? {};
    const going = !state && progress !== undefined;
    const name = write(
      row,
      file,
      state === "error" ? (message ?? input.dataset["errorLabel"] ?? "Couldn't upload") : going ? progress : undefined,
    );
    let bar = row.querySelector("progress");
    if (going) {
      if (!bar) {
        bar = row.ownerDocument.createElement("progress");
        bar.className = bars;
        bar.setAttribute("aria-label", file.name);
        name?.after(bar);
      }
      bar.value = progress; // less than 0 is none and more than 1 is all of it, as the browser has it
    } else bar?.remove();
    const word = state ?? (going && "loading");
    if (word) row.dataset["state"] = word;
    else delete row.dataset["state"];
  };
  painters.set(input, (which, said) => {
    const files = [...(input.files ?? [])];
    const index = typeof which === "number" ? which : files.indexOf(which);
    // Only the files the field has now, so one that left is not held in memory.
    states = new Map(files.map((file, i) => [file, i === index ? said : states.get(file)]));
    const file = files[index];
    const row = list()?.children[index];
    if (file && row) draw(row as HTMLElement, file);
  });
  scope.onDispose(() => {
    painters.delete(input);
  });
  return draw;
}
