// What open overlays have in common (D-93): one set of listeners per root notices popovers and dialogs that open and close,
// however they do (a button, a script, light dismiss, Escape), and gives each open one a session with a lifecycle scope. The
// platform keeps the order of layers, Escape, light dismiss, and modality; a session adds what it does not do: focus is not
// lost when an overlay or its trigger is removed, and nothing outlives an overlay that leaves the document while it is open.
// Nothing is observed while nothing is open.

import { createScope, type Scope } from "@abgin/core/lifecycle";
import { rememberFocus, type FocusReturn } from "./focus.ts";

/** Where behaviors are mounted: a document, a shadow root, or a part of a page. */
export type Root = Document | ShadowRoot | HTMLElement;

export interface OverlaySession {
  readonly overlay: HTMLElement;
  /** The control that opened it; a replacement with the same target takes its place. */
  readonly opener: HTMLElement | null;
  /** Disposed when the overlay closes or leaves the document, or the behavior is unmounted. */
  readonly scope: Scope;
  /** Called with a replacement of the opener. */
  onOpener(listener: (opener: HTMLElement) => void): void;
}

export interface OverlayWatch {
  /** Which popovers and dialogs. */
  readonly selector: string;
  open(session: OverlaySession): void;
}

interface Entry {
  opener: HTMLElement | null;
  /** What opened it first: the platform returns focus there. */
  readonly first: HTMLElement | null;
  /** The popover it was opened from: the platform returns focus when the outermost one closes only. */
  readonly parent: HTMLElement | null;
  readonly memory: FocusReturn;
  focusInside: boolean;
  readonly scope: Scope;
  readonly listeners: Set<(opener: HTMLElement) => void>;
}

interface Tracker {
  readonly watches: Set<OverlayWatch>;
  begin(overlay: HTMLElement): void;
  readonly sessions: Map<HTMLElement, Entry>;
  readonly scope: Scope;
}

const trackers = new WeakMap<Root, Tracker>();

export const documentOf = (root: Root): Document => root.ownerDocument ?? root;

/** The controls inside `root` that open or close an overlay. */
export function triggersOf(root: Root, overlay: HTMLElement): HTMLElement[] {
  if (!overlay.id) return [];
  const id = CSS.escape(overlay.id);
  return [...root.querySelectorAll<HTMLElement>(`[popovertarget="${id}"], [commandfor="${id}"]`)];
}

export function isOpen(overlay: HTMLElement): boolean {
  return overlay.matches(":popover-open") || (overlay.localName === "dialog" && overlay.hasAttribute("open"));
}

function createTracker(root: Root): Tracker {
  const doc = documentOf(root);
  const scope = createScope();
  const watches = new Set<OverlayWatch>();
  const sessions = new Map<HTMLElement, Entry>();
  const pending = new Map<HTMLElement, { opener: HTMLElement | null; memory: FocusReturn }>();
  let invoker: HTMLElement | null = null;
  let observer: MutationObserver | null = null;

  function end(overlay: HTMLElement, entry: Entry): void {
    sessions.delete(overlay);
    if (!sessions.size) {
      observer?.disconnect();
      observer = null;
    }
    const inside = entry.focusInside || overlay.contains(doc.activeElement);
    const { opener, first, parent } = entry;
    entry.scope.dispose();
    if (!inside) return;
    // The platform returns focus when an overlay closes; not when it, or what opened it, was removed, and not inside another
    // popover. There at once, so that the next key finds it; else after the platform had its turn.
    if (!overlay.isConnected || (first !== null && !first.isConnected))
      setTimeout(() => {
        entry.memory.restore({ fallback: opener });
      });
    else if (parent?.matches(":popover-open")) entry.memory.restore({ fallback: opener, force: true });
  }

  function check(): void {
    for (const [overlay, entry] of [...sessions]) {
      if (!overlay.isConnected) {
        end(overlay, entry);
        continue;
      }
      if (!entry.opener || entry.opener.isConnected) continue;
      const replacement = triggersOf(root, overlay).find((t) => t.isConnected && !overlay.contains(t));
      if (replacement) {
        entry.opener = replacement;
        for (const listener of entry.listeners) listener(replacement);
      } else {
        entry.opener = null;
        // Nothing can close it any more: it closes with its trigger. A modal dialog has its own way out.
        if (overlay.matches(":popover-open")) overlay.hidePopover();
      }
    }
  }

  function begin(overlay: HTMLElement): void {
    const before = pending.get(overlay);
    pending.delete(overlay);
    if (scope.disposed || sessions.has(overlay) || !overlay.isConnected || !isOpen(overlay)) return;
    const matching = [...watches].filter((w) => overlay.matches(w.selector));
    if (!matching.length) return;
    const opener = before ? before.opener : (triggersOf(root, overlay)[0] ?? null);
    const entry: Entry = {
      opener,
      first: opener,
      parent: (opener ?? overlay.parentElement)?.closest<HTMLElement>(":popover-open") ?? null,
      memory: before?.memory ?? rememberFocus(doc),
      focusInside: overlay.contains(doc.activeElement),
      scope: scope.child(),
      listeners: new Set(),
    };
    sessions.set(overlay, entry);
    entry.scope.listen(overlay, "focusin", () => {
      entry.focusInside = true;
    });
    entry.scope.listen(overlay, "focusout", (event) => {
      const next = (event as FocusEvent).relatedTarget;
      // Without a next element the focused one may just have been removed: focus is still "inside".
      if (next instanceof Node) entry.focusInside = overlay.contains(next);
    });
    if (!observer) {
      observer = new MutationObserver(check);
      observer.observe(root, { childList: true, subtree: true });
    }
    const session: OverlaySession = {
      overlay,
      get opener() {
        return entry.opener;
      },
      scope: entry.scope,
      onOpener(listener) {
        entry.listeners.add(listener);
      },
    };
    for (const watch of matching) watch.open(session);
  }

  scope.listen(
    root,
    "click",
    (event) => {
      const target = event.composedPath().find((n): n is HTMLElement => n instanceof HTMLElement);
      invoker = target?.closest<HTMLElement>("[popovertarget], [commandfor]") ?? null;
    },
    true,
  );
  scope.listen(
    root,
    "beforetoggle",
    (event) => {
      const { newState, source } = event as ToggleEvent & { source?: Element | null };
      const overlay = event.target as HTMLElement;
      if (newState === "open") {
        const id = overlay.id;
        const targets = (e: HTMLElement | null): e is HTMLElement =>
          e !== null &&
          e.isConnected &&
          id !== "" &&
          (e.getAttribute("popovertarget") === id || e.getAttribute("commandfor") === id);
        const opener =
          source instanceof HTMLElement ? source : targets(invoker) ? invoker : (triggersOf(root, overlay)[0] ?? null);
        pending.set(overlay, { opener, memory: rememberFocus(doc) });
        // After it is shown, and before it is painted.
        queueMicrotask(() => {
          begin(overlay);
        });
      } else {
        const entry = sessions.get(overlay);
        if (entry) end(overlay, entry);
      }
    },
    true,
  );
  // For what `beforetoggle` did not tell: dialogs in browsers that send it for popovers only, or not at all.
  scope.listen(
    root,
    "toggle",
    (event) => {
      const overlay = event.target as HTMLElement;
      const entry = sessions.get(overlay);
      if (isOpen(overlay)) begin(overlay);
      else if (entry) end(overlay, entry);
    },
    true,
  );
  scope.listen(
    root,
    "close",
    (event) => {
      const entry = sessions.get(event.target as HTMLElement);
      if (entry) end(event.target as HTMLElement, entry);
    },
    true,
  );
  scope.onDispose(() => {
    observer?.disconnect();
    observer = null;
    sessions.clear();
    pending.clear();
  });
  return { watches, sessions, scope, begin };
}

