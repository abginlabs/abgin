// @abgin/move: objects that people move freely inside an area, with a mouse, a finger, a pen or the keyboard. This is
// the part every page needs; the others come from their own entries and mount on the same area: @abgin/move/resize,
// /snap, /menu, /arrange, /drop, /history, /layout and /window. Importing it does nothing by itself, also on a server.
//
//   moveArea.mount(document.querySelector(".move-area"));

export { areaAround, CHANGE_EVENT, MOVE_EVENT, moveArea, ORDER_EVENT } from "./area.ts";
export type { ChangeDetail, MovedBy, MoveDetail, OrderDetail, Overlap } from "./area.ts";
export { moveAreaOf } from "./control.ts";
export type { MoveAreaControl, MovePlace } from "./control.ts";
export type { Bounds, Box } from "./geometry.ts";
export { setMoveWords } from "./words.ts";
export type { LineEdge, MoveWords, WindowChange, WindowPlace } from "./words.ts";
