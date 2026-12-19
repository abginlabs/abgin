// The Glass check: runs the app scene (device-scene.ts) and the optical scene of the performance lab
// (performance-scene.ts) one after the other in a frame, scrolls each, and says in plain words how smooth it was. Made
// for real phones, where the thresholds of automatic quality have to prove themselves (RENDERING_STRATEGY.md, section 6).
// `?seconds=1` makes the runs shorter, `?software` lets the optical engine use a software GPU (browser tests).

import type { Scene } from "./device-scene.ts";
import type { Lab } from "./performance-scene.ts";

function find(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`missing #${id}`);
  return element;
}

const parameters = new URLSearchParams(location.search);
const seconds = Math.max(0.5, Number(parameters.get("seconds") ?? "4") || 4);
const software = parameters.has("software") ? "&software" : "";

const start = find("start") as HTMLButtonElement;
const copy = find("copy") as HTMLButtonElement;
const status = find("status");
const frame = find("scene") as HTMLIFrameElement;
const results = find("results");
const rows = find("rows");
const summary = find("summary");
const text = find("text") as HTMLTextAreaElement;

interface Run {
  readonly name: string;
  readonly url: string;
  /** Measured with the optical engine of the performance lab. */
  readonly optical?: true;
  /** Automatic quality needs a few seconds to step down. */
  readonly longer?: true;
}

const RUNS: readonly Run[] = [
  { name: "Standard", url: "./device-scene.html?appearance=standard" },
  { name: "Glass", url: "./device-scene.html?appearance=glass" },
  { name: "Glass without blur", url: "./device-scene.html?appearance=glass&transparency=reduced" },
  {
    name: "Optical glass, full quality",
    url: `./performance-scene.html?quality=balanced&surfaces=8${software}`,
    optical: true,
  },
  {
    name: "Optical glass, automatic quality",
    url: `./performance-scene.html?quality=auto&surfaces=8${software}`,
    optical: true,
    longer: true,
  },
];

interface Result {
  readonly run: Run;
  readonly fps: number;
  /** Share of frames that took more than one and a half display frames. */
  readonly slow: number;
  readonly note: string;
}

const nextFrame = (): Promise<number> =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 16.7;
};

/** The display's own frame time: frames of this page while nothing moves, for a second. */
async function displayFrame(): Promise<number> {
  const intervals: number[] = [];
  let previous = await nextFrame();
  const started = previous;
  while (previous - started < 1000) {
    const time = await nextFrame();
    intervals.push(time - previous);
    previous = time;
  }
  return median(intervals);
}

function load(url: string): Promise<Window> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("the scene did not load"));
    }, 20000);
    frame.addEventListener(
      "load",
      () => {
        clearTimeout(timer);
        if (frame.contentWindow) resolve(frame.contentWindow);
        else reject(new Error("the scene has no window"));
      },
      { once: true },
    );
    frame.src = url;
  });
}

const feel = (slow: number): string => (slow <= 0.05 ? "Smooth" : slow <= 0.15 ? "A few hitches" : "Stutters");
const percent = (share: number): string => `${String(Math.round(share * 100))}%`;

const LEVELS: Readonly<Record<string, string>> = {
  balanced: "stayed at full quality",
  economy: "stepped down to fewer pixels",
  lite: "stepped down to the CSS glass",
};

async function measure(run: Run, display: number): Promise<Result> {
  const view = await load(run.url);
  const ms = seconds * 1000 * (run.longer ? 2 : 1);
  let intervals: readonly number[];
  let note = "";
  if (run.optical) {
    // Set by the scene's own script, which may have failed to load.
    const lab = Reflect.get(view, "lab") as Lab | undefined;
    if (!lab) throw new Error("the optical scene did not start");
    await lab.ready;
    intervals = (await lab.measure("scroll", ms)).interval;
    const state = lab.state();
    if (!state.stats) note = "No WebGL 2 here, so this is the CSS glass";
    else if (run.longer) {
      const { level, changes } = state.stats.adaptive;
      note = `Automatic quality ${LEVELS[level] ?? level}${changes > 1 ? ` (${String(changes)} changes)` : ""}`;
    }
  } else {
    const scene = Reflect.get(view, "scene") as Scene | undefined;
    if (!scene) throw new Error("the app scene did not start");
    await scene.ready;
    intervals = await scene.measure(ms);
  }
  const total = intervals.reduce((sum, value) => sum + value, 0);
  const slow = intervals.filter((value) => value > display * 1.5).length / Math.max(1, intervals.length);
  return { run, fps: intervals.length ? (1000 * intervals.length) / total : 0, slow, note };
}

