// The names of the events of Abgin Move, in one small file, so a part that listens for another's event doesn't load
// that part. Each part exports its own.

/** Sent by an area after objects moved. */
export const MOVE_EVENT = "abgin:move";
/** Sent by an area when its objects are in another order than before, after people moved them or undid a step. */
export const ORDER_EVENT = "abgin:order";
/** Sent by an area after an object's layer, lock or window state changed. */
export const CHANGE_EVENT = "abgin:move-change";
/** Sent by an area after objects were resized. */
export const RESIZE_EVENT = "abgin:resize";
/** Sent by the target before objects go into it; cancel it and they go back. */
export const DROP_EVENT = "abgin:drop";
/**
 * Sent by the target after objects went into it: the page moves, removes or copies the elements now. A page that tells
 * people itself, with a toast, cancels it, and the area says nothing, so a screen reader hears it once.
 */
export const DROPPED_EVENT = "abgin:dropped";
/** Sent by an object with data-move-opens that a drag rested on. */
export const OPEN_EVENT = "abgin:open";
/** Sent before a menu opens. */
export const MENU_OPEN_EVENT = "abgin:move-menu-open";
/** Sent when an item of a menu is chosen. */
export const MENU_EVENT = "abgin:move-menu";
/** Sent by the root of a history after a step was added, undone or redone. */
export const HISTORY_EVENT = "abgin:history";
/** Sent by a window before it closes; cancel it and the window stays. */
export const CLOSE_EVENT = "abgin:close";
/** Sent by the area after a window closed. */
export const CLOSED_EVENT = "abgin:closed";
/** Sent by the area after a window was maximized, took a half or a corner, was restored, minimized or shown. */
export const WINDOW_EVENT = "abgin:window";
