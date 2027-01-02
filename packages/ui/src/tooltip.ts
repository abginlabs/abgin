// Tooltip: a short description of a control, shown on hover and on keyboard focus. One set of listeners serves every tooltip of
// a root; one tooltip is shown at a time. It is the accessible description (`aria-describedby`) or label (`aria-labelledby`)
// of its control, so it is available without being shown; it can be hovered, and Escape hides it (WCAG 1.4.13).

import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { tabbable } from "./focus.ts";
import { documentOf, openFrom, type Root } from "./overlay.ts";
import { directionOf, physicalSide, type PhysicalSide } from "./direction.ts";
import { anchorTo, parsePlacement, type Placement } from "./position.ts";

export interface TooltipOptions {
  /**
   * Time the pointer rests on a control before its tooltip is shown, in milliseconds (default 0: at once). A tooltip's
   * data-delay, or --ab-tooltip-delay where it is set, comes first.
   */
  readonly delay?: number;
  /**
   * Time the pointer may take from the control to the tooltip before it hides (default 120). A tooltip's
   * data-close-delay, or --ab-tooltip-close-delay, comes first.
   */
  readonly linger?: number;
}

/** A time from an attribute or a token: `300`, `300ms` or `0.3s`; NaN when there is none. */
function millis(text: string | null | undefined): number {
  const value = (text ?? "").trim();
  return value.endsWith("ms") || !value.endsWith("s") ? Number.parseFloat(value) : Number.parseFloat(value) * 1000;
}
/** The time a tooltip asks for: its attribute, else the token where it inherits one, else the default. */
function timeOf(tip: HTMLElement, attribute: string, token: string, fallback: number): number {
  for (const each of [tip.getAttribute(attribute), getComputedStyle(tip).getPropertyValue(token)]) {
    const ms = millis(each);
    if (Number.isFinite(ms)) return Math.max(0, ms);
  }
  return fallback;
}

/** Shortly after a tooltip was shown, the next one needs no delay. */
const WARM = 400;
/** How long a finger holds a control before its tooltip is shown, and how long it stays after that. */
const HOLD = 500;
const STAY = 2500;
const ABOVE: Placement = { side: "block-start", align: "center" };

/** Pixels of the page to one of the tooltip's own, where a part of the page is zoomed (the `zoom` of CSS). */
const zoomOf = (tip: HTMLElement): number => (tip as { currentCSSZoom?: number }).currentCSSZoom ?? 1;

/** The box of a tooltip as laid out, without the scale and the move it opens with. */
function laidOut(tip: HTMLElement): { left: number; top: number; width: number; height: number } {
  const r = tip.getBoundingClientRect();
  const style = getComputedStyle(tip);
  const zoom = zoomOf(tip);
  const [ox = 0, oy = 0] = style.transformOrigin.split(" ").map(parseFloat);
  const [sx = 1, sy = sx] = style.scale === "none" ? [] : style.scale.split(" ").map(Number);
  const [tx = 0, ty = 0] = style.translate === "none" ? [] : style.translate.split(" ").map(parseFloat);
  return {
    left: r.left - (ox * (1 - sx) + tx) * zoom,
    top: r.top - (oy * (1 - sy) + ty) * zoom,
    width: tip.offsetWidth * zoom,
    height: tip.offsetHeight * zoom,
  };
}

/**
 * Shows a tooltip beside its control until the scope is disposed. The arrow is told the side the tooltip ended up on and
 * where the middle of the control is along it, also after the browser flipped or shifted it.
 */
