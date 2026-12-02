// Popover (COMPONENT_STANDARD.md section 13): opening, light dismiss, Escape, nesting, and focus return are the browser's.
// This adds `aria-expanded`, the position where the browser cannot anchor, and safety when a trigger or the popover is removed.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { documentOf, markExpanded, watchOverlays, type Root } from "./overlay.ts";
import { followOpener } from "./position.ts";

/** Mount it on a document once; popovers that are inserted later need nothing. */
export const popover: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "popover",
  setup(root, scope) {
    const prefix = readPrefix(documentOf(root).documentElement);
    watchOverlays(root, scope, {
      selector: `.${prefix}popover[popover]`,
      open(session) {
        markExpanded(root, session);
        followOpener(session, { side: "block-end", align: "center" });
      },
    });
  },
});
