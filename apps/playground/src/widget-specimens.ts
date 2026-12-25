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

const chart = (classes: string, label: string, values: string, attributes = ""): string =>
  `<div class="widget-detail chart ${classes}" data-values="${values}" aria-label="${label}" ${attributes}></div>`;
const trend = (look: Look): string =>
  widget(
    "trend",
    look,
    `<h3 class="widget-title">Revenue</h3>
    <p class="widget-value">$48,200</p>
    <p class="widget-note widget-from-m"><span class="badge badge-sm badge-soft badge-success">+8%</span> this year</p>
    ${chart("chart-line", "Revenue this year", "21000, 24500, 23800, 29000, 33500, 31800, 36200, 39900, 38400, 43100, 45600, 48200", 'data-format="currency:USD" data-labels="Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec"')}`,
  );
const bars = (look: Look): string =>
  widget(
    "bars",
    look,
    `<h3 class="widget-title">Orders</h3>
    <p class="widget-value">1,970</p>
    <p class="widget-note widget-from-m"><span class="badge badge-sm badge-soft badge-success">+12%</span> this week</p>
    ${chart("chart-bars", "Orders this week", "240, 310, 180, 420, 390, 150, 280", 'data-current="last" data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun"')}`,
  );
const breakdown = (look: Look): string =>
  widget(
    "breakdown",
    look,
    `<h3 class="widget-title">Payments</h3>
    <p class="widget-value">52%</p>
    <p class="widget-note">by card</p>
    ${chart("chart-split chart-values", "How people pay", "0.52, 0.26, 0.14, 0.08", 'data-format="percent" data-labels="Card, Cash, Wallet, Other"')}`,
  );
/** Customers by day and hour, most of them on Wednesday afternoon. */
const BUSY = Array.from({ length: 56 }, (_, i) =>
  Math.max(0, 34 - Math.abs((i % 8) - 5) * 7 - Math.abs(Math.floor(i / 8) - 2) * 5 + ((i * 7) % 5)),
).join(", ");
const heatMap = (look: Look): string =>
  widget(
    "heat-map",
    look,
    `<h3 class="widget-title">Busy hours</h3>
    <p class="widget-value">Wed, 14:00</p>
    <p class="widget-note">is the busiest</p>
    ${chart("chart-heat", "Customers by day and hour", BUSY, 'data-columns="9, 10, 11, 12, 13, 14, 15, 16" data-rows="Mon, Tue, Wed, Thu, Fri, Sat, Sun"')}`,
  );

const step = (name: string, value: string, share: number, next?: number): string =>
  `<li style="--ab-funnel-share: ${String(share)}${next === undefined ? "" : `; --ab-funnel-next: ${String(next)}`}"><i></i><span>${name}</span><b>${value}</b></li>`;
const funnel = (look: Look): string =>
  widget(
    "funnel",
    look,
    `<h3 class="widget-title">Conversion</h3>
    <p class="widget-value">16%</p>
    <p class="widget-note">of visits buy</p>
    <ol class="widget-detail widget-rows">
      ${step("Visits", "12,400", 1, 0.62)}${step("Cart", "7,690", 0.62, 0.34)}${step("Checkout", "4,220", 0.34, 0.16)}${step("Orders", "1,980", 0.16)}
    </ol>`,
  );

const place = (name: string, value: string, share: number): string =>
  `<li style="--ab-ranking-share: ${String(share)}"><i></i><span>${name}</span><b>${value}</b></li>`;
const ranking = (look: Look): string =>
  widget(
    "ranking",
    look,
    `<h3 class="widget-title">Top pages</h3>
    <ol class="widget-rows">
      ${place("Home", "8,120", 1)}${place("Pricing", "5,340", 0.66)}${place("Docs", "4,410", 0.54)}${place("Blog", "2,980", 0.37)}${place("About us", "1,620", 0.2)}${place("Jobs", "890", 0.11)}${place("Contact", "540", 0.07)}
    </ol>`,
  );

const gauge = (look: Look): string =>
  widget(
    "gauge",
    look,
    `<h3 class="widget-title">Server load</h3>
    <div class="widget-ring">
      <meter class="meter meter-circle" value="0.68" style="--ab-meter-value: 0.68" aria-label="Server load"></meter>
      <p class="widget-value">68%</p>
      <small>0</small><small>100</small>
    </div>
    <p class="widget-note widget-from-m">Normal, 12 of 18 cores busy</p>`,
  );

const ring = (name: string, value: number, color: string): string =>
  `<meter class="meter meter-circle" value="${String(value)}" style="--ab-meter-value: ${String(value)}; --ab-rings-color: ${color}" aria-label="${name}"></meter>`;
const rings = (look: Look): string =>
  widget(
    "rings",
    look,
    `<h3 class="widget-title">Today's goals</h3>
    <div class="widget-ring">
      ${ring("Sales", 0.82, "var(--ab-color-error)")}${ring("Calls", 0.6, "var(--ab-color-success)")}${ring("Replies", 0.45, "var(--ab-color-info)")}
    </div>
    <ul class="widget-detail widget-rows">
      <li style="--ab-rings-color: var(--ab-color-error)"><span>Sales</span><b>82%</b></li>
      <li style="--ab-rings-color: var(--ab-color-success)"><span>Calls</span><b>60%</b></li>
      <li style="--ab-rings-color: var(--ab-color-info)"><span>Replies</span><b>45%</b></li>
    </ul>`,
  );

export const SPECIMENS = {
  number,
  goal,
  list,
  agenda,
  "service-status": serviceStatus,
  weather,
  trend,
  bars,
  breakdown,
  "heat-map": heatMap,
  funnel,
  ranking,
  gauge,
  rings,
} as const;
export type WidgetName = keyof typeof SPECIMENS;
