// Engine benchmark (Phase 09): `pnpm run bench`. One worker, its own configuration (playwright.bench.config.ts), never part of
// the parallel suites. Writes raw samples to ABGIN_BENCH_OUT (default test-results/bench), one file per browser, named by
// ABGIN_BENCH_LABEL and ABGIN_BENCH_RUN. `tools/bench-compare.ts` computes distributions and compares two labels. Headless
// browsers on one machine: evidence for comparisons, not for physical devices (D-59).

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Browser, type BrowserContextOptions, type CDPSession, type Page } from "@playwright/test";

const OUT = process.env["ABGIN_BENCH_OUT"] ?? "test-results/bench";
const LABEL = process.env["ABGIN_BENCH_LABEL"] ?? "current";
const RUN = process.env["ABGIN_BENCH_RUN"] ?? "1";
const COUNTS = [1, 8, 16, 32];
const LIMIT = 60_000;
const ATTEMPTS = 3;
const IMAGE_SCENARIOS = [
  "idle",
  "unrelated",
  "layoutFollow",
  "layoutInsert",
  "scroll",
  "move",
  "press",
  "refresh",
  "theme",
  "app",
] as const;
const METRICS = ["TaskDuration", "ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "LayoutCount"] as const;

interface CompilerTrace {
  traceEvents: { name: string; ph: string; dur?: number }[];
}

interface Bench {
  setup(options: object): Promise<{ ready: number; initMs: number }>;
  run(name: string): Promise<Record<string, unknown>>;
  resources(): Record<string, unknown>;
  stopped(): Promise<number>;
  diagnose(): Record<string, unknown>;
}
declare global {
  interface Window {
    bench: Bench;
  }
}

async function metrics(client: CDPSession | null): Promise<Record<string, number> | null> {
  if (!client) return null;
  const { metrics } = await client.send("Performance.getMetrics");
  return Object.fromEntries(
    metrics.filter((m) => (METRICS as readonly string[]).includes(m.name)).map((m) => [m.name, m.value]),
  );
}

async function heap(client: CDPSession | null): Promise<number | null> {
  if (!client) return null;
  await client.send("HeapProfiler.collectGarbage");
  const { metrics } = await client.send("Performance.getMetrics");
  return metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? null;
}

/** Collects Chromium's parser/compiler events in a separate navigation so tracing does not affect startup samples. */
async function dashboardCompilerTrace(browser: Browser, options: BrowserContextOptions) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    await browser.startTracing(page, { categories: ["devtools.timeline", "v8"], screenshots: false });
    let trace: Buffer;
    try {
      await page.goto("/apps/playground/dist/app.html");
      await page.locator("html[data-ready]").waitFor({ state: "attached" });
    } finally {
      trace = await browser.stopTracing();
    }
    const events = (JSON.parse(trace.toString()) as CompilerTrace).traceEvents;
    const totals: Record<string, { count: number; inclusiveMs: number }> = {};
    for (const { name, ph, dur } of events) {
      if (ph !== "X" || dur === undefined || !/^v8[._].*(?:parse|compile)/i.test(name)) continue;
      const total = (totals[name] ??= { count: 0, inclusiveMs: 0 });
      total.count++;
      total.inclusiveMs += dur / 1000;
    }
    return totals;
  } finally {
    await context.close();
  }
}

/** The step that runs now, for the report of a stalled browser. */
let step = "";

/** What a stalled page still answers: whether frames come, and what the engine is doing. */
async function diagnose(page: Page): Promise<string> {
  const state = page.evaluate(async () => {
    const frame = new Promise((resolve) =>
      requestAnimationFrame(() => {
        resolve(true);
      }),
    );
    const late = new Promise((resolve) =>
      setTimeout(() => {
        resolve(false);
      }, 1000),
    );
    return JSON.stringify({ frames: await Promise.race([frame, late]), ...window.bench.diagnose() });
  });
  const silent = new Promise<string>((resolve) =>
    setTimeout(() => {
      resolve("the page does not answer");
    }, 5000),
  );
  return Promise.race([state.catch(String), silent]);
}

