import type { Scope } from "@abgin/core/lifecycle";
import type { AnnounceOptions, Announcer } from "./announce.ts";

// Separate the empty and filled states so assistive technology notices repeated messages.
const ANNOUNCEMENT_DELAY = 100;

export interface LiveAnnouncer extends Announcer {
  announce(message: string, options?: AnnounceOptions, isCurrent?: () => boolean): void;
}

export function queueLiveText(scope: Scope, element: Element, message: string, isCurrent?: () => boolean): () => void {
  element.textContent = "";
  const timer = setTimeout(() => {
    unregister();
    if (isCurrent?.() ?? true) element.textContent = message;
  }, ANNOUNCEMENT_DELAY);
  const unregister = scope.onDispose(() => {
    clearTimeout(timer);
  });
  return () => {
    clearTimeout(timer);
    unregister();
  };
}

export function createLiveAnnouncer(scope: Scope, root: HTMLElement | ShadowRoot): LiveAnnouncer {
  const regions = new Map<boolean, HTMLElement>();
  const pending = new Map<boolean, () => void>();

  function region(assertive: boolean): HTMLElement {
    const existing = regions.get(assertive);
    if (existing?.isConnected) return existing;
    const element = root.ownerDocument.createElement("div");
    element.setAttribute("role", assertive ? "alert" : "status");
    element.setAttribute("aria-live", assertive ? "assertive" : "polite");
    element.setAttribute("aria-atomic", "true");
    element.setAttribute("dir", "auto");
    // Set through the CSSOM so the region works with a strict Content Security Policy and without Abgin CSS.
    const { style } = element;
    style.position = "absolute";
    style.inlineSize = "1px";
    style.blockSize = "1px";
    style.margin = "-1px";
    style.overflow = "hidden";
    style.clipPath = "inset(50%)";
    style.whiteSpace = "nowrap";
    root.append(element);
    regions.set(assertive, element);
    return element;
  }

  scope.onDispose(() => {
    for (const element of regions.values()) element.remove();
    regions.clear();
    pending.clear();
  });

  return {
    announce(message, { assertive = false } = {}, isCurrent) {
      if (scope.disposed || !message.trim()) return;
      pending.get(assertive)?.();
      pending.set(assertive, queueLiveText(scope, region(assertive), message, isCurrent));
    },
    clear() {
      for (const cancel of pending.values()) cancel();
      pending.clear();
      for (const element of regions.values()) element.textContent = "";
    },
  };
}
