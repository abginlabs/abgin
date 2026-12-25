// The Hugeicons the playground draws, through @abgin/icons, as an application would: each icon imported by name, so
// the build takes only these. A page marks where one goes with <span data-icon="sun-03">, as with the examples' own
// icons; this draws the ones Hugeicons has and leaves the rest to them.

import { createIconSet, hugeicons } from "@abgin/icons";
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ArrowExpand01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowShrink01Icon,
  ArrowTurnBackwardIcon,
  ArrowUp01Icon,
  ArrowUp02Icon,
  BoatIcon,
  Camera01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  ClipboardPasteIcon,
  Coffee02Icon,
  ComputerIcon,
  Copy01Icon,
  Delete02Icon,
  Download04Icon,
  DragDropVerticalIcon,
  File01Icon,
  FileImportIcon,
  Folder01Icon,
  Image01Icon,
  Menu01Icon,
  Mic01Icon,
  MinusSignIcon,
  Moon02Icon,
  MountainIcon,
  Move01Icon,
  NoteEditIcon,
  PauseIcon,
  PlayIcon,
  PlusSignIcon,
  Redo02Icon,
  RefreshIcon,
  ShuffleIcon,
  SparklesIcon,
  SquareLock02Icon,
  SquareUnlock02Icon,
  Sun03Icon,
  Tick02Icon,
  Touch01Icon,
  Tree01Icon,
  Undo02Icon,
  VolumeHighIcon,
  VolumeMute02Icon,
} from "@hugeicons/core-free-icons";

const set = createIconSet({
  icons: {
    Alert02Icon,
    ArrowDown01Icon,
    ArrowDown02Icon,
    ArrowExpand01Icon,
    ArrowLeft01Icon,
    ArrowRight01Icon,
    ArrowShrink01Icon,
    ArrowTurnBackwardIcon,
    ArrowUp01Icon,
    ArrowUp02Icon,
    BoatIcon,
    Camera01Icon,
    Cancel01Icon,
    CheckmarkCircle02Icon,
    ClipboardPasteIcon,
    Coffee02Icon,
    ComputerIcon,
    Copy01Icon,
    Delete02Icon,
    Download04Icon,
    DragDropVerticalIcon,
    File01Icon,
    FileImportIcon,
    Folder01Icon,
    Image01Icon,
    Menu01Icon,
    Mic01Icon,
    MinusSignIcon,
    Moon02Icon,
    MountainIcon,
    Move01Icon,
    NoteEditIcon,
    PauseIcon,
    PlayIcon,
    PlusSignIcon,
    Redo02Icon,
    RefreshIcon,
    ShuffleIcon,
    SparklesIcon,
    SquareLock02Icon,
    SquareUnlock02Icon,
    Sun03Icon,
    Tick02Icon,
    Touch01Icon,
    Tree01Icon,
    Undo02Icon,
    VolumeHighIcon,
    VolumeMute02Icon,
  },
  ...hugeicons,
});

/** One of them as SVG, by its name in lower case, such as "copy-01". */
export const hugeicon = (name: string): string => set.render(name);

/** Replaces every [data-icon] placeholder that names a Hugeicon with its SVG, keeping its classes. */
export function drawHugeicons(root: ParentNode = document): void {
  for (const slot of root.querySelectorAll<HTMLElement>("[data-icon]")) {
    const name = slot.dataset["icon"] ?? "";
    if (!set.has(name)) continue;
    const template = slot.ownerDocument.createElement("template");
    template.innerHTML = set.render(name, slot.className ? { class: slot.className } : {});
    slot.replaceWith(template.content);
  }
}
