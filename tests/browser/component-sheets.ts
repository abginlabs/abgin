// Markup of the components in representative states, shared by the component and visual regression tests. Plain HTML as the
// documentation recommends it; no script.

const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];
const SIZES = ["xs", "sm", "md", "lg", "xl"];
const cap = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
const row = (...items: readonly string[]): string => `<div class="row">${items.join("\n")}</div>`;
const ICON = `<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 2v12M2 8h12"/></svg>`;
/** A picture that needs no request. */
const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#2a6f97"/><circle cx="480" cy="120" r="80" fill="#f4a261"/><path d="M0 320 220 120l160 140 90-70 170 130z" fill="#264653"/></svg>')}`;

export const ACTIONS = `
  ${row(`<button type="button" class="btn">Default</button>`, ...ROLES.map((r) => `<button type="button" class="btn btn-${r}">${cap(r)}</button>`))}
  ${["soft", "outline", "ghost", "link"]
    .map((v) =>
      row(
        `<button type="button" class="btn btn-${v}">${cap(v)}</button>`,
        ...ROLES.map((r) => `<button type="button" class="btn btn-${v} btn-${r}">${cap(r)}</button>`),
      ),
    )
    .join("\n")}
  ${row(...SIZES.map((s) => `<button type="button" class="btn btn-primary btn-${s}">Size ${s}</button>`))}
  ${row(
    `<button type="button" class="btn btn-pill">Pill</button>`,
    `<button type="button" class="btn btn-square" aria-label="Add">${ICON}</button>`,
    `<button type="button" class="btn btn-circle btn-primary" aria-label="Add">${ICON}</button>`,
    `<button type="button" class="btn btn-wide">Wide</button>`,
    `<button type="button" class="btn" disabled>Disabled</button>`,
    `<button type="button" class="btn btn-outline" aria-disabled="true">Unavailable</button>`,
    `<button type="button" class="btn" aria-pressed="true">Pressed</button>`,
    `<a class="btn btn-primary" href="#top">A link</a>`,
  )}
  ${row(
    `<div class="join" role="group" aria-label="View"><button type="button" class="btn join-item" aria-pressed="true">Day</button><button type="button" class="btn join-item" aria-pressed="false">Week</button><button type="button" class="btn join-item" aria-pressed="false">Month</button></div>`,
    `<div class="join join-sm" role="group" aria-label="Pages"><button type="button" class="btn btn-outline join-item">Back</button><button type="button" class="btn btn-outline join-item">Next</button></div>`,
    `<div class="join join-vertical" role="group" aria-label="Order"><button type="button" class="btn btn-primary join-item">Up</button><button type="button" class="btn btn-primary join-item">Down</button></div>`,
    `<form class="join" role="search" aria-label="Search"><label class="visually-hidden" for="join-search">Search</label><input class="input join-item" id="join-search" type="search" placeholder="Search"><button type="button" class="btn btn-primary join-item">Go</button></form>`,
  )}
  <p>Read the <a class="link" href="#top">terms</a>, ${ROLES.map((r) => `<a class="link link-${r}" href="#top">${r}</a>`).join(", ")}.</p>
  <button type="button" class="btn btn-block">Block</button>`;

const field = (id: string, label: string, control: string, extra = "", look = ""): string =>
  `<div class="field${look ? ` field-${look}` : ""}"><label class="field-label" for="${id}">${label}</label>${control}${extra}</div>`;

export const FORMS = `
  <div class="grid">
    ${field("f-name", "Name", `<input class="input" id="f-name" type="text" autocomplete="name" required aria-describedby="f-name-hint" value="Ada Lovelace">`, `<p class="field-hint" id="f-name-hint">As on your passport.</p>`)}
    ${field("f-mail", "Email", `<input class="input" id="f-mail" type="email" placeholder="name@example.com">`)}
    ${field("f-code", "Code", `<input class="input" id="f-code" aria-invalid="true" aria-describedby="f-code-error" value="12">`, `<p class="field-error" id="f-code-error">Enter the 6 digits of the code.</p>`)}
    ${field("f-ro", "Read-only", `<input class="input" id="f-ro" readonly value="AB-1042">`)}
    ${field("f-dis", "Disabled", `<input class="input" id="f-dis" disabled value="Not available">`)}
    ${field("f-out", "Outline", `<input class="input input-success" id="f-out" value="Available">`, "", "outline")}
    ${field("f-ghost", "Ghost", `<input class="input" id="f-ghost" value="Untitled">`, "", "ghost")}
    ${field("f-country", "Country", `<select class="select" id="f-country"><option>Iran</option><option>Germany</option></select>`)}
    ${field("f-sel-dis", "Disabled select", `<select class="select" id="f-sel-dis" disabled><option>Iran</option></select>`)}
    ${field(
      "f-text",
      "Message",
      `<textarea class="textarea" id="f-text" rows="3">Two lines of text
