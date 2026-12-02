// The accessibility utilities of @abgin/ui (Phase 08), as a composite widget uses them. Standard-only: no glass module.
import { createScope } from "@abgin/core/lifecycle";
import { createAnnouncer } from "@abgin/ui/announce";
import { rememberFocus, rovingFocus, tabbable } from "@abgin/ui/focus";
import { directionOf, physicalSide } from "@abgin/ui/direction";

const scope = createScope();
const toolbar = document.querySelector<HTMLElement>("[role=toolbar]");
if (toolbar) {
  const memory = rememberFocus();
  rovingFocus(toolbar, scope, { items: "button" });
  const announcer = createAnnouncer(scope);
  announcer.announce(`${String(tabbable(toolbar).length)} ${physicalSide("inline-start", directionOf(toolbar))}`);
  memory.restore();
}