function place(tip: HTMLElement, trigger: HTMLElement, scope: Scope, prefix: string): void {
  const doc = tip.ownerDocument;
  const view = doc.defaultView;
  const side = `data-${prefix}side`;
  const wanted = parsePlacement(tip.getAttribute(`data-${prefix}placement`), ABOVE);
  tip.setAttribute(side, physicalSide(wanted.side, directionOf(tip.parentElement ?? tip)));
  let frame = 0;
  // Run last (a scope cleans up in reverse): the placement lets go of it while it is still open, so it shrinks back
  // toward its control.
  scope.onDispose(() => {
    if (view && frame) view.cancelAnimationFrame(frame);
    if (tip.isConnected && tip.matches(":popover-open")) tip.hidePopover();
  });
  openFrom(tip, trigger, scope);
  const source = "source" in (view?.ToggleEvent.prototype ?? {});
  // The room for the arrow, as the stylesheet gives it, also where the script places it.
  const margins = getComputedStyle(tip);
  const offset = Math.max(parseFloat(margins.marginBlockStart) || 0, parseFloat(margins.marginInlineStart) || 0);
  anchorTo(tip, trigger, scope, { fallback: ABOVE, implicit: source, ...(offset ? { offset } : {}) });
  /** Points the arrow; returns where both were, to see whether they still move. */
  const aim = (): string => {
    if (scope.disposed || !tip.isConnected || !trigger.isConnected) return "";
    const a = trigger.getBoundingClientRect();
    const b = laidOut(tip);
    const room: [PhysicalSide, number][] = [
      ["top", a.top - (b.top + b.height)],
      ["bottom", b.top - a.bottom],
      ["left", a.left - (b.left + b.width)],
      ["right", b.left - a.right],
    ];
    const [where] = room.reduce((best, each) => (each[1] > best[1] ? each : best));
    const across = where === "top" || where === "bottom";
    // From here on in the tooltip's own pixels.
    const zoom = zoomOf(tip);
    const length = (across ? b.width : b.height) / zoom;
    const middle = (across ? a.left + a.width / 2 - b.left : a.top + a.height / 2 - b.top) / zoom;
    // Its point stays clear of the round corners: half the arrow and a corner from each end.
    const point = getComputedStyle(tip, "::before");
    const half = parseFloat(point.width) / 2 || 6;
    const edge = Math.min(length / 2, parseFloat(getComputedStyle(tip).borderRadius) + half);
    tip.setAttribute(side, where);
    tip.style.setProperty(
      "--ab-private-tooltip-arrow-at",
      `${String(Math.round(Math.min(Math.max(middle, edge), length - edge)))}px`,
    );
    return `${String(Math.round(a.left))} ${String(Math.round(a.top))} ${String(Math.round(b.left))} ${String(Math.round(b.top))}`;
  };
  // Aimed again on every frame while it or its control still moves (it opens, the page settles), then left alone
  // until something changes.
  let last = aim();
  let still = 0;
  const later = (): void => {
    still = 0;
    if (view)
      frame ||= view.requestAnimationFrame(function step() {
        const now = aim();
        still = now === last ? still + 1 : 0;
        last = now;
        frame = now && still < 20 ? view.requestAnimationFrame(step) : 0;
      });
  };
  later();
  if (view) {
    scope.listen(view, "resize", later, { passive: true });
    scope.listen(doc, "scroll", later, { passive: true, capture: true });
    // Its size or its control's changed, or a direction did: it may have moved to another side.
    const sizes = scope.track(new view.ResizeObserver(later));
    sizes.observe(tip);
    sizes.observe(trigger);
    scope
      .track(new view.MutationObserver(later))
      .observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: ["dir"] });
  }
}

