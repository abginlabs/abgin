// The blocks of the grouping check page: one for each Gestalt principle, made of real components, with what to look for
// in plain words. The markup is what an application would write: every gap in it is a component's own, and the only
// layout is Abgin's stack. Development only.

export interface Block {
  readonly id: string;
  readonly name: string;
  /** What people do, by the principle. */
  readonly idea: string;
  /** What to look for here. */
  readonly look: string;
  readonly parts: readonly (readonly [caption: string, html: string])[];
}

const icon = (name: string): string => `<span class="icon" data-icon="${name}"></span>`;

function field(id: string, label: string, value: string, hint = ""): string {
  const described = hint ? ` aria-describedby="${id}-hint"` : "";
  const below = hint ? `<p class="field-hint" id="${id}-hint">${hint}</p>` : "";
  return `<div class="field"><label class="field-label" for="${id}">${label}</label>
    <input class="input" id="${id}" value="${value}"${described} />${below}</div>`;
}

function row(title: string, options: { icon?: string; trailing?: string; subtitle?: string } = {}): string {
  const leading = options.icon ? `<span class="list-leading"><span data-icon="${options.icon}"></span></span>` : "";
  const subtitle = options.subtitle ? `<span class="list-subtitle">${options.subtitle}</span>` : "";
  const trailing = options.trailing ? `<span class="list-trailing">${options.trailing}</span>` : "";
  return `<li><a class="list-row" href="#blocks">${leading}
    <span class="list-content"><span class="list-title">${title}</span>${subtitle}</span>${trailing}
    <span class="list-chevron" aria-hidden="true"></span></a></li>`;
}

const section = (id: string, title: string, rows: string, footer = ""): string =>
  `<section class="list-section" aria-labelledby="${id}"><h4 id="${id}" class="list-header">${title}</h4>
    <ul class="list">${rows}</ul>${footer ? `<p class="list-footer">${footer}</p>` : ""}</section>`;

/** Radio buttons or checkboxes that look like `kind`; the one at `on` is chosen. */
const options = (kind: string, type: string, name: string, words: readonly string[], on = 0): string =>
  words
    .map(
      (word, i) =>
        `<label class="${kind}"><input type="${type}" name="${name}" value="${word}"${i === on ? " checked" : ""} /> ${word}</label>`,
    )
    .join("");

const inline = (kind: string, attributes: string, label: string): string =>
  `<label class="field-inline"><input class="${kind}" ${attributes} /><span class="field-label">${label}</span></label>`;

const dialog = (kind: string, id: string, title: string, text: string, actions: string): string =>
  `<dialog class="modal ${kind} g-open" open id="${id}" aria-labelledby="${id}-title">
    <form class="modal-box" method="dialog"><h4 class="modal-title" id="${id}-title">${title}</h4><p>${text}</p>
    <div class="modal-actions">${actions}</div></form></dialog>`;

const accordion = (name: string, items: readonly (readonly [string, string])[], open = false): string =>
  `<div class="accordion">${items
    .map(
      ([question, answer], i) =>
        `<details class="accordion-item" name="${name}"${open && !i ? " open" : ""}><summary>${question}</summary><p>${answer}</p></details>`,
    )
    .join("")}</div>`;

const CHECKOUT = `<form class="card"><div class="card-body">
  <h4 class="card-title">Checkout</h4>
  <div class="stack stack-lg">
  <fieldset class="field"><legend class="field-label">Contact</legend>
    ${field("name", "Name", "Mina Rahimi")}
    ${field("email", "Email", "mina@example.com", "The receipt goes here.")}
  </fieldset>
  <fieldset class="field"><legend class="field-label">Card</legend>
    ${field("number", "Card number", "0000 0000 0000 0000")}
    ${field("expiry", "Expiry", "09 / 28")}
    ${inline("checkbox", `type="checkbox" checked`, "Save this card")}
  </fieldset>
  <div class="card-actions">
    <button type="submit" class="btn btn-primary">Pay $24</button>
    <button type="button" class="btn btn-ghost">Back</button>
  </div>
  </div>
</div></form>`;

const FILTERS = `<div class="stack">
  <fieldset class="field"><legend class="field-label">Size</legend>
    <div class="chip-group">${options("chip", "radio", "size", ["Small", "Medium", "Large"], 1)}</div></fieldset>
  <fieldset class="field"><legend class="field-label">Color</legend>
    <div class="chip-group">${options("chip", "checkbox", "color", ["Sand", "Moss", "Ink", "Clay"], 1)}</div></fieldset>
</div>`;

const SETTINGS =
  section(
    "connect",
    "Connections",
    row("Wi-Fi", { icon: "wifi", trailing: "Home" }) + row("Bluetooth", { icon: "bluetooth", trailing: "On" }),
    "Turn both off to save battery.",
  ) +
  section(
    "alerts",
    "Alerts",
    row("Notifications", { icon: "bell-bold" }) + row("Focus", { icon: "moon", trailing: "Off" }),
  );

const TILES = `<fieldset class="tile-group"><legend class="visually-hidden">Level</legend>
  <label class="tile"><input type="radio" name="level" value="easy" checked />
    <span class="tile-media" aria-hidden="true"><span data-icon="leaf"></span></span>
    <span class="tile-label">Easy</span></label>
  <label class="tile"><input type="radio" name="level" value="hard" />
    <span class="tile-media" aria-hidden="true"><span data-icon="chart"></span></span>
    <span class="tile-label">Hard</span></label>
</fieldset>`;

const CHOSEN = `<div class="stack">
  ${inline("checkbox", `type="checkbox" checked`, "Checkbox")}
  ${inline("radio", `type="radio" name="one" checked`, "Radio")}
  <div class="chip-group">${options("chip", "checkbox", "chips", ["Chosen", "Not chosen"])}</div>
  ${TILES}
  <div class="stack stack-horizontal">
    <button type="button" class="btn btn-square" aria-pressed="true" aria-label="Bold"><b>B</b></button>
    <button type="button" class="btn btn-square" aria-pressed="false" aria-label="Italic"><i>I</i></button>
    <div class="join" role="group" aria-label="View">
      <button type="button" class="btn join-item" aria-pressed="true">Day</button>
      <button type="button" class="btn join-item" aria-pressed="false">Week</button>
    </div>
  </div>
</div>`;

/** On and off beside each other: which is which has to be clear without the other one. */
const ON_OFF = `<div class="stack">
  ${inline("toggle", `type="checkbox" role="switch" switch checked`, "On")}
  ${inline("toggle", `type="checkbox" role="switch" switch`, "Off")}
  <fieldset class="segmented" aria-label="View">${options("segmented-item", "radio", "view", ["List", "Grid"])}</fieldset>
  <fieldset class="segmented" aria-label="Range">
    ${options("segmented-item", "radio", "range", ["Day", "Week", "Month"], 1)}</fieldset>
</div>`;

const CHOSEN_ROWS = `<div class="stack">
  <ul class="menu" role="listbox" aria-label="Sort by">
    <li class="menu-item" role="option" aria-selected="true">Newest</li>
    <li class="menu-item" role="option" aria-selected="false">Oldest</li>
  </ul>
  <table class="table"><tbody>
    <tr aria-selected="true"><td>1042</td><td>$24</td></tr>
    <tr aria-selected="false"><td>1043</td><td>$8</td></tr></tbody></table>
  <div class="calendar"><input type="date" name="day" value="2026-12-18" aria-label="Day" /></div>
</div>`;

const HERE = `<div class="stack">
  <nav class="navbar" aria-label="Site"><ul class="navbar-items">
    <li><a class="navbar-link" href="#blocks" aria-current="page">Docs</a></li>
    <li><a class="navbar-link" href="#blocks">Blog</a></li>
    <li><button type="button" class="navbar-link navbar-mega" popovertarget="here-mega">Guides</button>
      <div class="navbar-mega-panel" popover id="here-mega"><section class="navbar-mega-group" aria-labelledby="here-mega-start">
        <h2 class="navbar-mega-title" id="here-mega-start">Start</h2><ul class="navbar-mega-list">
          <li><a class="navbar-mega-link" href="#blocks">Install <span class="navbar-mega-note">Two lines</span></a></li>
          <li><a class="navbar-mega-link" href="#blocks">Themes</a></li></ul></section></div></li></ul></nav>
  <div class="tabs"><div class="tabs-list" role="tablist" aria-label="Account">
    <button type="button" class="tab" role="tab" aria-selected="true">Profile</button>
    <button type="button" class="tab" role="tab" aria-selected="false">Security</button>
  </div></div>
  <nav aria-label="Section"><ul class="menu">
    <li><a class="menu-item" href="#blocks" aria-current="page">Overview</a></li>
    <li><a class="menu-item" href="#blocks">Members</a></li>
  </ul></nav>
  <nav class="sidebar sidebar-floating" aria-label="Library"><ul class="sidebar-menu">
    <li><a class="sidebar-item" href="#blocks" aria-current="page"><span class="sidebar-label">Albums</span></a></li>
    <li><a class="sidebar-item" href="#blocks"><span class="sidebar-label">Artists</span></a></li>
  </ul></nav>
  <nav class="toc" aria-label="On this page"><ol class="toc-list">
    <li><a class="toc-part" href="#blocks" aria-current="location">Water</a></li>
    <li><a class="toc-part" href="#blocks">Light</a></li></ol></nav>
  <ul class="tree" aria-label="Files">
    <li><button type="button" class="tree-item" aria-current="true">card.ts</button></li>
    <li><button type="button" class="tree-item">main.ts</button></li></ul>
  <nav class="pagination" aria-label="Pages"><ul>
    <li><a href="#blocks" aria-current="page">1</a></li><li><a href="#blocks">2</a></li><li><a href="#blocks">3</a></li>
  </ul></nav>
</div>`;

const PICK = `<section class="list-section" role="radiogroup" aria-labelledby="theme-pick"><h4 id="theme-pick" class="list-header">Theme</h4>
  <ul class="list">${["Light", "Dark", "Like the system"]
    .map(
      (word, i) =>
        `<li><label class="list-row"><span class="list-content"><span class="list-title">${word}</span></span><input class="list-check" type="radio" name="theme-pick" value="${word}"${i === 1 ? " checked" : ""} /></label></li>`,
    )
    .join("")}</ul></section>`;

const GROUPED_TOOLBAR = `<div class="toolbar" role="toolbar" aria-label="Text">
  <div role="group" aria-label="Style">
    <button type="button" class="btn btn-soft btn-square" aria-label="Bold"><b>B</b></button>
    <button type="button" class="btn btn-soft btn-square" aria-label="Italic"><i>I</i></button>
  </div>
  <div role="group" aria-label="History">
    <button type="button" class="btn btn-soft">Undo</button>
    <button type="button" class="btn btn-soft">Redo</button>
  </div>
</div>`;

const SIDEBAR = `<nav class="sidebar sidebar-floating" aria-label="Library">
  <h4 class="sidebar-title">Library</h4>
  <ul class="sidebar-menu">${["Albums", "Artists"].map((word, i) => `<li><a class="sidebar-item" href="#blocks"${i ? "" : ` aria-current="page"`}><span class="sidebar-label">${word}</span></a></li>`).join("")}</ul>
  <h4 class="sidebar-title">Playlists</h4>
  <ul class="sidebar-menu">${["Morning", "Focus"].map((word) => `<li><a class="sidebar-item" href="#blocks"><span class="sidebar-label">${word}</span></a></li>`).join("")}</ul>
</nav>`;

