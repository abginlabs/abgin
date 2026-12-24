// The markup of every widget except the clock, as its page in docs/widgets/ shows it. The icons are simple drawings of
// this page: an app brings its own.

export interface Look {
  readonly size: "s" | "m" | "l";
  /** Turns the widget into one color; `sweep` and `glow` make a gradient of it. */
  readonly color?: string;
  readonly gradient?: "sweep" | "glow";
  readonly turn?: number;
  readonly attributes?: string;
}

const icon = (label: string, body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${label}">${body}</svg>`;
const SUN = icon(
  "Sunny",
  '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
);
const CLOUD = icon(
  "Cloudy",
  '<path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 11.2 4 4 0 0 1 17.5 19Z" fill="currentColor"/>',
);
const RAIN = icon(
  "Rain",
  '<path d="M7 15a4 4 0 0 1-.6-8A5.6 5.6 0 0 1 17.6 8 3.6 3.6 0 0 1 17 15Z" fill="currentColor"/><path d="M8 19l-.7 2M12.4 19l-.7 2M16.8 19l-.7 2"/>',
);
const MOON = icon("Clear night", '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" fill="currentColor"/>');

function widget(name: string, { size, color, gradient, turn, attributes = "" }: Look, body: string): string {
  const style = [color && `--ab-widget-color: ${color}`, turn && `--ab-widget-turn: ${String(turn)}`].filter(Boolean);
  const tint = color ? ` data-theme="tint" style="${style.join("; ")}"` : "";
  return `<article class="card widget widget-${size}${gradient ? ` widget-${gradient}` : ""} widget-${name}" data-surface="bar"${tint} ${attributes}><div class="widget-body">${body}</div></article>`;
}

const share = (name: string, value: number, text: string): string =>
  `<li><span>${name}</span><meter class="meter meter-sm" value="${String(value)}" aria-label="${name}"></meter><b>${text}</b></li>`;
const number = (look: Look): string =>
  widget(
    "number",
    look,
    `<h3 class="widget-title">Sales today</h3>
    <p class="widget-value">$12,480</p>
    <p class="widget-note"><span class="badge badge-sm badge-soft badge-success">+12%</span> in a day</p>
    <ul class="widget-detail widget-rows">
      ${share("Website", 0.62, "$7,740")}${share("App", 0.27, "$3,370")}${share("Shops", 0.08, "$998")}${share("Partners", 0.03, "$372")}
    </ul>`,
  );

const goal = (look: Look): string =>
  widget(
    "goal",
    look,
    `<h3 class="widget-title">Monthly goal</h3>
    <div class="widget-ring">
      <meter class="meter meter-circle" value="0.72" style="--ab-meter-value: 0.72" aria-label="Monthly goal"></meter>
      <p class="widget-value">72%</p>
    </div>
    <p class="widget-note widget-from-m">$72k of $100k, 8 days left</p>`,
  );

const order = (initials: string, name: string, note: string, value: string): string =>
  `<li class="list-item"><span class="list-leading"><span class="avatar" aria-hidden="true">${initials}</span></span><span class="list-content"><span class="list-title">${name}</span><span class="list-subtitle">${note}</span></span><span class="list-trailing">${value}</span></li>`;
const list = (look: Look): string =>
  widget(
    "list",
    look,
    `<h3 class="widget-title">Latest orders</h3>
    <ul class="list list-plain list-xs widget-rows">
      ${order("MR", "Mina Rahimi", "Two chairs, a minute ago", "$240")}${order("JK", "Jonas Keller", "Desk lamp, 8 minutes ago", "$58")}${order("SA", "Sara Ahmadi", "Bookshelf, 20 minutes ago", "$310")}${order("LB", "Lena Brandt", "Rug, an hour ago", "$125")}${order("OT", "Omar Tahan", "Coffee table, an hour ago", "$180")}${order("EN", "Emi Nakano", "Two pillows, two hours ago", "$36")}${order("PV", "Paul Vidal", "Mirror, three hours ago", "$92")}
    </ul>`,
  );

const event = (name: string, time: string, color = "", now = false): string =>
  `<li${color ? ` style="--ab-agenda-color: ${color}"` : ""}${now ? ' aria-current="time"' : ""}><b>${name}</b><time>${time}</time></li>`;
const agenda = (look: Look): string =>
  widget(
    "agenda",
    look,
    `<h3 class="widget-title">Thursday</h3>
    <p class="widget-value">24</p>
    <p class="widget-note widget-from-m">6 events</p>
    <ol class="widget-detail widget-rows">
      ${event("Design review", "10:00 to 11:00", "", true)}${event("Lunch with Sara", "12:30 to 13:30", "var(--ab-color-success)")}${event("Release 0.5", "15:00 to 15:30", "var(--ab-color-warning)")}${event("Call with Berlin", "16:00 to 16:45")}${event("Gym", "18:30 to 19:30", "var(--ab-color-success)")}${event("Dinner", "20:00 to 21:30", "var(--ab-color-success)")}
    </ol>`,
  );

const DAYS = 14;
function service(
  name: string,
  status: string,
  value: string,
  bad: Readonly<Record<number, "slow" | "down">> = {},
): string {
  const days = Array.from({ length: DAYS }, (_, i) => `<i${bad[i] ? ` data-level="${bad[i]}"` : ""}></i>`).join("");
  return `<li><span class="status status-${status}" aria-hidden="true"></span><b>${name}</b><span class="widget-days" aria-hidden="true">${days}</span><span>${value}</span></li>`;
}
const serviceStatus = (look: Look): string =>
  widget(
    "service-status",
    look,
    `<h3 class="widget-title">Services</h3>
    <p class="widget-value">One is slow</p>
    <p class="widget-note">A minute ago</p>
    <ul class="widget-detail widget-rows">
      ${service("Payments", "away", "Slow", { 6: "slow", 13: "slow" })}${service("Website", "online", "Works")}${service("API", "online", "Works", { 9: "down" })}${service("Search", "online", "Works")}${service("Email", "online", "Works", { 3: "slow" })}
    </ul>`,
  );

const hour = (time: string, sky: string, degrees: number): string =>
  `<li><time>${time}</time>${sky}<b>${String(degrees)}°</b></li>`;
const day = (name: string, sky: string, low: number, high: number): string =>
  `<li><b>${name}</b>${sky}<span>${String(low)}°</span><i style="--ab-weather-low: ${String((low - 9) / 18)}; --ab-weather-high: ${String((high - 9) / 18)}"></i><b>${String(high)}°</b></li>`;
const weather = (look: Look): string =>
  widget(
    "weather",
    look,
    `<h3 class="widget-title">Tehran</h3>
    <span class="widget-sky" aria-hidden="true">${SUN}</span>
    <p class="widget-value">21°</p>
    <p class="widget-note">Sunny, 13° to 24°</p>
    <ul class="widget-detail widget-hours">
      ${hour("14", SUN, 23)}${hour("16", SUN, 24)}${hour("18", CLOUD, 21)}${hour("20", MOON, 17)}
    </ul>
    <ul class="widget-rows widget-days">
      ${day("Fri", SUN, 13, 25)}${day("Sat", CLOUD, 14, 22)}${day("Sun", RAIN, 11, 17)}${day("Mon", RAIN, 9, 15)}${day("Tue", SUN, 12, 27)}
    </ul>`,
  );

export const SPECIMENS = { number, goal, list, agenda, "service-status": serviceStatus, weather } as const;
export type WidgetName = keyof typeof SPECIMENS;
