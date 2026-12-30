import type { Page, Screen } from "./kit/page.ts";

const phone = (title: string): Screen => ({ title, height: 26 });

const back = (to: string, name: string) => `    <div class="appbar-leading">
      <a class="btn btn-soft btn-circle [[screen-back]]" href="#${to}" aria-label="${name}">{{arrow-left.icon icon-flip}}</a>
    </div>`;

/** An app gives its screens their size. */
const size = `<style>
  .screen {
    min-block-size: 100dvb;
    padding-inline: var(--ab-gap-group);
  }
</style>

`;

export const page: Page = {
  since: "0.9.0",
  title: "Screen",
  lead: "The screens of an app on one page, and the way it moves between them, as on a phone.",
  tile: {
    also: "page push back navigation",
    plain: true,
    size: "small",
    html: `<header class="appbar">
  <div class="appbar-leading">
    <a class="btn btn-soft btn-circle" href="/">{{arrow-left.icon}}</a>
  </div>
  <h3 class="appbar-title">Lunch</h3>
</header>`,
  },
  sheets: ["screen", "appbar", "list", "mockup"],
  samples: [
    {
      title: "Basic",
      note: "Move forward and back. A plain link opens a screen by its id, and a swipe from the edge goes back.",
      screen: phone("A mail app with two screens"),
      code: `${size}<section class="[[screen]]" id="inbox" aria-labelledby="inbox-title">
  <header class="appbar">
    <h1 class="appbar-title" id="inbox-title">Inbox</h1>
  </header>
  <ul class="list">
    <li><a class="list-row" [[href="#lunch"]]>Lunch on Friday</a></li>
  </ul>
</section>

<section class="[[screen]]" [[id="lunch"]] aria-labelledby="lunch-title">
  <header class="appbar">
${back("inbox", "Inbox")}
    <h1 class="appbar-title" id="lunch-title">Lunch on Friday</h1>
  </header>
  <p>Are we still on for noon?</p>
</section>`,
    },
    {
      title: "A card that grows into its screen",
      note: "Going back shrinks it into the same card.",
      screen: phone("A travel app with a card that grows"),
      code: `${size}<section class="screen" id="trips" aria-labelledby="trips-title">
  <header class="appbar">
    <h1 class="appbar-title" id="trips-title">Trips</h1>
  </header>
  <a class="card [[screen-zoom]]" href="#lake" style="text-decoration: none">
    <img class="card-media" src="/lake.jpg" alt="" />
    <div class="card-body"><h2 class="card-title">A week by the lake</h2></div>
  </a>
</section>

<section class="screen" id="lake" aria-labelledby="lake-title">
  <header class="appbar">
${back("trips", "Trips")}
    <h1 class="appbar-title" id="lake-title">A week by the lake</h1>
  </header>
  <img src="/lake.jpg" alt="A lake under the stars" style="inline-size: 100%" />
</section>`,
    },
    {
      title: "On a darker ground",
      note: "For settings and other grouped lists.",
      screen: { ...phone("The settings of an app"), height: 16 },
      code: `${size}<section class="screen [[screen-grouped]]" id="settings" aria-labelledby="settings-title">
  <header class="appbar">
    <h1 class="appbar-title" id="settings-title">Settings</h1>
  </header>
  <ul class="list">
    <li><a class="list-row" href="/sound">Sound</a></li>
    <li><a class="list-row" href="/display">Display</a></li>
  </ul>
</section>`,
    },
    {
      title: "Without the address",
      note: "For a part of a page, such as a phone, a window or a panel, and beside a router. A pull from the edge goes back, with a mouse too.",
      code: `<div class="mockup mockup-phone" style="inline-size: 16rem">
  <div class="mockup-screen">
    <div class="[[screen-stack]]">
      <section class="screen" id="places" aria-labelledby="places-title">
        <header class="appbar">
          <h3 class="appbar-title" id="places-title">Places</h3>
        </header>
        <ul class="list">
          <li><a class="list-row" href="#harbor">Harbor</a></li>
        </ul>
      </section>
      <section class="screen" id="harbor" aria-labelledby="harbor-title">
        <header class="appbar">
          <div class="appbar-leading">
            [[<button type="button" class="btn btn-soft btn-circle screen-back" aria-label="Places">{{arrow-left.icon icon-flip}}</button>]]
          </div>
          <h3 class="appbar-title" id="harbor-title">Harbor</h3>
        </header>
        <img src="/lake.jpg" alt="Water under the stars" style="inline-size: 100%" />
      </section>
    </div>
  </div>
</div>`,
    },
  ],
  classes: [
    ["Parts", "screen-back screen-zoom screen-scroll"],
    ["Ground", "screen-grouped"],
    ["Around screens without the address", "screen-stack"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-screen-background", "The fill of a screen"],
        ["--ab-screen-shadow", "The shadow at the edge of the screen that slides in"],
        ["--ab-screen-parallax", "How far the screen under it moves along"],
        ["--ab-screen-dim", "How bright that screen stays"],
      ],
    },
    {
      title: "From your own code",
      text: "A screen gets the event abgin:screen before it moves in. event.detail.opener is the link that opened it, so one screen can show whatever people pressed.",
      code: `import { openScreen } from "@abgin/ui/screen";

openScreen(document.getElementById("lunch"));
history.back();`,
    },
    {
      title: "When a move has ended",
      text: "The screen that shows gets the event abgin:screen-end once it rests. event.detail.arrived is false when someone let go of a pull too early and the screen stays.",
      code: `document.addEventListener("abgin:screen-end", (event) => {
  document.title = event.target.getAttribute("aria-label");
});`,
    },
    {
      title: "A part that scrolls by itself",
      text: "With a bar that stays and a part below it that scrolls, put screen-scroll on that part. A finger at the edge then still pulls the screen back.",
      code: `<section class="screen" id="harbor">
  <header class="appbar">…</header>
  <div class="[[screen-scroll]]">…</div>
</section>`,
    },
    {
      title: "Beside a router",
      text: "A router such as React Router keeps the address for itself. Put the screens in a screen-stack: it fills the place it is in, each screen scrolls by itself, and the address stays with the router. Keep all screens in the page and open them with a link to their id or with openScreen. To go back, open an earlier one.",
      code: `const row = useRef(null);
const detail = useRef(null);

<button ref={row} onClick={() => openScreen(detail.current, row.current)}>Harbor</button>
<section className="screen" ref={detail}>…</section>`,
    },
    {
      title: "Accessibility",
      points: [
        "The address names the screen, so links, bookmarks and the back button work.",
        "The focus moves to the new screen, and going back brings it to the link people came from.",
        "Name each screen by its title with aria-labelledby.",
        "The swipe is a shortcut. Give every screen a link back too.",
      ],
    },
    {
      title: "Right-to-left",
      text: "New screens come in from the left, and the swipe back starts at the right edge.",
    },
  ],
};