in a text area.</textarea>`,
    )}
    ${field("f-list", "Several", `<select class="select" id="f-list" multiple size="3"><option selected>One</option><option>Two</option><option>Three</option></select>`)}
    ${field("f-warn", "Color", `<input class="input input-warning" id="f-warn" value="Check this">`)}
  </div>
  ${row(...SIZES.map((s) => `<input class="input input-${s}" aria-label="Size ${s}" value="Size ${s}" style="inline-size: 8rem">`))}
  ${row(...SIZES.map((s) => `<select class="select select-${s}" aria-label="Size ${s}" style="inline-size: 8rem"><option>Size ${s}</option></select>`))}
  ${["checkbox", "radio"]
    .map((c) =>
      row(
        `<input class="${c}" type="${c}" name="${c}-a" aria-label="Off">`,
        ...["", ...ROLES].map(
          (r, i) =>
            `<input class="${c}${r ? ` ${c}-${r}` : ""}" type="${c}" name="${c}-${String(i)}" checked aria-label="${r || "default"}">`,
        ),
        ...SIZES.map(
          (s) => `<input class="${c} ${c}-${s}" type="${c}" name="${c}-${s}" checked aria-label="Size ${s}">`,
        ),
        `<input class="${c}" type="${c}" name="${c}-d" disabled aria-label="Disabled">`,
        `<input class="${c}" type="${c}" name="${c}-e" disabled checked aria-label="Disabled, checked">`,
        `<input class="${c}" type="${c}" name="${c}-f" aria-invalid="true" aria-label="Invalid">`,
      ),
    )
    .join("\n")}
  ${row(
    `<input class="toggle" type="checkbox" role="switch" aria-label="Off">`,
    ...["", ...ROLES].map(
      (r) =>
        `<input class="toggle${r ? ` toggle-${r}` : ""}" type="checkbox" role="switch" checked aria-label="${r || "default"}">`,
    ),
    ...SIZES.map(
      (s) => `<input class="toggle toggle-${s}" type="checkbox" role="switch" checked aria-label="Size ${s}">`,
    ),
    `<input class="toggle" type="checkbox" role="switch" disabled aria-label="Disabled">`,
    `<input class="toggle" type="checkbox" role="switch" disabled checked aria-label="Disabled, on">`,
  )}
  <div class="grid">
    ${["", ...ROLES.slice(0, 5)].map((r, i) => `<input class="range${r ? ` range-${r}` : ""}" type="range" value="${String(20 + i * 12)}" aria-label="${r || "default"}">`).join("\n")}
    ${SIZES.map((s) => `<input class="range range-${s}" type="range" value="40" aria-label="Size ${s}">`).join("\n")}
    <input class="range" type="range" value="40" disabled aria-label="Disabled">
  </div>
  <fieldset class="field">
    <legend class="field-label">Plan</legend>
    <label class="field-inline"><input class="radio" type="radio" name="plan" checked><span class="field-label">Monthly</span></label>
    <label class="field-inline"><input class="radio" type="radio" name="plan"><span class="field-label">Yearly, with a longer description that wraps in narrow columns</span></label>
  </fieldset>
  <label class="field field-inline"><input class="toggle toggle-success" type="checkbox" role="switch" checked><span class="field-label">Notifications</span></label>
  <label class="field field-inline field-lg"><input class="checkbox" type="checkbox" required><span class="field-label">I accept the terms</span></label>`;

