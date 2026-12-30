// The parts of the open page in a sidebar: `<ol class="sidebar-parts">` of `<a class="sidebar-part" href="#prices">` links
// under the item of the page. This marks the part one is reading with aria-current="location" while the page scrolls, in
// the page or in a box of its own, and keeps the mark in sight in a long list. Without it the links still go to their parts.

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { followReading } from "./reading.ts";

/** Mount it on each `sidebar-parts` list, or let `@abgin/ui/auto` do it. */
export const sidebarParts: Behavior = /* @__PURE__ */ defineBehavior({
  name: "sidebar-parts",
  setup(list: HTMLElement, scope: Scope) {
    const prefix = readPrefix(list.ownerDocument.documentElement);
    followReading(
      list,
      scope,
      () => [...list.querySelectorAll<HTMLAnchorElement>(`a.${prefix}sidebar-part[href*="#"]`)],
      () => list.closest<HTMLElement>(`.${prefix}sidebar`),
    );
  },
});
