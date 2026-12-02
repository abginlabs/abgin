// `@abgin/glass/components`: motion of components whose surfaces the engine draws (D-97). Optional: without it, and wherever the
// engine draws nothing, components move with the CSS springs of their stylesheets. It reads component state as it is in the
// document (the tab that is selected, the panel that opens), starts engine motion from real geometry, and writes no state, no
// focus, and no ARIA. One set of listeners; nothing runs while nothing happens.

import type { Scope } from "@abgin/core/lifecycle";
import type { GlassController } from "./types.ts";
import { LAYER_ATTRIBUTE, names } from "./dom.ts";
import { readPrefix } from "@abgin/core/config";

export interface ComponentMotionOptions {
  /** Where components are: the document, or a shadow root the controller observes. */
  readonly root?: Document | ShadowRoot;
}

/** Frames an opened panel may take until the engine draws it; after that it opens without expanding. */
const WAIT = 12;
/** Time in which the content of an expanding panel appears, in milliseconds. */
const REVEAL = 280;

/**
 * Moves the glass mark of tabs (`data-surface="container"` on the list) and expands panels with `data-glass-morph` from their
 * origin shape. `controller` is read when something happens: `() => loader.controller`.
 */
export function componentMotion(
  controller: () => GlassController | null,
  scope: Scope,
  options: ComponentMotionOptions = {},
): void {
  const root = options.root ?? document;
  const doc = root.ownerDocument ?? root;
  const view = doc.defaultView;
  if (!view) return;
  const prefix = readPrefix(doc.documentElement);
  const N = names(prefix);

  // Tabs (`@abgin/ui/tabs`): the mark is laid out at the selected tab at once; it is shown on its way from the previous one.
  scope.listen(root, "abgin:select", (event) => {
    const { tab, previous } = (event as CustomEvent<{ tab?: HTMLElement; previous?: HTMLElement | null }>).detail;
    const engine = controller();
    const list = tab?.closest('[role="tablist"]');
    const mark = list?.querySelector<HTMLElement>(`:scope > .${prefix}tabs-indicator`) ?? null;
    if (!engine || !tab || !previous?.isConnected || !mark) return;
    const before = engine.motion.inspect(mark);
    if (!before?.managed || before.reduced) return;
    const from = previous.getBoundingClientRect();
    const to = tab.getBoundingClientRect();
    // On its way already: from where it is now.
    const x = from.left - to.left + before.x;
    const y = from.top - to.top + before.y;
    void engine.motion.animate(mark, { x, y }, { instant: true });
    void engine.motion.animate(mark, { x: 0, y: 0 });
  });

  // Panels: a popover with a morph origin grows out of it, if the engine draws it before it can be seen much.
  scope.listen(
    root,
    "beforetoggle",
    (e) => {
      const event = e as ToggleEvent;
      const panel = event.target as HTMLElement;
      const engine = controller();
      if (!engine || !panel.hasAttribute(N.morph)) return;
      if (engine.inspect(panel) === null || engine.motion.inspect(panel)?.reduced) return;
      if (event.newState !== "open") {
        if (engine.inspect(panel)?.path === "layer") void engine.motion.animate(panel, { morph: 0 });
        return;
      }
      // A panel that is the first thing the engine draws opens like any other.
      if (engine.stats().backend.state !== "ready") return;
      engine.morph(panel, 0);
      // The shape moves instead of the box: a moving box keeps the CSS material until it rests.
      panel.style.transitionProperty = "opacity";
      const opened = (): void => {
        panel.style.removeProperty("transition-property");
        if (!panel.getAttribute("style")) panel.removeAttribute("style");
      };
      let frames = 0;
      const wait = (): void => {
        if (scope.disposed || engine.stopped) {
          opened();
          return;
        }
        if (engine.inspect(panel)?.path === "layer") {
          // From the fixed progress to the springs, at the same value.
          engine.morph(panel, null);
          void engine.motion.animate(panel, { morph: 0 }, { instant: true });
          void engine.motion.animate(panel, { morph: 1 }).then(opened);
          // Content appears where the shape already is: text is never without its surface.
          for (const child of panel.children)
            if (!child.hasAttribute(LAYER_ATTRIBUTE))
              child.animate({ opacity: [0, 0, 1], offset: [0, 0.4, 1] }, { duration: REVEAL });
        } else if (++frames > WAIT || !panel.isConnected) {
          engine.morph(panel, null);
          opened();
        } else view.requestAnimationFrame(wait);
      };
      view.requestAnimationFrame(wait);
    },
    true,
  );
  // It contracts while it fades out, where the browser keeps it on screen meanwhile.
  const closed = (panel: HTMLElement): void => {
    if (panel.isConnected && panel.matches(":popover-open")) return;
    controller()?.morph(panel, null);
    controller()?.motion.cancel(panel);
  };
  scope.listen(
    root,
    "toggle",
    (e) => {
      const panel = e.target as HTMLElement;
      if ((e as ToggleEvent).newState !== "closed" || !panel.hasAttribute(N.morph)) return;
      const running = panel.getAnimations().map((a) => a.finished);
      if (running.length)
        void Promise.allSettled(running).then(() => {
          closed(panel);
        });
      else closed(panel);
    },
    true,
  );
}
