// The measuring that components of one page do together (packages/ui/src/together.ts): all of them measure before one of
// them changes the page, so the browser works out its style once and not once for each.

import { afterEach, describe, expect, it, vi } from "vitest";
import { together } from "../../packages/ui/src/together.ts";

const settled = (): Promise<void> => new Promise((done) => setTimeout(done));

describe("together", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("measures everything first, then changes everything, in order", async () => {
    const steps: string[] = [];
    for (const name of ["a", "b", "c"])
      together(() => {
        steps.push(`measure ${name}`);
        return name === "b" ? undefined : () => steps.push(`change ${name}`);
      });
    expect(steps).toEqual([]);
    await settled();
    expect(steps).toEqual(["measure a", "measure b", "measure c", "change a", "change c"]);
  });

  it("gives what is asked for during a change a turn of its own", async () => {
    const steps: string[] = [];
    together(() => () => {
      steps.push("first");
      together(() => () => steps.push("second"));
    });
    await settled();
    expect(steps).toEqual(["first", "second"]);
  });

  it("reports one that fails, and the others still get their turn", async () => {
    const reported = vi.fn();
    vi.stubGlobal("reportError", reported);
    const steps: string[] = [];
    const broken = new Error("no box");
    together(() => {
      throw broken;
    });
    together(() => () => steps.push("changed"));
    await settled();
    expect(steps).toEqual(["changed"]);
    expect(reported).toHaveBeenCalledExactlyOnceWith(broken);
  });
});
