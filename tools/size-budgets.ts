// Size budgets (QUALITY_STRATEGY.md "Bundle size", D-87), pure and unit-tested. A measure fails when it exceeds its
// budget, or when it grew by more than the allowed margin over its accepted size (tests/size/budgets.json). The accepted
// sizes are changed only with `pnpm run size --accept`, so every growth beyond the margin is a visible, reviewed change.

export interface BudgetEntry {
  readonly what: string;
  /** Upper bound, Brotli bytes. */
  readonly budget: number;
  /** The accepted size, Brotli bytes. */
  readonly accepted: number;
}

export interface BudgetFile {
  readonly schema: "abgin-size-budgets/1";
  readonly measures: Readonly<Record<string, BudgetEntry>>;
}

export type Status = "ok" | "over budget" | "grown" | "smaller" | "new" | "missing";

export interface Row {
  readonly id: string;
  readonly what: string;
  readonly previous: number | null;
  readonly current: number | null;
  readonly change: number | null;
  /** Percent. */
  readonly relative: number | null;
  readonly budget: number | null;
  readonly status: Status;
}

/** The larger of 2 % and 200 bytes (QUALITY_STRATEGY.md). */
export function margin(accepted: number): number {
  return Math.max(accepted * 0.02, 200);
}

export function evaluate(measured: Readonly<Record<string, number>>, file: BudgetFile): Row[] {
  const ids = [...new Set([...Object.keys(file.measures), ...Object.keys(measured)])];
  return ids.map((id) => {
    const entry = file.measures[id];
    const current = measured[id] ?? null;
    const previous = entry?.accepted ?? null;
    const change = current !== null && previous !== null ? current - previous : null;
    let status: Status = "ok";
    if (!entry) status = "new";
    else if (current === null) status = "missing";
    else if (current > entry.budget) status = "over budget";
    else if (change !== null && change > margin(entry.accepted)) status = "grown";
    else if (change !== null && -change > margin(entry.accepted)) status = "smaller";
    return {
      id,
      what: entry?.what ?? "",
      previous,
      current,
      change,
      relative: change !== null && previous ? (change / previous) * 100 : null,
      budget: entry?.budget ?? null,
      status,
    };
  });
}

/** Rows that fail the check: a measure without an entry, or an entry without a measure, is a failure too. */
export function failures(rows: readonly Row[]): Row[] {
  return rows.filter((row) => row.status !== "ok" && row.status !== "smaller");
}

/** The file with every accepted size replaced by the measured one; refuses sizes over their budget. */
export function accept(measured: Readonly<Record<string, number>>, file: BudgetFile): BudgetFile {
  const over = evaluate(measured, file).filter((row) => row.status === "over budget" || row.status === "new");
  if (over.length)
    throw new Error(
      `Set a budget first (tests/size/budgets.json): ${over.map((r) => `${r.id} ${String(r.current)} B`).join(", ")}`,
    );
  return {
    ...file,
    measures: Object.fromEntries(
      Object.entries(file.measures)
        .filter(([id]) => measured[id] !== undefined)
        .map(([id, entry]) => [id, { ...entry, accepted: measured[id] as number }]),
    ),
  };
}

const bytes = (n: number | null): string => (n === null ? "-" : `${String(n)} B`);

export function table(rows: readonly Row[]): string {
  const signed = (n: number | null, unit: string, digits = 0): string =>
    n === null ? "-" : `${n > 0 ? "+" : ""}${n.toFixed(digits)} ${unit}`;
  return [
    "| Artifact | Previous | Current | Change | Change (%) | Budget | Used | Status |",
    "|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => {
      const used = r.current !== null && r.budget ? `${((r.current / r.budget) * 100).toFixed(0)} %` : "-";
      return `| ${r.what} (\`${r.id}\`) | ${bytes(r.previous)} | ${bytes(r.current)} | ${signed(r.change, "B")} | ${signed(r.relative, "%", 1)} | ${bytes(r.budget)} | ${used} | ${r.status} |`;
    }),
  ].join("\n");
}
