// Mounts behaviors by themselves (ARCHITECTURE.md section 6.2, D-99): one observer notices what a page contains, now and
// later, and each behavior module is loaded the first time something needs it. Elements that are inserted, that gain or lose
// a component class, and that are removed are followed; `refresh()` reconciles a part of the page that no observer can see
// (a shadow root, a subtree that was detached while it changed). Optional; applications that know their components import
// and mount them.

import { readPrefix } from "@abgin/core/config";
import { isDisposedError, type Scope } from "@abgin/core/lifecycle";
import type { Behavior } from "./behavior.ts";
import type { Root } from "./overlay.ts";

type Loader<E extends object> = () => Promise<Behavior<E>>;

/** Behaviors of single elements, and behaviors that serve a whole root. */
const ELEMENTS: Readonly<Record<string, readonly [cls: string, load: Loader<HTMLElement>]>> = {
  appbar: ["appbar", async () => (await import("./appbar.ts")).appbar],
  beads: ["beads", async () => (await import("./beads.ts")).beads],
  calendar: ["calendar", async () => (await import("./calendar.ts")).calendar],
  carousel: ["carousel", async () => (await import("./carousel.ts")).carousel],
  chart: ["chart", async () => (await import("./chart.ts")).chart],
  "chip-filter": ["chip-filter", async () => (await import("./chip-filter.ts")).chipFilter],
  composer: ["composer", async () => (await import("./composer.ts")).composer],
  countdown: ["countdown", async () => (await import("./countdown.ts")).countdown],
  "code-entry": ["code-entry", async () => (await import("./code-entry.ts")).codeEntry],
  "color-field": ["color-field", async () => (await import("./color-field.ts")).colorField],
  combobox: ["combobox", async () => (await import("./combobox.ts")).combobox],
  command: ["command", async () => (await import("./command.ts")).command],
  compare: ["compare", async () => (await import("./compare.ts")).compare],
  "data-table": ["data-table", async () => (await import("./data-table.ts")).dataTable],
  "date-field": ["date-field", async () => (await import("./date-field.ts")).dateField],
  "display-text": ["display-text", async () => (await import("./display-text.ts")).displayText],
  dock: ["dock", async () => (await import("./dock.ts")).dock],
  field: ["field", async () => (await import("./field.ts")).field],
  "file-input": ["file-input-zone", async () => (await import("./file-input.ts")).fileInput],
  "file-tabs": ["file-tabs", async () => (await import("./file-tabs.ts")).fileTabs],
  "range-lens": ["range-lens", async () => (await import("./range-lens.ts")).rangeLens],
  "range-pair": ["range-pair", async () => (await import("./range-pair.ts")).rangePair],
  refresh: ["refresh", async () => (await import("./refresh.ts")).refresh],
  "show-after": ["[data-show-after]", async () => (await import("./show-after.ts")).showAfter],
  "smooth-scroll": ["[data-smooth-scroll]", async () => (await import("./smooth-scroll.ts")).smoothScroll],
  split: ["split", async () => (await import("./split.ts")).split],
  fog: ["fog", async () => (await import("./fog.ts")).fog],
  gallery: ["gallery", async () => (await import("./gallery.ts")).gallery],
  "glass-tint": ['[data-glass-tint="auto"]', async () => (await import("./glass-tint.ts")).glassTint],
  handwriting: ["handwriting", async () => (await import("./handwriting.ts")).handwriting],
  "icon-grid": ["[data-icon-grid]", async () => (await import("./icon-grid.ts")).iconGrid],
  sortable: ["sortable", async () => (await import("./sortable.ts")).sortable],
  "sidebar-parts": ["sidebar-parts", async () => (await import("./sidebar-parts.ts")).sidebarParts],
  sidebar: ["sidebar", async () => (await import("./sidebar.ts")).sidebar],
  "input-format": ["input-format", async () => (await import("./input-format.ts")).inputFormat],
  "input-group": ["input-group", async () => (await import("./input-group.ts")).inputGroup],
  "input-rules": ["input-rules", async () => (await import("./input-rules.ts")).inputRules],
  knob: ["knob", async () => (await import("./knob.ts")).knob],
  "knob-menu": ["knob-menu", async () => (await import("./knob-menu.ts")).knobMenu],
  loader: ["loader", async () => (await import("./loader.ts")).loader],
  masonry: ["masonry", async () => (await import("./masonry.ts")).masonry],
  meter: ["meter-circle", async () => (await import("./meter.ts")).meter],
  menubar: ["menubar", async () => (await import("./menubar.ts")).menubar],
  "page-control": ["page-control", async () => (await import("./page-control.ts")).pageControl],
  picker: ["picker", async () => (await import("./picker.ts")).picker],
  stepper: ["stepper", async () => (await import("./stepper.ts")).stepper],
  swipe: ["swipe", async () => (await import("./swipe.ts")).swipe],
  tabbar: ["tabbar-dock", async () => (await import("./tabbar.ts")).tabbar],
  tabs: ["tabs", async () => (await import("./tabs.ts")).tabs],
  "theme-behind": ["[data-theme-behind]", async () => (await import("./theme-behind.ts")).themeBehind],
  "theme-switch": ["[data-theme-switch]", async () => (await import("./theme-switch.ts")).themeSwitch],
  "to-top": ["to-top", async () => (await import("./to-top.ts")).toTop],
  toggle: ["toggle", async () => (await import("./toggle.ts")).toggle],
  toolbar: ["toolbar", async () => (await import("./toolbar.ts")).toolbar],
  tour: ["tour", async () => (await import("./tour.ts")).tour],
  tree: ["tree", async () => (await import("./tree.ts")).tree],
  voice: ["voice", async () => (await import("./voice.ts")).voice],
  "voice-recorder": ["voice-recorder", async () => (await import("./voice-recorder.ts")).voiceRecorder],
  "window-bar": ['[data-window-bar="auto"]', async () => (await import("./window-bar.ts")).windowBar],
};
const ROOTS: Readonly<Record<string, readonly [cls: string, load: Loader<Root>]>> = {
  "context-menu": ["context-menu", async () => (await import("./context-menu.ts")).contextMenu],
  dropdown: ["dropdown-menu", async () => (await import("./dropdown.ts")).dropdown],
  popover: ["popover", async () => (await import("./popover.ts")).popover],
  // Buttons that show only an icon, or fold their label away, show their name as a tooltip.
  tooltip: ["tooltip,btn-square,btn-circle,btn-fold", async () => (await import("./tooltip.ts")).tooltip],
  // A form that makes the button that sent it busy; a button you hold or press twice.
  button: ["[data-busy-on-submit],[data-hold],[data-press-twice]", async () => (await import("./button.ts")).button],
  modal: ["modal", async () => (await import("./modal.ts")).modal],
  screen: ["screen", async () => (await import("./screen.ts")).screen],
  drawer: ["drawer", async () => (await import("./drawer.ts")).drawer],
  sheet: ["sheet", async () => (await import("./sheet.ts")).sheet],
  // A dot whose status changes pings once.
  status: ["status", async () => (await import("./status.ts")).status],
};

