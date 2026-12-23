// The app screen of the looks page: a trip planner, made only of Abgin components, so every style and every color
// template shows on things people know. The picture is drawn from the template's own colors, so it changes too.

const PICTURE = `<svg class="l-picture-art" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="l-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color: var(--l-sky-top)" />
      <stop offset="1" style="stop-color: var(--l-sky-low)" />
    </linearGradient>
  </defs>
  <rect width="400" height="220" fill="url(#l-sky)" />
  <circle cx="300" cy="78" r="30" style="fill: var(--l-sun)" />
  <path d="M0 150 C70 120 120 128 190 142 S320 118 400 134 V220 H0 Z" style="fill: var(--l-far)" />
  <path d="M62 150 V104 H78 V96 H92 V104 H96 V150 Z M120 150 V114 H150 V150 Z M134 114 V100 H146 V114 Z"
    style="fill: var(--l-town)" />
  <path d="M0 176 C90 150 160 168 230 160 S350 140 400 156 V220 H0 Z" style="fill: var(--l-near)" />
</svg>`;

export const PREVIEW = `<div class="l-app">
  <header class="navbar l-app-bar">
    <span class="navbar-brand"><span data-icon="route-01" aria-hidden="true"></span> Safar</span>
    <div class="input input-group l-app-search">
      <span data-icon="search-01" aria-hidden="true"></span>
      <input type="search" name="where" placeholder="Search places" aria-label="Search places" />
    </div>
    <div class="navbar-end">
      <span class="indicator">
        <button type="button" class="btn btn-square btn-ghost" aria-label="Notifications, 2 new">
          <span data-icon="notification-03" aria-hidden="true"></span>
        </button>
        <span class="indicator-item" aria-hidden="true">2</span>
      </span>
      <span class="indicator indicator-circle indicator-bottom">
        <span class="avatar" role="img" aria-label="Sara Ahmadi, online">SA</span>
        <span class="indicator-item status status-online" aria-hidden="true"></span>
      </span>
    </div>
  </header>

  <div class="l-app-grid">
    <article class="card l-trip">
      <div class="card-media l-picture">${PICTURE}</div>
      <div class="card-body">
        <div class="l-trip-head">
          <h3 class="card-title">Yazd, three nights</h3>
          <span class="badge badge-soft badge-primary">Old town</span>
        </div>
        <p class="l-trip-meta">
          <meter class="rating" value="4.8" max="5" aria-label="Rated 4.8 out of 5">4.8 out of 5</meter>
          <span>4.8 · 1,204 reviews</span>
        </p>
        <p>Wind towers, quiet courtyards, and the desert at dusk.</p>
        <div class="card-actions">
          <button type="button" class="btn btn-ghost"><span data-icon="favourite" aria-hidden="true"></span> Save</button>
          <button type="button" class="btn btn-primary">Book the trip</button>
        </div>
      </div>
    </article>

    <dl class="stat l-stats">
      <div><dt>Budget</dt><dd>$840</dd><dd>$120 under plan</dd></div>
      <div><dt>Nights</dt><dd>3</dd><dd>Fri to Mon</dd></div>
      <div><dt>Distance</dt><dd>620 km</dd><dd>By train</dd></div>
    </dl>

    <form class="card l-plan" aria-labelledby="l-plan-title">
      <div class="card-body">
        <h3 class="card-title" id="l-plan-title">Plan a trip</h3>
        <fieldset class="segmented" aria-label="Travel by">
          <label class="segmented-item"><input type="radio" name="by" value="air" />Flight</label>
          <label class="segmented-item"><input type="radio" name="by" value="rail" checked />Train</label>
          <label class="segmented-item"><input type="radio" name="by" value="road" />Car</label>
        </fieldset>
        <div class="l-plan-row">
          <div class="field">
            <label class="field-label" for="l-from">From</label>
            <input class="input" id="l-from" name="from" value="Tehran" autocomplete="off" />
          </div>
          <div class="field">
            <label class="field-label" for="l-to">To</label>
            <input class="input" id="l-to" name="to" value="Yazd" autocomplete="off" />
          </div>
        </div>
        <div class="l-plan-row">
          <div class="field">
            <span class="field-label" id="l-people">Travelers</span>
            <div class="stepper">
              <button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer travelers">−</button>
              <input class="stepper-input" type="number" name="people" value="2" min="1" max="9" aria-labelledby="l-people" />
              <button type="button" class="stepper-button" tabindex="-1" aria-label="More travelers">+</button>
            </div>
          </div>
          <label class="field-inline l-flexible">
            <input class="toggle" type="checkbox" role="switch" switch name="flexible" checked />
            <span class="field-label">Flexible dates</span>
          </label>
        </div>
        <div class="card-actions">
          <button type="submit" class="btn btn-primary btn-block">Find trips</button>
        </div>
      </div>
    </form>

    <article class="card l-days" aria-labelledby="l-days-title">
      <div class="card-body">
        <h3 class="card-title" id="l-days-title">Your days</h3>
        <ul class="list">
          <li><a class="list-item" href="#l-day-1"><span class="list-leading"><span data-icon="building-03"></span></span><span class="list-content"><span class="list-title">Amir Chakhmaq</span><span class="list-subtitle">Day 1, evening</span></span><span class="list-chevron" aria-hidden="true"></span></a></li>
          <li><a class="list-item" href="#l-day-2"><span class="list-leading"><span data-icon="mosque-01"></span></span><span class="list-content"><span class="list-title">Jameh Mosque</span><span class="list-subtitle">Day 2, morning</span></span><span class="list-chevron" aria-hidden="true"></span></a></li>
          <li><a class="list-item" href="#l-day-3"><span class="list-leading"><span data-icon="tree-01"></span></span><span class="list-content"><span class="list-title">Dowlat Abad Garden</span><span class="list-subtitle">Day 3, all day</span></span><span class="list-chevron" aria-hidden="true"></span></a></li>
        </ul>
      </div>
    </article>

    <article class="card l-guide" aria-labelledby="l-guide-title">
      <div class="card-body">
        <h3 class="card-title" id="l-guide-title">Your guide</h3>
        <ol class="chat" aria-label="Messages with Arash">
          <li class="chat-group">
            <span class="avatar avatar-sm avatar-accent chat-avatar" role="img" aria-label="Arash Karimi">AK</span>
            <div class="chat-stack">
              <p class="chat-meta"><span class="chat-name">Arash</span> <time class="chat-time" datetime="18:20">18:20</time></p>
              <p class="chat-bubble">Sunset from the rooftops is at 7:10.</p>
              <p class="chat-bubble">Shall I book the tea house?</p>
            </div>
          </li>
          <li class="chat-group chat-mine">
            <div class="chat-stack">
              <p class="chat-bubble">Yes please, for two.</p>
            </div>
          </li>
        </ol>
      </div>
    </article>
  </div>
</div>`;