export function tooltips(root: Root, scope: Scope, { delay = 0, linger = 120 }: TooltipOptions = {}): void {
  const doc = documentOf(root);
  const prefix = readPrefix(doc.documentElement);
  const selector = `.${prefix}tooltip[popover]`;
  let shown: { tip: HTMLElement; trigger: HTMLElement; scope: Scope } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let hiddenAt = -Infinity;
  let held: HTMLElement | null = null;
  /** Tooltips shown for good (tooltip-open), each with its own scope. */
  const forced = new Map<HTMLElement, Scope>();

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
        if (tip?.matches(selector) && !forced.has(tip)) return { tip, trigger: el };
      }
    }
    // A button that shows only an icon: its name, on hover and focus, as people who hear it get it. Not over what the
    // button has opened.
    const button = target.closest<HTMLElement>(named);
    return button && !opened(button) && nameOf(button) ? { tip: nameTip(), trigger: button } : null;
  };
  const opened = (button: Element): boolean =>
    doc
      .getElementById(button.getAttribute("popovertarget") ?? button.getAttribute("aria-controls") ?? "")
      ?.matches(":popover-open") ?? false;
  const nameOf = (button: HTMLElement): string | undefined => {
    const label = button.querySelector<HTMLElement>(`:scope > .${prefix}btn-label`);
    // A label shows only while it is folded away.
    if (label) return (label.getClientRects()[0]?.width ?? 0) <= 1 ? label.textContent.trim() : undefined;
    return button.getAttribute("aria-label")?.trim();
  };
  /** Icon-only buttons without a title of their own, and buttons whose label folds away in a narrow container. */
  const named = `.${prefix}btn:is(.${prefix}btn-square, .${prefix}btn-circle)[aria-label]:not([title], [aria-describedby]), .${prefix}btn-fold:not([title])`;
  let nameOnly: HTMLElement | null = null;
  /** One tooltip for every such name, made when first needed. Hidden from assistive technology: it says the name again. */
  const nameTip = (): HTMLElement => {
    if (!nameOnly) {
      const tip = doc.createElement("span");
      tip.className = `${prefix}tooltip`;
      tip.popover = "manual";
      tip.ariaHidden = "true";
      (root instanceof Document ? doc.body : root).append(tip);
      scope.onDispose(() => {
        tip.remove();
      });
      nameOnly = tip;
    }
    return nameOnly;
  };

  function hide(): void {
    cancel();
    const current = shown;
    if (!current) return;
    shown = null;
    hiddenAt = performance.now();
    current.scope.dispose();
  }
  function show(tip: HTMLElement, trigger: HTMLElement): void {
    if (shown?.tip === tip && shown.trigger === trigger) {
      cancel();
      return;
    }
    hide();
    // Either may have gone while the delay ran.
    if (!tip.isConnected || !trigger.isConnected) return;
    if (tip === nameOnly) tip.textContent = nameOf(trigger) ?? "";
    const own = scope.child();
    shown = { tip, trigger, scope: own };
    place(tip, trigger, own, prefix);
    if (tabbable(tip).length)
      console.warn("Abgin tooltip: content that can be focused belongs in a popover, not in a tooltip.", tip);
    // Closed by something else, or the control is gone.
    own.listen(tip, "toggle", (event) => {
      if ((event as ToggleEvent).newState === "closed" && shown?.tip === tip) hide();
    });
    const observer = own.track(
      new MutationObserver(() => {
        if (!trigger.isConnected || !tip.isConnected || !trigger.getClientRects().length) hide();
        // A name that changes while it shows, such as the choice of the light and dark switch after a press.
        else if (tip === nameOnly) {
          // Only a new name: writing the same one would wake this observer again.
          const name = nameOf(trigger) ?? "";
          if (tip.textContent !== name) tip.textContent = name;
        }
      }),
    );
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "class", "aria-label"],
    });
  }
  const wait = (tip: HTMLElement): number => {
    return shown || performance.now() - hiddenAt < WARM
      ? 0
      : timeOf(tip, `data-${prefix}delay`, "--ab-tooltip-delay", delay);
  };

  const within = (trigger: HTMLElement, to: EventTarget | null): boolean => to instanceof Node && trigger.contains(to);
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
    // From one part of the control to another: after a press it stays away until the pointer comes back.
    else if (within(found.trigger, event.relatedTarget)) return;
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
    if (leaving && within(leaving.trigger, to)) return;
    if (!leaving && !(shown && event.target instanceof Node && shown.tip.contains(event.target))) return;
    // Focus keeps it.
    if (shown?.trigger.matches(":focus-visible")) cancel();
    else if (shown) later(timeOf(shown.tip, `data-${prefix}close-delay`, "--ab-tooltip-close-delay", linger), hide);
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
  // A popover that opens takes its place, so the first Escape closes that one.
  scope.listen(
    root,
    "toggle",
    () => {
      if (shown && shown.tip === nameOnly && opened(shown.trigger)) hide();
    },
    true,
  );
  // Escape hides a description, and nothing else with it. The name of an icon button is no step of its own: it goes, and
  // the dialog or the menu around the button closes at the same press.
  scope.listen(
    root,
    "keydown",
    (e) => {
      const event = e as KeyboardEvent;
      if (event.key !== "Escape") return;
      cancel();
      if (!shown) return;
      if (shown.tip !== nameOnly) {
        event.preventDefault();
        event.stopPropagation();
      }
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
        // The control is used: its description is out of the way. A switch whose name is its choice, such as the
        // light, dark and system switch, keeps it, and the name follows each press.
        const says =
          shown?.tip === nameOnly &&
          event.target instanceof Node &&
          shown.trigger.contains(event.target) &&
          shown.trigger.hasAttribute("data-abgin-theme-choice");
        if (!inside && !says) hide();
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

  // tooltip-open: shown for good beside its control, also as many at once; as the page loads, without moving.
  const still = `data-${prefix}still`;
  const open = `${prefix}tooltip-open`;
  const sync = (first: boolean): void => {
    for (const [tip, own] of forced)
      if (!tip.isConnected || !tip.classList.contains(open)) {
        forced.delete(tip);
        own.dispose();
      }
    for (const tip of root.querySelectorAll<HTMLElement>(`.${open}[popover]`)) {
      if (forced.has(tip) || !tip.id) continue;
      const id = CSS.escape(tip.id);
      const trigger = root.querySelector<HTMLElement>(`[aria-describedby~="${id}"], [aria-labelledby~="${id}"]`);
      if (!trigger) continue;
      if (shown?.tip === tip) hide();
      const own = scope.child();
      forced.set(tip, own);
      if (first) {
        tip.setAttribute(still, "");
        own.onDispose(() => {
          tip.removeAttribute(still);
        });
      }
      place(tip, trigger, own, prefix);
    }
  };
  sync(true);
  let pending = false;
  scope
    .track(
      new MutationObserver(() => {
        if (pending) return;
        pending = true;
        queueMicrotask(() => {
          pending = false;
          if (!scope.disposed) sync(false);
        });
      }),
    )
    .observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "aria-describedby", "aria-labelledby"],
    });
  scope.onDispose(() => {
    hide();
    for (const own of forced.values()) own.dispose();
    forced.clear();
  });
}

/** Mount it on a document once; tooltips that are inserted later need nothing. */
export const tooltip: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "tooltip",
  setup(root, scope) {
    tooltips(root, scope);
  },
});
