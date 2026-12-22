import { readPrefix } from "@abgin/core/config";
import type { Scope } from "@abgin/core/lifecycle";
import { createLiveAnnouncer, queueLiveText, type LiveAnnouncer } from "./live-region.ts";

export interface ClipboardOptions {
  /** Provides the copy text during activation. Return undefined to use the referenced element. */
  readonly getText?: (trigger: HTMLButtonElement) => string | undefined;
  readonly messages?: {
    readonly copied: string;
    readonly failed: string;
  };
}

const roots = new WeakSet<Document | ShadowRoot>();
const shown = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
const defaultMessages = { copied: "Copied.", failed: "Couldn't copy. Select the text and copy it manually." };

interface Attempt {
  cancelFeedback?: () => void;
}

/** Enables copy buttons in this root until the owning scope is disposed. */
export function mountClipboard(root: Document | ShadowRoot, scope: Scope, options: ClipboardOptions = {}): void {
  const doc = root.ownerDocument ?? root;
  const view = doc.defaultView;
  if (scope.disposed || roots.has(root) || !view) return;

  const own = scope.child();
  roots.add(root);
  own.onDispose(() => {
    roots.delete(root);
  });

  const messages = options.messages ?? defaultMessages;
  const latest = new WeakMap<Element | Document | ShadowRoot, Attempt>();
  let fallback: { root: HTMLElement | ShadowRoot; scope: Scope; announcer: LiveAnnouncer } | undefined;

  own.listen(root, "click", (event) => {
    if (event.defaultPrevented) return;
    const path = event.composedPath();
    const trigger = path.find((node): node is HTMLButtonElement => node instanceof view.HTMLButtonElement);
    if (!trigger?.isConnected || trigger.getRootNode() !== root || trigger.matches(":disabled")) return;
    const sourceId = trigger.getAttribute("data-copy-from");
    if (sourceId === null) return;

    // A copy button has no form action. The canceled click also belongs to this root when it bubbles out of a closed shadow.
    event.preventDefault();
    const source = root.getElementById(sourceId);
    const statusId = trigger.getAttribute("data-copy-status") ?? "";
    const candidate = root.getElementById(statusId);
    // Feedback should never replace the button or become part of the copied source.
    const status =
      candidate &&
      !candidate.contains(trigger) &&
      !trigger.contains(candidate) &&
      !source?.contains(candidate) &&
      !candidate.contains(source)
        ? candidate
        : null;

    const channel = status ?? root;
    latest.get(channel)?.cancelFeedback?.();
    if (status) status.textContent = "";
    const attempt: Attempt = {};
    latest.set(channel, attempt);

    const dialog = path.find((node): node is HTMLDialogElement => node instanceof view.HTMLDialogElement && node.open);
    const container = dialog ?? (root instanceof view.ShadowRoot ? root : doc.body);
    const isCurrent = (): boolean =>
      !own.disposed &&
      latest.get(channel) === attempt &&
      trigger.isConnected &&
      trigger.getRootNode() === root &&
      (!status || (status.isConnected && root.getElementById(statusId) === status));

    const copy = async (): Promise<void> => {
      let message = messages.failed;
      try {
        const value =
          options.getText?.(trigger) ??
          (source instanceof view.HTMLTextAreaElement ? source.value : source?.textContent);
        if (!own.disposed && view.isSecureContext && value != null) {
          const { clipboard } = view.navigator as { clipboard?: Clipboard };
          if (clipboard) {
            await clipboard.writeText(value);
            message = messages.copied;
          }
        }
      } catch {
        // A denied, unavailable, or failed write leaves the source available for manual copying.
      }
      if (!isCurrent()) return;

      // The button shows it too (btn-copy in button-extra.css): Copied, or a shake, for a moment.
      const saying = `data-${readPrefix(doc.documentElement)}saying`;
      trigger.setAttribute(saying, message === messages.copied ? "done" : "failed");
      clearTimeout(shown.get(trigger));
      shown.set(
        trigger,
        setTimeout(() => {
          trigger.removeAttribute(saying);
        }, 1600),
      );

      if (status) {
        attempt.cancelFeedback = queueLiveText(own, status, message, isCurrent);
      } else if (container.isConnected && (!dialog || dialog.open)) {
        if (fallback?.root !== container) {
          // Keep one fallback region per mount. Moving to a different dialog can release the previous region.
          fallback?.scope.dispose();
          const feedback = own.child();
          fallback = { root: container, scope: feedback, announcer: createLiveAnnouncer(feedback, container) };
        }
        const announcer = fallback.announcer;
        announcer.announce(message, undefined, () => isCurrent() && container.isConnected && (!dialog || dialog.open));
        attempt.cancelFeedback = () => {
          announcer.clear();
        };
      }
    };

    void copy();
  });
}
