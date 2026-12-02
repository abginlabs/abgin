// Statistics of the benchmarks (tests/bench), pure and unit-tested. A benchmark run is one browser process; the samples
// inside a run are correlated, so two versions are compared by their runs: a difference counts only when the medians of
// all runs of one version lie on one side of all runs of the other, and it is larger than MIN_CHANGE.

export interface Distribution {
  readonly n: number;
  readonly min: number;
  readonly p25: number;
  readonly median: number;
  readonly p75: number;
  readonly p95: number;
  readonly max: number;
}

/** Linear interpolation between the closest ranks of a sorted list. */
export function quantile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return Number.NaN;
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  const a = sorted[low] ?? Number.NaN;
  const b = sorted[Math.min(low + 1, sorted.length - 1)] ?? a;
  return a + (b - a) * (at - low);
}

const ascending = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

export function median(values: readonly number[]): number {
  return quantile(ascending(values), 0.5);
}

export function distribution(values: readonly number[]): Distribution {
  const sorted = ascending(values);
  return {
    n: sorted.length,
    min: sorted[0] ?? Number.NaN,
    p25: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    p75: quantile(sorted, 0.75),
    p95: quantile(sorted, 0.95),
    max: sorted.at(-1) ?? Number.NaN,
  };
}

/** mulberry32: a small deterministic generator, so a report can be reproduced from the same samples. */
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 95 % bootstrap interval of the ratio of the medians of two versions. Runs are drawn with replacement and their samples
 * pooled, so the interval reflects the differences between runs, not only between frames.
 */
export function ratioInterval(
  before: readonly (readonly number[])[],
  after: readonly (readonly number[])[],
  rounds = 2000,
  seed = 1,
): readonly [number, number] {
  const random = randomFrom(seed);
  const draw = (runs: readonly (readonly number[])[]): number => {
    const pooled: number[] = [];
    for (let i = 0; i < runs.length; i++) pooled.push(...(runs[Math.floor(random() * runs.length)] ?? []));
    return median(pooled);
  };
  const ratios: number[] = [];
  for (let i = 0; i < rounds; i++) ratios.push(draw(after) / draw(before));
  const sorted = ascending(ratios);
  return [quantile(sorted, 0.025), quantile(sorted, 0.975)];
}

/** Changes below this share are never reported as a difference. */
export const MIN_CHANGE = 0.05;
/** Runs per version below which no difference is reported. With 5 and 5, separation by chance has p = 2 / 252. */
export const MIN_RUNS = 5;

export type Verdict = "lower" | "higher" | "no difference shown" | "too few runs";

export interface Comparison {
  readonly before: Distribution;
  readonly after: Distribution;
  readonly runs: readonly [number, number];
  readonly beforeRuns: readonly number[];
  readonly afterRuns: readonly number[];
  /** Ratio of the pooled medians, after / before, with its bootstrap interval. */
  readonly ratio: number;
  readonly interval: readonly [number, number];
  readonly verdict: Verdict;
}

/** Compares two versions; every inner list holds the samples of one run. */
export function compare(
  before: readonly (readonly number[])[],
  after: readonly (readonly number[])[],
  rounds = 2000,
): Comparison {
  const a = before.filter((run) => run.length > 0);
  const b = after.filter((run) => run.length > 0);
  const beforeRuns = a.map(median);
  const afterRuns = b.map(median);
  const pooledBefore = distribution(a.flat());
  const pooledAfter = distribution(b.flat());
  const ratio = pooledAfter.median / pooledBefore.median;
  let verdict: Verdict = "no difference shown";
  if (Math.min(a.length, b.length) < MIN_RUNS) verdict = "too few runs";
  else if (Math.max(...afterRuns) < Math.min(...beforeRuns) && ratio < 1 - MIN_CHANGE) verdict = "lower";
  else if (Math.min(...afterRuns) > Math.max(...beforeRuns) && ratio > 1 + MIN_CHANGE) verdict = "higher";
  return {
    before: pooledBefore,
    after: pooledAfter,
    runs: [a.length, b.length],
    beforeRuns,
    afterRuns,
    ratio,
    interval: a.length && b.length ? ratioInterval(a, b, rounds) : [Number.NaN, Number.NaN],
    verdict,
  };
}

/** A raw benchmark file (tests/bench/glass.bench.ts). */
export interface RawRun {
  readonly label: string;
  readonly run: number;
  readonly browser: string;
  readonly version: string;
  readonly environment: Readonly<Record<string, unknown>>;
  readonly attempts?: Readonly<Record<string, number>>;
  readonly results: Readonly<Record<string, unknown>>;
}

/** Every number and list of numbers in a run's results, by path (`image-32/layoutFollow/passMs`). */
export function samplesOf(results: unknown, path = ""): Map<string, number[]> {
  const found = new Map<string, number[]>();
  if (typeof results === "number") {
    if (Number.isFinite(results)) found.set(path, [results]);
  } else if (Array.isArray(results)) {
    if (results.length && results.every((v) => typeof v === "number")) found.set(path, results);
  } else if (typeof results === "object" && results !== null) {
    for (const [key, value] of Object.entries(results))
      for (const [name, samples] of samplesOf(value, path ? `${path}/${key}` : key)) found.set(name, samples);
  }
  return found;
}