const ACTIONS = `<dialog class="sheet sheet-actions g-open" open id="draft" aria-labelledby="draft-title">
  <form class="sheet-body" method="dialog">
    <h4 id="draft-title" class="sheet-title">Save this draft?</h4><p>You can finish it later from Drafts.</p>
    <button class="btn btn-soft btn-error" value="delete">Delete draft</button>
    <button class="btn btn-soft btn-primary" value="save">Save draft</button>
    <button class="btn btn-soft" value="cancel">Cancel</button>
  </form></dialog>`;

const DANGER = `<div class="stack">
  <div class="stack stack-horizontal">
    <button type="button" class="btn btn-error">Delete</button>
    <button type="button" class="btn btn-soft btn-error">Delete</button>
    <button type="button" class="btn btn-ghost btn-error">Delete</button>
  </div>
  <div class="alert alert-error">${icon("close")}<span>The payment failed.</span></div>
  <div class="field"><label class="field-label" for="code">Code</label>
    <input class="input" id="code" value="12" aria-invalid="true" aria-describedby="code-error" />
    <p class="field-error" id="code-error">Enter the 6 digits.</p></div>
</div>`;

/** The same field three times: one to type in, one to read, and one that is off. */
const CLOSED = `<div class="stack">
  ${field("open", "You can type here", "AB-1042")}
  <div class="field"><label class="field-label" for="read">Read-only</label>
    <input class="input" id="read" value="AB-1042" readonly /></div>
  <div class="field"><label class="field-label" for="read-note">Read-only</label>
    <textarea class="textarea" id="read-note" rows="2" readonly>Ring twice.</textarea></div>
  <div class="field"><label class="field-label" for="shut">Disabled</label>
    <input class="input" id="shut" value="AB-1042" disabled /></div>
</div>`;

/** One field of the inputs block: a label, a box around one control, and what goes under it. */
const box = (
  id: string,
  label: string,
  inside: string,
  has: { box?: string; data?: string; field?: string; mark?: string; below?: string; words?: string } = {},
): string => `<div class="field ${has.field ?? ""}" ${has.words ?? ""}>
  <label class="field-label" for="${id}">${label}${has.mark ? ` <span class="field-optional">${has.mark}</span>` : ""}</label>
  <div class="input input-group ${has.box ?? ""}" ${has.data ?? ""}>${inside}</div>${has.below ?? ""}</div>`;
const small = (kind: string, label: string): string =>
  `<button type="button" class="input-${kind}" aria-label="${label}"></button>`;

const INSIDE = `<div class="stack">
  ${box("in-search", "Find an order", `${icon("search")}<input id="in-search" type="search" placeholder="Name or number" /><kbd class="kbd">/</kbd>`)}
  ${box("in-site", "Website", `<span class="input-addon">https://</span><input id="in-site" value="abgin.dev" />`)}
  ${box("in-price", "Price", `<span>$</span><input id="in-price" inputmode="decimal" value="48.00" /><span>USD</span>`)}
  ${box("in-weight", "Weight", `<input id="in-weight" inputmode="decimal" value="2.4" /><span class="input-addon">kg</span>`)}
  ${box(
    "in-phone",
    "Phone",
    `<select class="input-addon" aria-label="Country code"><option>+49</option><option>+98</option><option>+81</option></select><input id="in-phone" type="tel" value="151 2345 6789" />`,
    { data: 'dir="ltr"' },
  )}
  ${box("in-coupon", "Coupon", `<input id="in-coupon" value="WELCOME10" /><button type="button" class="btn">Apply</button>`, { mark: "Optional" })}
  ${box("in-country", "Country", `${icon("home")}<select id="in-country"><option>Iran</option><option>Germany</option><option>Japan</option></select>`)}
</div>`;

const HELPERS = `<form class="stack" data-demo-form>
  ${box(
    "in-pass",
    "New password",
    `${icon("lock")}<input id="in-pass" type="password" value="shiraz7" autocomplete="new-password" />${small("reveal", "Show password")}`,
    {
      below: `<ul class="input-rules"><li data-pattern=".{8}">8 letters or more</li><li data-pattern="\\d">A number</li>
    <li data-pattern="\\p{Lu}">A capital letter</li><li data-pattern="[^\\p{L}\\d]">A sign, such as ! or ?</li></ul>`,
    },
  )}
  ${box("in-clear", "City", `<input id="in-clear" value="Shiraz" />${small("clear", "Clear")}`)}
  ${box("in-key", "Your key", `<input id="in-key" value="ab_7f3k-92md-x0qz" readonly />${small("copy", "Copy")}`)}
  ${box("in-name", "Shop name", `<input id="in-name" maxlength="24" value="Mina's flowers" /><span class="input-count"></span>`)}
  ${box(
    "in-note",
    "Note for the driver",
    `<textarea id="in-note" maxlength="120">Ring twice, please.</textarea>
    <div class="input-bar"><button type="button" class="btn btn-ghost btn-sm btn-square" aria-label="Add a picture">${icon("plus")}</button><span class="input-count"></span></div>`,
    { box: "input-group-grow" },
  )}
</form>`;

const FLOATING = `<div class="stack">
  <div class="input input-group"><label class="input-float"><span>Full name</span><input autocomplete="off" placeholder=" " /></label></div>
  <div class="input input-group">${icon("people")}<label class="input-float"><span>Email</span><input type="email" value="mina@example.com" placeholder=" " /></label></div>
  <div class="input input-group"><label class="input-float"><span>Password</span><input type="password" value="secret" placeholder=" " /></label>${small("reveal", "Show password")}</div>
  <div class="input input-group"><label class="input-float"><span>Message</span><textarea placeholder=" "></textarea></label></div>
</div>`;

const ANSWERS = `<div class="stack">
  ${box("in-free", "Shop address", `<input id="in-free" value="mina-flowers" /><span>.abgin.dev</span>`, { data: 'data-state="valid"', below: `<p class="field-hint">This name is free.</p>` })}
  ${box("in-busy", "Shop address", `<input id="in-busy" value="mina" /><span>.abgin.dev</span>`, { data: 'aria-busy="true"', below: `<p class="field-hint">Looking if the name is free.</p>` })}
  ${box("in-taken", "Shop address", `<input id="in-taken" value="flowers" aria-invalid="true" /><span>.abgin.dev</span>`, { field: "field-validate", below: `<p class="field-error">Someone has this name. Try another.</p>` })}
  ${box("in-try", "Your email: type a wrong one and leave", `<input id="in-try" type="email" required />`, { box: "input-group-check", field: "field-validate", words: 'data-required="Enter your email." data-type="That is no email address yet."', below: `<p class="field-error"></p>` })}
  ${box("in-read", "Read-only", `<span class="input-addon">https://</span><input id="in-read" value="abgin.dev" readonly />`)}
  ${box("in-off", "Disabled", `<span class="input-addon">https://</span><input id="in-off" value="abgin.dev" disabled />`)}
</div>`;

/** What a form would get, under the field. */
const sent = (id: string): string =>
  `<p class="field-hint" dir="ltr">Sent: <output for="${id}" data-demo-sent></output></p>`;

const NUMBERS = `<div class="stack">
  ${box("in-amount", "Amount", `<span class="input-currency"></span><input id="in-amount" class="input-format" type="number" data-format="money" data-currency="USD" value="1234.5" />`, { below: sent("in-amount") })}
  ${box("in-euro", "Amount, in German", `<span class="input-currency"></span><input id="in-euro" class="input-format" type="number" data-format="money" data-currency="EUR" value="98765.4" />`, { data: 'lang="de"', below: sent("in-euro") })}
  ${box("in-toman", "Amount, in Persian", `<input id="in-toman" class="input-format" type="number" data-format="money" data-decimals="0" value="2450000" /><span>تومان</span>`, { data: 'lang="fa" dir="rtl"', below: sent("in-toman") })}
  ${box("in-seats", "Seats, from 1 to 500 in fives", `<input id="in-seats" class="input-format" type="number" data-format="number" min="0" max="500" step="5" value="120" /><span>seats</span>`, { field: "field-validate", words: 'data-max="We have 500 seats." data-step="Seats come in rows of five."', below: `<p class="field-error"></p>` })}
</div>`;

const PATTERNS = `<div class="stack">
  ${box("in-card", "Card number", `<input id="in-card" class="input-format" data-format="card" placeholder="1234 5678 9012 3456" value="4242424242424242" /><span class="input-brand"></span>`, { below: sent("in-card") })}
  <div class="stack stack-horizontal">
    ${box("in-expiry", "Good until", `<input id="in-expiry" class="input-format" data-format="expiry" placeholder="MM/YY" size="6" />`)}
    ${box("in-cvc", "Code on the back", `<input id="in-cvc" class="input-format" data-mask="###?#" autocomplete="cc-csc" placeholder="123" size="5" />`)}
  </div>
  ${box("in-tel", "Phone, any country", `<input id="in-tel" class="input-format" data-format="phone" placeholder="+49 151 234 5678" value="+989123456789" />`, { below: sent("in-tel") })}
  ${box("in-mobile", "Phone, by country", `<select class="input-addon" aria-label="Country code"><option data-mask="### ### ####">+1</option><option data-mask="## ## ## ## ##">+33</option><option data-mask="### ### ####">+98</option></select><input id="in-mobile" class="input-format" type="tel" value="5551234567" />`, { data: 'dir="ltr"' })}
  ${box("in-post", "Postcode, Canada", `<input id="in-post" class="input-format" data-format="postcode" data-country="CA" placeholder="K1A 0B1" />`)}
  ${box("in-invoice", "Invoice", `<input id="in-invoice" class="input-format" data-mask="\\A\\B-####" placeholder="AB-1042" />`, { field: "field-validate", words: 'data-pattern="An invoice has four digits, such as AB-1042."', below: `<p class="field-error"></p>` })}
</div>`;

const DAYS = `<div class="stack">
  ${box("in-day", "Day", `${icon("calendar")}<input id="in-day" class="input-format" type="date" data-format="date" value="2026-12-21" />`, { data: 'lang="en-US"', below: sent("in-day") })}
  ${box("in-tag", "Day, in German", `${icon("calendar")}<input id="in-tag" class="input-format" type="date" data-format="date" value="2026-12-21" />`, { data: 'lang="de"', below: sent("in-tag") })}
  ${box("in-rooz", "Day, in Persian", `${icon("calendar")}<input id="in-rooz" class="input-format" type="date" data-format="date" value="2026-12-21" />`, { data: 'lang="fa" dir="rtl"', below: sent("in-rooz") })}
  ${box("in-time", "Time, from 9 to 17", `<input id="in-time" class="input-format" type="time" data-format="time" min="09:00" max="17:00" value="09:30" />`, { field: "field-validate", words: 'data-min="We open at 9." data-max="We close at 17."', below: `<p class="field-error"></p>` })}
