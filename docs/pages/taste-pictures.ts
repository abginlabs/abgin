import type { Page } from "./kit/page.ts";

export const page: Page = {
  since: "0.8.1",
  title: "Taste pictures",
  route: "/docs/taste/pictures/",
  source: "packages/taste/README.md",
  lead: "Abgin knows its components by their classes, so each one gets its picture and you write nothing.",
  tile: { also: "taste decoration illustration drawing svg where" },
  sheets: ["navbar", "rating", "timeline", "empty-state"],
  samples: [
    {
      title: "Where they go",
      note: "This is your own HTML, with nothing in it for the taste.",
      screen: {
        title: "A small app with the pictures of a taste",
        width: 64,
        height: 30,
        tall: true,
        plain: true,
        room: "middle",
      },
      code: `<article class="card">
  <div class="card-body">
    <h3 class="card-title">The garden room</h3>
    <input class="range" type="range" value="60" aria-label="Room temperature" />
    <button class="btn btn-primary">Confirm</button>
  </div>
</article>`,
      live: `<nav class="navbar navbar-floating" aria-label="Main" style="inline-size: 100%">
  <a class="navbar-brand" href="#">Plum House</a>
  <ul class="navbar-items">
    <li><a class="navbar-link" href="#" aria-current="page">Your stay</a></li>
    <li><a class="navbar-link" href="#">Kitchen</a></li>
  </ul>
</nav>
<div data-taste-try style="inline-size: 100%; margin-block-start: var(--ab-gap-page); display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); align-items: start; gap: var(--ab-gap-page) var(--ab-gap-section)">
  <article class="card">
    <div class="card-body">
      <h3 class="card-title">The garden room</h3>
      <input class="range" type="range" value="60" aria-label="Room temperature" />
      <label class="field-inline">
        <input class="toggle" type="checkbox" role="switch" checked />
        <span class="field-label">Light the stove</span>
      </label>
      <meter class="rating" value="4" max="5" aria-label="Average rating"></meter>
      <div class="card-actions"><button class="btn btn-primary">Confirm</button></div>
    </div>
  </article>
  <article class="card">
    <div class="card-body">
      <h3 class="card-title">This week</h3>
      <ol class="timeline">
        <li><strong>Room booked</strong></li>
        <li aria-current="time"><strong>On your way</strong></li>
        <li><strong>Breakfast</strong></li>
      </ol>
    </div>
  </article>
  <article class="card">
    <div class="card-body">
      <div class="empty-state">
        {{mail.empty-state-icon}}
        <h3 class="empty-state-title">No letters yet</h3>
      </div>
    </div>
  </article>
</div>`,
    },
    {
      title: "Leave a part plain",
      note: "For a place where people should think of nothing else.",
      more: ["See all settings", "/docs/taste/settings/"],
      codeOnly: true,
      code: `<section [[data-taste="off"]]>
  <h2>Pay your invoice</h2>
</section>`,
    },
  ],
  settingsTitle: "All places",
  settings: [
    ["Card", "An edge along its top. With an error or a warning in its class, the card stays plain."],
    ["Tile, stat, countdown, tab bar, footer", "The same edge, smaller."],
    ["The first card with a main button", "A figure on its edge, and a picture on the button."],
    ["Navbar and app bar", "Something that hangs below it."],
    ["Navbar brand", "A small hat."],
    ["Hero", "A scene at its foot, as large as your words leave room for."],
    ["Empty state", "A picture in place of the icon."],
    ["Range and toggle", "A handle."],
    ["Timeline and rating", "A mark in place of dots and stars."],
    ["Page control", "A mark for the page you are on."],
    ["Spinner and refresh", "A picture that turns."],
  ],
  rows: [
    {
      title: "When a card stays plain",
      points: [
        "Something stands close above it, so there is no room for an edge.",
        "It has a color with a meaning: `card-error`, `card-warning`, `card-success` or `card-info`.",
        "It lies in another card, a dialog or a popover.",
        "It is narrower than 7.5rem.",
      ],
    },
    {
      title: "What a picture never does",
      points: [
        "Cover a word, a number or a field.",
        "Dress an error, a warning or a button that deletes.",
        "Take a click.",
        "Move your page. Only an empty state grows.",
      ],
    },
  ],
};