/** Runs a scenario and, in Chromium, adds the main-thread time it caused (seconds in CDP, milliseconds here). */
async function measured(page: Page, client: CDPSession | null, name: string): Promise<Record<string, unknown>> {
  step = name;
  const before = await metrics(client);
  const result = await page.evaluate((name) => window.bench.run(name), name);
  const after = await metrics(client);
  if (!before || !after) return result;
  const main = Object.fromEntries(
    METRICS.map((m) => [m, ((after[m] ?? 0) - (before[m] ?? 0)) * (m === "LayoutCount" ? 1 : 1000)]),
  );
  return { ...result, main };
}

/** A group of scenarios in a page of its own. A browser that stalls is given up after `LIMIT` and the group repeated. */
async function group<T>(
  browser: Browser,
  options: BrowserContextOptions,
  chromium: boolean,
  work: (page: Page, client: CDPSession | null) => Promise<T>,
): Promise<{ value: T; attempts: number }> {
  for (let attempts = 1; ; attempts++) {
    const context = await browser.newContext(options);
    let timer: NodeJS.Timeout | undefined;
    let page: Page | undefined;
    step = "open";
    try {
      const opened = (page = await context.newPage());
      const client = chromium ? await context.newCDPSession(opened) : null;
      if (client) await client.send("Performance.enable");
      const stalled = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`No result after ${String(LIMIT)} ms.`));
        }, LIMIT);
      });
      const running = (async () => {
        await opened.goto("/tests/bench/fixtures/bench.html");
        await opened.locator("html[data-ready]").waitFor({ state: "attached" });
        step = "setup";
        return work(opened, client);
      })();
      return { value: await Promise.race([running, stalled]), attempts };
    } catch (error) {
      console.warn(`Group repeated: step ${step}, ${String(error)}, ${page ? await diagnose(page) : "no page"}`);
      if (attempts >= ATTEMPTS) throw error;
    } finally {
      clearTimeout(timer);
      await Promise.race([context.close(), new Promise((resolve) => setTimeout(resolve, 10_000))]);
    }
  }
}

test("engine benchmark", async ({ browser, contextOptions, baseURL, viewport, deviceScaleFactor }, info) => {
  test.setTimeout(1_200_000);
  const chromium = info.project.name !== "firefox";
  const options: BrowserContextOptions = {
    ...contextOptions,
    ...(baseURL ? { baseURL } : {}),
    viewport,
    ...(deviceScaleFactor ? { deviceScaleFactor } : {}),
  };
  const results: Record<string, unknown> = {};
  const attempts: Record<string, number> = {};
  const add = async (name: string, work: (page: Page, client: CDPSession | null) => Promise<unknown>) => {
    const result = await group(browser, options, chromium, work);
    results[name] = result.value;
    attempts[name] = result.attempts;
  };
  const environment = await group(browser, options, chromium, (page) =>
    page.evaluate(() => ({
      isolated: crossOriginIsolated,
      dpr: devicePixelRatio,
      viewport: [innerWidth, innerHeight],
      userAgent: navigator.userAgent,
    })),
  );
  for (const n of COUNTS)
    await add(`image-${n}`, async (page, client) => {
      const empty = await heap(client);
      const start = await page.evaluate((n) => window.bench.setup({ n }), n);
      const entry: Record<string, unknown> = { start };
      for (const name of IMAGE_SCENARIOS) entry[name] = await measured(page, client, name);
      entry["resources"] = await page.evaluate(() => window.bench.resources());
      entry["heap"] = { empty, running: await heap(client) };
      entry["afterStop"] = await page.evaluate(() => window.bench.stopped());
      return entry;
    });
  for (const source of ["canvas", "video"] as const)
    for (const n of [1, 8, 32])
      await add(`${source}-${n}`, async (page, client) => {
        const start = await page.evaluate(([source, n]) => window.bench.setup({ n: n, source, media: [1280, 720] }), [
          source,
          n,
        ] as const);
        return {
          start,
          continuous: await measured(page, client, "continuous"),
          resources: await page.evaluate(() => window.bench.resources()),
          afterStop: await page.evaluate(() => window.bench.stopped()),
        };
      });
  // A photograph far larger than it is shown.
  await add("large-image-8", async (page) => {
    const start = await page.evaluate(() => window.bench.setup({ n: 8, media: [4000, 3000] }));
    return { start, resources: await page.evaluate(() => window.bench.resources()) };
  });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    join(OUT, `${LABEL}-${info.project.name}-${RUN}.json`),
    `${JSON.stringify({
      schema: "abgin-bench-raw/1",
      label: LABEL,
      run: Number(RUN),
      browser: info.project.name,
      version: browser.version(),
      environment: environment.value,
      attempts,
      results,
    })}
`,
  );
});