</div>`;

/** A field of the dates part: a label, a date field, and what a form would get. */
const dated = (
  id: string,
  label: string,
  inside: string,
  has: { box?: string; field?: string; around?: string; to?: string } = {},
): string =>
  `<div class="field ${has.field ?? ""}" ${has.around ?? ""}><label class="field-label" for="${id}">${label}</label><div class="date-field" ${has.box ?? ""}>${inside}</div>${has.field ? `<p class="field-error"></p>` : ""}<p class="field-hint" dir="ltr">Sent: <output for="${id}" data-demo-sent></output>${has.to ? ` to <output for="${has.to}" data-demo-sent></output>` : ""}</p></div>`;
const PICKING = `<div class="stack">
  ${dated("dt-due", "Due date", `<input class="input" type="date" id="dt-due" name="due" value="2026-12-24" />`, { box: 'data-presets="today tomorrow next-week"', around: 'lang="en-US"' })}
  ${dated("dt-from", "Stay", `<input class="input" type="date" id="dt-from" name="from" value="2026-12-18" aria-label="Arrival" /><input type="date" id="dt-to" name="to" value="2026-12-23" aria-label="Departure" />`, { box: 'data-presets="this-week last-7 last-30 this-month last-month"', around: 'lang="en-US"', to: "dt-to" })}
  ${dated("dt-meet", "Meeting, every 15 minutes", `<input class="input" type="time" id="dt-meet" name="meet" value="14:30" step="900" min="08:00" max="19:00" />`, { around: 'lang="en-US"' })}
  ${dated("dt-termin", "Termin, in German", `<input class="input" type="time" id="dt-termin" name="termin" value="09:00" />`, { around: 'lang="de"' })}
  ${dated("dt-ship", "Delivery, no weekends or holidays", `<input class="input" type="date" id="dt-ship" name="ship" min="2026-12-21" max="2027-02-28" />`, { box: 'data-disabled-days="weekend" data-disabled-dates="2026-12-25 2026-12-26 2027-01-01"', field: "field-validate", around: 'lang="en-US"' })}
  ${dated("dt-safar", "تاریخ", `<input class="input" type="date" id="dt-safar" name="from" value="2026-12-20" aria-label="از" /><input type="date" id="dt-bazgasht" name="to" value="2026-12-27" aria-label="تا" />`, { box: 'data-presets="last-7 this-month" data-last-7="۷ روز گذشته" data-this-month="این ماه" data-clear="پاک کردن" data-days="{count} روز" data-pick-end="حالا تاریخ پایان را انتخاب کنید" data-disabled-days="weekend"', around: 'dir="rtl" lang="fa"', to: "dt-bazgasht" })}
  ${dated("dt-off", "Disabled", `<input class="input" type="date" id="dt-off" name="off" value="2026-12-21" disabled />`)}
</div>`;
const PICKING_SIZES = `<div class="stack">${["xs", "sm", "md", "lg", "xl"]
  .map((size) =>
    dated(
      `dt-${size}`,
      `Date, ${size}`,
      `<input class="input input-${size}" type="date" id="dt-${size}" name="day-${size}" value="2026-12-21" />`,
      { around: 'lang="en-US"' },
    ),
  )
  .join("")}</div>`;

/** The rest of the inputs: two handles, marks in a switch, a color and its code, files on their way, codes in groups,
 * amounts with a unit. */
const pair = (
  id: string,
  label: string,
  from: number,
  to: number,
  has: { max?: number; step?: number; data?: string; around?: string; cls?: string } = {},
): string =>
  `<div class="field" ${has.around ?? ""}><span class="field-label" id="${id}">${label}</span><div class="range-pair ${has.cls ?? ""}" role="group" aria-labelledby="${id}" ${has.data ?? ""}><input class="range" type="range" name="${id}-from" min="0" max="${has.max ?? 500}" step="${has.step ?? 10}" value="${from}" aria-label="From" /><input class="range" type="range" name="${id}-to" min="0" max="${has.max ?? 500}" step="${has.step ?? 10}" value="${to}" aria-label="To" /></div></div>`;
const presets = (name: string, chosen: string): string =>
  `<fieldset class="color-well-group"><legend class="visually-hidden">Presets</legend>${["oklch(62.425% 0.20558 255.49)", "oklch(75.555% 0.20825 146.98)", "oklch(78.237% 0.17106 67.22)", "oklch(65.772% 0.2317 16.02)", "oklch(65.605% 0.22741 312.42)", "oklch(22.728% 0.00382 286.09)"].map((code) => `<input class="color-well color-well-sm" type="radio" name="${name}" value="${code}" aria-label="${code}"${code === chosen ? " checked" : ""} />`).join("")}</fieldset>`;
const colored = (
  id: string,
  label: string,
  code: string,
  has: { cls?: string; around?: string; presets?: boolean } = {},
): string =>
  `<div class="field" ${has.around ?? ""}><label class="field-label" for="${id}-code">${label}</label><div class="color-field ${has.cls ?? ""}"><input class="color-field-swatch" type="color" name="${id}" aria-label="Pick a color" /><input class="color-field-code" id="${id}-code" value="${code}" spellcheck="false" autocomplete="off" /></div>${has.presets ? presets(`${id}-preset`, code.toLowerCase()) : ""}</div>`;
const marked = (label: string, attributes: string, style = ""): string =>
  `<label class="field-inline"><input class="toggle toggle-icons" type="checkbox" role="switch" switch ${attributes} ${style ? `style="${style}"` : ""} /><span class="field-label">${label}</span></label>`;
const unit = (
  id: string,
  label: string,
  value: number,
  word: string,
  has: { around?: string; step?: string } = {},
): string =>
  `<div class="field" ${has.around ?? ""}><label class="field-label" for="${id}">${label}</label><div class="stepper"><button type="button" class="stepper-button" tabindex="-1" aria-label="Less">−</button><input class="stepper-input" id="${id}" type="number" value="${value}" min="0" max="200" step="${has.step ?? "1"}" /><span class="stepper-unit">${word}</span><button type="button" class="stepper-button" tabindex="-1" aria-label="More">+</button></div></div>`;
const file = (name: string, kind: string, state: string, small: string, progress?: number): string =>
  `<li class="file-input-item" data-state="${state}"><span class="file-input-thumb">${kind}</span><span class="file-input-name"><span>${name}</span><small>${small}</small>${progress === undefined ? "" : `<progress class="progress file-input-progress" max="1" value="${progress}" aria-label="${name}"></progress>`}</span><button type="button" class="btn btn-ghost btn-circle btn-sm file-input-remove" aria-label="Remove ${name}"></button></li>`;
const FINISHING = `<div class="stack">
  ${pair("rp-price", "Price", 80, 320, { data: 'data-label="${value}"', around: 'lang="en-US"' })}
  ${pair("rp-age", "Age, close together", 30, 36, { max: 100, step: 1, cls: "range-success", around: 'lang="en-US"' })}
  ${pair("rp-gheymat", "قیمت", 120, 400, { data: 'data-label="{value} هزار تومان"', around: 'dir="rtl" lang="fa"' })}
  <div class="cluster">
    ${marked("Wi-Fi", "checked")}
    ${marked("Dark", "", "--ab-toggle-icon-off: '☀'; --ab-toggle-icon-on: '☾'")}
    ${marked("Locked", "checked disabled")}
  </div>
  ${colored("cf-accent", "Accent", "oklch(62.425% 0.20558 255.49)", { presets: true })}
  ${colored("cf-rang", "رنگ", "oklch(65.772% 0.2317 16.02)", { around: 'dir="rtl" lang="fa"', presets: true })}
  <ul class="file-input-list" lang="en-US">
    ${file("beach.jpg", "jpg", "loading", "40% · 2.4 MB", 0.4)}
    ${file("contract.pdf", "pdf", "done", "812 kB")}
    ${file("slides.key", "key", "error", "The file is larger than 25 MB")}
  </ul>
  <div class="field"><label class="field-label" for="ce-groups">Code, in two groups</label><div class="code-entry" data-groups="3 3"><input id="ce-groups" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="482" /></div></div>
  <div class="field"><label class="field-label" for="ce-key">Licence key</label><div class="code-entry" data-groups="4 4" style="--ab-code-entry-box: 2rem; --ab-code-entry-height: 2.5rem; --ab-code-entry-font-size: 1.125rem"><input id="ce-key" type="text" maxlength="8" value="AB7K" /></div></div>
  <div class="cluster">
    ${unit("un-weight", "Weight", 72, "kg")}
    ${unit("un-vazn", "وزن", 72, "کیلو", { around: 'dir="rtl" lang="fa"' })}
  </div>
</div>`;

/** A field of the choosing part: a label, a combobox, and what a form would get. */
const choose = (
  id: string,
  label: string,
  inside: string,
  has: { box?: string; field?: string; words?: string } = {},
): string =>
  `<div class="field ${has.field ?? ""}" ${has.words ?? ""}><label class="field-label" for="${id}">${label}</label><div class="combobox" ${has.box ?? ""}>${inside}</div>${has.field ? `<p class="field-error"></p>` : ""}${sent(id)}</div>`;
const CHOOSERS = [
  ["mina", "Mina Rahimi", "Design"],
  ["arash", "Arash Karimi", "Engineering"],
  ["sara", "Sara Ahmadi", "Research"],
  ["reza", "Reza Moradi", "Engineering"],
  ["neda", "Neda Jafari", "Product"],
  ["omid", "Omid Tavakoli", "Support"],
] as const;
/** The same team, for the Persian sample: names and teams in Persian. */
const HAMKARAN = [
  ["mina", "مینا رحیمی", "طراحی"],
  ["arash", "آرش کریمی", "فنی"],
  ["sara", "سارا احمدی", "پژوهش"],
  ["reza", "رضا مرادی", "فنی"],
  ["neda", "ندا جعفری", "محصول"],
  ["omid", "امید توکلی", "پشتیبانی"],
] as const;
const people = (chosen: readonly string[], list: typeof CHOOSERS | typeof HAMKARAN = CHOOSERS): string =>
  list
    .map(
      ([value, name, team]) =>
        `<option value="${value}" data-avatar="" data-detail="${team}"${chosen.includes(value) ? " selected" : ""}>${name}</option>`,
    )
    .join("");
const COUNTRIES = `<option value="">Choose a country</option>
  <optgroup label="Asia"><option value="ir" data-detail="Tehran">Iran</option><option value="jp" data-detail="Tokyo">Japan</option><option value="in" data-detail="New Delhi">India</option></optgroup>
  <optgroup label="Europe"><option value="de" data-detail="Berlin">Germany</option><option value="fr" data-detail="Paris" disabled>France</option><option value="it" data-detail="Rome">Italy</option><option value="pt" data-detail="Lisbon">Portugal</option></optgroup>`;

const CHOOSING = `<div class="stack">
  ${choose("ch-country", "Country", `<select class="select" id="ch-country" name="country">${COUNTRIES}</select>`)}
  ${choose("ch-people", "Reviewers, up to four", `<select class="select" id="ch-people" name="reviewers" multiple data-max="4">${people(["mina", "arash", "sara"])}</select>`)}
  ${choose("ch-tags", "Topics", `<input class="input" id="ch-tags" name="topics" data-tags value="design, motion" list="ch-ideas" placeholder="Add a topic" /><datalist id="ch-ideas"><option value="research"></option><option value="accessibility"></option><option value="typography"></option><option value="color"></option></datalist>`)}
  ${choose("ch-branch", "Branch, only from the list", `<input class="input" id="ch-branch" name="branch" list="ch-branches" data-strict /><datalist id="ch-branches"><option value="Tehran"></option><option value="Tabriz"></option><option value="Isfahan"></option><option value="Shiraz"></option></datalist>`, { field: "field-validate", words: 'data-strict="Pick a branch from the list."' })}
  ${choose("ch-assignee", "Assignee, from your app", `<select class="select" id="ch-assignee" name="assignee"><option value="">Find a person</option></select>`, { box: 'data-options="server" data-more' })}
  ${choose("ch-shi", "همکاران", `<select class="select" id="ch-shi" name="hamkaran" multiple>${people(["mina", "reza"], HAMKARAN)}</select>`, { words: 'dir="rtl" lang="fa"', box: 'data-search="جستجو" data-empty="چیزی پیدا نشد" data-all="همه" data-none="پاک کردن" data-chosen="{count} نفر انتخاب شده" data-placeholder="انتخاب کنید"' })}
  ${choose("ch-off", "Disabled", `<select class="select" id="ch-off" multiple disabled>${people(["neda"])}</select>`)}
