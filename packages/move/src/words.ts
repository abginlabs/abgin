// Abgin Move, words: everything the areas say to a person, on the screen or to a screen reader. English is the default;
// an app gives its own words, for another language or a voice of its own, with setMoveWords() on the document or on an
// area, and the words nearest to an area count. Each part keeps its own English, so an app pays only for the words of
// the parts it uses.

/** Where an object stands or a window lies, as the words say it. */
export type WindowPlace = "max" | "left" | "right" | "top-corner" | "bottom-corner" | "normal";

/** What happened to a window, as a step of undo names it. */
export type WindowChange = WindowPlace | "minimized" | "shown";

/** What objects were lined up by. */
export type LineEdge = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** Every word of Abgin Move. Names come in as the page wrote them, in aria-label or data-move-label. */
export interface MoveWords {
  /** Names in a list: "Notes, Todo and Photo". */
  list(names: readonly string[]): string;

  // Moving and picking.
  /** What a screen reader calls an object, in its role description. */
  movable: string;
  /** Nothing was moved, because the objects are locked. */
  locked(names: string): string;
  /** A move from the keyboard or a button with nothing picked. */
  pickFirst: string;
  cantMove(names: string): string;
  /** Where the first of the objects stands now, from the start and the top of the area. */
  movedTo(names: string, x: number, y: number): string;
  /** Said after movedTo, when the objects pushed others out of the way. */
  pushed(names: string): string;
  swapped(one: string, other: string): string;
  /** A drag let go where there is no free place. */
  noRoom: string;
  allPicked(count: number): string;
  picked(name: string): string;
  /** One more picked, with Ctrl, Cmd or Shift and Space. */
  pickedToo(name: string, count: number): string;
  unpicked(name: string, count: number): string;

  // Arranging (./arrange).
  front(names: string): string;
  back(names: string): string;
  lockChanged(names: string, locked: boolean): string;
  linedUp(names: string, edge: LineEdge): string;
  spaceNeedsThree: string;
  spaced(names: string): string;
  tidied: string;

  // Resizing (./resize).
  noRoomForSize: string;
  cantResizeWay(name: string, larger: boolean): string;
  sizeNow(name: string, width: number, height: number): string;
  cantResize(name: string): string;
  pickResizable: string;

  // Dropping (./drop).
  refused(target: string, names: string): string;
  wentBack(names: string): string;
  into(names: string, target: string, copied: boolean): string;
  outOf(names: string, from: string, copied: boolean): string;

  // Undo and redo (./history). A step's name is said after undone or redone, and the page may show it.
  stepMove: string;
  stepArrange: string;
  stepResize: string;
  stepLock: string;
  stepLayer: string;
  /** A window maximized, put in a half or a corner, restored, minimized or shown again. */
  stepWindow(change: WindowChange): string;
  /** A move into another area; null when it has no name. */
  stepInto(target: string | null): string;
  undone(step: string): string;
  redone(step: string): string;
  nothingToUndo: string;
  nothingToRedo: string;

  // Windows (./window).
  /** What a screen reader calls a window, in its role description. */
  windowRole: string;
  /** The name of a window without a title. */
  window: string;
  minimize(title: string): string;
  maximize(title: string): string;
  restore(title: string): string;
  close(title: string): string;
  windowPlaced(title: string, place: WindowPlace): string;
  minimized(title: string): string;
  shown(title: string): string;
  closed(title: string): string;
  /** The name of the dock, and what a screen reader hears on the button of a minimized window. */
  dock: string;
  dockMinimized: string;
}

const given = new WeakMap<object, Partial<MoveWords>>();

/**
 * Gives an area, and the areas inside it, words of the app's own; on the document, every area. Words left out stay as
 * they were. Call it before the words are needed: a screen reader hears the words of the moment.
 */
export function setMoveWords(root: Document | HTMLElement, words: Partial<MoveWords>): void {
  given.set(root, { ...given.get(root), ...words });
}

/** English names in a list, as every part says them. */
export const ENGLISH_LIST = (names: readonly string[]): string =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1] ?? ""}`;

/** The words for an element: the app's nearest, then those of the document, then the part's own English. */
export function wordsOf<K extends keyof MoveWords>(el: Element, english: Pick<MoveWords, K>): Pick<MoveWords, K> {
  const found: Partial<MoveWords>[] = [];
  for (let node: Element | null = el; node; node = node.parentElement) {
    const own = given.get(node);
    if (own) found.push(own);
  }
  const doc = given.get(el.ownerDocument);
  if (doc) found.push(doc);
  if (!found.length) return english;
  const out = { ...english };
  for (const key of Object.keys(english) as K[]) {
    const own = found.find((words) => words[key] !== undefined)?.[key];
    if (own !== undefined) out[key] = own;
  }
  return out;
}