export const DATA = `
  <div class="grid">
    <article class="card">
      <img class="card-media" src="${PICTURE}" alt="" width="640" height="320">
      <div class="card-body"><h3 class="card-title">Quarterly report</h3><p>Revenue grew in every region.</p>
        <div class="card-actions"><a class="btn btn-primary btn-sm" href="#top">Open</a><button type="button" class="btn btn-ghost btn-sm">Later</button></div></div>
    </article>
    <article class="card card-soft"><div class="card-body"><h3 class="card-title">Soft</h3><p>A quiet surface.</p></div></article>
    <article class="card card-outline card-sm"><div class="card-body"><h3 class="card-title">Outline, small</h3><p>On whatever is behind it.</p></div></article>
    <article class="card card-lg"><div class="card-body"><h3 class="card-title">Donaudampfschifffahrtsgesellschaftskapitän</h3><p>A long word in a title.</p></div></article>
    <article class="card" data-surface="overlay"><div class="card-body"><h3 class="card-title">A surface</h3><p>Opaque, or glass: <a class="link" href="#top">read more</a>, <a class="link link-error" href="#top">report</a>.</p>
      <p class="field-hint">A hint on the surface.</p><label class="field field-inline"><input class="checkbox" type="checkbox" checked><span class="field-label">Remember</span></label>
      <div class="card-actions"><button type="button" class="btn btn-primary btn-sm">Save</button><button type="button" class="btn btn-soft btn-error btn-sm">Delete</button><button type="button" class="btn btn-outline btn-sm">Later</button></div></div></article>
  </div>
  <div class="table-scroll" role="region" aria-label="Invoices" tabindex="0">
    <table class="table table-zebra">
      <caption>Invoices, last 30 days</caption>
      <thead><tr><th scope="col">Number</th><th scope="col">Customer</th><th scope="col">Status</th><th scope="col">Amount</th></tr></thead>
      <tbody>
        <tr><th scope="row">1042</th><td>Northwind</td><td><span class="badge badge-success badge-soft">Paid</span></td><td>120.00</td></tr>
        <tr aria-selected="true"><th scope="row">1043</th><td>Contoso</td><td><span class="badge badge-warning badge-soft">Due</span></td><td>80.50</td></tr>
        <tr><th scope="row">1044</th><td>Fabrikam</td><td><span class="badge badge-error badge-soft">Late</span></td><td>2,310.00</td></tr>
        <tr><th scope="row">1045</th><td>Adventure Works</td><td><span class="badge">Draft</span></td><td>15.00</td></tr>
      </tbody>
      <tfoot><tr><th scope="row" colspan="3">Total</th><td>2,525.50</td></tr></tfoot>
    </table>
  </div>
  <table class="table table-xs"><thead><tr><th scope="col">Compact</th><th scope="col">Value</th></tr></thead><tbody><tr><td>One</td><td>1</td></tr><tr><td>Two</td><td>2</td></tr></tbody></table>
  ${["", "soft", "outline"].map((v) => row(`<span class="badge${v ? ` badge-${v}` : ""}">Default</span>`, ...ROLES.map((r) => `<span class="badge badge-${r}${v ? ` badge-${v}` : ""}">${cap(r)}</span>`))).join("\n")}
  ${row(...SIZES.map((s) => `<span class="badge badge-primary badge-${s}">Size ${s}</span>`), `<span class="badge badge-error">7</span>`)}
  <div class="accordion">
    <details class="accordion-item" name="faq" open><summary>What is included?</summary><p>Everything in the list, and the support.</p></details>
    <details class="accordion-item" name="faq"><summary>Can I cancel?</summary><p>At any time.</p></details>
    <details class="accordion-item" name="faq"><summary>A question that is long enough to wrap in a narrow column, so the chevron stays at its end</summary><p>Yes.</p></details>
  </div>`;

export const FEEDBACK = `
  ${["", "soft", "outline"]
    .map(
      (v) =>
        `<div class="grid">${["", "info", "success", "warning", "error"].map((r) => `<div class="alert${r ? ` alert-${r}` : ""}${v ? ` alert-${v}` : ""}">${ICON}<span>${r ? `${cap(r)}: the message says what happened.` : "A message."}</span></div>`).join("\n")}</div>`,
    )
    .join("\n")}
  <div class="alert alert-info alert-soft"><span>A message with an action. It wraps below the text where there is no room for both.</span><button type="button" class="btn btn-sm">Undo</button></div>
  <div class="grid">
    ${["", ...ROLES].map((r, i) => `<progress class="progress${r ? ` progress-${r}` : ""}" value="${String(20 + i * 9)}" max="100" aria-label="${r || "default"}"></progress>`).join("\n")}
    ${SIZES.map((s) => `<progress class="progress progress-${s}" value="60" max="100" aria-label="Size ${s}"></progress>`).join("\n")}
    <progress class="progress" aria-label="Indeterminate"></progress>
  </div>
  ${row(...SIZES.map((s) => `<span class="spinner spinner-${s}" aria-hidden="true"></span>`), `<button type="button" class="btn btn-primary" aria-busy="true">Saving</button>`, `<button type="button" class="btn btn-square" aria-busy="true" aria-label="Loading">${ICON}</button>`)}
  <hr class="divider">
  <div class="divider">or</div>
  <div class="row" style="min-block-size: 3rem"><span>Left</span><div class="divider" role="separator" aria-orientation="vertical"></div><span>Right</span></div>`;

