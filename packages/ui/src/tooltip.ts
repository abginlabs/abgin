// Tooltip: a short description of a control, shown on hover and on keyboard focus. One set of listeners serves every tooltip of
// a root; one tooltip is shown at a time. It is the accessible description (`aria-describedby`) or label (`aria-labelledby`)
// of its control, so it is available without being shown; it can be hovered, and Escape hides it (WCAG 1.4.13).

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { tabbable } from "./focus.ts";
import { documentOf, openFrom, type Root } from "./overlay.ts";
import { anchorTo } from "./position.ts";

export interface TooltipOptions {
  /** Time the pointer rests on a control before its tooltip is shown, in milliseconds (default 500). */
  readonly delay?: number;
  /** Time the pointer may take from the control to the tooltip (default 120). */
  readonly linger?: number;
}

/** Shortly after a tooltip was shown, the next one needs no delay. */
const WARM = 400;
/** How long a finger holds a control before its tooltip is shown, and how long it stays after that. */
const HOLD = 500;
const STAY = 2500;

export function tooltips(root: Root, scope: Scope, { delay = 500, linger = 120 }: TooltipOptions = {}): void {
  const doc = documentOf(root);
  const prefix = readPrefix(doc.documentElement);
  const selector = `.${prefix}tooltip[popover]`;
  let shown: { tip: HTMLElement; trigger: HTMLElement; scope: Scope } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hiddenAt = -Infinity;
  let held: HTMLElement | null = null;

  const cancel = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const later = (wait: number, task: () => void): void => {
    cancel();
    timer = setTimeout(() => {
      timer = null;
      if (!scope.disposed) task();
    }, wait);
  };
  /** The tooltip that describes or names a control around `target`. */
  const find = (target: EventTarget | null): { tip: HTMLElement; trigger: HTMLElement } | null => {
    if (!(target instanceof Element)) return null;
    for (
      let el = target.closest<HTMLElement>("[aria-describedby], [aria-labelledby]");
      el;
      el = el.parentElement?.closest<HTMLElement>("[aria-describedby], [aria-labelledby]") ?? null
    ) {
      const ids = `${el.getAttribute("aria-describedby") ?? ""} ${el.getAttribute("aria-labelledby") ?? ""}`;
      for (const id of ids.split(/\s+/)) {
        const tip = id ? root.querySelector<HTMLElement>(`#${CSS.escape(id)}`) : null;
        if (tip?.matches(selector)) return { tip, trigger: el };
      }
    }
    return null;
  };

  function hide(): void {
    cancel();
    const current = shown;
    if (!current) return;
    shown = null;
    hiddenAt = performance.now();
    current.scope.dispose();
    if (current.tip.isConnected && current.tip.matches(":popover-open")) current.tip.hidePopover();
  }
  function show(tip: HTMLElement, trigger: HTMLElement): void {
    if (shown?.tip === tip && shown.trigger === trigger) {
      cancel();
      return;
    }
    hide();
    // Either may have gone while the delay ran.
    if (!tip.isConnected || !trigger.isConnected) return;
    const own = scope.child();
    shown = { tip, trigger, scope: own };
    openFrom(tip, trigger);
    if (tabbable(tip).length)
      console.warn("Abgin tooltip: content that can be focused belongs in a popover, not in a tooltip.", tip);
    const source = "source" in (doc.defaultView?.ToggleEvent.prototype ?? {});
    anchorTo(tip, trigger, own, { fallback: { side: "block-start", align: "center" }, implicit: source });
    // Closed by something else, or the control is gone.
    own.listen(tip, "toggle", (event) => {
      if ((event as ToggleEvent).newState === "closed" && shown?.tip === tip) hide();
    });
    const observer = own.track(
      new MutationObserver(() => {
        if (!trigger.isConnected || !tip.isConnected || !trigger.getClientRects().length) hide();
      }),
    );
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
  }
  const wait = (tip: HTMLElement): number => {
    const own = Number.parseFloat(tip.getAttribute(`data-${prefix}delay`) ?? "");
    return shown || performance.now() - hiddenAt < WARM ? 0 : Number.isFinite(own) ? Math.max(0, own) : delay;
  };

  scope.listen(root, "pointerover", (e) => {
    const event = e as PointerEvent;
    if (event.pointerType === "touch") return;
    if (shown && event.target instanceof Node && shown.tip.contains(event.target)) {
      cancel();
      return;
    }
    const found = find(event.target);
    if (!found) return;
    if (shown?.trigger === found.trigger) cancel();
    else
      later(wait(found.tip), () => {
        show(found.tip, found.trigger);
      });
  });
  scope.listen(root, "pointerout", (e) => {
    const event = e as PointerEvent;
    if (event.pointerType === "touch") return;
    const to = event.relatedTarget;
    if (shown && to instanceof Node && (shown.tip.contains(to) || shown.trigger.contains(to))) return;
    const leaving = find(event.target);
    if (!leaving && !(shown && event.target instanceof Node && shown.tip.contains(event.target))) return;
    // Focus keeps it.
    if (shown?.trigger.matches(":focus-visible")) cancel();
    else if (shown) later(linger, hide);
    else cancel();
  });
  scope.listen(root, "focusin", (event) => {
    const found = find(event.target);
    const target = event.target as Element;
    if (found && target.matches(":focus-visible")) show(found.tip, found.trigger);
    else if (shown && !shown.trigger.contains(target)) hide();
  });
  scope.listen(root, "focusout", (event) => {
    if (shown && event.target instanceof Node && shown.trigger.contains(event.target)) hide();
  });
  // Escape hides the tooltip, and nothing else with it.
  scope.listen(
    root,
    "keydown",
    (e) => {
      const event = e as KeyboardEvent;
      if (event.key !== "Escape") return;
      cancel();
      if (!shown) return;
      event.preventDefault();
      event.stopPropagation();
      hide();
    },
    true,
  );

  // Touch: holding a control shows its tooltip; any other touch hides it. Activation is not affected.
  scope.listen(
    root,
    "pointerdown",
    (e) => {
      const event = e as PointerEvent;
      const inside = shown && event.target instanceof Node && shown.tip.contains(event.target);
      if (event.pointerType !== "touch") {
        // The control is used: its description is out of the way.
        if (!inside) hide();
        return;
      }
      if (!inside) hide();
      const found = find(event.target);
      if (!found) return;
      held = found.trigger;
      later(HOLD, () => {
        show(found.tip, found.trigger);
      });
    },
    true,
  );
  const lift = (): void => {
    if (!held) return;
    held = null;
    if (shown) later(STAY, hide);
    else cancel();
  };
  for (const type of ["pointerup", "pointercancel"]) scope.listen(root, type, lift, true);
  scope.onDispose(hide);
}

/** Mount it on a document once; tooltips that are inserted later need nothing. */
export const tooltip: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "tooltip",
  setup(root, scope) {
    tooltips(root, scope);
  },
});