test("release scenarios", async ({ browser, contextOptions, baseURL, viewport, deviceScaleFactor }, info) => {
  test.skip(!process.env["ABGIN_RELEASE_BENCH"], "Run production scenarios with pnpm run bench:release.");
  test.setTimeout(240_000);
  const chromium = info.project.name !== "firefox";
  const options: BrowserContextOptions = {
    ...contextOptions,
    ...(baseURL ? { baseURL } : {}),
    viewport,
    ...(deviceScaleFactor ? { deviceScaleFactor } : {}),
  };
  const pages: Record<string, unknown> = {};
  const optical: Record<string, unknown> = {};
  for (const [name, path, ready] of [
    ["standard", "/apps/playground/dist/css-only.html", ".btn-primary"],
    ["single-component", "/tests/bench/fixtures/single-component.html", ".btn-primary"],
    ["dashboard", "/apps/playground/dist/app.html", "html[data-ready]"],
    ["css-glass", "/tests/browser/fixtures/css-only.html", ".btn-primary"],
  ] as const) {
    const context = await browser.newContext(options);
    try {
      const page = await context.newPage();
      const client = chromium ? await context.newCDPSession(page) : null;
      if (client) await client.send("Performance.enable");
      const reqs: string[] = [];
      page.on("request", (request) => {
        if (request.resourceType() === "script") reqs.push(new URL(request.url()).pathname);
      });
      const response = await page.goto(path);
      expect(response?.ok()).toBe(true);
      await page.locator(ready).first().waitFor({ state: "attached" });
      const bootMetrics = await metrics(client);
      const startup = await page.evaluate(async () => {
        const ready = performance.now();
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve();
            });
          });
        });
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        const paints = performance.getEntriesByType("paint").map(({ name, startTime }) => ({ name, startTime }));
        return { readyMs: ready, domInteractiveMs: nav.domInteractive, paints };
      });
      if (name !== "dashboard") expect(reqs).toEqual([]);
      expect(reqs.filter((url) => /(?:engine|webgl-backend)-/.test(url))).toEqual([]);
      pages[name] = { startup, bootMetricsSeconds: bootMetrics, scripts: reqs, heapBytes: await heap(client) };
    } finally {
      await context.close();
    }
  }

  for (const [quality, n] of [
    ["balanced", 8],
    ["ultra", 8],
    ["balanced", 32],
  ] as const) {
    const sample = await group(browser, options, chromium, async (page, client) => {
      const empty = await heap(client);
      const start = await page.evaluate(
        ([n, quality]) => window.bench.setup({ n, quality, source: "canvas" }),
        [n, quality],
      );
      const active = await measured(page, client, "continuous");
      const settling = await measured(page, client, "idle");
      // Backdrop adaptivity can redraw the last source version for up to 60 intervals of 50 ms.
      await page.waitForTimeout(3100);
      const idle = await measured(page, client, "idle");
      expect(idle["counters"]).toMatchObject({ passes: 0, frames: 0, renders: 0, uploads: 0 });
      const resources = await page.evaluate(() => window.bench.resources());
      expect(resources["qualities"]).toEqual([quality]);
      const running = await heap(client);
      const afterStop = await page.evaluate(() => window.bench.stopped());
      expect(afterStop).toBe(0);
      return {
        start,
        active,
        settling,
        idle,
        resources,
        heapBytes: { empty, running, stopped: await heap(client) },
        afterStop,
      };
    });
    optical[`${quality}-${String(n)}`] = sample;
  }

  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    join(OUT, `release-${LABEL}-${info.project.name}-${RUN}.json`),
    `${JSON.stringify(
      {
        version: browser.version(),
        platform: process.platform,
        pages,
        compilerEvents: chromium ? await dashboardCompilerTrace(browser, options) : null,
        optical,
      },
      null,
      2,
    )}\n`,
  );
});
