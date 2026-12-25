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

/** An icon that only repeats what the words beside it say. */
const mark = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const task = (name: string, time: string, done = false): string =>
  `<li><label><input type="checkbox" class="checkbox"${done ? " checked" : ""} /><span>${name}</span><time>${time}</time></label></li>`;
const checklist = (look: Look): string =>
  widget(
    "checklist",
    look,
    `<h3 class="widget-title">To do today</h3>
    <p class="widget-value widget-from-m">4 left</p>
    <p class="widget-note widget-from-m">2 of 6 done</p>
    <ul class="widget-detail widget-rows">
      ${task("Send the offer", "9:30", true)}${task("Call the bank", "11:00")}${task("Review designs", "13:00")}${task("Order new chairs", "14:30", true)}${task("Plan next week", "16:00")}${task("Write to Omar", "17:30")}
    </ul>`,
  );

const CHECK = mark('<path d="m5 12.5 4.5 4.5L19 7.5"/>');
const CROSS = mark('<path d="M7 7l10 10M17 7 7 17"/>');
const PERSON = mark('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.5-5.5 7-5.5s6.2 1.5 7 5.5"/>');
const PEN = mark('<path d="M5 19l1-4L16 5l3 3L9 18Z"/>');
const CARD = mark('<rect x="3.5" y="6" width="17" height="12" rx="2.5"/><path d="M4 10.5h16"/>');
const done = (color: string, sign: string, name: string, time: string): string =>
  `<li${color ? ` class="timeline-${color}"` : ""}><span class="timeline-icon" aria-hidden="true">${sign}</span><strong>${name}</strong><time>${time}</time></li>`;
const activity = (look: Look): string =>
  widget(
    "activity",
    look,
    `<h3 class="widget-title">Activity</h3>
    <ol class="timeline widget-rows">
      ${done("success", CHECK, "Mina approved the budget", "4 minutes ago")}${done("primary", PERSON, "Jonas joined the team", "20 minutes ago")}${done("error", CROSS, "Payment 2841 failed", "An hour ago")}${done("", PEN, "Sara renamed Spring sale", "Two hours ago")}${done("success", CARD, "Omar paid invoice 118", "Yesterday, 16:20")}${done("", PEN, "Lena changed the logo", "Yesterday, 11:05")}
    </ol>`,
  );

const letter = (initials: string, name: string, note: string, time: string, fresh = false): string =>
  `<li class="list-item"${fresh ? " data-new" : ""}><span class="list-leading"><span class="avatar" aria-hidden="true">${initials}</span></span><span class="list-content"><span class="list-title">${name}${fresh ? '<span class="visually-hidden">, new</span>' : ""}</span><span class="list-subtitle">${note}</span></span><time class="list-trailing">${time}</time></li>`;
const inbox = (look: Look): string =>
  widget(
    "inbox",
    look,
    `<h3 class="widget-title">Inbox</h3>
    <p class="widget-value">12</p>
    <div class="avatar-group" aria-hidden="true"><span class="avatar">MR</span><span class="avatar">JK</span><span class="avatar">SA</span><span class="avatar">+9</span></div>
    <p class="widget-note">3 new</p>
    <ul class="list list-plain list-xs widget-detail widget-rows">
      ${letter("MR", "Mina Rahimi", "Can you approve the budget?", "9:42", true)}${letter("JK", "Jonas Keller", "The contract is ready to sign", "9:10", true)}${letter("SA", "Sara Ahmadi", "Photos for the new page", "8:55", true)}${letter("LB", "Lena Brandt", "Thanks, that works for me", "Wed")}${letter("OT", "Omar Tahan", "Invoice 118", "Wed")}${letter("EN", "Emi Nakano", "Lunch on Friday?", "Tue")}
    </ul>`,
  );

const alert = (look: Look): string =>
  widget(
    "alert",
    look,
    `<span class="widget-sign">${mark('<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4M12 16.8v.1"/>')}</span>
    <h3 class="widget-title">Storage is almost full</h3>
    <p class="widget-note widget-from-m">New files stop uploading in about two days.</p>
    <ul class="widget-rows widget-from-l">
      <li><span>Used</span><b>460 of 500 GB</b></li><li><span>Biggest</span><b>Videos, 210 GB</b></li>
    </ul>
    <p class="widget-actions"><button class="btn btn-primary btn-sm">Make room</button><button class="btn btn-ghost btn-sm">Later</button></p>`,
  );

