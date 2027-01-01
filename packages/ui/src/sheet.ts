// Sheet: a `<dialog class="sheet">` that slides up from the bottom, as on iOS. Opening, Escape, focus, and the scrim are
// the browser's and the stylesheet's; this adds what a finger expects. Dragging the grabber or the header moves the
// sheet with the finger: a pull up turns a medium sheet into a full-height one (sheet-expanded), a pull down brings it
// back to medium, and a pull down far or fast enough closes it the way Escape does, with a `cancel` event first. It also
// adds the invoker commands and light dismiss of the modal where the browser lacks them.
//
// Dragging is a shortcut, never the only way: the grabber of a medium sheet becomes a toggle button, "Full height",
// that a tap, Enter or Space and screen readers reach. It joins the tab order once the sheet has its first focus, so the
// browser still puts that focus where it would without it.

import { readPrefix } from "@abgin/core/config";
import { defineBehavior, type Behavior } from "./behavior.ts";
import { dialogs, requestClose } from "./dialog.ts";
import { documentOf, type Root } from "./overlay.ts";
import { setState } from "./state-class.ts";

/** Detail of the `abgin:sheet` event, dispatched on the sheet after a drag changed its height. */
export interface SheetDetail {
  readonly expanded: boolean;
}

/** Distance in CSS pixels a pull must travel to change the height; closing needs a quarter of the sheet. */
const PULL = 48;
/** Speed in CSS pixels per millisecond at which a flick counts, however short. */
const FLICK = 0.5;
/** What remains of a pull past what the sheet can do, as the rubber band of a scroll view. */
const RESIST = 0.2;
/** The name the grabber gets as a button, unless it has its own aria-label. */
const GRABBER_NAME = "Full height";
/** Controls inside the header keep their own clicks. */
const CONTROLS = "a, button, input, select, textarea, label, [contenteditable]";

/** Expands a medium sheet or brings it back to medium; `force` sets the state. Returns whether it is expanded now. */
export function setExpanded(sheet: HTMLElement, force?: boolean): boolean {
  const prefix = readPrefix(sheet.ownerDocument.documentElement);
  const cls = `${prefix}sheet-expanded`;
  const expanded = force ?? !sheet.classList.contains(cls);
  if (sheet.classList.contains(cls) === expanded) return expanded;
  setState(sheet, cls, expanded);
  sheet
    .querySelector(`:scope > .${prefix}sheet-grabber[role="button"]`)
    ?.setAttribute("aria-pressed", String(expanded));
  sheet.dispatchEvent(new CustomEvent<SheetDetail>("abgin:sheet", { bubbles: true, detail: { expanded } }));
  return expanded;
}

interface Drag {
  readonly sheet: HTMLDialogElement;
  /** Whether it began on the grabber as a button, where a tap changes the height. */
  readonly grabber: boolean;
  readonly pointer: number;
  readonly start: number;
  last: number;
  time: number;
  speed: number;
  offset: number;
}

