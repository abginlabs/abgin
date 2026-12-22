// The scene every language page shows: Pocket, a small budget app. Public components and classes only, the same
// markup on every page, so the only thing that changes between pages is the design language.

const icon = (path: string): string =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="${path}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>`;

const ICONS = {
  back: "M15 5l-7 7 7 7",
  plus: "M12 5v14M5 12h14",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  chart: "M5 19V9M12 19V5M19 19v-7",
  card: "M3 7h18v10H3zM3 11h18",
  cog: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3",
  cup: "M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2",
  bus: "M6 4h12v12H6zM6 11h12M8 19v-3M16 19v-3",
  cart: "M4 5h2l2 10h10l2-7H7",
} as const;

const spending = [
  { what: "Coffee with Sara", where: "Cafe Lale", amount: "$6.40", icon: ICONS.cup },
  { what: "Monthly pass", where: "City transit", amount: "$45.00", icon: ICONS.bus },
  { what: "Groceries", where: "Corner market", amount: "$32.15", icon: ICONS.cart },
] as const;

/** The markup of the scene, ready to put into its frame. */
export function sceneHtml(): string {
  const rows = spending
    .map(
      (row) => `<li>
        <a class="list-item" href="#scene">
          <span class="list-leading">${icon(row.icon)}</span>
          <span class="list-content"><span class="list-title">${row.what}</span><span class="list-subtitle">${row.where}</span></span>
          <span class="list-trailing">${row.amount}</span>
          <span class="list-chevron" aria-hidden="true"></span>
        </a>
      </li>`,
    )
    .join("");
  return `<header class="appbar">
    <div class="appbar-leading">
      <a class="btn btn-soft btn-circle" href="#scene" aria-label="Back to accounts">${icon(ICONS.back)}</a>
    </div>
    <h2 class="appbar-title">September</h2>
    <div class="appbar-trailing">
      <div class="appbar-group">
        <button class="btn btn-ghost btn-circle" type="button" aria-label="Add an expense">${icon(ICONS.plus)}</button>
        <button class="btn btn-ghost btn-circle" type="button" aria-label="More">${icon(ICONS.more)}</button>
      </div>
    </div>
  </header>
  <div class="scene-body">
    <fieldset class="segmented" aria-label="Period">
      <label class="segmented-item"><input type="radio" name="period" value="week" />Week</label>
      <label class="segmented-item"><input type="radio" name="period" value="month" checked />Month</label>
      <label class="segmented-item"><input type="radio" name="period" value="year" />Year</label>
    </fieldset>
    <article class="card">
      <div class="card-body">
        <h3 class="card-title">Left to spend <span class="badge badge-success badge-soft">On track</span></h3>
        <dl class="stat stat-plain">
          <div><dt>Budget</dt><dd>$1,200</dd></div>
          <div><dt>Spent</dt><dd>$742</dd><dd>62% of the month</dd></div>
        </dl>
        <progress class="progress progress-primary" value="62" max="100" aria-label="Spent this month">62%</progress>
      </div>
    </article>
    <h3 class="scene-heading">Latest</h3>
    <ul class="list">${rows}</ul>
    <form class="card scene-form" action="#scene" aria-labelledby="new-expense">
      <div class="card-body">
        <h3 class="card-title" id="new-expense">New expense</h3>
        <div class="field">
          <label class="field-label" for="expense-what">What for</label>
          <input class="input" id="expense-what" name="what" placeholder="Lunch" />
        </div>
        <div class="scene-row">
          <div class="field">
            <label class="field-label" for="expense-kind">Kind</label>
            <select class="select" id="expense-kind" name="kind">
              <option>Food</option>
              <option>Travel</option>
              <option>Home</option>
            </select>
          </div>
          <div class="field">
            <span class="field-label" id="expense-people">Split with</span>
            <div class="stepper">
              <button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer people">−</button>
              <input class="stepper-input" type="number" name="people" value="1" min="1" max="8" aria-labelledby="expense-people" />
              <button type="button" class="stepper-button" tabindex="-1" aria-label="More people">+</button>
            </div>
          </div>
        </div>
        <label class="field-inline">
          <input class="toggle" type="checkbox" role="switch" switch name="repeat" checked />
          <span class="field-label">Every month</span>
        </label>
        <label class="field-inline">
          <input class="checkbox" type="checkbox" name="receipt" />
          <span class="field-label">I kept the receipt</span>
        </label>
        <div class="card-actions">
          <button type="reset" class="btn btn-ghost">Clear</button>
          <button type="submit" class="btn btn-primary">Add</button>
        </div>
      </div>
    </form>
  </div>
  <div class="tabbar-dock">
    <nav class="tabbar" aria-label="Pocket">
      <a class="tabbar-item" href="#scene" aria-current="page">${icon(ICONS.home)}<span class="tabbar-label">Home</span></a>
      <a class="tabbar-item" href="#scene">${icon(ICONS.chart)}<span class="tabbar-label">Reports</span></a>
      <a class="tabbar-item" href="#scene">${icon(ICONS.card)}<span class="tabbar-label">Cards</span></a>
      <a class="tabbar-item" href="#scene">${icon(ICONS.cog)}<span class="tabbar-label">Settings</span></a>
    </nav>
  </div>`;
}
