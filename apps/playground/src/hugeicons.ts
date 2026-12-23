// The Hugeicons the playground draws, through @abgin/icons, as an application would: each icon imported by name, so
// the build takes only these. A page marks where one goes with <span data-icon="sun-03">, as with the examples' own
// icons; this draws the ones Hugeicons has and leaves the rest to them.

import { createIconSet, hugeicons } from "@abgin/icons";
import {
  BoatIcon,
  Camera01Icon,
  Cancel01Icon,
  Coffee02Icon,
  Menu01Icon,
  Mic01Icon,
  MountainIcon,
  Moon02Icon,
  NoteEditIcon,
  PauseIcon,
  PlayIcon,
  PlusSignIcon,
  Sun03Icon,
  Tick02Icon,
  Tree01Icon,
  VolumeHighIcon,
  VolumeMute02Icon,
} from "@hugeicons/core-free-icons";

const set = createIconSet({
  icons: {
    BoatIcon,
    Camera01Icon,
    Cancel01Icon,
    Coffee02Icon,
    Menu01Icon,
    Mic01Icon,
    MountainIcon,
    Moon02Icon,
    NoteEditIcon,
    PauseIcon,
    PlayIcon,
    PlusSignIcon,
    Sun03Icon,
    Tick02Icon,
    Tree01Icon,
    VolumeHighIcon,
    VolumeMute02Icon,
  },
  ...hugeicons,
});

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
