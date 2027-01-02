// Mounts behaviors by themselves (ARCHITECTURE.md section 6.2, D-99): one observer notices what a page contains, now and
// later, and each behavior module is loaded the first time something needs it (`auto-mount.ts`). `only` names the ones to
// load. A bundler still writes a file for each of them; a build that should hold only some takes `@abgin/ui/auto-mount`.

import type { Scope } from "@abgin/core/lifecycle";
import { autoMount, type Auto, type AutoOptions } from "./auto-mount.ts";
import type { AutoName } from "./auto-where.ts";
import type { Behavior } from "./behavior.ts";
import type { Root } from "./overlay.ts";

export type { Auto, AutoName, AutoOptions };

const LOAD: Readonly<Record<AutoName, () => Promise<Behavior | Behavior<Root>>>> = {
  appbar: async () => (await import("./appbar.ts")).appbar,
  beads: async () => (await import("./beads.ts")).beads,
  button: async () => (await import("./button.ts")).button,
  calendar: async () => (await import("./calendar.ts")).calendar,
  carousel: async () => (await import("./carousel.ts")).carousel,
  chart: async () => (await import("./chart.ts")).chart,
  "chip-filter": async () => (await import("./chip-filter.ts")).chipFilter,
  "code-entry": async () => (await import("./code-entry.ts")).codeEntry,
  "color-field": async () => (await import("./color-field.ts")).colorField,
  combobox: async () => (await import("./combobox.ts")).combobox,
  command: async () => (await import("./command.ts")).command,
  compare: async () => (await import("./compare.ts")).compare,
  composer: async () => (await import("./composer.ts")).composer,
  "context-menu": async () => (await import("./context-menu.ts")).contextMenu,
  countdown: async () => (await import("./countdown.ts")).countdown,
  "crop-field": async () => (await import("./crop-field.ts")).cropField,
  cropper: async () => (await import("./cropper.ts")).cropper,
  "data-table": async () => (await import("./data-table.ts")).dataTable,
  "date-field": async () => (await import("./date-field.ts")).dateField,
  "display-text": async () => (await import("./display-text.ts")).displayText,
  dock: async () => (await import("./dock.ts")).dock,
  drawer: async () => (await import("./drawer.ts")).drawer,
  dropdown: async () => (await import("./dropdown.ts")).dropdown,
  field: async () => (await import("./field.ts")).field,
  "file-input": async () => (await import("./file-input.ts")).fileInput,
  "file-tabs": async () => (await import("./file-tabs.ts")).fileTabs,
  fog: async () => (await import("./fog.ts")).fog,
  gallery: async () => (await import("./gallery.ts")).gallery,
  "glass-tint": async () => (await import("./glass-tint.ts")).glassTint,
  handwriting: async () => (await import("./handwriting.ts")).handwriting,
  "icon-grid": async () => (await import("./icon-grid.ts")).iconGrid,
  "input-format": async () => (await import("./input-format.ts")).inputFormat,
  "input-group": async () => (await import("./input-group.ts")).inputGroup,
  "input-rules": async () => (await import("./input-rules.ts")).inputRules,
  knob: async () => (await import("./knob.ts")).knob,
  "knob-menu": async () => (await import("./knob-menu.ts")).knobMenu,
  loader: async () => (await import("./loader.ts")).loader,
  masonry: async () => (await import("./masonry.ts")).masonry,
  menubar: async () => (await import("./menubar.ts")).menubar,
  meter: async () => (await import("./meter.ts")).meter,
  modal: async () => (await import("./modal.ts")).modal,
  "page-control": async () => (await import("./page-control.ts")).pageControl,
  picker: async () => (await import("./picker.ts")).picker,
  popover: async () => (await import("./popover.ts")).popover,
  "range-lens": async () => (await import("./range-lens.ts")).rangeLens,
  "range-pair": async () => (await import("./range-pair.ts")).rangePair,
  refresh: async () => (await import("./refresh.ts")).refresh,
  screen: async () => (await import("./screen.ts")).screen,
  sheet: async () => (await import("./sheet.ts")).sheet,
  "show-after": async () => (await import("./show-after.ts")).showAfter,
  sidebar: async () => (await import("./sidebar.ts")).sidebar,
  "sidebar-parts": async () => (await import("./sidebar-parts.ts")).sidebarParts,
  "smooth-scroll": async () => (await import("./smooth-scroll.ts")).smoothScroll,
  sortable: async () => (await import("./sortable.ts")).sortable,
  split: async () => (await import("./split.ts")).split,
  status: async () => (await import("./status.ts")).status,
  stepper: async () => (await import("./stepper.ts")).stepper,
  swipe: async () => (await import("./swipe.ts")).swipe,
  tabbar: async () => (await import("./tabbar.ts")).tabbar,
  tabs: async () => (await import("./tabs.ts")).tabs,
  "theme-behind": async () => (await import("./theme-behind.ts")).themeBehind,
  "theme-switch": async () => (await import("./theme-switch.ts")).themeSwitch,
  "to-top": async () => (await import("./to-top.ts")).toTop,
  toc: async () => (await import("./toc.ts")).toc,
  toggle: async () => (await import("./toggle.ts")).toggle,
  toolbar: async () => (await import("./toolbar.ts")).toolbar,
  tooltip: async () => (await import("./tooltip.ts")).tooltip,
  tour: async () => (await import("./tour.ts")).tour,
  tree: async () => (await import("./tree.ts")).tree,
  voice: async () => (await import("./voice.ts")).voice,
  "voice-recorder": async () => (await import("./voice-recorder.ts")).voiceRecorder,
  "window-bar": async () => (await import("./window-bar.ts")).windowBar,
};

export interface AutoInitOptions extends AutoOptions {
  /** The behaviors to load, by name; the others stay out, whatever the page contains. Default: all of them. */
  readonly only?: readonly AutoName[];
}

/** Mounts what the page contains, now and later. */
export function autoInit(scope: Scope, root: Document | ShadowRoot = document, options: AutoInitOptions = {}): Auto {
  const names = options.only ?? (Object.keys(LOAD) as AutoName[]);
  return autoMount(
    scope,
    names.map((name) => [name, LOAD[name]] as const),
    root,
    options,
  );
}
