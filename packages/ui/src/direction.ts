// Direction helpers (COMPONENT_STANDARD.md section 8): what the document direction means for an element, and the mapping
// between logical and physical sides that positioning code needs. CSS uses logical properties and needs none of this.
// Horizontal writing modes only.

export type Direction = "ltr" | "rtl";
export type LogicalSide = "block-start" | "block-end" | "inline-start" | "inline-end";
export type PhysicalSide = "top" | "bottom" | "left" | "right";

/** The computed direction of an element, `dir="auto"` and `direction` in CSS included. Read it when it is needed. */
export function directionOf(element: Element): Direction {
  return getComputedStyle(element).direction === "rtl" ? "rtl" : "ltr";
}

/** `1` when the inline axis points right, `-1` when it points left: multiply inline distances with it. */
export function inlineSign(direction: Direction): 1 | -1 {
  return direction === "rtl" ? -1 : 1;
}

/** The physical side of a logical one. */
export function physicalSide(side: LogicalSide, direction: Direction): PhysicalSide {
  switch (side) {
    case "block-start":
      return "top";
    case "block-end":
      return "bottom";
    case "inline-start":
      return direction === "rtl" ? "right" : "left";
    case "inline-end":
      return direction === "rtl" ? "left" : "right";
  }
}

/** The logical side of a physical one. */
export function logicalSide(side: PhysicalSide, direction: Direction): LogicalSide {
  switch (side) {
    case "top":
      return "block-start";
    case "bottom":
      return "block-end";
    case "left":
      return direction === "rtl" ? "inline-end" : "inline-start";
    case "right":
      return direction === "rtl" ? "inline-start" : "inline-end";
  }
}

/** The side a popup flips to when there is no room. */
export function oppositeSide(side: LogicalSide): LogicalSide {
  switch (side) {
    case "block-start":
      return "block-end";
    case "block-end":
      return "block-start";
    case "inline-start":
      return "inline-end";
    case "inline-end":
      return "inline-start";
  }
}
