// Compares the benchmark runs of two versions and writes the distributions (bench-stats.ts).
// Usage: node tools/bench-compare.ts <directory of raw runs> <label before> <label after> <output base name>
// Writes <output>.json (every metric) and <output>.md (the metrics of the report). With one label, use it twice: the
// report then only describes it.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { compare, samplesOf, type Comparison, type RawRun } from "./bench-stats.ts";

const [directory, before, after, output] = process.argv.slice(2);
if (!directory || !before || !after || !output)
  throw new Error("Usage: bench-compare.ts <directory> <before> <after> <output>");

const runs = readdirSync(directory)
  .filter((file) => file.endsWith(".json"))
  .map((file) => JSON.parse(readFileSync(join(directory, file), "utf8")) as RawRun)
  .filter((run) => run.label === before || run.label === after);
const browsers = [...new Set(runs.map((run) => run.browser))].sort();

const metrics: Record<string, Record<string, Comparison>> = {};
for (const browser of browsers) {
  const byLabel = (label: string): Map<string, number[]>[] =>
    runs
      .filter((run) => run.browser === browser && run.label === label)
      .sort((a, b) => a.run - b.run)
      .map((run) => samplesOf(run.results));
  const a = byLabel(before);
  const b = byLabel(after);
  const names = [...new Set([...a, ...b].flatMap((run) => [...run.keys()]))].sort();
  const found: Record<string, Comparison> = {};
  for (const name of names) {
    const pick = (list: Map<string, number[]>[]): number[][] => list.map((run) => run.get(name) ?? []);
    const result = compare(pick(a), pick(b));
    if (result.before.n || result.after.n) found[name] = result;
  }
  metrics[browser] = found;
}

const round = (value: number): number => (Number.isFinite(value) ? Number(value.toPrecision(4)) : value);
const compact = JSON.parse(
  JSON.stringify(metrics, (_, value: unknown) => (typeof value === "number" ? round(value) : value)),
) as typeof metrics;
const environments = Object.fromEntries(
  browsers.map((browser) => {
    const run = runs.find((r) => r.browser === browser);
    // The user agent is the one Playwright's device descriptor sets, not the browser's.
    const environment = Object.entries(run?.environment ?? {}).filter(([key]) => key !== "userAgent");
    return [browser, { ...Object.fromEntries(environment), version: run?.version ?? "" }];
  }),
);
const repeated = runs.flatMap((run) =>
  Object.entries(run.attempts ?? {})
    .filter(([, n]) => n > 1)
    .map(([group, n]) => ({ browser: run.browser, label: run.label, run: run.run, group, attempts: n })),
);
// One metric per line.
const line = (key: string, value: unknown): string => `${JSON.stringify(key)}: ${JSON.stringify(value)}`;
const bodies = Object.entries(compact).map(([browser, found]) => {
  const inner = Object.entries(found).map(([name, value]) => line(name, value));
  return `${JSON.stringify(browser)}: {\n${inner.join(",\n")}\n}`;
});
const parts = [
  line("schema", "abgin-bench/1"),
  line("before", before),
  line("after", after),
  line("environments", environments),
  line("repeated", repeated),
  `"metrics": {\n${bodies.join(",\n")}\n}`,
];
writeFileSync(`${output}.json`, `{\n${parts.join(",\n")}\n}\n`);

// The report: the metrics that answer the questions of QUALITY_STRATEGY.md section 6.
const ROWS: readonly [title: string, pattern: RegExp][] = [
  ["Pass CPU time (ms)", /^image-\d+\/(layoutFollow|layoutInsert|move|press|refresh|theme|app|scroll)\/passMs$/],
  ["Render CPU time within a pass (ms)", /^image-\d+\/(layoutFollow|move|press)\/renderMs$/],
  ["Continuous sources, render CPU time (ms)", /^(canvas|video)-\d+\/continuous\/renderMs$/],
  [
    "Frame interval (ms)",
    /^(image-\d+\/(layoutFollow|layoutInsert|move|press|app)|(canvas|video)-\d+\/continuous)\/interval$/,
  ],
  [
    "Frames drawn in a scenario (the more, the closer to the display rate)",
    /^(image-\d+\/(layoutFollow|layoutInsert|move|press)|(canvas|video)-\d+\/continuous)\/counters\/renders$/,
  ],
  ["Unrelated change, cost (ms)", /^image-\d+\/unrelated\/cost$/],
  ["Main thread (ms per scenario, Chromium)", /^image-\d+\/(layoutFollow|move|app)\/main\/TaskDuration$/],
  ["Idle (renders, frames requested)", /^image-\d+\/idle\/counters\/(renders|frames)$/],
  ["Start (ms)", /\/start\/(initMs|ready)$/],
  ["Uploads and readback (ms in total)", /^large-image-8\/resources\/(uploadMs|readMs)$/],
  [
    "Uploads and reads per run",
    /^((canvas|video)-\d+\/continuous|image-\d+\/(layoutFollow|move))\/counters\/(uploads|uploadMs|reads|readMs)$/,
  ],
  ["Texture bytes", /\/resources\/textureBytes$/],
  ["Heap (bytes, Chromium)", /^image-\d+\/heap\/running$/],
];
const show = (value: number): string =>
  !Number.isFinite(value)
    ? "-"
    : Math.abs(value) >= 1000
      ? Math.round(value).toLocaleString("en-US")
      : value.toFixed(2);
const order = (name: string): string => name.replace(/\d+/g, (n) => n.padStart(4, "0"));
const lines = [
  `# Benchmarks: ${before} and ${after}`,
  "",
  "Medians over all samples, p95 in parentheses. A difference is reported only when every run of one version lies on one",
  "side of every run of the other and the medians differ by more than 5 % (tools/bench-stats.ts). Headless browsers on one",
  "machine: evidence for comparing the two versions, not for physical devices (D-59). Scenarios have a fixed duration, so",
  "counters and main-thread totals grow with the number of frames that could be drawn in it.",
  "",
];
for (const browser of browsers) {
  const found = metrics[browser] ?? {};
  const environment = environments[browser];
  const counts = runs.filter((run) => run.browser === browser);
  lines.push(
    `## ${browser} ${environment?.version ?? ""}`,
    "",
    `Runs: ${String(counts.filter((r) => r.label === before).length)} ${before}, ` +
      `${String(counts.filter((r) => r.label === after).length)} ${after}.`,
    "",
  );
  for (const [title, pattern] of ROWS) {
    const names = Object.keys(found)
      .filter((name) => pattern.test(name))
      .sort((a, b) => order(a).localeCompare(order(b)));
    if (!names.length) continue;
    lines.push(
      `### ${title}`,
      "",
      `| Metric | ${before} | ${after} | Ratio (95 %) | Result |`,
      "| --- | --- | --- | --- | --- |",
    );
    for (const name of names) {
      const c = found[name] as Comparison;
      lines.push(
        `| ${name} | ${show(c.before.median)} (${show(c.before.p95)}) | ${show(c.after.median)} (${show(c.after.p95)}) | ` +
          `${show(c.ratio)} (${show(c.interval[0])} to ${show(c.interval[1])}) | ${c.verdict} |`,
      );
    }
    lines.push("");
  }
}
if (repeated.length)
  lines.push("Groups repeated after a stalled browser:", "", ...repeated.map((r) => `- ${JSON.stringify(r)}`), "");
writeFileSync(`${output}.md`, `${lines.join("\n").trimEnd()}\n`);
console.log(`Wrote ${output}.json and ${output}.md`);
