// Announcements for assistive technology: state changes that no focused or visible element conveys. Prefer visible text in
// a `role="status"` element. The live regions are created with the first message and removed with the scope.

import type { Scope } from "@abgin/core/lifecycle";
import { createLiveAnnouncer } from "./live-region.ts";

export interface AnnounceOptions {
  /** Interrupts the current speech; for errors and time-critical messages only. */
  readonly assertive?: boolean;
}

export interface Announcer {
  announce(message: string, options?: AnnounceOptions): void;
  /** Removes pending and shown messages. */
  clear(): void;
}

/**
 * Creates an announcer in `root` (default: the document body). Content outside an open modal dialog is inert and not
 * announced: pass the dialog as `root` for messages from inside it.
 */
export function createAnnouncer(scope: Scope, root: HTMLElement = document.body): Announcer {
  return createLiveAnnouncer(scope, root);
}