const tracker = (look: Look): string =>
  widget(
    "tracker",
    look,
    `<h3 class="widget-title">Order 2841</h3>
    <p class="widget-value">On its way</p>
    <p class="widget-note">Today, 14:00 to 16:00</p>
    <ol class="steps" aria-label="Order 2841">
      <li>Packed</li><li>Sent</li><li aria-current="step">On its way</li><li>Delivered</li>
    </ol>
    <ul class="widget-rows widget-from-l">
      <li><span>Driver</span><b>Paul Vidal</b></li><li><span>To</span><b>12 Garden Street</b></li><li><span>Parcels</span><b>2, one is heavy</b></li>
    </ul>`,
  );

const level = (sign: string, name: string, value: number, color = ""): string =>
  `<li><span class="widget-ring"><meter class="meter meter-circle${color}" value="${String(value)}" style="--ab-meter-value: ${String(value)}" aria-label="${name}"></meter>${sign}</span><b>${String(Math.round(value * 100))}%</b><span>${name}</span></li>`;
const levels = (look: Look): string =>
  widget(
    "levels",
    look,
    `<h3 class="widget-title">Batteries</h3>
    <ul class="widget-rows">
      ${level(mark('<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>'), "Phone", 0.84, " meter-success")}${level(mark('<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19"/>'), "Laptop", 0.62, " meter-success")}${level(mark('<path d="M4 17v-4a8 8 0 0 1 16 0v4"/><rect x="3.5" y="14" width="4" height="6" rx="1.5"/><rect x="16.5" y="14" width="4" height="6" rx="1.5"/>'), "Headset", 0.35, " meter-warning")}${level(mark('<rect x="7" y="7" width="10" height="10" rx="3"/><path d="M9 7l.5-4h5l.5 4M9 17l.5 4h5l.5-4"/>'), "Watch", 0.12, " meter-error")}${level(mark('<path d="M8 3h8l-1 7H9ZM12 10v8M8 21h8"/>'), "Scanner", 0.91, " meter-success")}
    </ul>`,
  );

const TODAY = new Date();
/** A day of this month, as yyyy-mm-dd. */
const dayOf = (day: number): string =>
  `${String(TODAY.getFullYear())}-${String(TODAY.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
const month = (look: Look): string =>
  widget(
    "month",
    { ...look, attributes: `${look.attributes ?? ""} data-marks="${[3, 8, 15, 18, 24, 27].map(dayOf).join(" ")}"` },
    `<h3 class="widget-title"></h3>
    <p class="widget-value"></p>
    <p class="widget-note"></p>
    <div class="widget-detail calendar"><input type="date" aria-label="Day" /></div>`,
  );

const digitalClock = (look: Look): string =>
  widget(
    "digital-clock",
    look,
    `<h3 class="widget-title">Tehran</h3>
    <time class="widget-value"><b>10</b><i>:</i><b>09</b></time>
    <p class="widget-note">Thu, 24 Dec</p>`,
  );

const city = (zone: string, name: string, away: string, time: string, night = false): string =>
  `<li data-time-zone="${zone}"${night ? " data-night" : ""}><b>${name}</b><span>${away}</span><time>${time}</time></li>`;
const worldClocks = (look: Look): string =>
  widget(
    "world-clocks",
    look,
    `<h3 class="widget-title">World clocks</h3>
    <ul class="widget-rows">
      ${city("Europe/Berlin", "Berlin", "-2:30", "07:39")}${city("Asia/Tokyo", "Tokyo", "+5:30", "15:39")}${city("America/New_York", "New York", "-8:30", "01:39", true)}${city("Australia/Sydney", "Sydney", "+7:30", "17:39")}${city("America/Los_Angeles", "Los Angeles", "-11:30, yesterday", "22:39", true)}
    </ul>`,
  );

/** Two digits, each on its own, as the countdown's script writes them. */
const unit = (name: string, value: readonly [tens: number, ones: number]): string =>
  `<span class="countdown-unit" data-unit="${name}"><span class="countdown-value">${value.map((digit) => `<span class="countdown-digit" style="--ab-countdown-digit: ${String(digit)}"></span>`).join("")}</span><span class="countdown-label">${name}</span></span>`;
const countdown = (look: Look): string =>
  widget(
    "countdown",
    look,
    `<h3 class="widget-title">New year sale</h3>
    <div class="countdown" role="timer" aria-label="Time left until the sale" data-countdown-to="2027-01-01T00:00:00Z">
      ${unit("days", [0, 7])}${unit("hours", [1, 3])}${unit("minutes", [5, 0])}${unit("seconds", [2, 4])}
    </div>
    <p class="widget-note">Starts on 1 January</p>`,
  );

/** A picture drawn here, so the page needs no files. An app has photos. */
const drawing = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`;
const COVER = drawing(
  '<defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="oklch(72% 0.19 45)"/><stop offset="1" stop-color="oklch(48% 0.2 330)"/></linearGradient></defs><rect width="400" height="400" fill="url(#a)"/><circle cx="200" cy="215" r="105" fill="oklch(88% 0.15 85)"/><path d="M0 250h400v150H0Z" fill="oklch(34% 0.13 310)"/><path d="M95 275h210M120 305h160M150 335h100" stroke="oklch(80% 0.16 60)" stroke-width="10" stroke-linecap="round"/>',
);
const HILLS = drawing(
  '<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="oklch(74% 0.1 240)"/><stop offset="0.7" stop-color="oklch(90% 0.08 70)"/></linearGradient></defs><rect width="400" height="400" fill="url(#a)"/><circle cx="285" cy="130" r="34" fill="oklch(97% 0.06 95)"/><path d="m0 250 90-95 70 70 85-110 155 150v135H0Z" fill="oklch(58% 0.08 265)"/><path d="m0 300 120-80 110 75 80-50 90 60v95H0Z" fill="oklch(44% 0.08 220)"/><path d="M0 345c90-40 160 20 240-8s120-20 160-6v69H0Z" fill="oklch(34% 0.07 165)"/>',
);
const DESK = drawing(
  '<rect width="400" height="400" fill="oklch(86% 0.06 190)"/><path d="M0 285h400v115H0Z" fill="oklch(66% 0.09 60)"/><rect x="105" y="135" width="190" height="125" rx="12" fill="oklch(28% 0.03 260)"/><rect x="117" y="147" width="166" height="101" rx="5" fill="oklch(70% 0.15 255)"/><path d="M185 260h30v25h-30Z" fill="oklch(28% 0.03 260)"/><rect x="150" y="280" width="100" height="10" rx="5" fill="oklch(28% 0.03 260)"/><path d="M325 285c-22-40-20-90 0-115 20 25 22 75 0 115Z" fill="oklch(55% 0.13 150)"/><rect x="305" y="262" width="40" height="34" rx="6" fill="oklch(94% 0.02 80)"/>',
);

