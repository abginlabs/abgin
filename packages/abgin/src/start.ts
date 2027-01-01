// `start()`, the one call for a whole page. It starts the behaviors for the components a page contains, each loaded the
// first time it is needed, and, only when `glass` is set, the glass loader, which imports the engine only where a glass
// surface needs it. Importing this module does nothing. It is also the entry of the standalone file `dist/abgin.js`
// (D-100), so the types are declared here and name no other package.

import packageManifest from "../package.json" with { type: "json" };
import { readPrefix } from "@abgin/core/config";
import { createScope } from "@abgin/core/lifecycle";
import { autoInit } from "@abgin/ui/auto";

export interface GlassStartOptions {
  /** Accepts software WebGL renderers, which are slow; for tests and continuous integration. */
  readonly allowSoftware?: boolean;
  /** Moves the mark of tabs and expands panels on the GPU where the engine draws them (default `true`). */
  readonly componentMotion?: boolean;
}

export interface StartOptions {
  /** Where components are: the document, or a shadow root (default: the document). */
  readonly root?: Document | ShadowRoot;
  /** Loads the GPU glass engine where a glass surface needs it. CSS glass (`data-style="glass"`) needs none of this. */
  readonly glass?: boolean | GlassStartOptions;
  /** Receives errors of loading and starting; by default they are logged. */
  readonly onError?: (error: unknown) => void;
}

export type ToastColor = "neutral" | "info" | "success" | "warning" | "error";

export interface ToastOptions {
  readonly message: string;
  readonly title?: string;
  readonly color?: ToastColor;
  /** Milliseconds it stays, or `Infinity`. Default: 6000, and `Infinity` with an action. */
  readonly duration?: number;
  /** A button; it closes the toast unless the handler returns `false`. */
  readonly action?: { readonly label: string; readonly onClick: () => unknown };
  /** Label of the button that closes it; `null` for none (only with a duration). */
  readonly dismissLabel?: string | null;
  /** Interrupts assistive technology; errors do by default. */
  readonly assertive?: boolean;
  readonly onClose?: () => void;
}

export interface ToasterOptions {
  /** `<block side> <inline alignment>`, default `block-end end`. */
  readonly placement?: string;
  /** Toasts shown at once; the others wait (default 3). */
  readonly max?: number;
  readonly label?: string;
  readonly dismissLabel?: string;
  readonly duration?: number;
  /** The element the region is in, for its theme, design, and direction (default: the body). */
  readonly container?: HTMLElement;
}

export interface Toast {
  readonly element: HTMLElement | null;
  readonly closed: boolean;
  close(): void;
}

export interface Toaster {
  show(options: ToastOptions | string): Toast;
  clear(): void;
  readonly shown: number;
  readonly waiting: number;
}

export interface Abgin {
  /** Resolves when the behaviors of what the page contained at the start are mounted. */
  readonly ready: Promise<void>;
  /** Mounts what a part of the page contains and releases what left it (see `@abgin/ui/auto`). */
  refresh(node?: ParentNode): Promise<void>;
  /** A toaster that is closed with the rest; its module is loaded on the first call. */
  toaster(options?: ToasterOptions): Promise<Toaster>;
  /** Releases every behavior, observer, toaster, and the glass engine. Idempotent. */
  stop(): void;
}

export const version: string = packageManifest.version;

/** Starts Abgin for a document. Calling it again for the same root returns the running instance. */
export function start(options: StartOptions = {}): Abgin {
  const root = options.root ?? document;
  const running = instances.get(root);
  if (running) return running;
  const scope = createScope();
  const report =
    options.onError ??
    ((error: unknown) => {
      console.error("Abgin:", error);
    });
  const auto = autoInit(scope, root, { onError: report });
  // The look switchers on the page (@abgin/styles/look), loaded the first time one is there.
  const page = (root.ownerDocument ?? root).documentElement;
  const switcher = `form.${readPrefix(page)}look-switch`;
  const looks = new Map<HTMLFormElement, { stop(): void } | null>();
  const findLooks = (): void => {
    for (const [form, look] of looks)
      if (!form.isConnected) {
        look?.stop();
        looks.delete(form);
      }
    for (const form of root.querySelectorAll<HTMLFormElement>(switcher)) {
      // A framework hasn't taken over this part of the page yet (@abgin/ui/auto-mount).
      if (looks.has(form) || form.closest("[data-abgin-wait]")) continue;
      looks.set(form, null);
      void scope
        .settle(import("@abgin/styles/look"))
        .then(({ startLook }) => {
          if (looks.has(form)) looks.set(form, startLook(form));
        })
        .catch((error: unknown) => {
          if (!scope.disposed) report(error);
        });
    }
  };
  findLooks();
  scope
    .track(new MutationObserver(findLooks))
    .observe(root, { childList: true, subtree: true, attributeFilter: ["data-abgin-wait"] });
  scope.onDispose(() => {
    for (const look of looks.values()) look?.stop();
  });
  const glass = options.glass;
  if (glass) {
    const settings: GlassStartOptions = glass === true ? {} : glass;
    void scope
      .settle(import("./glass.ts"))
      .then(({ startGlass }) => {
        startGlass(scope, root, settings, report);
      })
      .catch((error: unknown) => {
        if (!scope.disposed) report(error);
      });
  }
  const app: Abgin = {
    ready: auto.ready,
    refresh: (node) => auto.refresh(node),
    async toaster(toasterOptions = {}) {
      const { createToaster } = await scope.settle(import("@abgin/ui/toast"));
      const doc = root.ownerDocument ?? root;
      return createToaster(scope, { ...toasterOptions, document: doc });
    },
    stop() {
      if (instances.get(root) === app) instances.delete(root);
      scope.dispose();
    },
  };
  instances.set(root, app);
  return app;
}

const instances = new WeakMap<Document | ShadowRoot, Abgin>();
