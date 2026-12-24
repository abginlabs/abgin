// Status: a dot whose status changed pings once, so the eye catches the change; its color flows to the new one by CSS.
// One observer for a whole root: every .status in it, now and later, with nothing to mount on each. A page that wants the
// change read out puts role="status" on the label around the dot.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import type { Root } from "./overlay.ts";

/** `changed` while a dot pings for its new status. */
export const STATUS_ATTRIBUTE = "data-abgin-status";
/** Longer than the ping, in case its animation never ends (a hidden tab). */
const PING = 700;
const WORDS = new Set([
  "online",
  "busy",
  "away",
  "offline",
  "neutral",
  "primary",
  "secondary",
  "accent",
  "info",
  "success",
  "warning",
  "error",
]);

/** Mount it on a document once, or let `@abgin/ui/auto` do it. */
export const status: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "status",
  setup(root, scope) {
    const doc = root.ownerDocument ?? root;
    const prefix = readPrefix(doc.documentElement);
    const base = `${prefix}status`;
    /** The status or the color of a dot, from its classes: what a change of is a new status. Size and motion aren't. */
    const kind = (classes: string): string =>
      classes
        .split(/\s+/)
        .filter((c) => WORDS.has(c.slice(base.length + 1)) && c.startsWith(`${base}-`))
        .sort()
        .join(" ");
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const done = (dot: Element): void => {
      clearTimeout(timers.get(dot));
      timers.delete(dot);
      dot.removeAttribute(STATUS_ATTRIBUTE);
    };
    const observer = scope.track(
      new MutationObserver((records) => {
        for (const { target, oldValue } of records) {
          if (!(target instanceof Element) || !target.classList.contains(base)) continue;
          if (kind(oldValue ?? "") === kind(target.className)) continue;
          // Pinging again starts the ping anew.
          done(target);
          target.getBoundingClientRect();
          target.setAttribute(STATUS_ATTRIBUTE, "changed");
          timers.set(
            target,
            setTimeout(() => {
              done(target);
            }, PING),
          );
        }
      }),
    );
    observer.observe(root, { attributes: true, attributeFilter: ["class"], attributeOldValue: true, subtree: true });
    scope.onDispose(() => {
      for (const dot of [...timers.keys()]) done(dot);
    });
  },
});