const solid = (path: string): string =>
  `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
const player = (look: Look): string =>
  widget(
    "player",
    { ...look, attributes: `${look.attributes ?? ""} data-playing` },
    `<img class="widget-cover" src="${COVER}" alt="" />
    <h3 class="widget-title">Golden Hour</h3>
    <p class="widget-note">Nora Field</p>
    <div class="widget-time widget-from-m"><progress class="progress" value="0.4" aria-label="Played"></progress><time>1:24</time><time>3:36</time></div>
    <p class="widget-actions"><button class="btn btn-ghost btn-circle btn-sm" aria-label="Back">${solid("M19 6v12L9.5 12ZM5 6h2.5v12H5Z")}</button><button class="btn btn-primary btn-circle btn-sm" aria-label="Pause">${solid("M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z")}</button><button class="btn btn-ghost btn-circle btn-sm" aria-label="Next">${solid("M5 6v12l9.5-6ZM16.5 6H19v12h-2.5Z")}</button></p>`,
  );

/** A widget with a picture behind everything. */
const photo = (look: Look): string =>
  widget(
    "photo",
    look,
    `<h3 class="widget-title">Mount Damavand</h3>
    <p class="widget-note">Two years ago today</p>`,
  ).replace(
    '<div class="widget-body">',
    `<img class="widget-art" src="${HILLS}" alt="A mountain at sunrise" /><div class="widget-body">`,
  );

const story = (look: Look): string =>
  widget(
    "story",
    look,
    `<img class="widget-picture" src="${DESK}" alt="" />
    <h3 class="widget-title">A calmer desk in ten minutes</h3>
    <p class="widget-text widget-from-l">Three small habits that keep the table clear, and the head too.</p>
    <p class="widget-note">Studio blog, 4 minutes</p>`,
  );

const memo = (look: Look): string =>
  widget(
    "memo",
    look,
    `<h3 class="widget-title">For the meeting</h3>
    <p class="widget-text">Ask Mina about the new price list. Show the two drafts, the blue one first. Omar needs an answer on the chairs before noon. Book the big room for Tuesday, and bring the samples from the shelf. Thank Lena for the photos.</p>
    <p class="widget-note">Changed two hours ago</p>`,
  );

const sunMoon = (look: Look): string =>
  widget(
    "sun-moon",
    { ...look, attributes: `${look.attributes ?? ""} data-rise="07:11" data-set="16:58" data-time-zone="Asia/Tehran"` },
    `<h3 class="widget-title">Tehran</h3>
    <p class="widget-value">16:58</p>
    <p class="widget-note" data-for="day">Sunset</p>
    <p class="widget-note" data-for="night">Sunrise</p>
    <div class="widget-way" aria-hidden="true"><i></i></div>
    <ul class="widget-rows widget-from-l">
      <li><span>Sunrise</span><b>07:11</b></li><li><span>Daylight</span><b>9 h 47 min</b></li><li><span>Moon</span><b>Nearly full</b></li>
    </ul>`,
  );

const action = (sign: string, name: string, color: string): string =>
  `<li><button class="tile tile-${color}"><span class="tile-media">${mark(sign)}</span><span class="tile-label">${name}</span></button></li>`;
const quickActions = (look: Look): string =>
  widget(
    "quick-actions",
    look,
    `<h3 class="widget-title">Quick actions</h3>
    <ul class="widget-rows">
      ${action('<path d="M12 5v14M5 12h14"/>', "New order", "primary")}${action('<path d="M6 3.5h9l3.5 3.5v13.5H6Z"/><path d="M9.5 11h5M9.5 15h5"/>', "Invoice", "success")}${action('<path d="M4 5.5h16v11H11l-4.5 3.5v-3.5H4Z"/>', "Message", "warning")}${action('<path d="M12 15V4M8 8l4-4 4 4M5 14v5.5h14V14"/>', "Upload", "error")}${action('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.5-5.5 7-5.5s6.2 1.5 7 5.5"/>', "Customer", "info")}${action('<path d="M5 19V9M12 19V5M19 19v-7"/>', "Report", "neutral")}
    </ul>`,
  );

const control = (sign: string, name: string, note: string, on = false): string =>
  `<li><label><span class="widget-sign">${mark(sign)}</span><b>${name}</b><small>${note}</small><input type="checkbox" role="switch" class="toggle toggle-sm"${on ? " checked" : ""} aria-label="${name}" /></label></li>`;
const switches = (look: Look): string =>
  widget(
    "switches",
    look,
    `<h3 class="widget-title">Office</h3>
    <ul class="widget-rows">
      ${control('<path d="M9 18h6M10 21h4M8.5 14.5a6 6 0 1 1 7 0c-.6.5-.8 1-.8 1.7H9.3c0-.7-.2-1.2-.8-1.7Z"/>', "Lights", "Four lamps", true)}${control('<path d="M12 3v18M4.2 7.5l15.600 9M19.800 7.5l-15.600 9"/>', "Cooling", "Holds 22 degrees")}${control('<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', "Door", "Locked since 18:00", true)}${control('<path d="M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.5a3 3 0 0 1 4 0"/>', "Wi-Fi", "Six people", true)}${control('<path d="M6 9.5a6 6 0 0 1 12 0c0 5 2 6 2 7.5H4c0-1.5 2-2.5 2-7.5ZM10 20h4"/>', "Alarm", "From 20:00")}
    </ul>`,
  );

const face = (initials: string, name: string, role: string, color: string, here = false): string =>
  `<li><span class="indicator indicator-circle indicator-bottom"><span class="avatar avatar-${color}" aria-hidden="true">${initials}</span>${here ? '<span class="indicator-item indicator-success"></span>' : ""}</span><b>${name}${here ? '<span class="visually-hidden">, here now</span>' : ""}</b><small>${role}</small></li>`;
const people = (look: Look): string =>
  widget(
    "people",
    look,
    `<h3 class="widget-title">Team</h3>
    <ul class="widget-rows">
      ${face("MR", "Mina", "Design", "primary", true)}${face("JK", "Jonas", "Sales", "success", true)}${face("SA", "Sara", "Photos", "warning")}${face("OT", "Omar", "Finance", "error", true)}${face("LB", "Lena", "Support", "info")}${face("EN", "Emi", "Design", "neutral", true)}${face("PV", "Paul", "Delivery", "success")}${face("AK", "Aida", "Sales", "error", true)}${face("RT", "Reza", "Code", "primary")}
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
  checklist,
  activity,
  inbox,
  alert,
  tracker,
  levels,
  month,
  "digital-clock": digitalClock,
  "world-clocks": worldClocks,
  countdown,
  player,
  photo,
  story,
  memo,
  "sun-moon": sunMoon,
  "quick-actions": quickActions,
  switches,
  people,
} as const;
export type WidgetName = keyof typeof SPECIMENS;