</div>`;
const CHOOSING_SIZES = `<div class="stack">${["xs", "sm", "md", "lg", "xl"]
  .map((size) =>
    choose(
      `ch-${size}`,
      `Size ${size}`,
      `<select class="select select-${size}" id="ch-${size}" multiple>${people(["mina", "arash"])}</select>`,
    ),
  )
  .join("")}</div>`;

const SIZES = `<div class="stack">${["xs", "sm", "md", "lg", "xl"]
  .map(
    (size) =>
      `<div class="input input-group input-${size}">${icon("search")}<input aria-label="Search, ${size}" value="Size ${size}" />${small("clear", "Clear")}<button type="button" class="btn">Go</button></div>`,
  )
  .join("")}
  <div class="input input-group input-primary"><span>$</span><input aria-label="Primary" value="Primary" /><span>USD</span></div>
</div>`;

/** Every look of a field: each control next to the others, then the states and what can stand in a field. */
const said = (id: string, label: string, control: string): string =>
  `<div class="field"><label class="field-label" for="${id}">${label}</label>${control}</div>`;

const look = "one";
const LOOKS_CONTROLS = `<div class="s-look-row">
  ${said(`lk-in-${look}`, "Full name", `<input class="input" id="lk-in-${look}" placeholder="Mina Karimi" />`)}
  ${said(`lk-se-${look}`, "Country", `<select class="select" id="lk-se-${look}"><option>Iran</option><option>Germany</option><option>Japan</option></select>`)}
  ${said(`lk-co-${look}`, "City", `<div class="combobox"><input class="input" id="lk-co-${look}" list="lk-l-${look}" value="Shiraz" /><datalist id="lk-l-${look}"><option value="Shiraz"></option><option value="Isfahan"></option><option value="Tabriz"></option></datalist></div>`)}
  ${said(`lk-fi-${look}`, "Photo", `<input class="file-input" id="lk-fi-${look}" type="file" />`)}
  ${said(`lk-te-${look}`, "Message", `<textarea class="textarea" id="lk-te-${look}" rows="2" placeholder="What should we know?"></textarea>`)}
  ${said(`lk-qu-${look}`, "Search", `<div class="search"><span class="search-icon" data-icon="search"></span><input class="search-input" id="lk-qu-${look}" type="search" placeholder="Orders" /></div>`)}
  ${said(`lk-st-${look}`, "Tickets", `<div class="stepper"><button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer">−</button><input class="stepper-input" id="lk-st-${look}" type="number" value="2" min="1" max="10" /><button type="button" class="stepper-button" tabindex="-1" aria-label="More">+</button></div>`)}
  ${said(`lk-cf-${look}`, "Color", `<div class="color-field"><input class="color-field-swatch" type="color" aria-label="Pick a color" /><input class="color-field-code" id="lk-cf-${look}" value="oklch(75.555% 0.20825 146.98)" spellcheck="false" autocomplete="off" /></div>`)}
  ${said(`lk-cd-${look}`, "Code", `<div class="code-entry"><input id="lk-cd-${look}" type="text" inputmode="numeric" maxlength="4" value="48" /></div>`)}</div>`;
const LOOKS_STATES = `<div class="s-look-row">
  <div class="field"><div class="input input-group"><label class="input-float"><span>Full name</span><input autocomplete="off" placeholder=" " /></label></div></div>
  <div class="field"><div class="input input-group">${icon("people")}<label class="input-float"><span>Email</span><input type="email" value="mina@example.com" placeholder=" " /></label></div></div>
  <div class="field field-validate" data-type="That is no email address yet."><div class="input input-group input-group-check"><label class="input-float"><span>Work email</span><input type="email" value="mina@" aria-invalid="true" placeholder=" " required /></label></div><p class="field-error">That is no email address yet.</p></div>
  <div class="field"><div class="input input-group"><label class="input-float"><span>Message</span><textarea placeholder=" "></textarea></label></div></div>
  ${box(`lk-pr-${look}`, "Price", `<span>$</span><input id="lk-pr-${look}" inputmode="decimal" value="48.00" /><span class="input-addon">USD</span>`)}
  ${box(`lk-cl-${look}`, "City", `${icon("home")}<input id="lk-cl-${look}" value="Shiraz" />${small("clear", "Clear")}`)}
  ${box(`lk-bu-${look}`, "Shop address", `<input id="lk-bu-${look}" value="mina" /><span>.abgin.dev</span>`, { data: 'aria-busy="true"' })}
  ${box(`lk-of-${look}`, "Disabled", `${icon("lock")}<input id="lk-of-${look}" value="AB-1042" disabled />`)}</div>`;

const DISABLED = `<div class="stack">
  <div class="stack stack-horizontal">
    <button type="button" class="btn btn-primary" disabled>Save</button>
    <button type="button" class="btn" disabled>Cancel</button>
  </div>
  <div class="chip-group">
    <label class="chip"><input type="checkbox" checked disabled /> Chosen</label>
    <label class="chip"><input type="checkbox" disabled /> Not chosen</label></div>
  ${inline("checkbox", `type="checkbox" checked disabled`, "Checkbox")}
  ${inline("toggle", `type="checkbox" role="switch" switch checked disabled`, "On")}
  ${inline("toggle", `type="checkbox" role="switch" switch disabled`, "Off")}
  <ul class="menu" role="none">
    <li role="none"><button type="button" class="menu-item" role="menuitem">Open</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem" disabled>Paste</button></li></ul>
</div>`;

const UNREAD = `<div class="stack">
  <div class="stack stack-horizontal"><span class="indicator">
    <button type="button" class="btn btn-circle" aria-label="Messages, 3 new">${icon("bell")}</button>
    <span class="indicator-item" aria-hidden="true">3</span>
  </span>
  <span class="indicator">
    <button type="button" class="btn">Updates</button>
    <span class="indicator-item" aria-hidden="true"></span>
  </span>
  <button type="button" class="btn btn-ghost btn-square" aria-label="Notifications, new ones">${icon("bell")}<span class="indicator-item btn-dot"></span></button></div>
  <ul class="list">
    <li><a class="list-row" href="#blocks"><span class="list-content"><span class="list-title">Inbox</span></span>
      <span class="list-trailing"><span class="badge badge-error badge-sm">3</span></span></a></li>
    <li><a class="list-row" href="#blocks"><span class="list-content"><span class="list-title">Sent</span></span></a></li>
  </ul>
</div>`;

/** The same actions with their labels, and folded away in a narrow container, where the icons say enough. */
const FOLDED = (
  narrow: boolean,
): string => `<div class="toolbar" role="toolbar" aria-label="${narrow ? "Narrow" : "Wide"} actions"${narrow ? ' style="container-type: inline-size; inline-size: 13rem"' : ""}>
  <button type="button" class="btn btn-ghost btn-fold">${icon("box")}<span class="btn-label">Archive</span></button>
  <button type="button" class="btn btn-ghost btn-fold">${icon("share")}<span class="btn-label">Share</span></button>
  <button type="button" class="btn btn-outline btn-dash">${icon("plus")}<span class="btn-label">Add</span></button>
</div>`;

const HINTS = `<div class="stack">
  ${field("city", "City", "Shiraz", "Where the parcel goes.")}
  ${field("note", "Note", "Ring twice", "For the driver.")}
</div>`;

/** Cards of different heights: the room between them is the same to each side, and wider than the room in them. */
const MASONRY = `<ul class="masonry" aria-label="Notes" style="--ab-masonry-size: 9rem">
  ${[
    ["Bread", "Fold it four times, then leave it alone until morning."],
    ["Tea", "Three minutes."],
    ["The garden", "Water the tomatoes in the evening. The mint takes care of itself."],
    ["Keys", "The small one opens the shed."],
    ["Post", "Comes at ten."],
  ]
    .map(
      ([title = "", text = ""]) =>
        `<li class="card"><div class="card-body"><h4 class="card-title">${title}</h4><p>${text}</p></div></li>`,
    )
    .join("")}
</ul>`;
const FILE_TABS = `<div class="tabs file-tabs"><div class="tabs-list" role="tablist" aria-label="Open files">
  <button type="button" class="tab" role="tab" aria-selected="true">menu.md<span class="file-tabs-close" aria-hidden="true"></span></button>
  <button type="button" class="tab" role="tab" aria-selected="false" data-unsaved>prices.csv<span class="file-tabs-close" aria-hidden="true"></span></button>
</div></div>`;
const MENU_BAR = `<div class="menubar" role="menubar" aria-label="Notes">
  <button type="button" class="btn btn-ghost" role="menuitem" aria-haspopup="menu" popovertarget="bar-file">File</button>
  <ul class="dropdown-menu menu" popover id="bar-file" role="menu" aria-label="File">
    <li role="none"><button type="button" class="menu-item" role="menuitem">New note</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem">Print</button></li>
  </ul>
  <button type="button" class="btn btn-ghost" role="menuitem" aria-haspopup="menu" popovertarget="bar-edit">Edit</button>
  <ul class="dropdown-menu menu" popover id="bar-edit" role="menu" aria-label="Edit">
    <li role="none"><button type="button" class="menu-item" role="menuitem">Undo</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem">Redo</button></li>
  </ul>
  <button type="button" class="btn btn-ghost" role="menuitem" aria-haspopup="menu" popovertarget="bar-view">View</button>
  <ul class="dropdown-menu menu" popover id="bar-view" role="menu" aria-label="View">
    <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Side bar</button></li>
  </ul>
</div>`;

const TOOLBAR = `<div class="toolbar" role="toolbar" aria-label="Formatting">
  <div role="group" aria-label="Style">
    <button type="button" class="btn btn-ghost btn-square" aria-pressed="true" aria-label="Bold"><b>B</b></button>
    <button type="button" class="btn btn-ghost btn-square" aria-pressed="false" aria-label="Italic"><i>I</i></button>
  </div>
  <div role="separator" aria-orientation="vertical"></div>
  <button type="button" class="btn btn-ghost">Link</button>
  <button type="button" class="btn btn-ghost">Undo</button>
</div>`;

/** A dock: the colors belong to the apps, and a line parts the apps from the trash. */
const DOCK = `<div class="toolbar dock" role="toolbar" aria-label="Apps">
  <button type="button" class="btn btn-info dock-item" data-running aria-current="true">${icon("folder")}<span class="dock-label">Files</span></button>
  <button type="button" class="btn btn-warning dock-item" data-running>${icon("note")}<span class="dock-label">Notes</span></button>
  <button type="button" class="btn btn-success dock-item">${icon("image")}<span class="dock-label">Photos</span></button>
  <span role="separator" aria-orientation="vertical"></span>
  <button type="button" class="btn btn-ghost dock-item">${icon("trash")}<span class="dock-label">Trash</span></button>
</div>`;

/** Swaps in a toolbar: each button shows one of two icons, with no box around it, and on looks the same as in a
    toolbar of words: the icon changes, the button keeps its size. */
const swap = (first: string, second: string, cls = "swap"): string =>
  `<span class="${cls}" aria-hidden="true">${icon(first)}${icon(second)}</span>`;
const SWAPS = `<div class="toolbar" role="toolbar" aria-label="Player">
  <button type="button" class="btn btn-ghost btn-circle" aria-pressed="true" aria-label="Play">${swap("play", "pause")}</button>
  <button type="button" class="btn btn-ghost btn-circle" aria-pressed="false" aria-label="Sound">${swap("volume-high", "volume-mute-02")}</button>
  <div role="separator" aria-orientation="vertical"></div>
  <button type="button" class="btn btn-ghost btn-circle" data-theme-switch aria-pressed="false" aria-label="Dark theme">${swap("sun-03", "moon-02", "swap swap-theme")}</button>
