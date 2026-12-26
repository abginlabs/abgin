// Abgin Move, the hand an app has on an area: what it needs to place, pick and find objects from its own code, in
// elements and in CSS pixels from the start and the top of the room inside the area. The engine's own handle, with its
// hooks for the other parts, stays inside the package.

import { freePlace, moveAreaOf as engineOf, type MoveArea, type MoveItem } from "./area.ts";

/** Where an object stands, or is going, from the start and the top of the room inside its area, and its size. */
export interface MovePlace {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** An area, for the app. Get it with moveAreaOf(). */
export interface MoveAreaControl {
  readonly el: HTMLElement;
  /** The objects of the area, not those of the areas inside it. */
  objects(): HTMLElement[];
  picked(): HTMLElement[];
  /** Picks these objects, and only these; an empty list clears the picks. */
  pick(objects: Iterable<HTMLElement>): void;
  placeOf(object: HTMLElement): MovePlace | null;
  /** The names of all objects in the order people read them, as abgin:order tells it. Windows float and don't count. */
  order(): string[];
  /**
   * Moves an object of the area to a place, or brings an element in from elsewhere and moves it there, under the area's
   * rule: in every rule but overlap it goes to the nearest free place. The area sends abgin:move, by "app".
   */
  moveTo(object: HTMLElement, x: number, y: number): void;
  /**
   * Brings an element in, from where it shows now when it shows, and lets it glide to a place: the one given, or the free
   * place nearest the start and the top. It sends no event; returns where it goes.
   */
  add(object: HTMLElement, at?: { readonly x: number; readonly y: number }): MovePlace | null;
  /** Says something to a screen reader, through the area's own live region. */
  announce(text: string): void;
}

const own = (ctrl: MoveArea, el: HTMLElement): MoveItem | null => {
  const item = ctrl.itemOf(el);
  return item?.el === el ? item : null;
};

function placeIn(ctrl: MoveArea, item: MoveItem): MovePlace {
  const { bounds } = ctrl.room();
  const rest = ctrl.restOf(item);
  return { x: rest.x - bounds.x0, y: rest.y - bounds.y0, width: rest.w, height: rest.h };
}

/** The area mounted on an element, or null when moveArea isn't mounted on it. */
export function moveAreaOf(el: Element | null): MoveAreaControl | null {
  const ctrl = engineOf(el);
  if (!ctrl) return null;
  return {
    el: ctrl.el,
    objects: () => ctrl.items().map((item) => item.el),
    picked: () => ctrl.picked().map((item) => item.el),
    pick(objects) {
      ctrl.pick([...objects].flatMap((el) => own(ctrl, el) ?? []));
    },
    placeOf(object) {
      const item = own(ctrl, object);
      return item ? placeIn(ctrl, item) : null;
    },
    order: () => ctrl.order().map((item) => item.name),
    moveTo(object, x, y) {
      const { bounds } = ctrl.measure();
      const to = { x: bounds.x0 + x, y: bounds.y0 + y };
      const item = own(ctrl, object) ?? ctrl.take(object, to.x, to.y);
      if (item) ctrl.place([{ item, ...to }], "app");
    },
    add(object, at) {
      if (!object.isConnected) {
        // Measured where it goes, so it gets a free place of its own size.
        object.style.visibility = "hidden";
        ctrl.el.append(object);
      }
      const { bounds } = ctrl.measure();
      const [x, y] = at
        ? [bounds.x0 + at.x, bounds.y0 + at.y]
        : freePlace(ctrl, object.offsetWidth, object.offsetHeight, []);
      object.style.visibility = "";
      const item = ctrl.take(object, x, y);
      return item ? placeIn(ctrl, item) : null;
    },
    announce(text) {
      ctrl.announce(text);
    },
  };
}
