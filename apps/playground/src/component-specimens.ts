// Markup of the core components for the components page: what the documentation recommends, with the classes and
// the state the controls ask for. Strings, because the page shows and copies them.

export interface Component {
  readonly name: string;
  readonly base: string;
  readonly native: string;
  readonly modifiers: {
    readonly color: boolean;
    readonly size: readonly string[];
    readonly variant: readonly string[];
    readonly shape: readonly string[];
    readonly layout: readonly string[];
    readonly own: readonly string[];
  };
  readonly surfaces: readonly { readonly role: string; readonly layer?: boolean }[];
  readonly javascript: string;
  readonly module: string | null;
}

export interface Choice {
  readonly color?: string;
  readonly variant?: string;
  readonly size?: string;
  readonly shape?: string;
  readonly state?: string;
  /** `data-placement` of panels. */
  readonly placement?: string;
  /** Layout and component-specific modifiers. */
  readonly extras?: readonly string[];
}

export const ROLES = ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"];

/** States a component has, besides the ones it takes from the pointer and the keyboard. */
export const STATES: Readonly<Record<string, readonly string[]>> = {
  button: ["disabled", "unavailable", "pressed", "busy"],
  join: [],
  input: ["disabled", "readonly", "invalid", "required"],
  textarea: ["disabled", "readonly", "invalid", "required"],
  select: ["disabled", "invalid", "required"],
  checkbox: ["checked", "indeterminate", "disabled", "invalid"],
  radio: ["checked", "disabled", "invalid"],
  toggle: ["checked", "disabled", "invalid"],
  range: ["disabled"],
  link: ["unavailable"],
  field: ["invalid", "required", "disabled"],
  accordion: ["open", "unavailable"],
  progress: ["indeterminate"],
  card: ["glass surface"],
  table: ["selected row"],
  toolbar: ["vertical", "glass group"],
  tabs: ["vertical", "manual activation", "glass mark", "disabled tab"],
  menu: ["commands"],
  pagination: ["buttons"],
  modal: ["closes outside"],
  drawer: ["not modal"],
  dropdown: ["links", "submenu", "grows", "disabled"],
  popover: ["grows"],
  toast: ["title", "action"],
};

const SIDES = ["block-end", "block-start", "inline-start", "inline-end"];
const ALIGNS = ["start", "center", "end"];
/** Components whose panel is placed beside its control, or at an edge. */
export const PLACEMENTS: Readonly<Record<string, readonly string[]>> = {
  dropdown: SIDES.flatMap((s) => ALIGNS.map((a) => `${s} ${a}`)),
  popover: SIDES.flatMap((s) => ALIGNS.map((a) => `${s} ${a}`)),
  tooltip: SIDES.flatMap((s) => ALIGNS.map((a) => `${s} ${a}`)),
  toast: ["block-start", "block-end"].flatMap((s) => ALIGNS.map((a) => `${s} ${a}`)),
};

/** What the standard says about a component and glass, or about a limit of it; shown below the preview. */
export const NOTES: Readonly<Record<string, string>> = {
  button: "A control surface. Ghost and link buttons have no material; on glass they need a surface behind them.",
  join: "The group joins corners and borders; its items stay their own surfaces.",
  link: "No material. The underline is always there; the color only adds to it.",
  field: "No material. Labels, hints, and errors are connected with for and aria-describedby.",
  input: "Content: opaque in the glass appearance, so what is typed stays legible.",
  textarea: "Content: opaque in the glass appearance.",
  select: "Content: opaque in the glass appearance. The list that opens is the browser's.",
  checkbox: "A native input hosts no layer: its glass is CSS in every quality. Indeterminate is set by script.",
  radio: "A native input hosts no layer: its glass is CSS in every quality.",
  toggle: "A native input hosts no layer: its glass is CSS in every quality.",
  range: "The knob takes the material; the track stays opaque.",
  card: 'Content: opaque in the glass appearance. data-surface="overlay" makes the card a glass surface.',
  table: "Content: opaque in the glass appearance. The wrapper scrolls, not the page.",
  badge: "No material. The text is the status; the color only adds to it.",
  accordion: "Content: opaque in the glass appearance. Native disclosure, no script.",
  alert: "Content: opaque in the glass appearance. role belongs to messages that appear later.",
  code: "Use native code and pre. Place syntax spans inside the source and keep display labels outside it.",
  kbd: "A keyboard label uses native kbd. Applications register shortcuts separately.",
  progress: "No material. Without a value it is indeterminate.",
  spinner: "Decoration: hidden from assistive technology. The busy region says what happens.",
  divider: "No material. <hr>, or an element with a label between two lines.",
  navbar: "A bar surface. Narrow, its list becomes a panel that a button opens; no script. It knows nothing of routes.",
  toolbar: "A bar surface and one Tab stop. As a glass group the buttons are the surfaces, and merge.",
  tabs: "Arrow keys follow the direction. With a glass mark the list has no material and the mark moves as one shape.",
  menu: "No material of its own. Links are a list; commands are an application menu with keys of its own.",
  breadcrumbs: "No material, no script. The separators are drawn, so nothing reads them.",
  pagination: "No material, no script, and no data: the application writes the links.",
  modal: "An overlay surface, in the CSS material: it does not move with the page. The dialog is the browser's.",
  drawer: "An overlay surface, in the CSS material. Modal as a dialog, or a popover that leaves the page usable.",
  dropdown: "An overlay surface. In the top layer it is fixed: the GPU draws it over a fixed source only.",
  popover: "An overlay surface. Opening, closing, and focus are the browser's.",
  tooltip: "An overlay surface without an engine. Hover it, focus it, or hold it on a touch screen.",
  toast: "An overlay surface. The markup is what the script creates; the button below the preview shows one.",
};