const tabsMarkup = (id: string, cls: string, orientation = ""): string => `<div class="tabs ${cls}">
    <div class="tabs-list" role="tablist" aria-label="${id}"${orientation ? ` aria-orientation="${orientation}"` : ""}>
      <button type="button" class="tab" role="tab" id="${id}-t1" aria-controls="${id}-p1" aria-selected="false" tabindex="-1">Profile</button>
      <button type="button" class="tab" role="tab" id="${id}-t2" aria-controls="${id}-p2" aria-selected="true">Security</button>
      <button type="button" class="tab" role="tab" id="${id}-t3" aria-controls="${id}-p3" aria-selected="false" aria-disabled="true" tabindex="-1">Billing</button>
    </div>
    <div class="tabs-panel" role="tabpanel" id="${id}-p1" aria-labelledby="${id}-t1" hidden>Profile panel</div>
    <div class="tabs-panel" role="tabpanel" id="${id}-p2" aria-labelledby="${id}-t2" tabindex="0">Security panel</div>
    <div class="tabs-panel" role="tabpanel" id="${id}-p3" aria-labelledby="${id}-t3" hidden>Billing panel</div>
  </div>`;
const menuMarkup = (name: string): string => `<ul class="menu" role="menu" aria-label="${name}">
    <li role="none"><button type="button" class="menu-item" role="menuitem">New</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem" aria-haspopup="menu" aria-expanded="false">Open recent</button></li>
    <li role="separator"></li>
    <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Word wrap</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitemradio" aria-checked="true">Comfortable</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitemradio" aria-checked="false">Compact</button></li>
    <li role="none"><button type="button" class="menu-item" role="menuitem" aria-disabled="true">Delete</button></li>
  </ul>`;

export const NAVIGATION = `
  <nav class="navbar" aria-label="Main">
    <a class="navbar-brand" href="#top">Abgin</a>
    <ul class="navbar-items"><li><a class="navbar-link" href="#top" aria-current="page">Docs</a></li><li><a class="navbar-link" href="#top">Blog</a></li><li><a class="navbar-link" href="#top">Pricing</a></li></ul>
    <div class="navbar-end"><button type="button" class="btn btn-ghost">Log in</button><button type="button" class="btn btn-primary">Sign up</button></div>
  </nav>
  <nav class="navbar navbar-floating navbar-sm" aria-label="Floating"><a class="navbar-brand" href="#top">Studio</a>
    <ul class="navbar-items"><li><a class="navbar-link" href="#top" aria-current="page">Work</a></li><li><a class="navbar-link" href="#top">Team</a></li></ul>
    <div class="navbar-end"><button type="button" class="btn btn-outline">Contact</button></div></nav>
  <div class="row">
    <div class="toolbar" role="toolbar" aria-label="Formatting">
      <div role="group" aria-label="Style"><button type="button" class="btn btn-ghost btn-square" aria-pressed="true" aria-label="Bold">B</button><button type="button" class="btn btn-ghost btn-square" aria-pressed="false" aria-label="Italic">I</button></div>
      <div role="separator" aria-orientation="vertical"></div>
      <div class="join" role="group" aria-label="Align"><button type="button" class="btn join-item">Start</button><button type="button" class="btn join-item">End</button></div>
      <button type="button" class="btn btn-ghost" disabled>Undo</button>
    </div>
    <div class="toolbar toolbar-sm" role="toolbar" aria-label="Tools" aria-orientation="vertical"><button type="button" class="btn btn-ghost">Move</button><div role="separator"></div><button type="button" class="btn btn-ghost">Scale</button></div>
  </div>
  ${tabsMarkup("line", "")}
  ${tabsMarkup("soft", "tabs-soft")}
  ${tabsMarkup("outline", "tabs-outline tabs-sm")}
  ${tabsMarkup("vertical", "", "vertical")}
  <nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="#top">Home</a></li><li><a href="#top">Components</a></li><li><a href="#top" aria-current="page">Breadcrumbs</a></li></ol></nav>
  <nav class="pagination" aria-label="Pages"><ul><li><a aria-disabled="true" role="link">Previous</a></li><li><a href="#top" aria-label="Page 1" aria-current="page">1</a></li><li><a href="#top" aria-label="Page 2">2</a></li><li><span>…</span></li><li><a href="#top" aria-label="Page 9">9</a></li><li><a href="#top">Next</a></li></ul></nav>
  <nav class="pagination pagination-sm" aria-label="Small pages"><ul><li><button type="button" aria-label="Small page 1" aria-current="page">1</button></li><li><button type="button" aria-label="Small page 2">2</button></li></ul></nav>
  <div class="grid">
    <nav aria-label="Section"><ul class="menu"><li><a class="menu-item" href="#top" aria-current="page">Overview</a></li><li><a class="menu-item" href="#top">Settings</a><ul class="menu"><li><a class="menu-item" href="#top">Members</a></li></ul></li></ul></nav>
    ${menuMarkup("Commands")}
  </div>`;