</div>`;

/** A tooltip shown for good, its arrow pointing at the button it describes. */
const POINTED = `<div class="toolbar" role="toolbar" aria-label="Page">
  <button type="button" class="btn btn-ghost btn-square" aria-label="Search" aria-describedby="tip-search">${icon("search")}</button>
  <button type="button" class="btn btn-ghost btn-square" aria-label="Notifications" aria-describedby="tip-bell">${icon("bell")}</button>
</div>
<span class="tooltip tooltip-open" role="tooltip" popover="manual" id="tip-bell" data-placement="inline-end center">Three new since this morning</span>`;

/** The field at the foot of a chat. */
const COMPOSER = `<form class="composer">
  <div class="input input-group input-group-grow">
    <textarea rows="1" aria-label="Your question" placeholder="Ask anything"></textarea>
    <div class="input-bar">
      <label class="btn btn-ghost btn-circle composer-add">${icon("plus")}<input type="file" multiple aria-label="Add a file"></label>
      <button type="button" class="btn btn-primary btn-circle composer-send" aria-label="Send">${icon("arrow-up")}</button>
    </div>
  </div>
</form>`;

/** The bar of a window: the title with its icon at one end, the buttons as one group at the other. The one in front has a
    stronger title and a button with a body, not only a stronger color. */
const windowBar = (title: string, more = ""): string => `<section class="card"${more}>
  <header class="window-bar"><h4 class="window-bar-title">${icon("message-01")}<span>${title}</span></h4>
    <div class="window-bar-buttons">
      <button type="button" class="btn btn-circle window-bar-minimize" aria-label="Minimize ${title}"></button>
      <button type="button" class="btn btn-circle window-bar-maximize" aria-label="Maximize ${title}"></button>
      <button type="button" class="btn btn-circle window-bar-close" aria-label="Close ${title}"></button>
    </div></header>
  <div class="card-body">Three new messages.</div></section>`;
const WINDOW_BARS = `<div class="stack">${windowBar("Mail")}${windowBar("Drafts", " data-inactive")}</div>`;

/** Apps, folders and files: each picture with its name close under it, and the things apart. What an icon says has a
    shape of its own: a count, a lock, a plate behind the chosen one. */
const APP_ICONS = `<div class="stack stack-horizontal" role="group" aria-label="Desktop">
  <button type="button" class="app-icon app-icon-info"><span class="app-icon-face">${icon("message-01")}<span class="indicator-item">3</span></span><span class="app-icon-label">Mail</span></button>
  <button type="button" class="app-icon app-icon-accent" data-state="locked"><span class="app-icon-face" aria-hidden="true">W<span class="app-icon-mark">${icon("square-lock-02")}</span></span><span class="app-icon-label">Wallet<span class="visually-hidden">, locked</span></span></button>
  <button type="button" class="app-icon app-icon-success" aria-pressed="true"><span class="app-icon-face" aria-hidden="true">M</span><span class="app-icon-label">Maps</span></button>
  <button type="button" class="app-icon app-icon-folder" aria-expanded="true"><span class="app-icon-face"><span class="app-icon-sheet"></span><span class="app-icon-sheet"></span><span class="app-icon-flap"></span></span><span class="app-icon-label">Trips</span></button>
  <button type="button" class="app-icon app-icon-file app-icon-error"><span class="app-icon-face"><span class="app-icon-page"><span class="app-icon-kind">PDF</span></span></span><span class="app-icon-label">Report</span></button>
</div>`;

/** A home screen: each name close under its picture, the rows apart, and a widget that lines up with the pictures. */
const HOME_SCREEN = `<ul class="icon-grid" aria-label="Home screen" style="--ab-icon-grid-columns: 4">
  <li data-span="2 2"><article class="card"><div class="card-body"><h3 class="card-title">Tuesday</h3><p>Three events</p></div></article></li>
  ${[
    ["Mail", "info"],
    ["Maps", "success"],
    ["Books", "error"],
    ["Notes", "warning"],
    ["Radio", "accent"],
    ["Wallet", "secondary"],
  ]
    .map(
      ([name = "", color = ""]) =>
        `<li><button type="button" class="app-icon app-icon-${color}"><span class="app-icon-face" aria-hidden="true">${name.slice(0, 1)}</span><span class="app-icon-label">${name}</span></button></li>`,
    )
    .join("")}
</ul>`;

/** A conversation: the messages of one person sit close as one shape, and the runs stand apart. Your own are on the
    other side, in the main color, and not only by their color. */
const CHAT = `<ol class="chat" aria-label="Messages with Sara">
  <li class="chat-group">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Sara Ahmadi">SA</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Sara</span> <time class="chat-time" datetime="09:41">09:41</time></p>
      <p class="chat-bubble">Are we still on for lunch?</p>
      <p class="chat-bubble">The new place by the river.</p>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <p class="chat-meta"><time class="chat-time" datetime="09:43">09:43</time></p>
      <p class="chat-bubble">Yes, one o'clock.</p>
      <p class="chat-bubble">I'll book a table.</p>
    </div>
  </li>
</ol>`;

/** A group: a color for each person, the message an answer is about, and what people think of it. */
const GROUP_CHAT = `<ol class="chat" aria-label="Messages in The lake house">
  <li class="chat-day"><time datetime="2026-12-28">Yesterday</time></li>
  <li class="chat-group" data-person="3">
    <span class="avatar avatar-sm chat-avatar" role="img" aria-label="Omid">OS</span>
    <div class="chat-stack">
      <p class="chat-meta"><span class="chat-name">Omid</span></p>
      <p class="chat-bubble">I found the key under the blue pot.</p>
      <div class="chat-reactions"><button type="button" class="btn btn-xs btn-pill" aria-pressed="true">❤️ 2</button></div>
    </div>
  </li>
  <li class="chat-group chat-mine">
    <div class="chat-stack">
      <div class="chat-bubble">
        <span class="chat-quote"><span class="chat-name">Omid</span> <span>I found the key under the blue pot.</span></span>
        Then we are in!
      </div>
    </div>
  </li>
</ol>`;

/** Beads on one string, each with its name. */
const BEADS = `<ul class="beads" aria-label="For the weekend">
  ${(
    [
      ["home", "The house", "Ours until Sunday", "btn-primary"],
      ["calendar", "Friday 07:40", "Platform 4", ""],
      ["people", "Nana Ruth", "Brings the soup", "btn-accent"],
    ] as const
  )
    .map(
      ([sign, name, note, color]) =>
        `<li><button type="button" class="btn btn-circle ${color}" aria-label="${name}">${icon(sign)}</button><span class="beads-label"><strong>${name}</strong><small>${note}</small></span></li>`,
    )
    .join("")}
</ul>`;

/** A countdown as the page writes it before its script runs: each number on its wheels, and in words. Each number
    sits close to its word; the units stand apart. */
const wheels = (value: number): string =>
  Array.from(
    String(value).padStart(2, "0"),
    (digit) => `<span class="countdown-digit" style="--ab-countdown-digit: ${digit}" aria-hidden="true"></span>`,
  ).join("");
const tile = (value: number, word: string): string =>
  `<span class="countdown-unit"><span class="countdown-value">${wheels(value)}<span class="countdown-text">${String(value)}</span></span>
    <span class="countdown-label">${word}</span></span>`;
const COUNTDOWN = `<div class="countdown" role="timer" aria-label="The sale ends in">
  ${tile(2, "days")}${tile(5, "hours")}${tile(17, "minutes")}${tile(42, "seconds")}
</div>`;

/** A look switcher: three choices, each a group with its title, the groups apart. */
const LOOK_SWITCH = `<form class="look-switch" aria-label="Look">
  <fieldset class="field">
    <legend class="field-label">Style</legend>
    <div class="chip-group">${options("chip", "radio", "g-look-style", ["Standard", "Glass", "Clay"])}</div>
  </fieldset>
  <fieldset class="field">
    <legend class="field-label">Colors</legend>
    <div class="chip-group">
      <label class="chip"><input type="radio" name="g-look-colors" checked /> <span class="look-switch-swatch"></span> <span>Abgineh</span></label>
      <label class="chip"><input type="radio" name="g-look-colors" /> <span class="look-switch-swatch" style="--ab-look-switch-main: oklch(55% 0.15 250); --ab-look-switch-page: oklch(97% 0.01 250)"></span> <span>Sadaf</span></label>
    </div>
  </fieldset>
  <fieldset class="field">
    <legend class="field-label">Light or dark</legend>
    <div class="look-switch-mode">
      <button type="button" class="btn btn-circle btn-ghost" aria-pressed="false" aria-label="Dark">
        <span class="swap swap-theme" aria-hidden="true">${icon("sun-03")}${icon("moon-02")}</span></button>
      <label class="field-inline"><input class="toggle" type="checkbox" role="switch" switch /><span class="field-label">Same as the device</span></label>
    </div>
  </fieldset>
</form>`;

/** Who is online: each status has its own shape as well as its color, beside its word and on an avatar. */
const status = (name: string, initials: string, kind: string, word: string): string =>
  `<span class="indicator indicator-circle indicator-bottom">
    <span class="avatar" role="img" aria-label="${name}, ${word.toLowerCase()}">${initials}</span>
    <span class="indicator-item status status-${kind}" aria-hidden="true"></span></span>`;
const STATUSES = `<div class="stack">
  <div class="stack stack-horizontal" role="group" aria-label="Team">
    ${status("Sara Ahmadi", "SA", "online", "Online")}${status("Arash Karimi", "AK", "busy", "Busy")}
    ${status("Mina Rahimi", "MR", "away", "Away")}${status("Nima Jafari", "NJ", "offline", "Offline")}
  </div>
  <div class="stack stack-horizontal">${["Online", "Busy", "Away", "Offline"]
    .map((word) => `<span><span class="status status-${word.toLowerCase()}" aria-hidden="true"></span> ${word}</span>`)
    .join("")}</div>
</div>`;

/** Busy, in every kind of spinner: each in the color of the text beside it, with one stroke, so all read as one job. */
const BUSY = `<div class="stack stack-horizontal">${["", "dots", "bars", "pulse", "orbit", "morph"]
  .map(
    (kind) =>
      `<span aria-busy="true"><span class="spinner spinner-sm${kind ? ` spinner-${kind}` : ""}" aria-hidden="true"></span> ${kind || "ring"}</span>`,
  )
  .join("")}</div>`;

/** A row of filters: the chosen one has a check as well as its color, and the reset shows once the row has changed. */
const FILTER_ROW = `<form><fieldset class="chip-filter"><legend class="visually-hidden">Show</legend>
  <label class="chip"><input type="radio" name="g-filter" checked /> All</label>
  <label class="chip"><input type="radio" name="g-filter" /> Unread</label>
  <label class="chip"><input type="radio" name="g-filter" /> Starred</label>
  <button type="reset" class="chip chip-reset">Clear</button>
