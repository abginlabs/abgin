// Modal (COMPONENT_STANDARD.md section 10.6). Optional: a dialog works without it where the browser has invoker commands.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { dialogs } from "./dialog.ts";
import { documentOf, type Root } from "./overlay.ts";

/** Mount it on a document once; dialogs that are inserted later need nothing. */
export const modal: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "modal",
  setup(root, scope) {
    dialogs(root, scope, `.${readPrefix(documentOf(root).documentElement)}modal`);
  },
});