/** Overlays as they look when they are open, in the page, for pictures and measurements. */
export const OVERLAYS = `
  <div class="grid">
    <div class="dropdown-menu">${menuMarkup("File")}</div>
    <div class="popover" role="group" aria-label="Filters"><h3>Filters</h3><p>Show <a class="link" href="#top">archived</a> projects.</p><button type="button" class="btn btn-sm btn-primary">Apply</button></div>
    <div><span class="tooltip" role="tooltip">Saves the document (Ctrl+S)</span></div>
  </div>
  <div class="drawer" style="position: static; inline-size: auto"><h2 class="modal-title">Filters</h2><p>Only <a class="link" href="#top">your projects</a>.</p><button type="button" class="btn btn-sm">Reset</button></div>
  <div class="modal-box" style="max-inline-size: 32rem"><h2 class="modal-title">Delete this file?</h2><p>This cannot be undone. <a class="link" href="#top">Why?</a></p><div class="modal-actions"><button type="button" class="btn btn-ghost">Cancel</button><button type="button" class="btn btn-error">Delete</button></div></div>
  <div class="grid">
    ${["", "info", "success", "warning", "error"].map((c) => `<div class="toast${c ? ` toast-${c}` : ""}"><div class="toast-body"><strong>${c ? cap(c) : "Neutral"}</strong><p>The message says what happened.</p></div><button type="button" class="btn btn-ghost btn-square btn-sm" aria-label="Dismiss ${c}">×</button></div>`).join("\n")}
  </div>`;

export const SHEETS: Readonly<Record<string, string>> = {
  actions: ACTIONS,
  forms: FORMS,
  data: DATA,
  feedback: FEEDBACK,
  navigation: NAVIGATION,
  overlays: OVERLAYS,
};

/** Layout of the sheets only. `pause`: spinners and indeterminate progress stand still, for pictures. */
export const SHEET_STYLE = (pause = false, selector = ".sheet"): string => `<style>
  ${selector} { display: grid; gap: 1rem; padding: 1rem; background: var(--ab-color-base-100); color: var(--ab-color-base-content) }
  /* Something for the glass to show, light or dark like the theme, so that text beside the surfaces stays legible. */
  ${selector}[data-design="glass"] { background: linear-gradient(90deg, #fde68a 25%, #bfdbfe 25% 50%, #fbcfe8 50% 75%, #ecfccb 75%) }
  ${selector}[data-design="glass"][data-theme="dark"] { background: linear-gradient(90deg, #7c2d12 25%, #1e3a8a 25% 50%, #581c87 50% 75%, #14532d 75%) }
  ${selector} .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center }
  ${selector} .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); gap: 1rem; align-items: start }
  ${selector} > p { margin: 0 }
  ${pause ? `${selector} *, ${selector} *::before, ${selector} *::after { animation: none !important; transition: none !important; caret-color: transparent !important }` : ""}
</style>`;

export const sheet = (name: string, attributes: string, pause = false): string =>
  `${SHEET_STYLE(pause)}<div class="sheet" ${attributes}>${SHEETS[name] ?? ""}</div>`;
