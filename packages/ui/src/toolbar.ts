// Toolbar (Authoring Practices, toolbar pattern): one Tab stop; arrow keys along its axis, Home, and End move between its
// controls. Controls of popovers inside it are not part of it.

import { defineBehavior, type Behavior } from "./behavior.ts";
import { rovingFocus } from "./focus.ts";

const ITEMS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary';

export const toolbar: Behavior = /* @__PURE__ */ defineBehavior({
  name: "toolbar",
  setup(element, scope) {
    rovingFocus(element, scope, {
      items: ITEMS,
      later: true,
      orientation: () => (element.getAttribute("aria-orientation") === "vertical" ? "vertical" : "horizontal"),
      owns: (item) => {
        const nested = item.closest('[popover], dialog, [role="toolbar"]');
        return nested === element || !element.contains(nested);
      },
    });
  },
});