/** Mount it on a document once; sheets that are inserted later need nothing. */
export const sheet: Behavior<Root> = /* @__PURE__ */ defineBehavior<Root>({
  name: "sheet",
  setup(root, scope) {
    const doc = documentOf(root);
    const prefix = readPrefix(doc.documentElement);
    const selector = `.${prefix}sheet`;
    const handles = `.${prefix}sheet-grabber, .${prefix}sheet-header, ${selector} > .${prefix}window-bar`;
    dialogs(root, scope, selector);

    let drag: Drag | null = null;
    const medium = (el: HTMLElement): boolean => el.classList.contains(`${prefix}sheet-medium`);
    const expanded = (el: HTMLElement): boolean => el.classList.contains(`${prefix}sheet-expanded`);
    const grabberOf = (el: Element): HTMLElement | null =>
      el.querySelector<HTMLElement>(`:scope > .${prefix}sheet-grabber`);

    // The grabber of a medium sheet is a button once the sheet holds focus: the browser has placed the first focus by then.
    scope.listen(
      root,
      "focusin",
      (event) => {
        const el =
          event.target instanceof Element ? event.target.closest<HTMLDialogElement>(`dialog${selector}`) : null;
        const grabber = el && medium(el) ? grabberOf(el) : null;
        if (!el || !grabber || grabber.tabIndex === 0) return;
        grabber.removeAttribute("aria-hidden");
        grabber.setAttribute("role", "button");
        if (!grabber.hasAttribute("aria-label")) grabber.setAttribute("aria-label", GRABBER_NAME);
        grabber.setAttribute("aria-pressed", String(expanded(el)));
        grabber.tabIndex = 0;
      },
      true,
    );
    const sheetOf = (event: Event): HTMLDialogElement | null => {
      const grabber =
        event.target instanceof Element ? event.target.closest(`.${prefix}sheet-grabber[role="button"]`) : null;
      const el = grabber?.parentElement;
      if (!(el instanceof HTMLDialogElement) || !el.open || !medium(el)) return null;
      event.preventDefault();
      return el;
    };
    // A click no pointer made, as a screen reader sends; a tap is handled where the pull ends.
    scope.listen(root, "click", (event) => {
      const el = (event as MouseEvent).detail === 0 ? sheetOf(event) : null;
      if (el) setExpanded(el);
    });
    scope.listen(root, "keydown", (event) => {
      const e = event as KeyboardEvent;
      if (e.key !== "Enter" && e.key !== " ") return;
      const el = sheetOf(e);
      if (el && !e.repeat) setExpanded(el);
    });

    const settle = (): void => {
      if (!drag) return;
      drag.sheet.style.removeProperty("translate");
      if (!drag.sheet.getAttribute("style")) drag.sheet.removeAttribute("style");
      drag.sheet.removeAttribute("data-dragging");
      drag = null;
    };

    scope.listen(root, "pointerdown", (event) => {
      const e = event as PointerEvent;
      const target = e.target instanceof Element ? e.target : null;
      if (drag || e.button !== 0 || !target || target.closest(CONTROLS)) return;
      const handle = target.closest(handles);
      const el = handle?.closest<HTMLDialogElement>(`dialog${selector}`);
      if (!el?.open) return;
      drag = {
        sheet: el,
        grabber: target.closest(`.${prefix}sheet-grabber[role="button"]`) !== null,
        pointer: e.pointerId,
        start: e.clientY,
        last: e.clientY,
        time: e.timeStamp,
        speed: 0,
        offset: 0,
      };
      el.setAttribute("data-dragging", "");
      el.setPointerCapture(e.pointerId);
    });

    scope.listen(root, "pointermove", (event) => {
      const e = event as PointerEvent;
      if (!drag || e.pointerId !== drag.pointer) return;
      const dt = Math.max(1, e.timeStamp - drag.time);
      drag.speed = (e.clientY - drag.last) / dt;
      drag.last = e.clientY;
      drag.time = e.timeStamp;
      const dy = e.clientY - drag.start;
      // Up: a medium sheet can grow, so it follows; anything else stretches like a rubber band.
      const up = medium(drag.sheet) && !expanded(drag.sheet) ? 0.5 : RESIST;
      drag.offset = dy < 0 ? dy * up : dy;
      drag.sheet.style.setProperty("translate", `0 ${drag.offset}px`);
    });

    const end = (event: Event): void => {
      const e = event as PointerEvent;
      if (!drag || e.pointerId !== drag.pointer) return;
      const { sheet: el, offset, speed, grabber } = drag;
      const height = el.getBoundingClientRect().height;
      settle();
      if (event.type === "pointercancel") return;
      // A tap on the grabber, as a button, changes the height: dragging is never the only way.
      if (grabber && Math.abs(offset) < PULL / 4) {
        if (medium(el)) setExpanded(el);
        return;
      }
      const down = offset > height / 4 || (offset > PULL / 2 && speed > FLICK);
      const up = offset < -PULL / 2 || (offset < 0 && speed < -FLICK);
      if (medium(el) && expanded(el) && (offset > PULL || speed > FLICK) && !(offset > height / 2))
        setExpanded(el, false);
      else if (down) requestClose(el);
      else if (up && medium(el)) setExpanded(el, true);
    };
    scope.listen(root, "pointerup", end);
    scope.listen(root, "pointercancel", end);

    // A sheet opens at its first height again.
    scope.listen(
      root,
      "close",
      (event) => {
        const el = event.target as HTMLElement;
        if (!el.matches(`dialog${selector}`)) return;
        if (medium(el)) setExpanded(el, false);
        // Out of the tab order again, so the next opening places its first focus as before.
        grabberOf(el)?.removeAttribute("tabindex");
      },
      true,
    );
    scope.onDispose(settle);
  },
});
