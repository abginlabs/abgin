// Drawer: a modal one is a `<dialog>`, one that is not modal a popover. Optional, like the modal's.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { dialogs } from "./dialog.ts";
import { documentOf, markExpanded, watchOverlays, type Root } from "./overlay.ts";

/** Mount it on a document once; drawers that are inserted later need nothing. */
export const drawer: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "drawer",
  setup(root, scope) {
    const selector = `.${readPrefix(documentOf(root).documentElement)}drawer`;
    dialogs(root, scope, selector);
    watchOverlays(root, scope, {
      selector: `${selector}[popover]`,
      open(session) {
        markExpanded(root, session);
      },
    });
  },
});
