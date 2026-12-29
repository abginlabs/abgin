import type { Page, Sample } from "./kit/page.ts";

/** The website in a sample is one of the reader's own. On this page a small shop stands in for it. */
const withShop = (sample: Sample): Sample => ({
  ...sample,
  live: (sample.live ?? sample.code).replaceAll(' src="/shop"', " data-shop"),
});

const chips = (name: string, list: readonly (readonly [value: string, label: string])[]) =>
  list
    .map(
      ([value, label], index) =>
        `<label class="chip chip-sm"><input type="radio" name="${name}" value="${value}"${index ? "" : " checked"} />${label}</label>`,
    )
    .join("");

const orders = `<div class="card">
      <div class="card-body">
        <h3 class="card-title">On its way</h3>
        <p>Mountain green, two boxes. It arrives on Tuesday.</p>
        <button class="btn btn-primary btn-block" type="button">Follow the parcel</button>
      </div>
    </div>
    <h3>Order again</h3>
    <div class="stack stack-horizontal">
      <button class="btn" type="button">Evening black</button>
      <button class="btn" type="button">Chamomile</button>
    </div>`;

/** One phone of the sample that shows what a frame is made of. */
const phone = (names: string) => `<div class="mockup mockup-phone ${names}" style="--ab-mockup-size: 13rem">
  <iframe class="mockup-screen" src="/shop" title="The shop on a phone" loading="lazy"></iframe>
</div>`;

