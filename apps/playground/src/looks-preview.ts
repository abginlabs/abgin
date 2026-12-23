// The app screen of the looks page: a small booking app for a weekend away, made only of Abgin components, so every
// style and every color template shows on things people know. The picture is drawn from the template's own colors, so
// it changes too. One main action, one picture, a few fields and a short list: no more than a look needs to show.

const PICTURE = `<svg class="l-picture-art" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="l-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" style="stop-color: var(--l-sky-top)" />
      <stop offset="1" style="stop-color: var(--l-sky-low)" />
    </linearGradient>
  </defs>
  <rect width="400" height="200" fill="url(#l-sky)" />
  <circle cx="300" cy="62" r="26" style="fill: var(--l-sun)" />
  <path d="M0 120 L70 70 L130 108 L200 56 L290 112 L340 84 L400 116 V200 H0 Z" style="fill: var(--l-far)" />
  <path d="M0 140 H400 V200 H0 Z" style="fill: var(--l-water)" />
  <path d="M40 142 L58 100 L76 142 Z M66 142 L80 112 L94 142 Z M300 142 L320 96 L340 142 Z" style="fill: var(--l-town)" />
  <path d="M150 142 V116 L180 96 L210 116 V142 Z" style="fill: var(--l-town)" />
  <path d="M174 142 V126 H186 V142 Z" style="fill: var(--l-sun)" />
  <path d="M0 168 C90 156 170 172 250 164 S360 154 400 162 V200 H0 Z" style="fill: var(--l-near)" />
</svg>`;

const item = (icon: string, title: string, line: string): string =>
  `<li><a class="list-item" href="#stage"><span class="list-leading"><span data-icon="${icon}"></span></span><span class="list-content"><span class="list-title">${title}</span><span class="list-subtitle">${line}</span></span><span class="list-chevron" aria-hidden="true"></span></a></li>`;

export const PREVIEW = `<div class="l-app">
  <header class="navbar l-app-bar">
    <span class="navbar-brand"><span data-icon="mountain" aria-hidden="true"></span> Getaway</span>
    <div class="navbar-end">
      <span class="avatar avatar-sm" role="img" aria-label="Jamie Lee">JL</span>
    </div>
  </header>

  <div class="l-app-grid">
    <article class="card l-place" aria-labelledby="l-place-title">
      <div class="card-media l-picture">${PICTURE}</div>
      <div class="card-body">
        <div class="l-place-head">
          <h3 class="card-title" id="l-place-title">Lakeside cabin</h3>
          <span class="badge badge-soft badge-primary">2 nights</span>
        </div>
        <p>A quiet wooden cabin by the water, with a rowing boat and a fire pit.</p>
      </div>
    </article>

    <div class="card l-book" role="group" aria-labelledby="l-book-title">
      <div class="card-body">
        <h3 class="card-title" id="l-book-title">Book your stay</h3>
        <div class="l-book-row">
          <div class="field">
            <label class="field-label" for="l-in">Check in</label>
            <input class="input" id="l-in" name="in" value="Fri, May 8" autocomplete="off" />
          </div>
          <div class="field">
            <label class="field-label" for="l-out">Check out</label>
            <input class="input" id="l-out" name="out" value="Sun, May 10" autocomplete="off" />
          </div>
        </div>
        <div class="l-book-row">
          <div class="field">
            <span class="field-label" id="l-guests">Guests</span>
            <div class="stepper">
              <button type="button" class="stepper-button" tabindex="-1" aria-label="Fewer guests">−</button>
              <input class="stepper-input" type="number" name="guests" value="2" min="1" max="6" aria-labelledby="l-guests" />
              <button type="button" class="stepper-button" tabindex="-1" aria-label="More guests">+</button>
            </div>
          </div>
          <label class="field-inline l-breakfast">
            <input class="toggle" type="checkbox" role="switch" switch name="breakfast" checked />
            <span class="field-label">Breakfast</span>
          </label>
        </div>
        <div class="card-actions">
          <button type="button" class="btn btn-primary btn-block">Book for $240</button>
        </div>
      </div>
    </div>

    <section class="card l-near" aria-labelledby="l-near-title">
      <div class="card-body">
        <h3 class="card-title" id="l-near-title">Nearby</h3>
        <ul class="list list-sm">
          ${item("boat", "Boat rental", "5 minutes on foot")}
          ${item("tree-01", "Forest trail", "A 3 mile loop")}
          ${item("coffee-02", "Farm breakfast", "Saturday mornings")}
        </ul>
      </div>
    </section>
  </div>
</div>`;
