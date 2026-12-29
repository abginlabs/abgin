import { AssertionError } from "node:assert/strict";
import { setTimeout } from "node:timers/promises";

/** How long a job waits for a service that is slow to show what it already took, shared by all of its steps. */
export interface Patience {
  /** Runs `work` until it goes through, it failed too often, or time is up. A failed assertion is never tried again. */
  <T>(label: string, work: () => T | Promise<T>): Promise<T>;
}

/** Thrown by work that has to wait: nothing failed, there is only nothing to see yet. */
export class NotYet extends Error {}

/** Work that really fails, such as a refused command, ends after this many tries. */
const TRIES = 20;

export function createPatience(minutes: number, pause = 10_000): Patience {
  const start = performance.now();
  const end = start + minutes * 60_000;
  return async (label, work) => {
    let failed = 0;
    for (let round = 1; ; round++) {
      try {
        return await work();
      } catch (error) {
        const left = end - performance.now();
        if (!(error instanceof NotYet)) failed++;
        if (error instanceof AssertionError || failed > TRIES || left <= 0) throw error;
        const reason = error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error);
        if (round === 1 || !(error instanceof NotYet)) console.log(`${label}: ${reason} Trying again.`);
        await setTimeout(Math.min(pause, left));
      }
    }
  };
}
