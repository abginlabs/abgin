// The app scene of the Glass check (device-check.ts). `?appearance=glass` turns glass on, `&transparency=reduced` takes
// the blur away. The check page scrolls it with `window.scene.measure()` and reads the time between frames.

const parameters = new URLSearchParams(location.search);
const root = document.documentElement;
root.dataset["appearance"] = parameters.get("appearance") === "glass" ? "glass" : "standard";
if (parameters.get("transparency") === "reduced") root.dataset["transparency"] = "reduced";

export interface Scene {
  readonly ready: Promise<void>;
  /** Scrolls down and up at an even speed for `ms` milliseconds, and returns the time between frames. */
  measure(ms: number): Promise<number[]>;
}

declare global {
  interface Window {
    scene: Scene;
  }
}

const NOTES = [
  "Twelve photos from a weekend by the sea.",
  "The light was best just after six.",
  "Shared with three people.",
  "Edited on the train home.",
];

const list = document.getElementById("list");
for (let i = 0; i < 40 && list; i++) {
  const card = document.createElement("article");
  card.className = "card";
  const tile = document.createElement("div");
  tile.className = "scene-tile";
  tile.style.setProperty("--scene-hue", String((i * 47) % 360));
  const body = document.createElement("div");
  body.className = "card-body";
  const title = Object.assign(document.createElement("h2"), {
    className: "card-title",
    textContent: `Album ${String(i + 1)}`,
  });
  const note = Object.assign(document.createElement("p"), { textContent: NOTES[i % NOTES.length] ?? "" });
  const actions = document.createElement("div");
  actions.className = "card-actions";
  actions.append(
    Object.assign(document.createElement("button"), { type: "button", className: "btn btn-sm", textContent: "Share" }),
    Object.assign(document.createElement("button"), {
      type: "button",
      className: "btn btn-sm btn-primary",
      textContent: "Open",
    }),
  );
  body.append(title, note, actions);
  card.append(tile, body);
  list.append(card);
}

const frame = (): Promise<number> =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

/** Scroll speed, in CSS pixels per millisecond: a brisk flick through a list. */
const SPEED = 1.2;

async function measure(ms: number): Promise<number[]> {
  const end = Math.max(1, root.scrollHeight - innerHeight);
  const intervals: number[] = [];
  let previous = await frame();
  const start = previous;
  while (previous - start < ms) {
    // Down and back up, by the clock, so a slow frame jumps further instead of slowing the scroll.
    const travel = ((previous - start) * SPEED) % (2 * end);
    scrollTo(0, travel <= end ? travel : 2 * end - travel);
    const time = await frame();
    intervals.push(time - previous);
    previous = time;
  }
  scrollTo(0, 0);
  return intervals;
}

window.scene = {
  ready: document.fonts.ready
    .then(frame)
    .then(frame)
    .then(() => undefined),
  measure,
};
