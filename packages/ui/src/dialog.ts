// Modal and modal drawer: `<dialog>` with `showModal()`. Modality, Escape, the initial focus, and focus return are the
// browser's, and the page stops scrolling by a rule of the stylesheet that ends with the dialog. This adds invoker commands
// and light dismiss where the browser lacks them, keeps Escape for the modal on top, closes what is open inside a dialog
// that closes, and tells the stylesheet whether the page had a scrollbar. Used by `modal`, `drawer` and `sheet`.

import type { Scope } from "@abgin/core/lifecycle";
import { documentOf, isOpen, watchOverlays, type Root } from "./overlay.ts";

const GUTTER = "--ab-scroll-gutter";
/** How much of the window the on-screen keyboard covers, in pixels, while a dialog is open; the stylesheets lift the
    dialogs above it. */
const KEYBOARD = "--ab-keyboard-inset";
/** The room the page's scrollbar had, while a dialog hides it: the page keeps it as padding, and what is fixed to the
    window stays away from that edge by it. */
const ROOM_START = "--ab-scroll-room-start";
const ROOM_END = "--ab-scroll-room-end";
const SETTLE = 100;

function dialogFor(root: Root, button: HTMLElement, selector: string): HTMLDialogElement | null {
  const id = button.getAttribute("commandfor");
  const dialog = id ? root.querySelector<HTMLElement>(`#${CSS.escape(id)}`) : null;
  return dialog?.localName === "dialog" && dialog.matches(selector) ? (dialog as HTMLDialogElement) : null;
}

/** Closes a dialog the way Escape does: with a cancelable `cancel` event first. */
export function requestClose(dialog: HTMLDialogElement, value?: string): void {
  if (typeof dialog.requestClose === "function") dialog.requestClose(value);
  else if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close(value);
}

