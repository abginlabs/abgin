// Measuring many components at once. A component that changes the page and then measures it makes the browser work out
// the style of the whole page again; a hundred of them, a hundred times. Here they wait for each other: all of them
// measure first, on one page that holds still, and then all of them change it.

/** Measures, changes nothing, and returns the change to make, if any. */
export type Measure = () => (() => void) | undefined;

let waiting: Measure[] = [];

function guarded<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch (error) {
    // One that fails doesn't keep the others from their turn.
    reportError(error);
    return undefined;
  }
}

/**
 * Runs `measure` with every other one asked for in the same task, before the browser paints: first all of them, then
 * the changes they return, in order.
 */
export function together(measure: Measure): void {
  if (waiting.push(measure) > 1) return;
  queueMicrotask(() => {
    const all = waiting;
    waiting = [];
    for (const change of all.map((each) => guarded(each))) if (change) guarded(change);
  });
}