export const page: Page = {
  since: "0.8.0",
  title: "Mockup",
  lead: "A phone, a tablet, a laptop, a window or a browser around anything you want to show.",
  tile: {
    also: "device frame phone iphone android tablet ipad laptop browser window preview responsive",
    size: "small",
    html: `<div class="mockup mockup-phone" style="--ab-mockup-size: 6rem">
  <img class="mockup-screen" src="/tulips.jpg" alt="" />
</div>`,
  },
  sheets: ["mockup", "chip", "stack"],
  samples: [
    withShop({
      title: "Try it",
      note: "The page inside has the real width of the device, so it shows its true mobile view.",
      wide: true,
      plain: true,
      code: `<div class="[[mockup mockup-phone]]" style="[[--ab-mockup-size: 45%]]">
  <iframe class="[[mockup-screen]]" src="/shop" title="The shop"></iframe>
</div>`,
      live: `<form class="stack" id="mockup-settings">
  <fieldset class="chip-group"><legend class="visually-hidden">Device</legend>${chips("kind", [
    ["mockup-phone", "Phone"],
    ["mockup-phone mockup-hole", "Phone, small camera"],
    ["mockup-tablet", "Tablet"],
    ["mockup-tablet mockup-long", "Long tablet"],
    ["mockup-laptop", "Laptop"],
    ["mockup-browser mockup-desktop", "Browser"],
    ["mockup-window mockup-desktop", "Window"],
    ["mockup-window mockup-desktop mockup-signs", "Window, signs at the end"],
  ])}</fieldset>
  <fieldset class="chip-group"><legend class="visually-hidden">What the frame is made of</legend>${chips("made", [
    ["", "Dark"],
    ["mockup-silver", "Silver"],
    ["mockup-material", "The style of the page"],
  ])}</fieldset>
  <div class="stack stack-horizontal">
    <label class="stack stack-horizontal"><input class="toggle toggle-sm" type="checkbox" role="switch" name="turned" value="mockup-landscape" />On its side</label>
    <label class="stack stack-horizontal"><input class="toggle toggle-sm" type="checkbox" role="switch" name="bare" value="mockup-bare" />No frame</label>
    <label class="stack stack-horizontal">Size<input class="range" type="range" name="size" min="25" max="100" value="45" style="inline-size: 10rem" /></label>
  </div>
</form>
<div class="mockup mockup-phone" id="mockup-try" style="--ab-mockup-size: 45%; margin: var(--ab-gap-group) auto 0">
  <div class="mockup-bar" hidden></div>
  <iframe class="mockup-screen" src="/shop" title="The shop"></iframe>
</div>`,
    }),
    withShop({
      title: "One page, three screens",
      note: "The same address three times. Each device is as wide as its place.",
      wide: true,
      plain: true,
      code: `<div style="display: grid; grid-template-columns: 4fr 2fr 1fr; align-items: end; gap: var(--ab-gap-group)">
  <div class="mockup [[mockup-laptop]]">
    <iframe class="mockup-screen" src="/shop" title="The shop on a laptop" loading="lazy"></iframe>
  </div>
  <div class="mockup [[mockup-tablet]]">
    <iframe class="mockup-screen" src="/shop" title="The shop on a tablet" loading="lazy"></iframe>
  </div>
  <div class="mockup [[mockup-phone]]">
    <iframe class="mockup-screen" src="/shop" title="The shop on a phone" loading="lazy"></iframe>
  </div>
</div>`,
    }),
    {
      title: "Your own content",
      note: "No second page needed. The status bar brings the time, the signs and the line at the foot.",
      plain: true,
      code: `<div class="mockup mockup-phone" style="--ab-mockup-size: 15rem">
  <div class="[[mockup-screen]]" style="padding-inline: 20px">
    ${orders}
  </div>
  <div class="[[mockup-status]]" aria-hidden="true">9:41</div>
</div>`,
    },
    withShop({
      title: "What the frame is made of",
      note: "Dark by itself, silver, the material of the page’s style, or no frame.",
      plain: true,
      code: [phone("[[mockup-silver]]"), phone("[[mockup-material]]"), phone("[[mockup-bare]]")].join("\n"),
    }),
    withShop({
      title: "Another kind of phone",
      note: "A small round camera, and corners that are less round.",
      plain: true,
      code: phone("[[mockup-hole]]"),
    }),
    withShop({
      title: "On its side",
      wide: true,
      plain: true,
      code: `<div class="mockup mockup-tablet [[mockup-landscape]]">
  <iframe class="mockup-screen" src="/shop" title="The shop on a tablet" loading="lazy"></iframe>
</div>`,
    }),
    {
      title: "A picture",
      note: "It fills the screen. With `mockup-full` it goes under the camera too.",
      plain: true,
      code: `<div class="mockup mockup-phone [[mockup-full]]" style="--ab-mockup-size: 15rem">
  <img class="mockup-screen" src="/tulips.jpg" alt="A field of tulips, full screen on a phone" />
</div>`,
    },
    {
      title: "Window",
      note: "As tall as what is in it.",
      wide: true,
      plain: true,
      code: `<div class="mockup [[mockup-window]]">
  <div class="[[mockup-bar]]"><span class="[[mockup-title]]">Lake cabin</span></div>
  <div class="mockup-screen" style="padding: var(--ab-gap-section)">
    <p>Two nights, with breakfast.</p>
    <button class="btn btn-primary" type="button">Reserve</button>
  </div>
</div>`,
    },
    {
      title: "Signs at the end of the bar",
      note: "For a window and for a browser.",
      wide: true,
      plain: true,
      code: `<div class="mockup mockup-window [[mockup-signs]]">
  <div class="mockup-bar"><span class="mockup-title">Lake cabin</span></div>
  <div class="mockup-screen" style="padding: var(--ab-gap-section)">
    <p>Two nights, with breakfast.</p>
  </div>
</div>`,
    },
    withShop({
      title: "Browser",
      note: "With `mockup-desktop` the page inside is 1280 pixels wide and is drawn smaller. The bar stays readable.",
      wide: true,
      plain: true,
      code: `<div class="mockup [[mockup-browser]] [[mockup-desktop]]">
  <div class="mockup-bar"><span class="[[mockup-address]]">leaf.example</span></div>
  <iframe class="mockup-screen" src="/shop" title="The shop on a computer" loading="lazy"></iframe>
</div>`,
    }),
    withShop({
      title: "Your own size",
      note: "Any screen you need, in its own pixels.",
      plain: true,
      code: `<div class="mockup mockup-phone mockup-hole" style="[[--ab-mockup-width: 360; --ab-mockup-height: 780]]; --ab-mockup-size: 13rem">
  <iframe class="mockup-screen" src="/shop" title="The shop on a small phone" loading="lazy"></iframe>
</div>`,
    }),
  ],
  classes: [
    ["Device", "mockup-phone mockup-tablet mockup-laptop mockup-window mockup-browser"],
    ["Kind", "mockup-hole mockup-long mockup-signs"],
    ["Settings", "mockup-landscape mockup-bare mockup-full mockup-fit mockup-desktop"],
    ["Frame", "mockup-silver mockup-material"],
    ["Inside", "mockup-screen mockup-status mockup-bar mockup-title mockup-address"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-mockup-size", "How wide it is, such as 16rem. Without it, as wide as its place, up to the real size"],
        ["--ab-mockup-width", "The width of the screen in its own pixels, a number"],
        ["--ab-mockup-height", "Its height, a number"],
        ["--ab-mockup-room", "How much of the window mockup-fit leaves free"],
        ["--ab-mockup-page", "The color around the camera. Give it the color of the page inside"],
        ["--ab-mockup-body", "The color of the frame"],
        ["--ab-mockup-glass", "The dark edge around the screen, and the camera"],
        ["--ab-mockup-bezel", "How wide that edge is, in pixels of the device"],
        ["--ab-mockup-rim", "How wide the frame around it is"],
        ["--ab-mockup-corner", "How round the screen is"],
        ["--ab-mockup-shadow", "The shadow under it"],
      ],
    },
    {
      title: "Never taller than the window",
      text: "`mockup-fit` makes the device smaller until all of it is in sight.",
      code: `<div class="mockup mockup-phone [[mockup-fit]]">…</div>`,
    },
    {
      title: "Room for the camera",
      text: "With `mockup-full` the content runs under the camera: 48 pixels on a phone, 38 with the small one. A page in an `<iframe>` can’t see that by itself. Is it yours too? Then hand it over.",
      code: `const frame = document.querySelector("iframe.mockup-screen");
const room = getComputedStyle(frame).getPropertyValue("[[--ab-mockup-camera]]");
frame.contentDocument.documentElement.style.setProperty("[[--ab-mockup-camera]]", room);`,
    },
    {
      title: "The size of each screen",
      points: [
        "Phone: 402 by 874. With the small camera: 412 by 915.",
        "Tablet: 820 by 1180. The long one: 800 by 1280.",
        "Laptop, and a window or a browser with `mockup-desktop`: 1280 by 800.",
      ],
    },
    {
      title: "Which way to fill it",
      points: [
        "A page in an `<iframe>` has a window of its own, so its media queries see the width of the device.",
        "Content in a `<div>` belongs to your page. Its container queries see the device, its media queries don’t.",
        "Some websites don’t allow others to show them in a frame. Use a picture of those.",
      ],
    },
    {
      title: "Accessibility",
      points: [
        "Give an iframe a title, and a picture an alt.",
        "Is it only decoration? Put `inert` on the screen, so the keyboard skips what is inside.",
        'A `<div>` that scrolls and has nothing to press needs `tabindex="0"`, a role and a name.',
      ],
    },
    {
      title: "Right-to-left",
      text: "A device looks the same. The bar of a window turns round, with its buttons at the other end.",
    },
  ],
};