export interface AutoOptions {
  /** Receives errors from loading or mounting a behavior; by default they are logged. */
  readonly onError?: (error: unknown) => void;
}

export interface Auto {
  /** Resolves when what the page contained at the start is mounted. */
  readonly ready: Promise<void>;
  /**
   * Reconciles `node` (by default the whole root) with what the observer cannot see: releases elements that left the page
   * or lost their class, mounts the components in `node` anew (a component whose inner parts were replaced, a shadow root),
   * and mounts what is not mounted yet. Resolves when the modules it needed are loaded. Each component stays mounted once,
   * however often it is called.
   */
  refresh(node?: ParentNode): Promise<void>;
}

export function autoInit(scope: Scope, root: Document | ShadowRoot = document, options: AutoOptions = {}): Auto {
  const doc = root.ownerDocument ?? root;
  const prefix = readPrefix(doc.documentElement);
  const report =
    options.onError ??
    ((error: unknown) => {
      console.error("Abgin:", error);
    });
  /** One class, or several with commas between them; a data attribute in brackets. */
  const selector = (cls: string): string =>
    cls
      .split(",")
      .map((part) => (part.startsWith("[data-") ? part.replace("[data-", `[data-${prefix}`) : `.${prefix}${part}`))
      .join(", ");
  const loading = new Map<string, Promise<Behavior>>();
  const roots = new Set<string>();
  /** Mounted elements and their behaviors, by name. Entries go when the element leaves or loses its class. */
  const mounted = new Map<HTMLElement, Map<string, Behavior>>();
  const any = [...Object.values(ROOTS), ...Object.values(ELEMENTS)].map(([cls]) => selector(cls)).join(", ");

  const guard = async (work: Promise<void>): Promise<void> => {
    try {
      await work;
    } catch (error) {
      if (!isDisposedError(error)) report(error);
    }
  };
  const mountRoot = async (load: Loader<Root>): Promise<void> => {
    const behavior = await scope.settle(load());
    behavior.mount(root);
    scope.onDispose(() => {
      behavior.unmount(root);
    });
  };
  const mountAll = async (name: string, load: Loader<HTMLElement>, found: readonly HTMLElement[]): Promise<void> => {
    let loaded = loading.get(name);
    if (!loaded) loading.set(name, (loaded = scope.settle(load())));
    const behavior = await loaded;
    if (scope.disposed) return;
    const cls = selector(ELEMENTS[name]?.[0] ?? name);
    for (const element of found) {
      // Gone again while the module was loaded, no longer a component, or mounted by the application.
      if (!element.isConnected || !element.matches(cls) || behavior.isMounted(element)) continue;
      behavior.mount(element);
      let own = mounted.get(element);
      if (!own) mounted.set(element, (own = new Map<string, Behavior>()));
      own.set(name, behavior);
    }
  };
  const scan = (node: ParentNode): Promise<void>[] => {
    const work: Promise<void>[] = [];
    for (const [name, [cls, load]] of Object.entries(ROOTS)) {
      if (roots.has(name) || !matching(node, selector(cls)).length) continue;
      roots.add(name);
      work.push(guard(mountRoot(load)));
    }
    for (const [name, [cls, load]] of Object.entries(ELEMENTS)) {
      const found = matching(node, selector(cls));
      if (found.length) work.push(guard(mountAll(name, load, found)));
    }
    return work;
  };
  /** Releases what left the page or is no longer the component it was mounted as. A move keeps its element connected. */
  const release = (only?: HTMLElement): void => {
    for (const [element, own] of only ? [[only, mounted.get(only)] as const] : [...mounted]) {
      if (!own) continue;
      for (const [name, behavior] of own) {
        const cls = ELEMENTS[name]?.[0] ?? name;
        if (element.isConnected && element.matches(selector(cls))) continue;
        behavior.unmount(element);
        own.delete(name);
      }
      if (!own.size) mounted.delete(element);
    }
  };

  const observer = scope.track(
    new MutationObserver((records) => {
      let removed = false;
      for (const record of records) {
        if (record.type === "attributes") {
          // A class changed: the element itself may have become, or stopped being, a component.
          const element = record.target as HTMLElement;
          if (mounted.has(element)) release(element);
          if (element.isConnected && element.matches(any)) void Promise.all(scan(element));
          continue;
        }
        removed ||= record.removedNodes.length > 0;
        for (const node of record.addedNodes) if (node.nodeType === 1) void Promise.all(scan(node as Element));
      }
      if (removed) release();
    }),
  );
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      "class",
      ...[
        "busy-on-submit",
        "glass-tint",
        "hold",
        "press-twice",
        "smooth-scroll",
        "theme-behind",
        "theme-switch",
        "window-bar",
      ].map((name) => `data-${prefix}${name}`),
    ],
  });
  // Safari on iPhone shows :active, the press look of every control, only while the page listens for touches.
  scope.listen(root, "touchstart", () => undefined, { passive: true });
  // An unavailable link or summary (aria-disabled="true") stays focusable, so Enter would still follow or open it. Nothing
  // happens instead, as with a disabled button. The stylesheets already keep the pointer from reaching it.
  scope.listen(
    root,
    "click",
    (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('a[aria-disabled="true"], summary[aria-disabled="true"]'))
        event.preventDefault();
    },
    { capture: true },
  );
  scope.onDispose(() => {
    for (const [element, own] of mounted) for (const behavior of own.values()) behavior.unmount(element);
    mounted.clear();
  });
  return {
    ready: Promise.all(scan(root)).then(() => undefined),
    async refresh(node = root) {
      if (scope.disposed) return;
      release();
      // Mounted anew: a behavior that holds a part a framework replaced takes the new one.
      for (const [element, own] of mounted) {
        if (element !== node && !node.contains(element)) continue;
        for (const behavior of own.values()) behavior.unmount(element);
        mounted.delete(element);
      }
      await Promise.all(scan(node));
    },
  };
}

function matching(node: ParentNode, selector: string): HTMLElement[] {
  const inside = [...node.querySelectorAll<HTMLElement>(selector)];
  return node instanceof HTMLElement && node.matches(selector) ? [node, ...inside] : inside;
}
