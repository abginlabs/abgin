// The place of a range input's value between its ends, as a part that is dragged needs it: the knob and the line of Compare.

import { enter } from "./enter.ts";

/** Where `value` sits between the input's `min` and `max`, from 0 to 1. */
export function fractionOf(input: HTMLInputElement): number {
  const min = input.min === "" ? 0 : Number(input.min);
  const max = input.max === "" ? 100 : Number(input.max);
  const value = Number.isNaN(input.valueAsNumber) ? (min + max) / 2 : input.valueAsNumber;
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
}

/** Sets the input to the value at `fraction` of its range, snapped to its `step` by the browser; true if it changed. */
export function turnTo(input: HTMLInputElement, fraction: number): boolean {
  const min = input.min === "" ? 0 : Number(input.min);
  const max = input.max === "" ? 100 : Number(input.max);
  const before = input.value;
  // The browser snaps a value it is given to the input's step and range, as it does for a drag of the slider.
  enter(input, String(min + Math.min(1, Math.max(0, fraction)) * (max - min)));
  return input.value !== before;
}