export function dialogs(root: Root, scope: Scope, selector: string): void {
  const doc = documentOf(root);
  const view = doc.defaultView;
  if (!view) return;

  // Invoker commands (Newly available 2025-12).
  if (!("commandForElement" in view.HTMLButtonElement.prototype))
    scope.listen(root, "click", (event) => {
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>("button[commandfor]") ?? null;
      if (!button || button.disabled || event.defaultPrevented) return;
      const dialog = dialogFor(root, button, selector);
      if (!dialog) return;
      switch (button.getAttribute("command")) {
        case "show-modal":
          if (!dialog.open) dialog.showModal();
          break;
        case "close":
          if (dialog.open) dialog.close(button.value);
          break;
        case "request-close":
          if (dialog.open) requestClose(dialog, button.value);
          break;
      }
    });

  // Light dismiss and no dismiss (`closedby`, not in every browser).
  if (!("closedBy" in view.HTMLDialogElement.prototype)) {
    let outside: HTMLDialogElement | null = null;
    const hit = (event: MouseEvent): HTMLDialogElement | null => {
      const dialog = event.target as HTMLDialogElement;
      if (dialog.localName !== "dialog" || !dialog.matches(`${selector}[closedby="any" i]`) || !dialog.open)
        return null;
      const r = dialog.getBoundingClientRect();
      const inside =
        event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
      return inside ? null : dialog;
    };
    // A press that starts inside, such as selecting text, closes nothing.
    scope.listen(root, "pointerdown", (event) => {
      outside = hit(event as MouseEvent);
    });
    scope.listen(root, "click", (event) => {
      const dialog = hit(event as MouseEvent);
      if (dialog && dialog === outside) requestClose(dialog);
      outside = null;
    });
    scope.listen(
      root,
      "cancel",
      (event) => {
        const dialog = event.target as HTMLElement;
        if (dialog.matches(`${selector}[closedby="none" i]`)) event.preventDefault();
      },
      true,
    );
  }

  // Escape belongs to the modal dialog on top. Chrome hands it to the dialog that opened last, even a non-modal one
  // (its `open` attribute set) that opened after the modal and sits inert behind it; that one keeps it, and the modal
  // stays open. Such a request goes to the modal instead.
  scope.listen(
    root,
    "cancel",
    (event) => {
      const behind = event.target as HTMLElement;
      if (behind.localName !== "dialog" || behind.matches(":modal")) return;
      const modal =
        doc.activeElement?.closest<HTMLDialogElement>("dialog:modal") ??
        [...doc.querySelectorAll<HTMLDialogElement>("dialog:modal")].at(-1);
      if (!modal?.matches(selector) || modal.contains(behind)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      requestClose(modal);
    },
    true,
  );

  const open = new Set<HTMLElement>();
  const release = (): void => {
    if (open.size) return;
    for (const name of [GUTTER, ROOM_START, ROOM_END]) doc.documentElement.style.removeProperty(name);
    if (!doc.documentElement.getAttribute("style")) doc.documentElement.removeAttribute("style");
  };
  // Before a dialog opens: whether the page has a scrollbar, and on which side. Its room is kept as padding, which the
  // backdrop covers, and not as a gutter, which it can't.
  scope.listen(
    root,
    "beforetoggle",
    (event) => {
      const dialog = event.target as HTMLElement;
      if ((event as ToggleEvent).newState !== "open" || open.size || !dialog.matches(`dialog${selector}`)) return;
      const page = doc.documentElement;
      const left = page.clientLeft;
      const right = view.innerWidth - page.clientWidth - left;
      const [start, end] = view.getComputedStyle(page).direction === "rtl" ? [right, left] : [left, right];
      page.style.setProperty(GUTTER, "auto");
      if (start > 0) page.style.setProperty(ROOM_START, `${String(start)}px`);
      if (end > 0) page.style.setProperty(ROOM_END, `${String(end)}px`);
      // It may never open, or be gone before that is known.
      setTimeout(() => {
        if (!doc.querySelector(`${selector}:modal`)) release();
      }, SETTLE);
    },
    true,
  );
  watchOverlays(root, scope, {
    selector: `dialog${selector}`,
    open({ overlay, scope: session }) {
      open.add(overlay);
      followKeyboard(overlay, session);
      session.onDispose(() => {
        open.delete(overlay);
        // Popovers of a dialog that closed would come back with it.
        for (const inner of overlay.querySelectorAll<HTMLElement>("[popover]"))
          if (inner.matches(":popover-open")) inner.hidePopover();
        for (const inner of overlay.querySelectorAll<HTMLDialogElement>("dialog")) if (isOpen(inner)) inner.close();
        release();
      });
    },
  });
  scope.onDispose(() => {
    open.clear();
    release();
  });
}

/**
 * Keeps what is typed in above the on-screen keyboard while a dialog is open. A phone's keyboard shrinks the visual
 * viewport and leaves the layout one as it was, so a dialog fixed to the bottom of the window would sit under it:
 * the part it covers is set on the page as --ab-keyboard-inset, which a modal and a sheet stand on, and the field
 * that has the focus is brought into view. A pinch zoom shrinks the visual viewport too, and is left alone.
 */
function followKeyboard(dialog: HTMLElement, scope: Scope): void {
  const doc = dialog.ownerDocument;
  const view = doc.defaultView;
  const viewport = view?.visualViewport;
  if (!view || !viewport) return;
  const page = doc.documentElement;
  const update = (): void => {
    const covered = viewport.scale > 1.01 ? 0 : Math.round(view.innerHeight - viewport.height - viewport.offsetTop);
    if (covered > 0) page.style.setProperty(KEYBOARD, `${String(covered)}px`);
    else page.style.removeProperty(KEYBOARD);
    const field = doc.activeElement;
    if (covered > 0 && field instanceof view.HTMLElement && dialog.contains(field) && field !== dialog) {
      const box = field.getBoundingClientRect();
      if (box.bottom > viewport.offsetTop + viewport.height || box.top < viewport.offsetTop)
        field.scrollIntoView({ block: "nearest" });
    }
  };
  scope.listen(viewport, "resize", update);
  scope.listen(viewport, "scroll", update);
  scope.onDispose(() => {
    page.style.removeProperty(KEYBOARD);
    if (!page.getAttribute("style")) page.removeAttribute("style");
  });
  update();
}
