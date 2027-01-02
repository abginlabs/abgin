// Every event the behaviors send (docs/LOOK_CONTRACT.md, section 7, rule 6), in one typed list. Each one bubbles, and its
// detail is the type named here. For TypeScript, add one empty type import of the module "@abgin/ui/events" to your
// code, and `addEventListener` knows each event:
//
//   table.addEventListener("abgin:rows", (event) => event.detail.sort);
//
// It is types only: nothing of it reaches a page. A unit test (packages/ui/tests/events.spec.ts) checks it against what
// the behaviors send, both ways, so a new event can't be missed.

import type { ConfirmDetail } from "./button.ts";
import type { OptionsDetail } from "./combobox-parts.ts";
import type { CountdownEndDetail } from "./countdown.ts";
import type { ColumnsDetail, RowsDetail } from "./data-table-parts.ts";
import type { ExpandDetail, SelectDetail } from "./data-table.ts";
import type { Crop } from "./cropper.ts";
import type { DockDetail } from "./dock.ts";
import type { IconGridDetail, IconLookDetail } from "./icon-grid.ts";
import type { ValueDetail } from "./input-format.ts";
import type { LoaderDetail } from "./loader.ts";
import type { CheckDetail } from "./menu.ts";
import type { GalleryDetail } from "./gallery.ts";
import type { RefreshDetail } from "./refresh.ts";
import type { ScreenDetail, ScreenEndDetail } from "./screen.ts";
import type { BeadDetail } from "./beads.ts";
import type { VoiceDetail } from "./voice-recorder.ts";
import type { FileCloseDetail, FileSplitDetail } from "./file-tabs.ts";
import type { SheetDetail } from "./sheet.ts";
import type { SidebarToggleDetail } from "./sidebar.ts";
import type { SortDetail } from "./sortable.ts";
import type { SplitDetail } from "./split.ts";
import type { TabbarDetail } from "./tabbar.ts";
import type { TabSelectDetail } from "./tabs.ts";
import type { ThemeDetail } from "./theme-switch.ts";
import type { TourDetail } from "./tour.ts";

export type {
  CheckDetail,
  ColumnsDetail,
  ConfirmDetail,
  CountdownEndDetail,
  Crop,
  ExpandDetail,
  GalleryDetail,
  IconGridDetail,
  LoaderDetail,
  OptionsDetail,
  RefreshDetail,
  RowsDetail,
  ScreenDetail,
  SelectDetail,
  FileCloseDetail,
  FileSplitDetail,
  SheetDetail,
  SidebarToggleDetail,
  SortDetail,
  SplitDetail,
  TabbarDetail,
  TabSelectDetail,
  ThemeDetail,
  TourDetail,
  ValueDetail,
};

/** The events of Abgin's behaviors, by name. */
export interface AbginEventMap {
  /** An item of a menu with a check is about to change; cancel it when your app says no, or draws the check itself. Sent
   * on the item. */
  "abgin:check": CustomEvent<CheckDetail>;
  /** A data table's columns were hidden, shown or resized. Sent on the table. */
  "abgin:columns": CustomEvent<ColumnsDetail>;
  /** A careful action was confirmed: held to the end, or pressed a second time. Sent on the button. */
  "abgin:confirm": CustomEvent<ConfirmDetail>;
  /** The round button of a busy composer was pressed: stop the answer. Sent on the form. */
  "abgin:stop": CustomEvent<null>;
  /** A countdown reached zero, at once if the moment had passed. Sent on the countdown. */
  "abgin:countdown-end": CustomEvent<CountdownEndDetail>;
  /** People moved, zoomed, turned or reshaped what a cropper will cut. Sent on the cropper, after each change. */
  "abgin:crop": CustomEvent<Crop>;
  /** Someone pressed an app in a dock. Sent on its icon. */
  "abgin:dock": CustomEvent<DockDetail>;
  /** A row of a data table opened or closed its details. Sent on the table. */
  "abgin:expand": CustomEvent<ExpandDetail>;
  /** An icon was moved, went into a folder, made one, or was removed; cancel it when your app makes the change. Sent on
   * the grid. */
  "abgin:icon-grid": CustomEvent<IconGridDetail>;
  /** Space on an icon of a grid that has `look`: show what is in the file. Sent on the item. */
  "abgin:icon-look": CustomEvent<IconLookDetail>;
  /** A page loader starts to open, or covers the page again. Sent on the loader. */
  "abgin:loader": CustomEvent<LoaderDetail>;
  /** A combobox wants options for what was typed. Sent on the combobox. */
  "abgin:options": CustomEvent<OptionsDetail>;
  /** A pull to refresh asks for new content. Sent on the refresh region. */
  "abgin:refresh": CustomEvent<RefreshDetail>;
  /** A data table was sorted, searched, filtered or paged; cancel it to load the rows yourself. Sent on the table. */
  "abgin:rows": CustomEvent<RowsDetail>;
  /** A screen opens, before it moves in. Sent on the screen. */
  "abgin:screen": CustomEvent<ScreenDetail>;
  /** A move rests. Sent on the screen that shows. */
  "abgin:screen-end": CustomEvent<ScreenEndDetail>;
  /** A tab was chosen (on the tabs), or the chosen rows of a data table changed (on the table). */
  "abgin:select": CustomEvent<TabSelectDetail | SelectDetail>;
  /** A drag changed a sheet's height. Sent on the sheet. */
  "abgin:sheet": CustomEvent<SheetDetail>;
  /** A sidebar collapsed or expanded. Sent on the sidebar. */
  "abgin:sidebar": CustomEvent<SidebarToggleDetail>;
  /** A photo is open, the first one or the next. Sent on the gallery, or on the body for photos of your own data. */
  "abgin:gallery": CustomEvent<GalleryDetail>;
  /** An item was dropped in another place; cancel it when your app draws the new order. Sent on the list it lands in. */
  "abgin:sort": CustomEvent<SortDetail>;
  /** A file tab is about to close; cancel it to ask first, or to close it yourself. Sent on the file tabs. */
  "abgin:file-close": CustomEvent<FileCloseDetail>;
  /** A file tab was dropped on the edge of a pane; cancel it to draw the new pane yourself. Sent on the file tabs. */
  "abgin:file-split": CustomEvent<FileSplitDetail>;
  /** The panes of a split have other sizes, or one came, went, opened, closed or got all the room. Sent on the split. */
  "abgin:split": CustomEvent<SplitDetail>;
  /** A tab bar's dock minimized or expanded. Sent on the dock. */
  "abgin:tabbar": CustomEvent<TabbarDetail>;
  /** A light and dark switch changed the theme of its region. Sent on the switch. */
  "abgin:theme": CustomEvent<ThemeDetail>;
  /** A tour shows a step, or is over. Sent on the tour. */
  "abgin:tour": CustomEvent<TourDetail>;
  /** A bead was pulled off its string; cancel it when your app draws the string. Sent on the bead. */
  "abgin:bead": CustomEvent<BeadDetail>;
  /** Somebody recorded a voice message: the sound, its length and its bars. Sent on the recorder. */
  "abgin:voice": CustomEvent<VoiceDetail>;
  /** A formatted field has a new value. Sent on the field. */
  "abgin:value": CustomEvent<ValueDetail>;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- adds the events to every element's own map
  interface HTMLElementEventMap extends AbginEventMap {}
}
