import type { Page } from "./kit/page.ts";

const field = `<img class="compare-item" src="/field.jpg" alt="Lupines in black and white" style="filter: grayscale(1)" />
  <img class="compare-item" src="/field.jpg" alt="The same lupines in color" />`;

const card = `    <div class="card">
      <div class="card-body">
        <h3 class="card-title">Lake cabin</h3>
        <p>Two nights, with breakfast.</p>
        <div class="card-actions"><button class="btn btn-primary" type="button">Reserve</button></div>
      </div>
    </div>`;

export const page: Page = {
  since: "0.7.0",
  title: "Compare",
  lead: "Two versions of the same thing, and a line to drag between them.",
  tile: {
    also: "before after diff slider image comparison",
    size: "small",
    html: `<div class="compare" style="inline-size: 15rem">
  <img class="compare-item" src="/field.jpg" alt="" style="filter: grayscale(1)" />
  <img class="compare-item" src="/field.jpg" alt="" />
  <input class="compare-range" type="range" />
  <span class="btn btn-circle compare-handle"></span>
</div>`,
  },
  sheets: ["compare"],
  samples: [
    {
      title: "Basic",
      note: "Drag the line, press the picture anywhere, or use the arrow keys.",
      columns: true,
      code: `<div class="[[compare]]">
  <img class="[[compare-item]]" src="/field.jpg" alt="Lupines in black and white" style="filter: grayscale(1)" />
  <img class="[[compare-item]]" src="/field.jpg" alt="The same lupines in color" />
  <input class="[[compare-range]]" type="range" aria-label="Show more of the black and white photo" />
</div>`,
    },
    {
      title: "With names",
      note: "The line covers a name on its way.",
      columns: true,
      code: `<div class="compare">
  <figure class="compare-item">
    <img src="/lake.jpg" alt="A lake at night, developed bright" style="filter: brightness(1.7)" />
    <figcaption class="badge [[compare-label]]">Bright</figcaption>
  </figure>
  <figure class="compare-item">
    <img src="/lake.jpg" alt="The same lake as the camera saw it" />
    <figcaption class="badge [[compare-label]]">Original</figcaption>
  </figure>
  <input class="compare-range" type="range" aria-label="Show more of the bright photo" />
</div>`,
    },
    {
      title: "Parts of a page",
      note: "Everything in them keeps working. Here you move the line itself, so a button stays a button.",
      columns: true,
      plain: true,
      code: `<div class="compare">
  <div class="compare-item" [[data-theme="light"]]>
${card}
  </div>
  <div class="compare-item" [[data-theme="dark"]]>
${card}
  </div>
  <input class="compare-range" type="range" aria-label="Show more of the light card" />
</div>`,
    },
    {
      title: "Up and down",
      note: "For wide pictures. On a phone, tap the picture or drag the handle, so a swipe still scrolls the page.",
      columns: true,
      code: `<div class="compare [[compare-vertical]]">
  ${field}
  <input class="compare-range" type="range" aria-label="Show more of the black and white photo" />
</div>`,
    },
    {
      title: "Where it starts",
      columns: true,
      code: `<div class="compare">
  ${field}
  <input class="compare-range" type="range" [[value="25"]] aria-label="Show more of the black and white photo" />
</div>`,
    },
    {
      title: "Your own handle",
      note: "Any round button. Without one, the page gets a plain button of its style.",
      columns: true,
      code: `<div class="compare">
  ${field}
  <input class="compare-range" type="range" aria-label="Show more of the black and white photo" />
  <span class="[[btn btn-primary btn-circle compare-handle]]" aria-hidden="true"></span>
</div>`,
    },
  ],
  classes: [
    ["Inside", "compare-item compare-range compare-label compare-handle"],
    ["Direction", "compare-vertical"],
  ],
  rows: [
    {
      title: "Customize",
      settings: [
        ["--ab-compare-line", "The color of the line and its handle"],
        ["--ab-compare-line-size", "How wide the line is"],
        ["--ab-compare-handle-size", "How large the handle is"],
        ["--ab-compare-ink", "The two arrows"],
        ["--ab-compare-radius", "The corners"],
        ["--ab-compare-reach", "How close to the line you can take hold of it"],
      ],
    },
    {
      title: "One side with a taste",
      text: "Leave the first version plain, and let the second wear the taste of the page.",
      code: `<div class="compare-item" data-taste="off" data-taste-template="off" data-theme="light">…</div>
<div class="compare-item" data-theme="light">…</div>`,
    },
    {
      title: "Accessibility",
      points: [
        "Name the slider by what more of it shows, such as “Show more of the old roof”.",
        "The arrow keys, Page Up, Page Down, Home and End move the line.",
        "Give both pictures an alt that says what is different. A screen reader hears both.",
        "When the Tab key reaches a button under the other version, the line moves aside.",
      ],
    },
    {
      title: "Right-to-left",
      text: "The first version is on the right, and the line goes the other way.",
    },
  ],
};
