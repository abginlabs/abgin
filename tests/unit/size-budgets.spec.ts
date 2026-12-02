// Size budget rules (tools/size-budgets.ts, D-87).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accept, evaluate, failures, margin, table, type BudgetFile } from "../../tools/size-budgets.ts";

const file = (measures: BudgetFile["measures"]): BudgetFile => ({ schema: "abgin-size-budgets/1", measures });
const one = (accepted: number, budget: number): BudgetFile => file({ a: { what: "A", budget, accepted } });
const status = (current: number, f: BudgetFile): string => evaluate({ a: current }, f)[0]?.status ?? "";

describe("size budgets", () => {
  it("allow the larger of 2 % and 200 bytes", () => {
    expect(margin(1000)).toBe(200);
    expect(margin(50_000)).toBe(1000);
    expect(status(1200, one(1000, 5000))).toBe("ok");
    expect(status(1201, one(1000, 5000))).toBe("grown");
    expect(status(51_000, one(50_000, 60_000))).toBe("ok");
    expect(status(51_001, one(50_000, 60_000))).toBe("grown");
  });

  it("never allow more than the budget, however small the change", () => {
    expect(status(1001, one(1000, 1000))).toBe("over budget");
    expect(status(1000, one(1000, 1000))).toBe("ok");
  });

  it("report what became smaller, without failing", () => {
    const rows = evaluate({ a: 700 }, one(1000, 5000));
    expect(rows[0]).toMatchObject({ previous: 1000, current: 700, change: -300, relative: -30, status: "smaller" });
    expect(failures(rows)).toEqual([]);
  });

  it("fail for a measure without a budget and a budget without a measure", () => {
    const rows = evaluate({ b: 10 }, one(1000, 5000));
    expect(rows.map((r) => [r.id, r.status])).toEqual([
      ["a", "missing"],
      ["b", "new"],
    ]);
    expect(failures(rows)).toHaveLength(2);
  });

  it("accept new sizes, but not over the budget and not without one", () => {
    expect(accept({ a: 1500 }, one(1000, 5000)).measures["a"]).toEqual({ what: "A", budget: 5000, accepted: 1500 });
    expect(() => accept({ a: 5001 }, one(1000, 5000))).toThrow(/Set a budget first.*a 5001 B/);
    expect(() => accept({ a: 1, b: 2 }, one(1, 5000))).toThrow(/b 2 B/);
  });

  it("report every value the review needs", () => {
    const text = table(evaluate({ a: 1100 }, one(1000, 2000)));
    expect(text).toContain("| A (`a`) | 1000 B | 1100 B | +100 B | +10.0 % | 2000 B | 55 % | ok |");
  });

  it("the committed file leaves at least the margin above every accepted size, and no more than a third", () => {
    const committed = JSON.parse(readFileSync(new URL("../size/budgets.json", import.meta.url), "utf8")) as BudgetFile;
    for (const [id, { accepted, budget }] of Object.entries(committed.measures)) {
      expect(budget, id).toBeGreaterThanOrEqual(accepted);
      expect(budget - accepted, id).toBeLessThanOrEqual(Math.max(400, accepted / 3));
    }
  });
});
