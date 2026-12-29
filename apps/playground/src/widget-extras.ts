// What several widgets share, for the widgets page and the browser tests: a whole widget as a link, stacks, and the tiny
// widgets (docs/widgets/README.md, stack.md and tiny.md).

/** The widget with its title as a link, which covers all of it. */
export const linked = (html: string, href = "#open"): string =>
  html.replace(/(<h3 class="widget-title">)([\s\S]*?)(<\/h3>)/, `$1<a href="${href}">$2</a>$3`);

/** Several widgets in the place of one. */
export const stack = (id: string, name: string, size: "s" | "m" | "l", widgets: readonly string[]): string =>
  `<section class="carousel widget-stack widget-${size}" aria-roledescription="carousel" aria-label="${name}">
    <div class="carousel-track" tabindex="0">
      ${widgets
        .map(
          (widget, i) =>
            `<div class="carousel-item" id="${id}-${String(i + 1)}" role="group" aria-label="${String(i + 1)} of ${String(widgets.length)}">${widget}</div>`,
        )
        .join("")}
    </div>
    <nav class="page-control" aria-label="${name}">
      ${widgets.map((_, i) => `<a class="page-control-dot" href="#${id}-${String(i + 1)}" aria-label="${String(i + 1)} of ${String(widgets.length)}"${i ? "" : ' aria-current="true"'}></a>`).join("")}
    </nav>
  </section>`;

const icon = (path: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const ICONS = {
  bag: icon("M6 8h12l1 12H5ZM9 8V7a3 3 0 0 1 6 0v1"),
  sun: icon(
    "M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4",
  ),
  up: icon("m4 16 5-5 4 4 7-8M15 7h5v5"),
  check: icon("m5 12.5 4.5 4.5L19 7.5"),
  day: icon("M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM4 10h16M9 3v4M15 3v4"),
};

interface TinyLook {
  readonly color?: string | undefined;
}
type Tiny = (look?: TinyLook) => string;
export const TINY_COLORS = ["oklch(58% 0.19 262)", "oklch(62% 0.2 25)", "oklch(82% 0.15 85)", "oklch(58% 0.15 160)"];

const tiny =
  (classes: string, body: string, attributes = ""): Tiny =>
  ({ color } = {}) =>
    `<article class="card widget widget-${classes}" data-surface="bar"${attributes}${color ? ` data-theme="tint" style="--ab-widget-color: ${color}"` : ""}><div class="widget-body">${body}</div></article>`;
const title = (words: string): string => `<h3 class="widget-title">${words}</h3>`;

export const CIRCLES: Readonly<Record<string, Tiny>> = {
  goal: tiny(
    "circle",
    `${title("Goal")}<meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Goal"></meter><p class="widget-value">72%</p>`,
  ),
  orders: tiny("circle", `${title("Orders today")}${ICONS.bag}<p class="widget-value">38</p>`),
  weather: tiny("circle", `${title("Weather")}${ICONS.sun}<p class="widget-value">21°</p>`),
  date: tiny("circle", `${title("Today")}<p class="widget-note">Tue</p><p class="widget-value">29</p>`),
  clock: tiny(
    "circle widget-analog-clock",
    `${title("Tehran")}<div class="widget-dial" role="img" aria-label="Clock"><i class="widget-hand widget-hand-hour"></i><i class="widget-hand widget-hand-minute"></i></div>`,
    ' data-time-zone="Asia/Tehran"',
  ),
};

export const STRIPS: Readonly<Record<string, Tiny>> = {
  sales: tiny(
    "strip",
    `${ICONS.up}${title("Sales")}<p class="widget-value">$12,480</p><p class="widget-note">+12%</p>`,
  ),
  visitors: tiny(
    "strip",
    `${title("Visitors")}<svg class="widget-spark" viewBox="0 0 56 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 16 9 12l8 2 8-6 8 2 8-5 7 2 7-5"/></svg><p class="widget-value">24.8k</p>`,
  ),
  upload: tiny(
    "strip",
    `<i class="widget-fill" style="--ab-strip-share: 0.64"></i>${title("Uploading 3 files")}<p class="widget-value">64%</p>`,
  ),
  status: tiny("strip", `${ICONS.check}${title("All systems work")}`),
  next: tiny("strip", `${ICONS.day}${title("Design review")}<p class="widget-note">in 12 min</p>`),
  people: tiny(
    "strip",
    `<div class="avatar-group avatar-xs"><span class="avatar">A</span><span class="avatar">L</span><span class="avatar">M</span></div>${title("3 online")}`,
  ),
};