/** Calls `watch.open` for every matching overlay that is or becomes open in `root`, until the scope is disposed. */
export function watchOverlays(root: Root, scope: Scope, watch: OverlayWatch): void {
  let tracker = trackers.get(root);
  if (!tracker || tracker.scope.disposed) trackers.set(root, (tracker = createTracker(root)));
  const current = tracker;
  const own = createScope(scope);
  // A session of this watch ends with the watch, also while its overlay stays open.
  const mine: OverlayWatch = {
    selector: watch.selector,
    open(session) {
      const child = createScope(session.scope);
      own.onDispose(() => {
        child.dispose();
      });
      watch.open({
        overlay: session.overlay,
        get opener() {
          return session.opener;
        },
        scope: child,
        onOpener(listener) {
          session.onOpener((opener) => {
            if (!child.disposed) listener(opener);
          });
        },
      });
    },
  };
  current.watches.add(mine);
  own.onDispose(() => {
    current.watches.delete(mine);
    if (current.watches.size) return;
    current.scope.dispose();
    if (trackers.get(root) === current) trackers.delete(root);
  });
  // What is open already, for example after a script was loaded late.
  for (const overlay of root.querySelectorAll<HTMLElement>(watch.selector)) {
    if (!isOpen(overlay)) continue;
    const entry = current.sessions.get(overlay);
    if (!entry) current.begin(overlay);
    else
      mine.open({
        overlay,
        get opener() {
          return entry.opener;
        },
        scope: entry.scope,
        onOpener(listener) {
          entry.listeners.add(listener);
        },
      });
  }
}

/**
 * Opens a popover from a control, so the browser knows both as belonging together. Asked while the browser shows another
 * popover, it opens right after, unless `scope` was disposed by then.
 */
export function openFrom(overlay: HTMLElement, source: HTMLElement, scope?: Scope): void {
  if (overlay.matches(":popover-open")) return;
  try {
    // Browsers without the option ignore it; they find the control by `popovertarget`.
    overlay.showPopover({ source });
  } catch (error) {
    // Asked while the browser shows another popover: showing a menu closes an open one and gives focus back to what
    // opened it, and that focus can ask for a tooltip. It opens once the other one is open: in a task of its own, since
    // the browser is still inside that showing when it runs the scripts that the focus called.
    const view = overlay.ownerDocument.defaultView;
    if (!(error instanceof DOMException && error.name === "InvalidStateError") || !overlay.isConnected || !view)
      throw error;
    view.setTimeout(() => {
      if (!scope?.disposed && overlay.isConnected && source.isConnected && !overlay.matches(":popover-open"))
        overlay.showPopover({ source });
    }, 0);
  }
}

/** Tells assistive technology, and styles, that the triggers of an open popover are expanded. */
export function markExpanded(root: Root, session: OverlaySession): void {
  const write = (value: boolean): void => {
    for (const trigger of triggersOf(root, session.overlay)) trigger.setAttribute("aria-expanded", String(value));
  };
  write(true);
  session.onOpener(() => {
    write(true);
  });
  session.scope.onDispose(() => {
    write(false);
  });
}