const PLUS = `<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 2v12M2 8h12" /></svg>`;
const INFO = `<svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="8" /><path d="M10 9v5M10 6v.5" /></svg>`;

/** The class attribute: the base class and what was chosen, without the families the component does not have. */
export function classNames(c: Component, choice: Choice): string {
  const m = c.modifiers;
  const words = [
    m.color && choice.color ? choice.color : "",
    choice.variant && m.variant.includes(choice.variant) ? choice.variant : "",
    choice.size && m.size.includes(choice.size) ? choice.size : "",
    choice.shape && m.shape.includes(choice.shape) ? choice.shape : "",
    ...(choice.extras ?? []).filter((e) => m.layout.includes(e) || m.own.includes(e)),
  ];
  return [c.base, ...words.filter(Boolean).map((w) => `${c.base}-${w}`)].join(" ");
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function specimen(c: Component, choice: Choice, id = "demo", label = ""): string {
  const cls = classNames(c, choice);
  const is = (state: string): boolean => choice.state === state;
  const attributes = (map: Readonly<Record<string, string>>): string =>
    Object.entries(map)
      .filter(([state]) => is(state))
      .map(([, attribute]) => ` ${attribute}`)
      .join("");
  const name = label || (choice.color ? capital(choice.color) : "");
  /** Names of regions are unique on a page. */
  const unique = (text: string): string => (label ? `${text}, ${label}` : text);
  const placement = choice.placement ? ` data-placement="${choice.placement}"` : "";
  const grows = is("grows")
    ? ' data-glass-morph="rect" style="--ab-glass-morph-width: 5rem; --ab-glass-morph-height: 2.5rem; --ab-glass-morph-align: start top"'
    : "";
  const controls = attributes({
    disabled: "disabled",
    readonly: "readonly",
    required: "required",
    checked: "checked",
    invalid: 'aria-invalid="true"',
  });
  switch (c.name) {
    case "button": {
      const state = attributes({
        disabled: "disabled",
        unavailable: 'aria-disabled="true"',
        pressed: 'aria-pressed="true"',
        busy: 'aria-busy="true"',
      });
      return choice.shape === "square" || choice.shape === "circle"
        ? `<button type="button" class="${cls}" aria-label="${name || "Add"}"${state}>\n  ${PLUS}\n</button>`
        : `<button type="button" class="${cls}"${state}>${name || "Save changes"}</button>`;
    }
    case "join":
      return `<div class="${cls}" role="group" aria-label="View">\n${["Day", "Week", "Month"].map((t, i) => `  <button type="button" class="btn join-item" aria-pressed="${String(i === 0)}">${t}</button>`).join("\n")}\n</div>`;
    case "link":
      return `<a class="${cls}" href="#main"${is("unavailable") ? ' aria-disabled="true"' : ""}>${name || "Read the terms"}</a>`;
    case "field": {
      const invalid = is("invalid");
      const describedby = invalid ? `${id}-error` : `${id}-hint`;
      const inline = (choice.extras ?? []).includes("inline");
      if (inline)
        return `<label class="${cls}">\n  <input class="checkbox" type="checkbox"${controls}>\n  <span class="field-label">Send me the news</span>\n</label>`;
      return `<div class="${cls}">\n  <label class="field-label" for="${id}">Name</label>\n  <input class="input" id="${id}" aria-describedby="${describedby}"${controls}>\n  ${
        invalid
          ? `<p class="field-error" id="${id}-error">Enter your name.</p>`
          : `<p class="field-hint" id="${id}-hint">As on your documents.</p>`
      }\n</div>`;
    }
    case "input":
      return `<input class="${cls}" type="text" aria-label="${name || "Name"}" value="${name || "Ada Lovelace"}"${controls}>`;
    case "textarea":
      return `<textarea class="${cls}" rows="3" aria-label="${name || "Message"}"${controls}>${name || "Two lines of text\nin a text area."}</textarea>`;
    case "select":
      return `<select class="${cls}" aria-label="${name || "Country"}"${controls}>\n  <option>${name || "Iran"}</option>\n  <option>Germany</option>\n</select>`;
    case "checkbox":
    case "radio":
    case "toggle": {
      const type = c.name === "radio" ? "radio" : "checkbox";
      const role = c.name === "toggle" ? ' role="switch" switch' : "";
      const group = c.name === "radio" ? ` name="${id}"` : "";
      return `<label class="field-inline">\n  <input class="${cls}" type="${type}"${role}${group}${controls}>\n  <span class="field-label">${name || "Remember me"}</span>\n</label>`;
    }
    case "range":
      return `<input class="${cls}" type="range" min="0" max="100" value="60" aria-label="${name || "Volume"}"${controls}>`;
    case "card":
      return `<article class="${cls}"${is("glass surface") ? ' data-surface="overlay"' : ""}>\n  <div class="card-body">\n    <h3 class="card-title">${name || "Quarterly report"}</h3>\n    <p>Revenue grew in every region. <a class="link" href="#main">Details</a></p>\n    <div class="card-actions">\n      <button type="button" class="btn btn-primary btn-sm">Open</button>\n      <button type="button" class="btn btn-ghost btn-sm">Later</button>\n    </div>\n  </div>\n</article>`;
    case "table":
      return `<div class="table-scroll" role="region" aria-label="${label ? `Invoices, ${label}` : "Invoices"}" tabindex="0">\n  <table class="${cls}">\n    <thead>\n      <tr><th scope="col">Number</th><th scope="col">Customer</th><th scope="col">Amount</th></tr>\n    </thead>\n    <tbody>\n${[
        ["1042", "Northwind", "120.00"],
        ["1043", "Contoso", "80.50"],
        ["1044", "Fabrikam", "2,310.00"],
      ]
        .map(
          ([n, who, sum], i) =>
            `      <tr${is("selected row") && i === 1 ? ' aria-selected="true"' : ""}><th scope="row">${n ?? ""}</th><td>${who ?? ""}</td><td>${sum ?? ""}</td></tr>`,
        )
        .join("\n")}\n    </tbody>\n  </table>\n</div>`;
    case "badge":
      return `<span class="${cls}">${name || "Draft"}</span>`;
    case "accordion":
      return `<div class="${cls}">\n  <details class="accordion-item" name="${id}"${is("open") ? " open" : ""}>\n    <summary>What is included?</summary>\n    <p>Everything in the list, and the support.</p>\n  </details>\n  <details class="accordion-item" name="${id}">\n    <summary${is("unavailable") ? ' aria-disabled="true"' : ""}>Can I cancel?</summary>\n    <p>At any time.</p>\n  </details>\n</div>`;
    case "alert":
      return `<div class="${cls}">\n  ${INFO}\n  <span>${name ? `${name}: the message says what happened.` : "The message says what happened."}</span>\n  <button type="button" class="btn btn-sm">Undo</button>\n</div>`;
    case "code":
      return `<figure class="${cls}">
  <figcaption class="code-caption">${name || "Build the project"} <span class="code-label" dir="ltr">Shell</span></figcaption>
  <pre class="code-scroll" dir="ltr"><code><span class="code-line">pnpm install</span>
<span class="code-line">pnpm run build</span></code></pre>
</figure>`;
    case "kbd":
      return `<span class="kbd-group" dir="ltr"><kbd class="${cls}">Ctrl</kbd> + <kbd class="kbd">K</kbd></span>`;
    case "progress":
      return `<progress class="${cls}"${is("indeterminate") ? "" : ' value="60"'} max="100" aria-label="${name || "Upload"}"></progress>`;
    case "spinner":
      return `<span class="${cls}" aria-hidden="true"></span>`;
    case "divider":
      return `<p>Before</p>\n<hr class="${cls}">\n<p>Between</p>\n<div class="${cls}">or</div>\n<p>After</p>`;
    case "navbar":
      return `<nav class="${cls}" aria-label="${unique("Main")}">
  <a class="navbar-brand" href="#main">Abgin</a>
  <button type="button" class="btn btn-ghost navbar-toggle" popovertarget="${id}-links">Menu</button>
  <ul class="navbar-items" id="${id}-links" popover>
    <li><a class="navbar-link" href="#main" aria-current="page">Docs</a></li>
    <li><a class="navbar-link" href="#main">Blog</a></li>
    <li><a class="navbar-link" href="#main">Pricing</a></li>
  </ul>
  <div class="navbar-end">
    <button type="button" class="btn btn-ghost">Log in</button>
    <button type="button" class="btn btn-primary">Sign up</button>
  </div>
</nav>`;
    case "toolbar": {
      const vertical = is("vertical") ? ' aria-orientation="vertical"' : "";
      const group = is("glass group") ? ' data-surface="container" data-glass-group' : "";
      const plain = group ? "btn" : "btn btn-ghost";
      return `<div class="${cls}" role="toolbar" aria-label="${unique("Formatting")}"${vertical}${group}>
  <button type="button" class="${plain}" aria-pressed="true">Bold</button>
  <button type="button" class="${plain}" aria-pressed="false">Italic</button>
  <div role="separator" aria-orientation="${vertical ? "horizontal" : "vertical"}"></div>
  <button type="button" class="${plain}">Link</button>
  <button type="button" class="${plain}" disabled>Undo</button>
</div>`;
    }
    case "tabs": {
      const vertical = is("vertical") ? ' aria-orientation="vertical"' : "";
      const mark = is("glass mark") ? ' data-surface="container"' : "";
      const manual = is("manual activation") ? ' data-activation="manual"' : "";
      const all = ["Profile", "Security", "Billing"];
      return `<div class="${cls}"${manual}>
  <div class="tabs-list" role="tablist" aria-label="${unique("Account")}"${vertical}${mark}>
${all.map((t, i) => `    <button type="button" class="tab" role="tab" id="${id}-tab${String(i)}" aria-controls="${id}-panel${String(i)}" aria-selected="${String(i === 0)}"${is("disabled tab") && i === 2 ? " disabled" : ""}>${t}</button>`).join("\n")}
  </div>
${all.map((t, i) => `  <div class="tabs-panel" role="tabpanel" id="${id}-panel${String(i)}" aria-labelledby="${id}-tab${String(i)}"${i ? " hidden" : ""}>${t}: the panel of this tab.</div>`).join("\n")}
</div>`;
    }
    case "menu":
      return is("commands")
        ? `<ul class="${cls}" role="menu" aria-label="${unique("View")}">
  <li role="none"><button type="button" class="menu-item" role="menuitem">Zoom in</button></li>
  <li role="separator"></li>
  <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Grid</button></li>
  <li role="none"><button type="button" class="menu-item" role="menuitem" aria-disabled="true">Split</button></li>
</ul>`
        : `<nav aria-label="${unique("Section")}">
  <ul class="${cls}">
    <li><a class="menu-item" href="#main" aria-current="page">Overview</a></li>
    <li><a class="menu-item" href="#main">Settings</a></li>
    <li><a class="menu-item" href="#main">Members</a></li>
  </ul>
</nav>`;
    case "breadcrumbs":
      return `<nav class="${cls}" aria-label="${unique("Breadcrumb")}">
  <ol>
    <li><a href="#main">Home</a></li>
    <li><a href="#main">Components</a></li>
    <li><a href="#main" aria-current="page">Breadcrumbs</a></li>
  </ol>
</nav>`;
    case "pagination": {
      const link = (text: string, attribute = ""): string =>
        is("buttons")
          ? `<button type="button"${attribute}>${text}</button>`
          : `<a href="#main"${attribute}>${text}</a>`;
      return `<nav class="${cls}" aria-label="${unique("Pages")}">
  <ul>
    <li>${is("buttons") ? '<button type="button" disabled>Previous</button>' : '<a role="link" aria-disabled="true">Previous</a>'}</li>
    <li>${link("1", ' aria-label="Page 1" aria-current="page"')}</li>
    <li>${link("2", ' aria-label="Page 2"')}</li>
    <li><span>…</span></li>
    <li>${link("9", ' aria-label="Page 9"')}</li>
    <li>${link("Next")}</li>
  </ul>
</nav>`;
    }
    case "modal":
      return `<button type="button" class="btn" command="show-modal" commandfor="${id}-modal">Delete${label ? `, ${label}` : ""}</button>
<dialog class="${cls}" id="${id}-modal" aria-labelledby="${id}-title"${is("closes outside") ? ' closedby="any"' : ""}>
  <form class="modal-box" method="dialog">
    <h3 class="modal-title" id="${id}-title">Delete this file?</h3>
    <p>This cannot be undone.</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" value="cancel">Cancel</button>
      <button class="btn btn-error" value="delete">Delete</button>
    </div>
  </form>
</dialog>`;
    case "drawer": {
      const menu = `  <nav aria-label="${unique("Site")}">
    <ul class="menu">
      <li><a class="menu-item" href="#main" aria-current="page">Home</a></li>
      <li><a class="menu-item" href="#main">Reports</a></li>
    </ul>
  </nav>`;
      return is("not modal")
        ? `<button type="button" class="btn" popovertarget="${id}-drawer">Menu</button>
<div class="${cls}" popover id="${id}-drawer" role="group" aria-label="${unique("Menu")}">
  <button type="button" class="btn btn-sm" popovertarget="${id}-drawer" popovertargetaction="hide">Close</button>
${menu}
</div>`
        : `<button type="button" class="btn" command="show-modal" commandfor="${id}-drawer">Menu${label ? `, ${label}` : ""}</button>
<dialog class="${cls}" id="${id}-drawer" aria-label="${unique("Menu")}" closedby="any">
  <button type="button" class="btn btn-sm" command="close" commandfor="${id}-drawer">Close</button>
${menu}
</dialog>`;
    }
    case "dropdown": {
      const button = `<button type="button" class="btn" popovertarget="${id}-menu"${is("links") ? "" : ' aria-haspopup="menu"'}${is("disabled") ? " disabled" : ""}>${label || "File"}</button>`;
      if (is("links"))
        return `<div class="${cls}">
  ${button}
  <div class="dropdown-menu" popover id="${id}-menu"${placement}>
    <ul class="menu">
      <li><a class="menu-item" href="#main">Profile</a></li>
      <li><a class="menu-item" href="#main">Billing</a></li>
    </ul>
  </div>
</div>`;
      const submenu = is("submenu")
        ? `
      <li role="none">
        <button type="button" class="menu-item" role="menuitem" popovertarget="${id}-recent" aria-haspopup="menu">Open recent</button>
        <div class="dropdown-menu" popover id="${id}-recent" role="menu" aria-label="Open recent">
          <ul class="menu" role="none">
            <li role="none"><button type="button" class="menu-item" role="menuitem">One.txt</button></li>
            <li role="none"><button type="button" class="menu-item" role="menuitem">Two.txt</button></li>
          </ul>
        </div>
      </li>`
        : "";
      return `<div class="${cls}">
  ${button}
  <div class="dropdown-menu" popover id="${id}-menu" role="menu" aria-label="${unique("File")}"${placement}${grows}>
    <ul class="menu" role="none">
      <li role="none"><button type="button" class="menu-item" role="menuitem">New</button></li>${submenu}
      <li role="none"><button type="button" class="menu-item" role="menuitem" aria-disabled="true">Print</button></li>
      <li role="separator"></li>
      <li role="none"><button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="true">Word wrap</button></li>
    </ul>
  </div>
</div>`;
    }
    case "popover":
      return `<button type="button" class="btn" popovertarget="${id}-popover">${label || "Share"}</button>
<div class="${cls}" popover id="${id}-popover" role="dialog" aria-label="${unique("Share")}"${placement}${grows}>
  <p>Anyone with the link can view this.</p>
  <button type="button" class="btn btn-sm btn-primary">Copy link</button>
</div>`;
    case "tooltip":
      return `<button type="button" class="btn" aria-describedby="${id}-tip">Save</button>
<span class="${cls}" role="tooltip" popover="manual" id="${id}-tip"${placement}>Saves the document (Ctrl+S)</span>`;
    case "toast":
      return `<div class="${cls}" dir="auto">
  <div class="toast-body">${is("title") ? "<strong>Draft</strong>" : ""}<p>${name ? `${name}: the message says what happened.` : "The draft is saved."}</p></div>${is("action") ? '\n  <button type="button" class="btn btn-outline btn-sm">Undo</button>' : ""}
  <button type="button" class="btn btn-ghost btn-square btn-sm" aria-label="Dismiss">×</button>
</div>`;
    default:
      return `<div class="${cls}">${c.name}</div>`;
  }
}