</fieldset></form>`;

/** The same picture cut to shapes: the edge of the picture is the shape, with no frame around it. */
const PICTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Crect width='120' height='120' fill='%23f6b26b'/%3E%3Ccircle cx='78' cy='46' r='16' fill='%23fff4d6'/%3E%3Cpath d='M0 82 34 56l26 20 22-14 38 26v32H0Z' fill='%23557a8c'/%3E%3C/svg%3E";
const CUTOUTS = `<div class="stack stack-horizontal">${["circle", "squircle", "flower", "arch"]
  .map((shape) => `<img class="cutout cutout-${shape}" src="${PICTURE}" alt="Hills at sunset, ${shape}" width="64" />`)
  .join("")}</div>`;

/** A window and a phone: the edge says what belongs inside, and the bar is not part of the page. */
const MOCKUPS = `<div class="mockup mockup-window">
  <div class="mockup-bar"><span class="mockup-title">Holidays</span></div>
  <div class="mockup-screen" style="padding: var(--ab-gap-group)"><p>Two nights by the lake, with breakfast.</p></div>
</div>
<div class="mockup mockup-phone" style="--ab-mockup-size: 10rem">
  <img class="mockup-screen" src="${PICTURE}" alt="Hills at sunset on a phone" />
</div>`;

/** A photo behind fogged glass with a word in it, and a line by hand. */
const FOG = `<div class="fog" style="block-size: 18rem; border-radius: var(--ab-radius-container)">
  <img src="${PICTURE}" alt="Hills at sunset behind fogged glass" />
  <p class="fog-words" style="position: absolute; inset: 8% 40% 50% 5%">Hello</p>
</div>
<p class="handwriting">See you soon</p>`;

/** One picture in two versions: the eye completes each of them behind the line. */
/** The picture, then what changes it: the shapes, and one row with the sliders between the round buttons. */
const CROPPER = `<div class="cropper" data-crop="free 1/1 16/9" data-crop-tools="zoom straighten turn flip reset" style="--ab-cropper-height: 14rem">
  <img src="${PICTURE}" alt="Hills at sunset" />
</div>`;

const COMPARE = `<div class="compare">
  <img class="compare-item" src="${PICTURE}" alt="Hills at sunset, in gray" style="filter: grayscale(1)" />
  <img class="compare-item" src="${PICTURE}" alt="Hills at sunset, in color" />
  <input class="compare-range" type="range" aria-label="Show more of the gray hills" />
  <span class="btn btn-circle compare-handle" aria-hidden="true"></span>
</div>`;

const AVATARS = `<div class="avatar-group" role="group" aria-label="Reviewers">
  <span class="avatar avatar-primary" role="img" aria-label="Arash Karimi">AK</span>
  <span class="avatar avatar-accent" role="img" aria-label="Sara Ahmadi">SA</span>
  <span class="avatar" role="img" aria-label="Two more">+2</span>
</div>`;

const MENU = `<ul class="menu" role="none">
  <li role="none"><button type="button" class="menu-item" role="menuitem">New</button></li>
  <li role="none"><button type="button" class="menu-item" role="menuitem">Open</button></li>
  <li role="separator"></li>
  <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Word wrap</button></li>
</ul>`;

/** The four steps on each other: the page, a region on it, a raised card, and what opens over it. */
const LIST = (rows: string): string => `<ul class="list">${rows}</ul>`;
const LADDER = `<div class="stack">
  ${LIST(row("A list on the page") + row("The next row"))}
  <div class="card"><div class="card-body">
    <h4 class="card-title">A card, one step up</h4>
    ${LIST(row("A list in the card") + row("The next row"))}
    <div><div class="dropdown-menu g-open" role="menu" aria-label="Over it">${MENU}</div></div>
  </div></div>
</div>`;

const LAYERS = `<div class="card"><div class="card-body">
  <h4 class="card-title">Notes</h4>
  <p>The card sits on the page, and the menu on the card.</p>
  <div class="dropdown-menu g-open" role="menu" aria-label="File">${MENU}</div>
</div></div>`;

const TOAST = `<div class="toast toast-success">
  <div class="toast-body"><strong>Saved</strong><p>The draft is saved.</p></div>
  <button type="button" class="btn btn-ghost btn-square btn-sm" aria-label="Dismiss">×</button>
</div>`;

const FIGURES = `<dl class="stat">
  <div><dt>Revenue</dt><dd>$10,980</dd><dd>Up 11% from last week</dd></div>
  <div><dt>Orders</dt><dd>412</dd><dd>Up 6% from last week</dd></div>
</dl>`;

const STORAGE = `<div class="card"><div class="card-body">
  <h4 class="card-title">Storage</h4>
  <div class="alert alert-warning">${icon("bell")}<span>Almost full.</span></div>
  <meter class="meter" value="0.86" aria-label="Storage used">86%</meter>
  <p>43 of 50 GB used.</p>
</div></div>`;

const BARS = `<div class="card"><div class="card-body">
  <h4 class="card-title">Orders</h4>
  <p>1,970 this week, 12% more than last week.</p>
  <div class="chart chart-bars" data-average="Avg" data-values="240, 310, 180, 420, 390, 150, 280" data-labels="Mon, Tue, Wed, Thu, Fri, Sat, Sun" aria-label="Orders this week"></div>
</div></div>`;

const NOTHING = `<div class="empty-state">
  <span class="empty-state-icon" data-icon="search-thin"></span>
  <h4 class="empty-state-title">No results for “jazz”</h4>
  <p>Check the spelling or try a new search.</p>
  <div class="empty-state-actions"><button type="button" class="btn btn-soft btn-primary">Clear search</button></div>
</div>`;

const TICKETS = `<div class="stepper">
  <button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer tickets">−</button>
  <input class="stepper-input" type="number" value="2" min="1" max="10" aria-label="Tickets" />
  <button type="button" class="stepper-button" tabindex="-1" aria-label="More tickets">+</button>
</div>`;

const STEPS = `<ol class="steps" aria-label="Checkout">
  <li>Cart</li><li>Shipping</li><li aria-current="step">Payment</li><li>Review</li></ol>`;

const TIMELINE = `<ol class="timeline">
  <li><time datetime="2026-07-01">July 1</time><strong>Notes written</strong><p>Mina wrote the first draft.</p></li>
  <li><time datetime="2026-07-02">July 2</time><strong>Preview shared</strong><p>The whole team can open it.</p></li>
  <li aria-current="time"><time datetime="2026-07-03">July 3</time><strong>In review</strong></li>
</ol>`;

const LINES = `<div class="stack">
  <ul class="tree tree-lines" aria-label="Project">
    <li><details open><summary class="tree-item">src</summary><ul>
      <li><button type="button" class="tree-item" aria-current="true">card.ts</button></li>
      <li><button type="button" class="tree-item">main.ts</button></li>
    </ul></details></li>
    <li><button type="button" class="tree-item">README.md</button></li>
  </ul>
  <div class="divider">or</div>
  <nav class="breadcrumbs" aria-label="Breadcrumb"><ol>
    <li><a href="#blocks">Home</a></li>
    <li><a href="#blocks">Guides</a></li>
    <li><a href="#blocks" aria-current="page">Lines</a></li>
  </ol></nav>
</div>`;

const CARDS = `<div class="stack">
  <article class="card"><div class="card-body">
    <h4 class="card-title">Quarterly report</h4><p>Revenue grew in every region.</p>
    <div class="card-actions">
      <button type="button" class="btn btn-sm btn-primary">Open</button>
      <button type="button" class="btn btn-sm btn-ghost">Share</button>
    </div>
  </div></article>
  <article class="card"><div class="card-body">
    <h4 class="card-title">Team lunch</h4><p>Friday at noon, on the roof.</p>
    <div class="card-actions"><button type="button" class="btn btn-sm btn-primary">Join</button></div>
  </div></article>
</div>`;

const NESTED = `<article class="card"><div class="card-body">
  <h4 class="card-title">Trip to Shiraz</h4><p>Four days in spring.</p>
  ${LIST(row("Hotel", { trailing: "Booked" }) + row("Train", { trailing: "To pay" }))}
  <div class="card-actions"><button type="button" class="btn btn-primary">Pay</button></div>
</div></article>`;

const JOINED = `<div class="join" role="group" aria-label="View">
  <button type="button" class="btn join-item" aria-pressed="true">Day</button>
  <button type="button" class="btn join-item" aria-pressed="false">Week</button>
  <button type="button" class="btn join-item" aria-pressed="false">Month</button>
</div>`;

// A split button: one action and its other ways, joined as one control.
const SPLIT = `<div class="dropdown"><div class="join btn-split" role="group" aria-label="Send">
  <button type="button" class="btn btn-primary join-item">Send</button>
  <button type="button" class="btn btn-primary join-item btn-split-toggle" popovertarget="send-ways" aria-haspopup="menu" aria-label="More ways to send">${icon("chevron-down")}</button>
</div>
<div class="dropdown-menu" popover id="send-ways" role="menu" aria-label="More ways to send" data-placement="block-end end"><ul class="menu" role="none">
  <li role="none"><button type="button" class="menu-item" role="menuitem">Send later</button></li>
  <li role="none"><button type="button" class="menu-item" role="menuitem">Send a copy to me</button></li>
</ul></div></div>`;

const TABLE = `<table class="table">
  <thead><tr><th scope="col">Order</th><th scope="col">Total</th></tr></thead>
  <tbody><tr><td>1042</td><td>$24</td></tr><tr><td>1043</td><td>$8</td></tr></tbody>