function row(result: Result): HTMLTableRowElement {
  const tr = document.createElement("tr");
  const name = Object.assign(document.createElement("th"), { scope: "row", textContent: result.run.name });
  const cells = [
    String(Math.round(result.fps)),
    percent(result.slow),
    result.note ? `${feel(result.slow)}. ${result.note}.` : feel(result.slow),
  ].map((value) => Object.assign(document.createElement("td"), { textContent: value }));
  tr.append(name, ...cells);
  return tr;
}

/** What the numbers mean, in two or three sentences. */
function explain(byName: ReadonlyMap<string, Result>): string {
  const standard = byName.get("Standard");
  const glass = byName.get("Glass");
  const clear = byName.get("Glass without blur");
  const full = byName.get("Optical glass, full quality");
  const auto = byName.get("Optical glass, automatic quality");
  const said: string[] = [];
  if (standard && glass) {
    if (glass.slow <= standard.slow + 0.05) said.push("Glass scrolls as smoothly as Standard on this device.");
    else {
      said.push(
        `Glass costs this device about ${String(Math.max(1, Math.round(standard.fps - glass.fps)))} frames a second while scrolling.`,
      );
      if (clear && clear.slow <= standard.slow + 0.05)
        said.push("Without the blur it is smooth, so the blur is the cost.");
    }
  }
  if (full && auto) {
    if (full.slow <= 0.05) said.push("The optical engine runs at full quality without trouble.");
    else if (auto.slow <= 0.05) said.push("Full optical quality is too much here, and automatic quality fixed it.");
    else said.push("Automatic quality did not keep the optical engine smooth here. Please send these results.");
  }
  return said.join(" ");
}

function describeDevice(display: number): string[] {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return [
    `Browser: ${navigator.userAgent}`,
    `Screen: ${String(screen.width)} x ${String(screen.height)} at ${String(devicePixelRatio)}x, about ${String(Math.round(1000 / display))} frames a second`,
    `Processors: ${String(navigator.hardwareConcurrency || "unknown")}${nav.deviceMemory ? `, memory about ${String(nav.deviceMemory)} GB` : ""}`,
  ];
}

let wakeLock: { release(): Promise<void> } | null = null;

async function check(): Promise<void> {
  start.disabled = true;
  copy.disabled = true;
  results.hidden = true;
  rows.replaceChildren();
  try {
    // Keeps the screen on; Safari before 16.4 has no wake lock.
    wakeLock = "wakeLock" in navigator ? await navigator.wakeLock.request("screen").catch(() => null) : null;
    frame.hidden = false;
    status.textContent = "Measuring the screen…";
    const display = await displayFrame();
    const done = new Map<string, Result>();
    let renderer = "";
    for (const [i, run] of RUNS.entries()) {
      status.textContent = `Run ${String(i + 1)} of ${String(RUNS.length)}: ${run.name}…`;
      const result = await measure(run, display);
      done.set(run.name, result);
      rows.append(row(result));
      if (run.optical && !renderer) {
        renderer = frame.contentWindow?.lab.state().backend?.renderer ?? "";
      }
    }
    summary.textContent = explain(done);
    text.value = [
      "Abgin Glass check",
      ...describeDevice(display),
      ...(renderer ? [`GPU: ${renderer}`] : []),
      "",
      ...[...done.values()].map(
        (r) =>
          `${r.run.name}: ${String(Math.round(r.fps))} frames a second, ${percent(r.slow)} slow, ${feel(r.slow)}${r.note ? `. ${r.note}` : ""}`,
      ),
      "",
      summary.textContent,
    ].join("\n");
    results.hidden = false;
    copy.disabled = false;
    status.textContent = "Done. Copy the results and send them over.";
  } catch (error) {
    status.textContent = `The check stopped: ${error instanceof Error ? error.message : String(error)}. Reload the page and try again.`;
  } finally {
    frame.hidden = true;
    frame.removeAttribute("src");
    start.disabled = false;
    void wakeLock?.release().catch(() => undefined);
    wakeLock = null;
  }
}

start.addEventListener("click", () => {
  void check();
});

/** Where the page may not write to the clipboard (a page without https, or a frame), the text is selected instead. */
function selectText(): void {
  text.closest("details")?.setAttribute("open", "");
  text.select();
  status.textContent = "Copying isn't allowed here. The text is selected below, so copy it from there.";
}

copy.addEventListener("click", () => {
  if (!("clipboard" in navigator)) {
    selectText();
    return;
  }
  navigator.clipboard.writeText(text.value).then(() => {
    status.textContent = "Copied.";
  }, selectText);
});