</table>`;

const PEOPLE = [
  "Mina Rahimi",
  "Contoso",
  "Fabrikam",
  "Omid Karimi",
  "Northwind",
  "Sara Lind",
  "Tailspin",
  "Reza Naderi",
];
const PAID = [
  ["success", "Paid"],
  ["warning", "Waiting"],
  ["error", "Late"],
] as const;
interface Orders {
  /** Rows that start checked. */
  readonly chosen?: readonly number[];
  /** Search, filters and pages, with this many rows on a page. */
  readonly pages?: number;
  /** A row opens to show what is in the order. */
  readonly details?: boolean;
  /** The buttons of a row in a menu, in a last column. */
  readonly menu?: boolean;
  /** More columns than fit, and the totals under them. */
  readonly wide?: boolean;
  /** Late orders get a wash of their color. */
  readonly attention?: boolean;
  readonly totals?: boolean;
  /** A menu for the columns, and titles to drag wider. */
  readonly arrange?: boolean;
  /** Rows in groups by status, each with its sum. */
  readonly groups?: boolean;
  readonly busy?: boolean;
  readonly classes?: string;
}

const ROW_MENU = (id: string, number: string): string => `<td class="data-table-fit"><div class="dropdown">
  <button type="button" class="btn btn-ghost btn-sm btn-square" popovertarget="${id}-menu-${number}" aria-haspopup="menu" aria-label="Actions for order ${number}">${icon("more")}</button>
  <div class="dropdown-menu" popover id="${id}-menu-${number}" role="menu" aria-label="Order ${number}"><ul class="menu" role="none">
    <li role="none"><button type="button" class="menu-item" role="menuitem">Edit</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem">Send a reminder</button></li>
  </ul></div></div></td>`;

/** What shows when nothing is there, and what helps. */
const EMPTY = (cls: string, title: string, text: string, action: string): string =>
  `<div class="empty-state ${cls}" hidden><span class="empty-state-icon" data-icon="${cls === "data-table-none" ? "search-thin" : "receipt"}"></span>
    <h5 class="empty-state-title">${title}</h5><p>${text}</p><div class="empty-state-actions">${action}</div></div>`;

/** A data table of `count` orders. */
const orders = (id: string, count: number, has: Orders = {}): string => {
  const { chosen = [], pages = 0 } = has;
  const day = (at: number): string => {
    const date = new Date(Date.UTC(2026, 11, at));
    const text = date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
    return `<time datetime="${date.toISOString().slice(0, 10)}">${text}</time>`;
  };
  const columns = 6 + Number(has.details ?? 0) + Number(has.menu ?? 0) + (has.wide ? 4 : 0);
  let sum = 0;
  const sums = new Map<string, { rows: string[]; sum: number }>();
  const rows = Array.from({ length: count }, (_, i) => {
    const total = ((i * 7919) % 4000) / 10 + 8;
    sum += total;
    const [color, status] = PAID[(i * 5) % 3] ?? PAID[0];
    const number = String(1042 + i);
    const more = `${id}-more-${number}`;
    const late = has.attention && color === "error" ? ' class="data-table-error"' : "";
    const html = `<tr${late}${chosen.includes(i) ? ' aria-selected="true"' : ""}>
      <td class="data-table-select"><input class="checkbox" type="checkbox"${chosen.includes(i) ? " checked" : ""} aria-label="Order ${number}"></td>
      ${has.details ? `<td class="data-table-open"><button type="button" class="btn btn-ghost btn-square btn-xs data-table-toggle" aria-expanded="${String(i === 1)}" aria-controls="${more}" aria-label="What is in order ${number}"></button></td>` : ""}
      <th scope="row">${has.wide ? `<a class="data-table-row-link" href="#data-table">${number}</a>` : number}</th><td>${PEOPLE[(i * 3) % PEOPLE.length] ?? ""}</td>
      <td>${day(20 - ((i * 7) % 40))}</td>
      <td data-value="${status}"><span class="badge badge-soft badge-${color}">${status}</span></td>
      ${has.wide ? `<td>${["Card", "Transfer", "Cash"][i % 3] ?? ""}</td><td>${["Berlin", "Tehran", "Oslo"][i % 3] ?? ""}</td><td>${day(24 - ((i * 7) % 40))}</td><td>${["Express", "Standard"][i % 2] ?? ""}</td>` : ""}
      <td class="data-table-end">$${total.toFixed(2)}</td>${has.menu ? ROW_MENU(id, number) : ""}</tr>${
        has.details
          ? `<tr class="data-table-details" id="${more}"${i === 1 ? "" : " hidden"}><td colspan="${String(columns)}"><div>Two chairs and a lamp. Sent to the door, with a call before.</div></td></tr>`
          : ""
      }`;
    const group = sums.get(status) ?? { rows: [], sum: 0 };
    sums.set(status, { rows: [...group.rows, html], sum: group.sum + total });
    return html;
  }).join("");
  const bodies = has.groups
    ? [...sums]
        .map(
          ([status, group]) =>
            `<tbody><tr class="data-table-group"><th scope="rowgroup" colspan="${String(columns)}"><span>${status}</span></th></tr>${group.rows.join("")}<tr class="data-table-subtotal"><td class="data-table-select"></td><th scope="row">${String(group.rows.length)} orders</th><td></td><td></td><td></td><td class="data-table-end">$${group.sum.toFixed(2)}</td>${has.menu ? '<td class="data-table-fit"></td>' : ""}</tr></tbody>`,
        )
        .join("")
    : `<tbody>${rows}</tbody>`;
  const sort = (name: string, kind = "", cls = "", more = ""): string =>
    `<th scope="col"${kind && ` data-sort="${kind}"`}${cls && ` class="${cls}"`}${more}><button type="button" class="data-table-sort">${name}</button></th>`;
  const tools = `<div class="data-table-tools" hidden>
    <form class="search search-sm" role="search"><span class="search-icon" data-icon="search"></span>
      <input class="search-input" type="search" placeholder="Search orders" aria-label="Search orders">
      <button class="search-clear" type="reset" aria-label="Clear search"></button></form>
    <select class="select select-sm" data-column="status" aria-label="Status"><option value="">Any status</option><option>Paid</option><option>Waiting</option><option>Late</option></select>${
      has.arrange
        ? `<div class="data-table-actions"><div class="dropdown"><button type="button" class="btn btn-ghost btn-sm" popovertarget="${id}-columns" aria-haspopup="menu">Columns</button><div class="dropdown-menu data-table-columns" popover id="${id}-columns" role="menu" aria-label="Columns"></div></div></div>`
        : ""
    }
  </div>`;
  const foot = `<div class="data-table-foot" hidden>
    <p class="data-table-range"><span></span> of <span></span></p>
    <label>Rows <select class="select select-sm data-table-size"><option>${String(pages)}</option><option>${String(pages * 2)}</option><option>${String(pages * 4)}</option></select></label>
    <nav class="pagination pagination-sm" aria-label="Pages of orders"><ul>
      <li><button type="button" data-page="previous" aria-label="Previous page">${icon("back")}</button></li>
      <li><button type="button" data-page="next" aria-label="Next page">${icon("chevron-forward")}</button></li></ul></nav>
  </div>`;
  const wideHeads = has.wide
    ? `<th scope="col">Paid with</th><th scope="col">City</th><th scope="col"${has.arrange ? " data-hidden" : ""}>Arrives</th><th scope="col">Delivery</th>`
    : "";
  return `<section class="data-table${has.classes ? ` ${has.classes}` : ""}" aria-labelledby="${id}"${has.busy ? ' aria-busy="true"' : ""}>
  <header class="data-table-bar"><h4 class="data-table-title" id="${id}">Orders</h4>
    <div class="data-table-actions"><button type="button" class="btn btn-soft btn-sm">New order</button></div></header>
  <div class="data-table-bar data-table-selection" role="group" aria-label="Selected orders" hidden>
    <p class="data-table-count"><span>0</span> selected</p>
    <button type="button" class="btn btn-ghost btn-sm data-table-clear">Clear</button>
    <div class="data-table-actions"><button type="button" class="btn btn-ghost btn-sm">Archive</button>
    <button type="button" class="btn btn-primary btn-sm">Mark paid</button></div></div>
  ${pages ? tools : ""}
  <div class="table-scroll" role="group" aria-labelledby="${id}" tabindex="0"><table class="table">
    <thead><tr><th scope="col" class="data-table-select"><input class="checkbox" type="checkbox" aria-label="All orders"></th>${
      has.details ? '<td class="data-table-open"></td>' : ""
    }${sort("Order", "number")}${sort("Customer")}${sort("Date", "date", "", ' data-from="sm"')}${sort("Status", "", "", ' data-column="status"')}${wideHeads}${sort("Total", "number", "data-table-end")}${
      has.menu ? '<th scope="col" class="data-table-fit"><span class="visually-hidden">Actions</span></th>' : ""
    }</tr></thead>
    ${bodies}${
      has.totals
        ? `<tfoot><tr><td class="data-table-select"></td>${has.details ? '<td class="data-table-open"></td>' : ""}<th scope="row">${String(count)} orders</th><td></td><td></td><td></td>${has.wide ? "<td></td><td></td><td></td><td></td>" : ""}<td class="data-table-end">$${sum.toFixed(2)}</td>${has.menu ? '<td class="data-table-fit"></td>' : ""}</tr></tfoot>`
        : ""
    }</table></div>
  ${pages ? EMPTY("data-table-none", "No orders found", "Try other words, or show every status.", '<button type="button" class="btn btn-soft btn-sm data-table-reset">Show all orders</button>') : ""}
  ${count ? "" : EMPTY("data-table-empty", "No orders yet", "Orders show up here as soon as someone buys.", '<button type="button" class="btn btn-soft btn-sm">New order</button>')}
  ${pages ? foot : ""}
</section>`;
};

const HERO = `<section class="hero hero-center"><div class="hero-content">
  <h4 class="hero-title">Wake up somewhere new.</h4>
  <p class="hero-lead">Quiet cabins, two hours from the city.</p>
  <div class="hero-actions">
    <button type="button" class="btn btn-primary">Find a cabin</button>
    <button type="button" class="btn">Gift a stay</button>
  </div>
</div></section>`;

const PLAN = `<div class="card"><div class="card-body">
  <h4 class="card-title">Team <span class="badge badge-soft badge-primary">Popular</span></h4>
  <p>$8 for each person, every month.</p>
  <div class="card-actions">
    <button type="button" class="btn btn-primary">Start free</button>
    <button type="button" class="btn btn-ghost">Compare plans</button>
  </div>
</div></div>`;

const NEWS = `<div class="stack stack-horizontal">
  <span class="indicator">
    <button type="button" class="btn btn-circle" aria-label="Messages, 3 new">${icon("bell")}</button>
    <span class="indicator-item" aria-hidden="true">3</span>
  </span>
  <span class="badge badge-success">Paid</span><span class="badge">Draft</span>
</div>`;

const DECIDE = `<div class="card"><div class="card-body">
  <h4 class="card-title">Delete this album?</h4>
  <p>The 24 photos in it go too.</p>
  <div class="card-actions">
    <button type="button" class="btn btn-error">Delete</button>
    <button type="button" class="btn">Keep it</button>
  </div>
</div></div>`;

const FOCUS_BAR = `<div class="toolbar" role="toolbar" aria-label="Page">
  <button type="button" class="btn btn-ghost">Undo</button>
  <button type="button" class="btn btn-ghost">Preview</button>
  <button type="button" class="btn btn-primary">Publish</button>
</div>`;

const mail = (from: string, about: string, read: boolean): string =>
  `<li><div class="list-row"${read ? " data-read" : ""}><span class="list-content"><span class="list-title">${from}</span><span class="list-description">${about}</span></span></div></li>`;
const LIVE_ROWS = `<div class="stack">
  <ul class="list" data-rows>${mail("Mina", "The first draft", true)}${mail("Omid", "Lunch on Friday?", false)}${mail("Sara", "Photos from the trip", true)}${mail("Billing", "Your receipt", true)}${mail("Leila", "New cabin", false)}</ul>
  <button type="button" class="btn" data-rows-go>Archive what I read</button>
</div>`;

const LIVE_TOASTS = `<button type="button" class="btn" data-toast>Show a message</button>`;

const LIVE_MENU = `<div class="dropdown">
  <button type="button" class="btn" popovertarget="file" aria-haspopup="menu">File</button>
  <div class="dropdown-menu" popover id="file" role="menu" aria-label="File">${MENU}</div>
</div>`;

const LIVE_SHEET = `<button class="btn" type="button" command="show-modal" commandfor="share">Share</button>
<dialog id="share" class="sheet sheet-medium" aria-labelledby="share-title" closedby="any">
  <span class="sheet-grabber" aria-hidden="true"></span>
  <div class="sheet-header">
    <div><button class="btn btn-soft btn-circle" type="button" command="close" commandfor="share" aria-label="Close">${icon("close")}</button></div>
    <h2 id="share-title" class="sheet-title">Share</h2>
  </div>
  <div class="sheet-body"><p>Anyone with the link can see this album.</p>
    <button class="btn btn-primary btn-block" type="button">Copy link</button></div>
</dialog>`;

export const BLOCKS: readonly Block[] = [
  {
    id: "proximity",
    name: "Proximity",
    idea: "Things that sit close read as one group.",
    look: "The checkout shows two clear blocks, Contact and Card, not four loose fields. Each gap between groups is at least twice the gap inside one.",
    parts: [
      ["A form with two groups", CHECKOUT],
      ["Two groups of filters", FILTERS],
      ["Settings in sections", SETTINGS],
      ["Pick one", PICK],
      ["Groups in a toolbar", GROUPED_TOOLBAR],
      ["Groups in a sidebar", SIDEBAR],
      ["Choices, and the way out", ACTIONS],
      ["A conversation", CHAT],
      ["A group: a color for each person", GROUP_CHAT],
      ["Things on one string", BEADS],
      ["A photo behind fogged glass, and a line by hand", FOG],
      ["The field of a chat: a file, the words, and one button", COMPOSER],
      ["Apps, a folder and a file: each picture with its name", APP_ICONS],
      ["A picture to crop, and the tools for it", CROPPER],
      ["Cards of different heights in columns", MASONRY],
      ["A home screen: apps in rows, and a widget in line with them", HOME_SCREEN],
      ["Two windows: the title at one end, the buttons at the other, and the one in front", WINDOW_BARS],
      ["A countdown: each number with its word", COUNTDOWN],
      ["A chart: each bar with its name, and the scale beside them", BARS],
      ["Three choices of a look", LOOK_SWITCH],
    ],
  },
  {
    id: "similarity",
    name: "Similarity: same job, same look",
    idea: "Things that look alike read as the same kind.",
    look: "Everything chosen says so in one way, and “on” can't be read as “off”. Danger looks like danger in every component. You can tell a field to read from one that is off.",
    parts: [
      ["Chosen", CHOSEN],
      ["A row of filters", FILTER_ROW],
      ["On and off", ON_OFF],
      ["A chosen row or day", CHOSEN_ROWS],
      ["Where you are", HERE],
      ["Danger", DANGER],
      ["To type in, to read, and off", CLOSED],
      ["Disabled", DISABLED],
      ["New", UNREAD],
      ["Who is online", STATUSES],
      ["Busy, in every kind of spinner", BUSY],
    ],
  },
  {
    id: "continuity",
    name: "Continuity",
    idea: "The eye follows a line or an edge.",
    look: "Titles in a list start on one edge, with or without an icon, and so do the names in a menu. The hint starts where the text in the field starts. The lines between rows start at the text and end with the row's content.",
    parts: [
      [
        "Rows with an icon",
        section(
          "with",
          "With icons",
          row("Wi-Fi", { icon: "wifi" }) +
            row("Bluetooth", { icon: "bluetooth" }) +
            row("Sound", { icon: "bell-bold" }),
        ),
      ],
      [
        "Rows without one",
        section(
          "without",
          "Without icons",
          row("Language", { trailing: "English" }) + row("Backup", { subtitle: "Yesterday at 22:10" }),
        ),
      ],
      [
        "Only some with one",
        section(
          "some",
          "Some with icons",
          row("Wi-Fi", { icon: "wifi", trailing: "Home" }) +
            row("Language", { trailing: "English" }) +
            row("Sound", { icon: "bell-bold" }),
        ),
      ],
      ["A menu with a mark", `<div class="dropdown-menu g-open" role="menu" aria-label="View">${MENU}</div>`],
      ["A field and its hint", HINTS],
      [
        "A field with a message",
        `<div class="field"><label class="field-label" for="edge">Code</label>
          <input class="input" id="edge" value="12" aria-invalid="true" aria-describedby="edge-error" />
          <p class="field-error" id="edge-error">Enter the 6 digits.</p></div>`,
      ],
    ],
  },
  {
    id: "closure",
    name: "Closure",
    idea: "The eye finishes a shape that is only hinted at.",
    look: "The toolbars read as buttons without any borders, and a swap shows one icon at a time in the same place. The circles read whole where they overlap.",
    parts: [
      ["Ghost buttons in a toolbar", TOOLBAR],
      ["Menus of an app in a row", MENU_BAR],
      ["Tabs of open files", FILE_TABS],
      ["Apps in a dock, and the trash behind a line", DOCK],
      ["Swaps in a toolbar", SWAPS],
      ["Circles that overlap", AVATARS],
      ["Two versions of one picture, cut at a line", COMPARE],
    ],
  },
  {
    id: "ground",
    name: "Figure and ground",
    idea: "People split a view into front and back.",
    look: "The steps are clear: the page, a quiet region on it, a raised card, and what opens over it. Each step looks different from the one below.",
    parts: [
      ["Page, region, card, menu", LADDER],
      ["A window and a phone, and what is in them", MOCKUPS],
      ["Page, card, menu", LAYERS],
      [
        "A dialog",
        dialog(
          "",
          "rename",
          "Rename the file?",
          "Links to the old name stop working.",
          `<button class="btn btn-ghost" value="cancel">Cancel</button><button class="btn btn-primary" value="ok">Rename</button>`,
        ),
      ],
      ["A message", TOAST],
    ],
  },
  {
    id: "simplicity",
    name: "Simplicity (Prägnanz)",
    idea: "People read the simplest shape they can.",
    look: "One clear cue for each edge, not a border, a fill and a shadow at once. Nothing is boxed more than two deep.",
    parts: [
      ["Figures", FIGURES],
      [
        "Actions with their labels, and folded away where there is no room",
        `<div class="stack">${FOLDED(false)}${FOLDED(true)}</div>`,
      ],
      ["A card with a message in it", STORAGE],
      ["Pictures cut to a shape, with no frame", CUTOUTS],
      [
        "Questions",
        accordion(
          "plan",
          [
            ["What is included?", "Everything in the list, and the support."],
            ["Can I cancel?", "At any time."],
          ],
          true,
        ),
      ],
    ],
  },
  {
    id: "symmetry",
    name: "Symmetry",
    idea: "People look for balance.",
    look: "Centered things are truly centered, also from right to left. Two actions weigh the same on both sides.",
    parts: [
      ["Nothing here yet", NOTHING],
      [
        "A question",
        dialog(
          "modal-alert",
          "photo",
          "Delete this photo?",
          "It will be deleted from all your devices.",
          `<button class="btn btn-soft" value="cancel">Cancel</button><button class="btn btn-error" value="delete">Delete</button>`,
        ),
      ],
      ["A small count", TICKETS],
    ],
  },
  {
    id: "connection",
    name: "Connection",
    idea: "Things joined by a line read as linked.",
    look: "The lines that join things are one family, with one weight and color: steps, timeline, tree. A divider parts things, so it is thinner. A tooltip's arrow joins it to the one button it describes, not to its neighbour.",
    parts: [
      ["Steps", STEPS],
      ["Steps, one under the other", STEPS.replace("steps", "steps steps-vertical")],
      ["Timeline", TIMELINE],
      ["Tree, divider, breadcrumbs", LINES],
      ["A tooltip and the button it describes", POINTED],
    ],
  },
  {
    id: "region",
    name: "Common region",
    idea: "Things inside one box read as related.",
    look: "Lists, tables and questions share one quiet surface, cards and figures another. Lines inside a group are softer than its edge. Nothing is boxed more than two deep. In the soft styles, where depth takes the place of borders, the groups still read.",
    parts: [
      ["Two cards", CARDS],
      ["A group in a card, two deep", NESTED],
      ["Joined buttons", JOINED],
      ["A split button: one action, and a menu of other ways to do it", SPLIT],
      ["A table", `<div class="table-scroll" role="region" aria-label="Orders" tabindex="0">${TABLE}</div>`],
      [
        "Questions",
        accordion("region", [
          ["What is included?", "Everything in the list, and the support."],
          ["Can I cancel?", "At any time."],
        ]),
      ],
      ["Figures", FIGURES],
    ],
  },
  {
    id: "data-table",
    name: "Data table",
    idea: "A title, its actions, the column titles and the rows are one group.",
    look: "The rows line up under their titles, and numbers at the end. Search, choose a status, turn the page, open a row: the title and the bars stay where they are. Check a row: the bar says how many and what you can do. In the wide table the first and the last column stay. In the table with a Columns button, choose which ones show, drag the end of a title, and sort by a second one with Shift. The title of a group stays while its rows pass. On a phone each row is a block that reads by itself.",
    parts: [
      ["Search, filter, pages and rows that open", orders("orders-long", 48, { pages: 6, details: true, menu: true })],
      ["With rows chosen", orders("orders-chosen", 5, { chosen: [1, 3] })],
      [
        "Wide: the ends and the totals stay, and a row is a link",
        orders("orders-wide", 24, {
          chosen: [2],
          menu: true,
          wide: true,
          totals: true,
          attention: true,
          classes: "data-table-pin-start data-table-pin-end data-table-pin-foot",
        }),
      ],
      [
        "Columns to show, hide and drag wider",
        orders("orders-columns", 24, {
          pages: 6,
          menu: true,
          wide: true,
          arrange: true,
          classes: "data-table-resize data-table-pin-end",
        }),
      ],
      ["Groups, each with its sum", orders("orders-groups", 18, { groups: true, menu: true, totals: true })],
      [
        "Groups on a phone",
        `<div style="inline-size: min(22.5rem, 100%)">${orders("orders-groups-phone", 6, { groups: true, menu: true })}</div>`,
      ],
      ["While it loads", orders("orders-busy", 3, { busy: true })],
      ["Nothing there yet", orders("orders-none", 0)],
      [
        "On a phone",
        `<div style="inline-size: min(22.5rem, 100%)">${orders("orders-phone", 9, { chosen: [2], pages: 3, details: true, menu: true, totals: true })}</div>`,
      ],
    ],
  },
  {
    id: "inputs",
    name: "Inputs",
    idea: "What belongs to a field stands inside it: one line and one ring go around everything.",
    look: "Click into a field: the ring goes around the whole box, not around a part of it. An icon or a unit is quiet, and what you typed is not. Show and hide the password and type in it: each rule gets its check. Clear, copy, and write a long note: the box grows. Type a number, a card, a phone or a day: the spaces and marks come by themselves, the caret stays where you are, and the line under it says what a form would get. In a label that floats, the words stay on one edge. A right, a busy and a wrong field each look the same as everywhere else.",
    parts: [
      ["Every control, in the field look you pick at the top", LOOKS_CONTROLS],
      ["A label inside, parts and states, in the same look", LOOKS_STATES],
      ["Icons, units and buttons inside", INSIDE],
      ["Password, clear, copy, count, grow", HELPERS],
      ["Numbers and money", NUMBERS],
      ["Card, phone and patterns", PATTERNS],
      ["Dates and times", DAYS],
      ["Picking a date: calendar, range, time, days you cannot pick", PICKING],
      ["Picking a date in every size", PICKING_SIZES],
      ["Choosing: search, many, tags, only the list, from your app", CHOOSING],
      ["Choosing in every size", CHOOSING_SIZES],
      ["Two handles, marks in a switch, a color, files on their way, codes in groups, units", FINISHING],
      ["The label inside the field", FLOATING],
      ["Right, busy, wrong, read-only, off", ANSWERS],
      ["Sizes and looks", SIZES],
    ],
  },
  {
    id: "focus",
    name: "Focal point",
    idea: "People look first at what is different.",
    look: "One main action in each area. Your eye lands on it first, and the others stay quiet.",
    parts: [
      ["One main action", HERO],
      ["A plan to pick", PLAN],
      ["A question", DECIDE],
      ["A toolbar", FOCUS_BAR],
      ["Something new", NEWS],
    ],
  },
  {
    id: "motion",
    name: "Moving together",
    idea: "Things that move together read as one group.",
    look: "Try each one. The names in the menu follow each other. The sheet brings its content along. The rows leave to one side, and the rest close the gap as one. New messages push the others up together.",
    parts: [
      ["A menu", LIVE_MENU],
      ["A sheet", LIVE_SHEET],
      ["Rows that leave", LIVE_ROWS],
      ["Messages", LIVE_TOASTS],
      [
        "Answers",
        accordion("delivery", [
          ["How long does it take?", "Two days, or one with express."],
          ["Can I return it?", "Within 30 days."],
        ]),
      ],
    ],
  },
];
